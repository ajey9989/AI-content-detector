import uuid
from datetime import datetime, timezone

from sqlalchemy import (Boolean, CheckConstraint, Column, DateTime, Float, ForeignKey, Index, Integer, String, Text, Uuid, text)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship

from db import Base


def _now():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    name = Column(String(80), nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, server_default=text("now()"))
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now, server_default=text("now()"))

    settings_row = relationship("UserSettings", uselist=False, back_populates="user", cascade="all, delete-orphan", lazy="joined")


class UserSettings(Base):
    __tablename__ = "user_settings"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    theme_preference = Column(String(20), nullable=False, default="dark", server_default="dark")
    notification_preferences = Column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    privacy_preferences = Column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    ui_preferences = Column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now, server_default=text("now()"))

    user = relationship("User", back_populates="settings_row")


class Analysis(Base):
    """One row per analysis (table `detection_history`). Attribute names differ from some column names."""
    __tablename__ = "detection_history"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(200), nullable=False)
    source = Column("input_type", String(10), nullable=False, default="text")
    filename = Column("document_name", String(255))  # file name only; the file itself is never stored
    file_type = Column(String(10))
    status = Column(String(12), nullable=False, default="processing")
    stage = Column(String(24), nullable=False, default="queued")
    error = Column(String(300))

    category = Column("detection_result", String(8))  # ai | human | mixed
    ai_probability = Column(Float)
    human_probability = Column(Float)
    word_count = Column(Integer, nullable=False, default=0)
    char_count = Column("character_count", Integer, nullable=False, default=0)
    processing_ms = Column("processing_time", Integer)  # milliseconds
    model_name = Column(String(200))
    provider = Column(String(20))

    details = Column(JSONB)  # text statistics, chunk scores, per-sentence scores WITHOUT sentence text
    retained_text = Column(Text)  # only populated when the user enables text retention
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, server_default=text("now()"))
    completed_at = Column(DateTime(timezone=True))

    __table_args__ = (
        CheckConstraint("input_type in ('text','document')", name="ck_dh_input_type"),
        CheckConstraint("status in ('processing','completed','failed')", name="ck_dh_status"),
        CheckConstraint("detection_result is null or detection_result in ('ai','human','mixed')", name="ck_dh_result"),
        Index("ix_dh_user_created", "user_id", text("created_at DESC")),
        Index("ix_dh_user_result", "user_id", "detection_result"),
        Index("ix_dh_user_status", "user_id", "status"),
    )

    @property
    def sentences(self):
        """Per-sentence scores; sentence text is re-attached only if the text was retained."""
        out = []
        for s in (self.details or {}).get("sentences", []):
            e = dict(s)
            if self.retained_text:
                e["text"] = self.retained_text[s["start"]:s["end"]]
            out.append(e)
        return out

    @property
    def text(self):
        return self.retained_text


class GeneratedReport(Base):
    __tablename__ = "generated_reports"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    analysis_id = Column(Uuid, ForeignKey("detection_history.id", ondelete="CASCADE"), nullable=False)
    report_metadata = Column(JSONB, nullable=False, default=dict)  # format, size, options; never the PDF itself
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now, server_default=text("now()"))

    __table_args__ = (Index("ix_gr_user_created", "user_id", "created_at"), Index("ix_gr_analysis", "analysis_id"))
