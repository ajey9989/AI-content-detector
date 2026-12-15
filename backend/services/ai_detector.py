"""AI-text detection engine.

Providers
- ``local``   : a Hugging Face sequence-classification model (default, runs on CPU, no API key).
- ``gptzero`` : the GPTZero API (original provider of this project), used when
                DETECTOR_PROVIDER=gptzero and GPTZERO_API_KEY is set.

Every number returned comes straight from the provider's output. Nothing is simulated.
The overall score is the word-weighted mean of per-chunk model probabilities; sentence scores
are separate forward passes of the model on each sentence.
"""
import re
import threading
import time
from typing import Callable, Optional

import requests

import config

_SENT_RE = re.compile(r"[^.!?\n]+(?:[.!?]+[\"')\]]*|\n|$)", re.M)


def split_sentences(text: str) -> list[dict]:
    out = []
    for m in _SENT_RE.finditer(text):
        raw = m.group(0)
        s = raw.strip()
        if not s or not re.search(r"\w", s):
            continue
        start = m.start() + (len(raw) - len(raw.lstrip()))
        out.append({"text": s, "start": start, "end": start + len(s)})
    return out


def count_words(text: str) -> int:
    return len(re.findall(r"\b[\w'’-]+\b", text))


def text_stats(text: str, sentences: list[dict]) -> dict:
    words = re.findall(r"\b[\w'’-]+\b", text)
    wc = len(words)
    return {
        "word_count": wc,
        "char_count": len(text),
        "sentence_count": len(sentences),
        "avg_sentence_words": round(wc / len(sentences), 1) if sentences else 0,
        "avg_word_length": round(sum(len(w) for w in words) / wc, 2) if wc else 0,
        "unique_word_ratio": round(len({w.lower() for w in words}) / wc, 3) if wc else 0,
        "paragraph_count": len([p for p in re.split(r"\n\s*\n", text) if p.strip()]),
    }


def categorize(ai_prob: float) -> str:
    if ai_prob >= config.AI_THRESHOLD:
        return "ai"
    if ai_prob <= config.HUMAN_THRESHOLD:
        return "human"
    return "mixed"


def _build_chunks(sentences: list[dict], max_words: int = 280) -> list[dict]:
    chunks, cur, n = [], [], 0
    for s in sentences:
        w = count_words(s["text"])
        if cur and n + w > max_words:
            chunks.append(cur)
            cur, n = [], 0
        cur.append(s)
        n += w
    if cur:
        chunks.append(cur)
    return [
        {"text": " ".join(x["text"] for x in c), "words": sum(count_words(x["text"]) for x in c),
         "start": c[0]["start"], "end": c[-1]["end"]}
        for c in chunks
    ]


