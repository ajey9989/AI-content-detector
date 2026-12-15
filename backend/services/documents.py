"""Document text extraction with validation."""
import tempfile
import zipfile
from pathlib import Path

import config


class ExtractionError(Exception):
    pass


def validate_upload(filename: str, data: bytes) -> str:
    ext = Path(filename or "").suffix.lower()
    if ext not in config.ALLOWED_EXTENSIONS:
        raise ExtractionError(f"Unsupported file type '{ext or 'unknown'}'. Upload a PDF, DOCX or TXT file.")
    if not data:
        raise ExtractionError("The uploaded file is empty.")
    if len(data) > config.MAX_UPLOAD_MB * 1024 * 1024:
        raise ExtractionError(f"File exceeds the {config.MAX_UPLOAD_MB} MB limit.")
    # magic-byte check so a renamed file cannot masquerade as another type
    if ext == ".pdf" and not data.lstrip()[:5] == b"%PDF-":
        raise ExtractionError("This file is not a valid PDF.")
    if ext == ".docx" and not data[:2] == b"PK":
        raise ExtractionError("This file is not a valid DOCX document.")
    if ext == ".txt" and b"\x00" in data[:4096]:
        raise ExtractionError("This file does not look like plain text.")
    return ext


def extract_text(filename: str, data: bytes) -> tuple[str, dict]:
    """Validate, then extract text from a temporary copy that is always removed (even on errors).
    The temp file name is generated, never derived from user input; nothing is logged or kept."""
    ext = validate_upload(filename, data)
    meta: dict = {"type": ext.lstrip(".")}
    with tempfile.TemporaryDirectory(dir=config.UPLOAD_TMP_DIR, prefix="veritas-") as tmp:
        path = Path(tmp) / f"upload{ext}"
        path.write_bytes(data)
        try:
            if ext == ".txt":
                raw = path.read_bytes()
                text = ""
                for enc in ("utf-8-sig", "utf-16", "cp1252", "latin-1"):
                    try:
                        text = raw.decode(enc)
                        break
                    except UnicodeDecodeError:
                        continue
            elif ext == ".pdf":
                from pypdf import PdfReader

                with open(path, "rb") as fh:
                    reader = PdfReader(fh)
                    if reader.is_encrypted:
                        try:
                            ok = reader.decrypt("")
                        except Exception:
                            ok = 0
                        if not ok:
                            raise ExtractionError("This PDF is password-protected.")
                    pages = [(p.extract_text() or "") for p in reader.pages]
                meta["pages"] = len(pages)
                text = "\n\n".join(pages)
            else:
                from docx import Document

                doc = Document(str(path))
                parts = [p.text for p in doc.paragraphs]
                for t in doc.tables:
                    for row in t.rows:
                        parts.append(" ".join(c.text for c in row.cells))
                meta["paragraphs"] = len([p for p in doc.paragraphs if p.text.strip()])
                text = "\n".join(parts)
        except ExtractionError:
            raise
        except (zipfile.BadZipFile, KeyError, ValueError):
            raise ExtractionError("The document is corrupted and could not be read.")
        except Exception as e:
            raise ExtractionError(f"Could not extract text from this file ({type(e).__name__}).")
    text = text.replace("\x00", "").strip()
    if not text:
        raise ExtractionError(
            "No extractable text found. The document may be empty or a scanned image (OCR is not supported)."
        )
    return text, meta
