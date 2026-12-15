FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 HF_HOME=/app/.hf
WORKDIR /app
COPY requirements.txt .
RUN pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt
# bake the detection model into the image so cold starts don't download it
RUN python -c "from transformers import AutoTokenizer, AutoModelForSequenceClassification as M; n='Hello-SimpleAI/chatgpt-detector-roberta'; AutoTokenizer.from_pretrained(n); M.from_pretrained(n)"
COPY . .
EXPOSE 8000
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
