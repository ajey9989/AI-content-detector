from datetime import datetime, timezone
from typing import Optional

from pydantic import BaseModel, EmailStr, Field

DEFAULT_NOTIFICATIONS = {"analysis_complete": True, "analysis_failed": True}
DEFAULT_PRIVACY = {"retain_text": False, "include_text_in_reports": True}  # text is NOT retained unless opted in


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=128)


class ProfileIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)


class PasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class DeleteAccountIn(BaseModel):
    password: str


class NotificationsIn(BaseModel):
    analysis_complete: bool = True
    analysis_failed: bool = True


class PrivacyIn(BaseModel):
    retain_text: bool = False
    include_text_in_reports: bool = True


class AppearanceIn(BaseModel):
    reduce_effects: bool = False


class SettingsIn(BaseModel):
    notifications: Optional[NotificationsIn] = None
    privacy: Optional[PrivacyIn] = None
    appearance: Optional[AppearanceIn] = None
    retention_days: Optional[int] = Field(default=None, ge=0, le=3650)


class AnalysisIn(BaseModel):
    text: str
    title: Optional[str] = Field(default=None, max_length=200)
    source: str = Field(default="text", pattern="^(text|document)$")
    filename: Optional[str] = Field(default=None, max_length=255)
    file_type: Optional[str] = Field(default=None, max_length=10)



def settings_out(u) -> dict:
    row = u.settings_row
    notif = {**DEFAULT_NOTIFICATIONS, **{k: v for k, v in ((row.notification_preferences if row else None) or {}).items() if k in DEFAULT_NOTIFICATIONS}}
    pp = (row.privacy_preferences if row else None) or {}
    privacy = {**DEFAULT_PRIVACY, **{k: v for k, v in pp.items() if k in DEFAULT_PRIVACY}}
    ui = (row.ui_preferences if row else None) or {}
    return {"notifications": notif, "privacy": privacy, "retention_days": int(pp.get("retention_days", 0)),
            "appearance": {"reduce_effects": bool(ui.get("reduce_effects", False)), "theme": (row.theme_preference if row else "dark")}}


def user_out(u) -> dict:
    return {"id": str(u.id), "email": u.email, "name": u.name, "created_at": iso(u.created_at), "settings": settings_out(u)}


def iso(dt: Optional[datetime]) -> Optional[str]:
    return dt.astimezone(timezone.utc).replace(tzinfo=None).isoformat() + "Z" if dt else None


def analysis_summary(a) -> dict:
    return {
        "id": str(a.id), "title": a.title, "source": a.source, "filename": a.filename, "file_type": a.file_type,
        "status": a.status, "stage": a.stage, "error": a.error, "category": a.category,
        "ai_probability": a.ai_probability, "human_probability": a.human_probability,
        "word_count": a.word_count, "processing_ms": a.processing_ms,
        "created_at": iso(a.created_at), "completed_at": iso(a.completed_at),
    }


def analysis_detail(a) -> dict:
    d = analysis_summary(a)
    d.update({
        "text": a.retained_text, "text_stored": bool(a.retained_text), "original_available": False,
        "char_count": a.char_count, "sentence_count": (a.details or {}).get("stats", {}).get("sentence_count", 0),
        "provider": a.provider, "model_name": a.model_name,
        "sentences": a.sentences, "details": {k: v for k, v in (a.details or {}).items() if k != "sentences"},
    })
    return d
