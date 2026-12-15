from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from model import Analysis, User
from schemas import settings_out


def purge_expired(db: Session, user: User) -> int:
    days = settings_out(user)["retention_days"]
    if not days:
        return 0
    n = db.query(Analysis).filter(Analysis.user_id == user.id,
                                  Analysis.created_at < datetime.now(timezone.utc) - timedelta(days=days)).delete()
    db.commit()
    return n
