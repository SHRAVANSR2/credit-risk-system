import logging
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from database import get_db, User
from auth import get_admin
from models import UserOut, RoleUpdateRequest

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/admin", tags=["Admin"])


# ── List all users ────────────────────────────────────────────────────────────

@router.get("/users", response_model=List[UserOut])
def list_users(
    db: Session = Depends(get_db),
    current_user=Depends(get_admin),     # ROLE GUARD — admin only
):
    return db.query(User).order_by(User.created_at.desc()).all()


# ── Update a user's role ──────────────────────────────────────────────────────

@router.patch("/users/{user_id}/role", response_model=UserOut)
def update_user_role(
    user_id: int,
    req: RoleUpdateRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_admin),     # ROLE GUARD — admin only
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot change your own role")

    old_role   = user.role
    user.role  = req.role
    db.commit()
    db.refresh(user)

    logger.info(f"[admin] role change: user={user.username} {old_role} → {req.role} by={current_user.username}")
    return user


# ── Deactivate a user ─────────────────────────────────────────────────────────

@router.patch("/users/{user_id}/deactivate", response_model=UserOut)
def deactivate_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_admin),     # ROLE GUARD — admin only
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own account")

    user.is_active = False
    db.commit()
    db.refresh(user)

    logger.info(f"[admin] deactivated user={user.username} by={current_user.username}")
    return user


# ── Reactivate a user ─────────────────────────────────────────────────────────

@router.patch("/users/{user_id}/activate", response_model=UserOut)
def activate_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_admin),     # ROLE GUARD — admin only
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.is_active = True
    db.commit()
    db.refresh(user)

    logger.info(f"[admin] reactivated user={user.username} by={current_user.username}")
    return user