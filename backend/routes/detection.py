from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import config
from services.ai_detector import count_words, detect_ai_content

router = APIRouter()


class TextSubmission(BaseModel):
    user_id: str
    text: str


@router.post("/check")
def check_ai_generated_content(data: TextSubmission):
    """Original stateless endpoint, preserved. Authenticated, persisted analysis lives under /analyses."""
    if count_words(data.text) < config.MIN_WORDS:
        raise HTTPException(422, f"Provide at least {config.MIN_WORDS} words.")
    try:
        result = detect_ai_content(data.text)
    except Exception as e:
        raise HTTPException(502, f"Detection failed: {e}")
    return {"user_id": data.user_id, "is_ai_generated": result["is_ai"], "confidence": result["confidence"]}
