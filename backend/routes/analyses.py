import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import JSONResponse, Response
from sqlalchemy import or_
from sqlalchemy.orm import Session

import config
from db import SessionLocal, get_db
from model import Analysis, GeneratedReport, User
from schemas import AnalysisIn, analysis_detail, analysis_summary, settings_out
from services import ai_detector, documents, reports
from services import auth as A
from services.retention import purge_expired

router = APIRouter()


def _validate_text(text: str) -> str:
    text = (text or "").replace("\x00", "").strip()
    if len(text) > config.MAX_CHARS:
        raise HTTPException(413, f"Text is too long ({len(text):,} characters). Maximum is {config.MAX_CHARS:,}.")
    wc = ai_detector.count_words(text)
    if wc < config.MIN_WORDS:
        raise HTTPException(422, f"Please provide at least {config.MIN_WORDS} words (got {wc}). "
                                 "Detection on very short text is unreliable.")
    return text


def _run_analysis(analysis_id, text: str):
    """Background worker. The text lives only in memory here; the real pipeline stage is written to the DB."""
    db = SessionLocal()
    try:
        a = db.get(Analysis, analysis_id)
        if not a:
            return

        def progress(stage: str):
            a.stage = stage
            db.commit()

        try:
            r = ai_detector.run_detection(text, progress)
        except Exception as e:  # provider/model failure: record, never fabricate
            db.rollback()
            a = db.get(Analysis, analysis_id)
            a.status, a.stage, a.error = "failed", "failed", f"{type(e).__name__}: {e}"[:300]
            a.completed_at = datetime.now(timezone.utc)
            db.commit()
            return
        a = db.get(Analysis, analysis_id)
        a.ai_probability, a.human_probability = r["ai_probability"], r["human_probability"]
        a.category, a.provider, a.model_name = r["category"], r["provider"], r["model_name"]
        # per-sentence scores are kept by position only; the sentence text is NOT stored
        a.details = {
            "stats": r["stats"], "chunks": r["chunks"],
            "sentences": [{k: s[k] for k in ("start", "end", "scored", "ai_probability", "label")} for s in r["sentences"]],
        }
        a.processing_ms = r["processing_ms"]
        a.status, a.stage, a.completed_at = "completed", "completed", datetime.now(timezone.utc)
        user = db.get(User, a.user_id)
        if settings_out(user)["privacy"]["retain_text"]:
            a.retained_text = text
        db.commit()
    finally:
        db.close()


@router.post("", status_code=202)
def create_analysis(data: AnalysisIn, bg: BackgroundTasks, user: User = Depends(A.get_current_user),
                    db: Session = Depends(get_db)):
    text = _validate_text(data.text)
    title = (data.title or "").strip() or (data.filename if data.source == "document" else None) \
        or " ".join(text.split()[:7]) + "…"
    a = Analysis(
        user_id=user.id, title=title[:200], source=data.source, filename=data.filename,
        file_type=(data.file_type or None), word_count=ai_detector.count_words(text),
        char_count=len(text), status="processing", stage="queued",
    )
    db.add(a)
    db.commit()
    purge_expired(db, user)
    if config.ANALYSIS_SYNC:  # serverless: finish inside the request (background work would be frozen)
        _run_analysis(a.id, text)
        db.refresh(a)
        return JSONResponse(analysis_summary(a), status_code=201)
    bg.add_task(_run_analysis, a.id, text)
    return analysis_summary(a)


@router.post("/extract")
async def extract_document(file: UploadFile = File(...), user: User = Depends(A.get_current_user)):
    limit = config.MAX_UPLOAD_MB * 1024 * 1024
    data = await file.read(limit + 1)
    try:
        text, meta = documents.extract_text(file.filename or "", data)
    except documents.ExtractionError as e:
        raise HTTPException(422, str(e))
    sents = ai_detector.split_sentences(text)
    return {
        "filename": file.filename, "file_size": len(data), "file_type": meta["type"], "meta": meta,
        "text": text[: config.MAX_CHARS], "truncated": len(text) > config.MAX_CHARS,
        "stats": ai_detector.text_stats(text, sents), "min_words": config.MIN_WORDS,
    }


