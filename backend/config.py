import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def _load_env_file():
    """Minimal .env loader (backend/.env). Real environment variables take precedence."""
    p = BASE_DIR / ".env"
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_env_file()

# Neon serverless PostgreSQL is the only persistent store. Set DATABASE_URL in backend/.env or the environment.
_RAW_DB_URL = os.getenv("DATABASE_URL", "")
if not _RAW_DB_URL:
    raise RuntimeError("DATABASE_URL is not set. Add your Neon connection string to backend/.env")
if _RAW_DB_URL.startswith("postgres://"):
    _RAW_DB_URL = "postgresql://" + _RAW_DB_URL[len("postgres://"):]
DATABASE_URL = _RAW_DB_URL.replace("postgresql://", "postgresql+psycopg://", 1) if _RAW_DB_URL.startswith("postgresql://") else _RAW_DB_URL
SERVERLESS = bool(os.getenv("VERCEL"))  # running as a Vercel function
DB_POOL_SIZE = int(os.getenv("DB_POOL_SIZE", "1" if SERVERLESS else "5"))
DB_MAX_OVERFLOW = int(os.getenv("DB_MAX_OVERFLOW", "2" if SERVERLESS else "5"))
# Serverless functions are frozen after the response, so analyses must complete inside the request.
ANALYSIS_SYNC = os.getenv("ANALYSIS_SYNC", "1" if SERVERLESS else "0") == "1"
RUN_MIGRATIONS = os.getenv("RUN_MIGRATIONS", "0" if SERVERLESS else "1") == "1"

SECRET_KEY = os.getenv("SECRET_KEY", "")  # resolved in services.auth (generated + persisted if empty)
ACCESS_TOKEN_MINUTES = int(os.getenv("ACCESS_TOKEN_MINUTES", "10080"))  # 7 days
RESET_TOKEN_MINUTES = int(os.getenv("RESET_TOKEN_MINUTES", "30"))

DETECTOR_PROVIDER = os.getenv("DETECTOR_PROVIDER", "onnx")  # "onnx" (default, light) | "local" (PyTorch) | "gptzero"
MODEL_NAME = os.getenv("MODEL_NAME", "Hello-SimpleAI/chatgpt-detector-roberta")
GPTZERO_API_KEY = os.getenv("GPTZERO_API_KEY", "")
MIN_WORDS = int(os.getenv("MIN_WORDS", "40"))
MAX_CHARS = int(os.getenv("MAX_CHARS", "60000"))
MIN_SENTENCE_WORDS = int(os.getenv("MIN_SENTENCE_WORDS", "8"))
MAX_SCORED_SENTENCES = int(os.getenv("MAX_SCORED_SENTENCES", "250"))
AI_THRESHOLD = float(os.getenv("AI_THRESHOLD", "0.70"))
HUMAN_THRESHOLD = float(os.getenv("HUMAN_THRESHOLD", "0.30"))

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "4" if SERVERLESS else "10"))  # Vercel caps request bodies at 4.5 MB
ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}
UPLOAD_TMP_DIR = os.getenv("UPLOAD_TMP_DIR", "") or None  # where per-request temp dirs are created

CORS_ORIGINS = [o.strip() for o in os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4174"
).split(",") if o.strip()]
CORS_ORIGIN_REGEX = os.getenv("CORS_ORIGIN_REGEX", "") or None  # e.g. https://.*\.vercel\.app for preview deployments
ONNX_DIR = BASE_DIR / "models" / "detector"
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM = os.getenv("SMTP_FROM", SMTP_USER or "no-reply@veritas.local")
