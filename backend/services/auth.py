import hashlib
import hmac
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

import config
from db import get_db
from model import User

_bearer = HTTPBearer(auto_error=False)


def _secret() -> str:
    if config.SECRET_KEY:
        return config.SECRET_KEY
    # No SECRET_KEY configured: generate one once and persist it next to the DB (dev convenience).
    path = config.BASE_DIR / ".secret_key"
    if not path.exists():
        path.write_text(secrets.token_hex(32))
    return path.read_text().strip()


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt_hex, digest_hex = stored.split("$")
        digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt_hex), n=2**14, r=8, p=1, dklen=32)
        return hmac.compare_digest(digest.hex(), digest_hex)
    except Exception:
        return False


def create_token(user_id) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=config.ACCESS_TOKEN_MINUTES)
    return jwt.encode({"sub": str(user_id), "exp": exp}, _secret(), algorithm="HS256")


def _pw_fingerprint(user: User) -> str:
    return hashlib.sha256(user.password_hash.encode()).hexdigest()[:16]


def create_reset_token(user: User) -> str:
    """Stateless signed token (no table needed). It embeds a fingerprint of the current password hash,
    so it stops working as soon as the password changes, i.e. it is single-use."""
    exp = datetime.now(timezone.utc) + timedelta(minutes=config.RESET_TOKEN_MINUTES)
    return jwt.encode({"sub": str(user.id), "purpose": "reset", "pf": _pw_fingerprint(user), "exp": exp}, _secret(), algorithm="HS256")


def user_from_reset_token(token: str, db: Session):
    try:
        payload = jwt.decode(token, _secret(), algorithms=["HS256"])
        if payload.get("purpose") != "reset":
            return None
        user = db.get(User, uuid.UUID(payload["sub"]))
    except (jwt.PyJWTError, ValueError, KeyError):
        return None
    return user if user and payload.get("pf") == _pw_fingerprint(user) else None


def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(_bearer), db: Session = Depends(get_db)
) -> User:
    err = HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated", headers={"WWW-Authenticate": "Bearer"})
    if not creds:
        raise err
    try:
        payload = jwt.decode(creds.credentials, _secret(), algorithms=["HS256"])
    except jwt.PyJWTError:
        raise err
    try:
        user = db.get(User, uuid.UUID(payload.get("sub", "")))
    except ValueError:
        user = None
    if not user or payload.get("purpose"):
        raise err
    return user