# ---------------------------------------------------------------- local model
class LocalDetector:
    provider = "local"

    def __init__(self):
        self._lock = threading.Lock()
        self._tok = None
        self._model = None
        self._ai_idx = 1
        self.model_name = config.MODEL_NAME
        self.load_error: Optional[str] = None

    @property
    def loaded(self) -> bool:
        return self._model is not None

    def load(self):
        with self._lock:
            if self._model is not None:
                return
            try:
                import torch  # noqa: F401
                from transformers import AutoModelForSequenceClassification, AutoTokenizer

                try:  # prefer the local cache: avoids slow network checks on every start
                    self._tok = AutoTokenizer.from_pretrained(config.MODEL_NAME, local_files_only=True)
                    model = AutoModelForSequenceClassification.from_pretrained(config.MODEL_NAME, local_files_only=True)
                except Exception:
                    self._tok = AutoTokenizer.from_pretrained(config.MODEL_NAME)
                    model = AutoModelForSequenceClassification.from_pretrained(config.MODEL_NAME)
                model.eval()
                id2label = {int(k): str(v).lower() for k, v in model.config.id2label.items()}
                ai_ids = [i for i, l in id2label.items() if any(k in l for k in ("chatgpt", "ai", "fake", "machine", "generated"))
                          and "human" not in l]
                self._ai_idx = ai_ids[0] if ai_ids else 1
                self._model = model
                self.load_error = None
            except Exception as e:  # surfaced via /health and as analysis failure
                self.load_error = f"{type(e).__name__}: {e}"
                raise

    def _score(self, texts: list[str], batch_size: int = 16) -> list[float]:
        import torch

        order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
        probs = [0.0] * len(texts)
        with torch.no_grad():
            for b in range(0, len(order), batch_size):
                idx = order[b:b + batch_size]
                enc = self._tok([texts[i] for i in idx], return_tensors="pt", truncation=True,
                                max_length=512, padding=True)
                p = torch.softmax(self._model(**enc).logits, dim=-1)[:, self._ai_idx].tolist()
                for i, v in zip(idx, p):
                    probs[i] = float(v)
        return probs

    def analyze(self, text: str, sentences: list[dict], progress: Callable[[str], None]) -> dict:
        progress("initializing")
        self.load()
        progress("scoring_chunks")
        chunks = _build_chunks(sentences)
        chunk_scores = self._score([c["text"] for c in chunks])
        total_words = sum(c["words"] for c in chunks) or 1
        overall = sum(s * c["words"] for s, c in zip(chunk_scores, chunks)) / total_words
        for c, s in zip(chunks, chunk_scores):
            c["ai_probability"] = round(s, 4)
        progress("scoring_sentences")
        eligible = [i for i, s in enumerate(sentences) if count_words(s["text"]) >= config.MIN_SENTENCE_WORDS]
        eligible = eligible[: config.MAX_SCORED_SENTENCES]
        sc = self._score([sentences[i]["text"] for i in eligible]) if eligible else []
        scored = dict(zip(eligible, sc))
        return {
            "ai_probability": overall,
            "chunks": [{k: v for k, v in c.items() if k != "text"} for c in chunks],
            "sentence_scores": scored,
            "model_name": self.model_name,
        }


# ---------------------------------------------------------------- ONNX (int8, no PyTorch)
class OnnxDetector(LocalDetector):
    """Same classifier exported to a quantized ONNX graph: ~125 MB, runs on onnxruntime. Used on Vercel."""
    provider = "onnx"

    def __init__(self):
        super().__init__()
        self.model_name = config.MODEL_NAME + " (ONNX int8)"
        self._np = None

    def load(self):
        with self._lock:
            if self._model is not None:
                return
            try:
                import json

                import numpy as np
                import onnxruntime as ort
                from tokenizers import Tokenizer

                d = config.ONNX_DIR
                parts = sorted(d.glob("model_int8.onnx.part*"))
                blob = b"".join(p.read_bytes() for p in parts) if parts else (d / "model_int8.onnx").read_bytes()
                opts = ort.SessionOptions()
                opts.log_severity_level = 3
                self._model = ort.InferenceSession(blob, opts, providers=["CPUExecutionProvider"])
                self._tok = Tokenizer.from_file(str(d / "tokenizer.json"))
                self._tok.enable_truncation(512)
                self._tok.enable_padding(pad_id=1, pad_token="<pad>")
                id2label = {int(k): str(v).lower() for k, v in json.load(open(d / "meta.json"))["id2label"].items()}
                ai_ids = [i for i, l in id2label.items() if "human" not in l and any(k in l for k in ("chatgpt", "ai", "fake", "machine", "generated"))]
                self._ai_idx = ai_ids[0] if ai_ids else 1
                self._np = np
                self.load_error = None
            except Exception as e:
                self.load_error = f"{type(e).__name__}: {e}"
                raise

    def _score(self, texts: list[str], batch_size: int = 16) -> list[float]:
        np = self._np
        order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
        probs = [0.0] * len(texts)
        for b in range(0, len(order), batch_size):
            idx = order[b:b + batch_size]
            enc = self._tok.encode_batch([texts[i] for i in idx])
            ids = np.array([e.ids for e in enc], dtype=np.int64)
            mask = np.array([e.attention_mask for e in enc], dtype=np.int64)
            logits = self._model.run(None, {"input_ids": ids, "attention_mask": mask})[0]
            e = np.exp(logits - logits.max(-1, keepdims=True))
            p = (e / e.sum(-1, keepdims=True))[:, self._ai_idx]
            for i, v in zip(idx, p.tolist()):
                probs[i] = float(v)
        return probs


