# Veritas — AI Content Detection Platform

Full-stack platform that estimates whether text or documents are human-written or AI-generated.
Cinematic WebGL landing page, authenticated dashboard, sentence-level detection, document upload
(PDF/DOCX/TXT), history, analytics and downloadable PDF reports.

> AI detection is **probabilistic**. Scores come straight from the classifier, are not calibrated
> confidence values, and are not proof of authorship.

## Architecture

```
frontend/  React 19 + Vite 6 + Tailwind 4 · React Router · Framer Motion · GSAP · Recharts · Three.js (React Three Fiber)
backend/   FastAPI · SQLAlchemy 2 + psycopg 3 + Alembic on **Neon serverless PostgreSQL** · PyJWT · ReportLab
           Hugging Face model (local, CPU) or GPTZero API as the detection provider
```

How an analysis works: `POST /analyses` validates the text, inserts a `detection_history` row with `status=processing`
and returns immediately; a background worker (the text lives only in memory) splits sentences, scores word-weighted
chunks (overall score), scores each sentence of >= 8 words individually, and writes the real pipeline stage to the row.
The UI polls `GET /analyses/{id}`, so progress steps reflect the server's actual stage. Failures are recorded as `failed`.

### Data & privacy model (Neon is the only persistent store)

Tables (created by Alembic migration `0001`): `users`, `user_settings`, `detection_history`, `generated_reports`.
UUID primary keys, foreign keys with `ON DELETE CASCADE`, CHECK constraints and indexes on (user, created_at / result / status).
All dashboard and analytics numbers are SQL aggregates over `detection_history` - no counters are stored.

- **No file storage.** Uploads are validated (extension, size, magic bytes), written to a per-request temp directory
  (`tempfile.TemporaryDirectory`, generated filename), extracted, and the directory is deleted in all cases, including errors.
  Only the filename (optional metadata), statistics and results are saved. Nothing is sent to S3/Cloudinary/Firebase.
- **Text is not retained by default.** Per-sentence scores are stored by character offset without sentence text. Users can opt in
  to "Retain analyzed text" in Settings (`user_settings.privacy_preferences.retain_text`), which fills `detection_history.retained_text`.
- **PDF reports are generated on request in memory** and returned with `Cache-Control: no-store`; only a metadata row is written
  to `generated_reports`. Password-reset tokens are stateless signed JWTs (no table).
- Connection pooling: SQLAlchemy `QueuePool` (pre-ping, recycle) against Neon's pooled (`-pooler`) endpoint.

## Setup

