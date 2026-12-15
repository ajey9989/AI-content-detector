from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import config
from alembic import command
from alembic.config import Config
from db import SessionLocal
from model import Analysis
from routes import analyses, auth, behavior, detection, stats, users
from services import ai_detector


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if config.RUN_MIGRATIONS:  # long-running servers apply migrations on startup; serverless relies on `alembic upgrade head`
        cfg = Config(str(Path(__file__).parent / "alembic.ini"))
        cfg.set_main_option("script_location", str(Path(__file__).parent / "migrations"))
        command.upgrade(cfg, "head")
    if not config.SERVERLESS:
        db = SessionLocal()
        try:  # analyses interrupted by a restart can never finish: mark them failed honestly
            db.query(Analysis).filter(Analysis.status == "processing").update(
                {"status": "failed", "stage": "failed", "error": "Interrupted by server restart", "completed_at": datetime.now(timezone.utc)})
            db.commit()
        finally:
            db.close()
        ai_detector.preload()
    yield


app = FastAPI(title="Veritas AI Content Detection Platform", version="2.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_origin_regex=config.CORS_ORIGIN_REGEX, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])

app.include_router(auth.router, prefix="/auth", tags=["Auth"])
app.include_router(users.router, prefix="/users", tags=["Users"])
app.include_router(analyses.router, prefix="/analyses", tags=["Analyses"])
app.include_router(stats.router, prefix="/stats", tags=["Statistics"])
app.include_router(detection.router, prefix="/detection", tags=["AI Content Detection (legacy)"])
app.include_router(behavior.router, prefix="/behavior", tags=["Typing Behavior Analysis"])


@app.get("/")
def root():
    return {"message": "AI Content Detection Platform is running", "docs": "/docs"}


@app.get("/health")
def health():
    d = ai_detector.get_detector()
    return {"status": "ok", "provider": d.provider, "model": d.model_name, "model_loaded": d.loaded,
            "model_error": d.load_error, "min_words": config.MIN_WORDS, "max_chars": config.MAX_CHARS,
            "max_upload_mb": config.MAX_UPLOAD_MB,
            "analysis_mode": "sync" if config.ANALYSIS_SYNC else "async"}


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