# ---------------------------------------------------------------- GPTZero
class GPTZeroDetector:
    provider = "gptzero"
    model_name = "GPTZero v2 API"
    loaded = True
    load_error = None

    def load(self):
        if not config.GPTZERO_API_KEY:
            raise RuntimeError("GPTZERO_API_KEY is not set")

    def analyze(self, text: str, sentences: list[dict], progress: Callable[[str], None]) -> dict:
        progress("initializing")
        self.load()
        progress("scoring_chunks")
        r = requests.post(
            "https://api.gptzero.me/v2/predict/text",
            json={"document": text},
            headers={"x-api-key": config.GPTZERO_API_KEY, "Content-Type": "application/json"},
            timeout=60,
        )
        if r.status_code != 200:
            raise RuntimeError(f"GPTZero API returned HTTP {r.status_code}")
        doc = r.json()["documents"][0]
        ai = float(doc.get("completely_generated_prob", doc.get("average_generated_prob", 0.0)))
        progress("scoring_sentences")
        scored = {}
        remote = doc.get("sentences") or []
        cursor = 0
        for rs in remote:  # align GPTZero sentences with ours by text position
            t = (rs.get("sentence") or "").strip()
            pos = text.find(t, cursor) if t else -1
            if pos < 0:
                continue
            cursor = pos + len(t)
            for i, s in enumerate(sentences):
                if s["start"] <= pos < s["end"] and "generated_prob" in rs:
                    scored[i] = float(rs["generated_prob"])
                    break
        return {"ai_probability": ai, "chunks": [], "sentence_scores": scored, "model_name": self.model_name}


_local = LocalDetector()
_onnx = OnnxDetector()
_gptzero = GPTZeroDetector()


def get_detector():
    return {"gptzero": _gptzero, "local": _local}.get(config.DETECTOR_PROVIDER, _onnx)


def preload():
    """Warm the model in a background thread at startup."""
    d = get_detector()
    if d.provider in ("local", "onnx") and not config.SERVERLESS:
        def _run():
            try:
                d.load()
            except Exception:
                pass
        threading.Thread(target=_run, daemon=True).start()


def run_detection(text: str, progress: Optional[Callable[[str], None]] = None) -> dict:
    """Run the full pipeline. Raises on provider failure (never fabricates a result)."""
    progress = progress or (lambda _s: None)
    t0 = time.perf_counter()
    progress("preprocessing")
    sentences = split_sentences(text)
    detector = get_detector()
    raw = detector.analyze(text, sentences, progress)
    progress("finalizing")
    ai = max(0.0, min(1.0, raw["ai_probability"]))
    out_sentences = []
    for i, s in enumerate(sentences):
        p = raw["sentence_scores"].get(i)
        entry = {**s, "scored": p is not None, "ai_probability": round(p, 4) if p is not None else None}
        entry["label"] = categorize(p) if p is not None else None
        out_sentences.append(entry)
    return {
        "ai_probability": round(ai, 4),
        "human_probability": round(1 - ai, 4),
        "category": categorize(ai),
        "provider": detector.provider,
        "model_name": raw["model_name"],
        "sentences": out_sentences,
        "chunks": raw["chunks"],
        "stats": text_stats(text, sentences),
        "processing_ms": int((time.perf_counter() - t0) * 1000),
    }


def detect_ai_content(text: str) -> dict:
    """Legacy entry point used by /detection/check. Returns {'is_ai': bool, 'confidence': float}.
    'confidence' is the model's AI probability (kept under the original field name)."""
    r = run_detection(text)
    return {"is_ai": r["category"] == "ai", "confidence": r["ai_probability"]}