@router.get("")
def list_analyses(
    q: Optional[str] = None, category: Optional[str] = None, status: Optional[str] = None,
    source: Optional[str] = None, date_from: Optional[str] = None, date_to: Optional[str] = None,
    sort: str = Query("created_at", pattern="^(created_at|title|ai_probability|word_count|processing_ms)$"),
    order: str = Query("desc", pattern="^(asc|desc)$"),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
    user: User = Depends(A.get_current_user), db: Session = Depends(get_db),
):
    qs = db.query(Analysis).filter(Analysis.user_id == user.id)
    if q:
        like = f"%{q.strip()}%"
        like = like.replace("\\", "\\\\")
        qs = qs.filter(or_(Analysis.title.ilike(like, escape="\\"), Analysis.filename.ilike(like, escape="\\")))
    if category in ("ai", "human", "mixed"):
        qs = qs.filter(Analysis.category == category)
    if status in ("processing", "completed", "failed"):
        qs = qs.filter(Analysis.status == status)
    if source in ("text", "document"):
        qs = qs.filter(Analysis.source == source)
    try:
        if date_from:
            qs = qs.filter(Analysis.created_at >= datetime.fromisoformat(date_from).replace(tzinfo=timezone.utc))
        if date_to:
            qs = qs.filter(Analysis.created_at < datetime.fromisoformat(date_to).replace(tzinfo=timezone.utc) + timedelta(days=1))
    except ValueError:
        raise HTTPException(422, "Dates must be ISO formatted (YYYY-MM-DD).")
    total = qs.count()
    col = getattr(Analysis, sort)
    qs = qs.order_by(col.asc() if order == "asc" else col.desc(), Analysis.created_at.desc())
    rows = qs.offset((page - 1) * page_size).limit(page_size).all()
    return {"items": [analysis_summary(a) for a in rows], "total": total, "page": page, "page_size": page_size,
            "pages": max(1, -(-total // page_size))}


def _owned(db: Session, user: User, analysis_id: str) -> Analysis:
    try:
        aid = uuid.UUID(analysis_id)
    except ValueError:
        raise HTTPException(404, "Analysis not found.")
    a = db.query(Analysis).filter(Analysis.id == aid, Analysis.user_id == user.id).first()
    if not a:
        raise HTTPException(404, "Analysis not found.")
    return a


@router.get("/{analysis_id}")
def get_analysis(analysis_id: str, user: User = Depends(A.get_current_user), db: Session = Depends(get_db)):
    return analysis_detail(_owned(db, user, analysis_id))


@router.delete("/{analysis_id}")
def delete_analysis(analysis_id: str, user: User = Depends(A.get_current_user), db: Session = Depends(get_db)):
    db.delete(_owned(db, user, analysis_id))
    db.commit()
    return {"deleted": analysis_id}


@router.get("/{analysis_id}/report.pdf")
def report_pdf(analysis_id: str, user: User = Depends(A.get_current_user), db: Session = Depends(get_db)):
    a = _owned(db, user, analysis_id)
    if a.status != "completed":
        raise HTTPException(409, "A report is only available for completed analyses.")
    include_text = settings_out(user)["privacy"]["include_text_in_reports"] and bool(a.retained_text)
    pdf = reports.build_pdf(a, user, include_text)  # built in memory; never written to disk
    db.add(GeneratedReport(user_id=user.id, analysis_id=a.id,
                           report_metadata={"format": "pdf", "bytes": len(pdf), "text_included": include_text}))
    db.commit()
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="report-{str(a.id)[:8]}.pdf"', "Cache-Control": "no-store"})
