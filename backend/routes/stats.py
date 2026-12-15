"""Dashboard/analytics: every figure is aggregated by PostgreSQL directly from detection_history."""
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import Integer, case, cast, func, literal_column, select
from sqlalchemy.orm import Session

from db import get_db
from model import Analysis as A_
from model import User
from schemas import analysis_summary
from services import auth as A

router = APIRouter()
UTC = timezone.utc


def _parse(d: Optional[str], default: date) -> date:
    try:
        return date.fromisoformat(d) if d else default
    except ValueError:
        raise HTTPException(422, "Dates must be YYYY-MM-DD.")


def _bounds(start: date, end: date):
    return (datetime.combine(start, datetime.min.time(), UTC), datetime.combine(end + timedelta(days=1), datetime.min.time(), UTC))


def _scope(user, start=None, end=None):
    conds = [A_.user_id == user.id]
    if start is not None:
        lo, hi = _bounds(start, end)
        conds += [A_.created_at >= lo, A_.created_at < hi]
    return conds


def _count(cond):
    return func.count().filter(cond)


def _totals(db: Session, conds) -> dict:
    done = A_.status == "completed"
    row = db.execute(select(
        func.count(), _count(done), _count(A_.status == "failed"),
        _count(done & (A_.category == "ai")), _count(done & (A_.category == "human")), _count(done & (A_.category == "mixed")),
        _count(A_.source == "document"), func.coalesce(func.sum(A_.word_count).filter(done), 0),
        func.avg(A_.processing_ms).filter(done), func.avg(A_.ai_probability).filter(done),
    ).where(*conds)).one()
    return {"total": row[0], "completed": row[1], "failed": row[2], "ai": row[3], "human": row[4], "mixed": row[5],
            "documents": row[6], "words": int(row[7]), "avg_processing_ms": round(float(row[8])) if row[8] is not None else None,
            "avg_ai_probability": round(float(row[9]), 4) if row[9] is not None else None}


def _step(d: date, gran: str) -> date:
    if gran == "week":
        return d + timedelta(days=7)
    if gran == "month":
        return date(d.year + (d.month == 12), d.month % 12 + 1, 1)
    return d + timedelta(days=1)


def _series(db: Session, user, start: date, end: date, gran: str) -> list:
    bucket = func.date_trunc(gran, func.timezone("UTC", A_.created_at))
    done = A_.status == "completed"
    rows = db.execute(select(
        bucket.label("b"), _count(done), _count(done & (A_.category == "ai")), _count(done & (A_.category == "human")),
        _count(done & (A_.category == "mixed")), func.avg(A_.processing_ms).filter(done),
    ).where(*_scope(user, start, end)).group_by("b").order_by("b")).all()
    found = {r[0].date(): r for r in rows}
    first = {"week": start - timedelta(days=start.weekday()), "month": start.replace(day=1), "day": start}[gran]
    out, cur = [], first
    while cur <= end:
        r = found.get(cur)
        out.append({"bucket": cur.isoformat(), "total": r[1] if r else 0, "ai": r[2] if r else 0, "human": r[3] if r else 0,
                    "mixed": r[4] if r else 0, "avg_processing_ms": round(float(r[5])) if r and r[5] is not None else None})
        cur = _step(cur, gran)
    return out


@router.get("/overview")
def overview(days: int = Query(30, ge=1, le=365), user: User = Depends(A.get_current_user), db: Session = Depends(get_db)):
    end = datetime.now(UTC).date()
    start = end - timedelta(days=days - 1)
    recent = db.query(A_).filter(A_.user_id == user.id).order_by(A_.created_at.desc()).limit(6).all()
    return {
        "range": {"from": start.isoformat(), "to": end.isoformat(), "days": days},
        "totals": _totals(db, _scope(user, start, end)), "all_time": _totals(db, _scope(user)),
        "series": _series(db, user, start, end, "day"), "recent": [analysis_summary(a) for a in recent],
    }


@router.get("/analytics")
def analytics(date_from: Optional[str] = None, date_to: Optional[str] = None,
              granularity: str = Query("day", pattern="^(day|week|month)$"),
              user: User = Depends(A.get_current_user), db: Session = Depends(get_db)):
    end = _parse(date_to, datetime.now(UTC).date())
    start = _parse(date_from, end - timedelta(days=29))
    if start > end:
        raise HTTPException(422, "date_from must be before date_to.")
    if (end - start).days > 1100:
        raise HTTPException(422, "Range too large (max ~3 years).")
    conds = _scope(user, start, end)
    types = db.execute(select(A_.file_type, func.count()).where(*conds, A_.source == "document").group_by(A_.file_type).order_by(A_.file_type)).all()
    band = func.least(cast(func.floor(A_.ai_probability * 5), Integer), 4)
    hist = dict(db.execute(select(band, func.count()).where(*conds, A_.status == "completed", A_.ai_probability.is_not(None)).group_by(band)).all())
    totals = _totals(db, conds)
    return {
        "range": {"from": start.isoformat(), "to": end.isoformat(), "granularity": granularity},
        "totals": totals, "series": _series(db, user, start, end, granularity),
        "sources": {"text": totals["total"] - totals["documents"], "document": totals["documents"]},
        "document_types": [{"type": t or "unknown", "count": c} for t, c in types],
        "probability_histogram": [{"range": f"{i*20}–{(i+1)*20}%", "count": hist.get(i, 0)} for i in range(5)],
    }