Requirements: Python 3.10+, Node 18+, a Neon database (https://neon.tech). The first start downloads the model (~500 MB) from Hugging Face; the first analysis after boot waits for the model to load (watch `model_loaded` in `/health`).

```bash
# Backend
cd backend
echo 'DATABASE_URL=postgresql://USER:PASS@HOST/neondb?sslmode=require' > .env   # your Neon connection string
python -m venv .venv && .venv/Scripts/activate      # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt   # lean set; PyTorch is optional (requirements-torch.txt)
uvicorn main:app --port 8000                         # applies migrations on startup; docs at http://localhost:8000/docs

# Frontend
cd frontend
npm install
npm run dev                                          # http://localhost:5173
```

## Environment variables

Backend: `DATABASE_URL` (**required**, Neon connection string; set in `backend/.env`, never exposed to the frontend), `DB_POOL_SIZE`, `DB_MAX_OVERFLOW`, `UPLOAD_TMP_DIR`, `SECRET_KEY` (JWT signing; if unset a
key is generated into `backend/.secret_key` — **set it explicitly in production**), `ACCESS_TOKEN_MINUTES`,
`DETECTOR_PROVIDER` (`onnx` default | `local` PyTorch | `gptzero`), `MODEL_NAME` (default `Hello-SimpleAI/chatgpt-detector-roberta`),
`GPTZERO_API_KEY`, `MIN_WORDS` (40), `MAX_CHARS` (60000), `MAX_UPLOAD_MB` (10), `AI_THRESHOLD` (0.70),
`HUMAN_THRESHOLD` (0.30), `CORS_ORIGINS`, `FRONTEND_URL`.
Frontend: `VITE_API_URL` (default `http://localhost:8000`). No secrets are ever shipped to the browser.

## API (all except auth/health/legacy require `Authorization: Bearer <token>`)

| Method & path | Purpose |
|---|---|
| `POST /auth/register`, `/auth/login` | Create account / sign in → `{token, user}` |
| `POST /auth/forgot-password`, `/auth/reset-password` | Password recovery (see limitations) |
| `GET/PATCH /users/me`, `POST /users/me/password` | Profile and password |
| `PUT /users/me/settings` | Notifications, privacy, retention, appearance |
| `DELETE /users/me/data`, `DELETE /users/me` | Delete history / account |
| `POST /analyses` | Start analysis (202) |
| `POST /analyses/extract` | Upload + extract PDF/DOCX/TXT (multipart `file`) |
| `GET /analyses` | History: `q, category, status, source, date_from, date_to, sort, order, page, page_size` |
| `GET/DELETE /analyses/{id}` | Detail / delete (owner only) |
| `GET /analyses/{id}/report.pdf` | PDF generated on the fly (not stored) |
| `GET /stats/overview?days=` | Dashboard KPIs, series, recent activity |
| `GET /stats/analytics?date_from&date_to&granularity=day\|week\|month` | Analytics |
| `GET /health` | Provider, model status, limits |
| `POST /detection/check`, `POST /behavior/analyze` | Original stateless endpoints (kept, bugs fixed) |

## Deployment: two Vercel projects (frontend + backend)

Both run on Vercel. To fit serverless limits the backend uses a **quantized ONNX export of the same detector** (`backend/models/detector`,
~125 MB, stored as two <100 MB parts, run by `onnxruntime`, no PyTorch). Max difference vs the PyTorch model on test texts: 0.016 probability.
Estimated bundle ~350-390 MB, inside Vercel's 500 MB Python limit.

1. **Backend project**: import the repo, **Root Directory = `backend`**, preset *Other*. Vercel auto-detects the FastAPI app (`main.py`); `backend/vercel.json` sets the 60 s duration. Env vars: `DATABASE_URL` (Neon pooled string), `SECRET_KEY`, `CORS_ORIGINS`, `CORS_ORIGIN_REGEX=https://.*\.vercel\.app`, `FRONTEND_URL`.
   Check `https://<backend>/health` -> `provider: onnx`, `analysis_mode: sync`.
2. **Frontend project**: **Root Directory = `frontend`**, preset *Vite*, env var `VITE_API_URL=https://<backend>.vercel.app` (build-time).
3. Add the frontend URL to the backend's `CORS_ORIGINS`/`FRONTEND_URL` and redeploy the backend.

On Vercel the code switches automatically to serverless defaults: analysis runs **inside the request** (functions are frozen after responding),
uploads are capped at **4 MB** (Vercel's 4.5 MB request-body limit), DB pool is 1 connection (use Neon's `-pooler` host), migrations are not run at
startup (run `cd backend && alembic upgrade head` from your machine), and `maxDuration` is 60 s. Never commit `.env`; enter secrets in Vercel.
Any container host (Docker file included) also works: `docker build backend`.

To regenerate the ONNX model: `pip install -r requirements-torch.txt`, run `scripts/export_onnx.py`, then split `model_int8.onnx` into two parts (`.part1/.part2`).

## Known limitations

- The default model was trained on ChatGPT-era text; it can miss newer LLMs and mislabel formal or non-native writing.
  Short sentences (< 8 words) are not scored individually; sentence scores are less reliable than overall scores.
- The model is two-class, so "human likelihood" is 1 − AI likelihood. No calibrated confidence is shown.
- Password-reset emails need `SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASSWORD/SMTP_FROM`; without them the link is printed to the server log.
- Scanned/image-only PDFs have no extractable text (no OCR). The GPTZero provider is wired but untested without a key.
- On Vercel, cold starts add a few seconds (model load), analyses are limited by the 60 s function duration, and uploads by 4 MB. Locally, background analysis runs in-process; a server restart marks in-flight analyses as failed.
- Because text is not retained by default, reopening an old analysis shows scores and per-sentence counts but not highlighted text; original files can never be re-downloaded.
- Migrations: `cd backend && alembic upgrade head` (also run automatically at startup); create new ones with `alembic revision --autogenerate`.
- The original exam-proctoring demo UI (webcam/typing monitor) targeted nonexistent endpoints and was replaced; the
  `/behavior/analyze` backend endpoint remains.

_Auto-deploys: pushes to `main` deploy both Vercel projects (veritas-api from `backend/`, veritas-app from `frontend/`)._
