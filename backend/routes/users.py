from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from db import get_db
from model import Analysis, User, UserSettings
from schemas import DeleteAccountIn, PasswordIn, ProfileIn, SettingsIn, settings_out, user_out
from services import auth as A

router = APIRouter()


@router.get("/me")
def me(user: User = Depends(A.get_current_user)):
    return user_out(user)


@router.patch("/me")
def update_profile(data: ProfileIn, user: User = Depends(A.get_current_user), db: Session = Depends(get_db)):
    if data.name is not None:
        user.name = data.name.strip()
    db.commit()
    return user_out(user)


@router.post("/me/password")
def change_password(data: PasswordIn, user: User = Depends(A.get_current_user), db: Session = Depends(get_db)):
    if not A.verify_password(data.current_password, user.password_hash):
        raise HTTPException(400, "Current password is incorrect.")
    user.password_hash = A.hash_password(data.new_password)
    db.commit()
    return {"message": "Password changed."}


@router.put("/me/settings")
def update_settings(data: SettingsIn, user: User = Depends(A.get_current_user), db: Session = Depends(get_db)):
    row = user.settings_row
    if row is None:
        row = user.settings_row = UserSettings()
    patch = data.model_dump(exclude_none=True)
    # JSONB columns are replaced wholesale so SQLAlchemy detects the change
    if "notifications" in patch:
        row.notification_preferences = {**(row.notification_preferences or {}), **patch["notifications"]}
    privacy = dict(row.privacy_preferences or {})
    if "privacy" in patch:
        privacy.update(patch["privacy"])
    if "retention_days" in patch:
        privacy["retention_days"] = patch["retention_days"]
    row.privacy_preferences = privacy
    if "appearance" in patch:
        row.ui_preferences = {**(row.ui_preferences or {}), **patch["appearance"]}
    db.commit()
    if "retention_days" in patch:
        from services.retention import purge_expired
        purge_expired(db, user)
    return user_out(user)


@router.delete("/me/data")
def delete_all_data(user: User = Depends(A.get_current_user), db: Session = Depends(get_db)):
    n = db.query(Analysis).filter(Analysis.user_id == user.id).delete()
    db.commit()
    return {"deleted": n}


@router.delete("/me")
def delete_account(data: DeleteAccountIn, user: User = Depends(A.get_current_user), db: Session = Depends(get_db)):
    if not A.verify_password(data.password, user.password_hash):
        raise HTTPException(400, "Password is incorrect.")
    db.delete(user)  # FK cascades remove settings, history and report records
    db.commit()
    return {"message": "Account deleted."}
