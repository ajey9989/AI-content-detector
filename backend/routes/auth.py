
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

import config
from db import get_db
from model import User, UserSettings
from schemas import ForgotIn, LoginIn, RegisterIn, ResetIn, user_out
from services import auth as A
from services.mailer import send_mail

router = APIRouter()


@router.post("/register", status_code=201)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.query(User).filter(func.lower(User.email) == email).first():
        raise HTTPException(409, "An account with this email already exists.")
    u = User(email=email, name=data.name.strip(), password_hash=A.hash_password(data.password))
    u.settings_row = UserSettings()
    db.add(u)
    db.commit()
    return {"token": A.create_token(u.id), "user": user_out(u)}


@router.post("/login")
def login(data: LoginIn, db: Session = Depends(get_db)):
    u = db.query(User).filter(func.lower(User.email) == data.email.lower()).first()
    if not u or not A.verify_password(data.password, u.password_hash):
        raise HTTPException(401, "Incorrect email or password.")
    return {"token": A.create_token(u.id), "user": user_out(u)}


@router.post("/forgot-password")
def forgot_password(data: ForgotIn, db: Session = Depends(get_db)):
    """Always answers identically so account existence is not revealed.

    Sends email when SMTP_HOST is configured; otherwise the reset link is written to the server log.
    """
    u = db.query(User).filter(func.lower(User.email) == data.email.lower()).first()
    if u:
        token = A.create_reset_token(u)
        link = f"{config.FRONTEND_URL}/reset-password?token={token}"
        try:
            sent = send_mail(u.email, "Reset your Veritas password",
                             f"Use this link to reset your password (valid {config.RESET_TOKEN_MINUTES} minutes):\n{link}")
        except Exception as e:
            sent = False
            print(f"[password-reset] SMTP failed: {e}", flush=True)
        if not sent:
            print(f"[password-reset] link for {u.email}: {link}", flush=True)
    return {"message": "If an account exists for that email, a reset link has been issued."}


@router.post("/reset-password")
def reset_password(data: ResetIn, db: Session = Depends(get_db)):
    u = A.user_from_reset_token(data.token, db)
    if not u:
        raise HTTPException(400, "This reset link is invalid, already used, or has expired.")
    u.password_hash = A.hash_password(data.password)
    db.commit()
    return {"message": "Password updated. You can now sign in."}
