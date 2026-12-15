from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

import config

# QueuePool + pre-ping + recycle: Neon computes suspend when idle and drop idle connections.
engine = create_engine(
    config.DATABASE_URL, pool_size=config.DB_POOL_SIZE, max_overflow=config.DB_MAX_OVERFLOW,
    pool_pre_ping=True, pool_recycle=240, pool_timeout=30,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, expire_on_commit=False)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
