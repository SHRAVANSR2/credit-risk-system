import logging
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from datetime import datetime

logger = logging.getLogger(__name__)

from database import get_db, IndividualApplication, CorporateApplication
from auth import get_current_user, get_bank_employee, get_officer_or_admin, get_loan_officer
from models import (
    IndividualLoanRequest, CorporateLoanRequest,
    PredictionResponse, DecisionOverrideRequest, DecisionOverrideResponse,
    IndividualApplicationDetail, CorporateApplicationDetail,
)
from feature_engineering import engineer_individual_features, engineer_corporate_features
from decision_engine import individual_pd_to_score, corporate_pd_to_score, make_decision
from ml_loader import predict_individual, predict_corporate
from fabric_service import store_on_blockchain

router = APIRouter(tags=["Predictions"])


# ── Pagination dependency ─────────────────────────────────────────────────────

def pagination(
    skip:  int = Query(default=0,  ge=0,         description="Number of records to skip"),
    limit: int = Query(default=20, ge=1, le=100, description="Max records to return"),
):
    return {"skip": skip, "limit": limit}


# ── Individual Prediction — Bank Employee only ────────────────────────────────

@router.post("/predict-individual", response_model=PredictionResponse)
def predict_individual_loan(
    req: IndividualLoanRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_bank_employee),
):
    features = engineer_individual_features(req)

    try:
        pd_val = predict_individual(features)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Model prediction failed: {str(e)}")

    score    = individual_pd_to_score(pd_val)
    decision = make_decision(score)

    logger.info(f"[individual] pd={pd_val:.6f}  score={score:.4f}  decision={decision}  submitted_by={current_user.username}")

    if decision == "AUTO_APPROVE" and score <= 8:
        raise HTTPException(status_code=500, detail="Internal scoring error: score/decision mismatch")
    if decision == "AUTO_REJECT" and score >= 3:
        raise HTTPException(status_code=500, detail="Internal scoring error: score/decision mismatch")

    record = IndividualApplication(
        applicant_name=req.applicant_name,
        age=req.age,
        annual_income=req.annual_income,
        loan_amount=req.loan_amount,
        term=req.term,
        emp_length=req.emp_length,
        dti=req.dti,
        revol_util=req.revol_util,
        delinq_2yrs=req.delinq_2yrs,
        open_acc=req.open_acc,
        pub_rec=req.pub_rec,
        probability_of_default=pd_val,
        credit_score=score,
        initial_decision=decision,
        final_decision=None,
        manual_override=False,
        created_by=current_user.username,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    if decision in ("AUTO_APPROVE", "AUTO_REJECT"):
        bc = store_on_blockchain(record.id, req.applicant_name, score, decision, loan_type="individual")
        record.blockchain_hash = bc["hash"]
        record.blockchain_tx   = bc["tx"]
        db.commit()

    return PredictionResponse(
        id=record.id,
        name=req.applicant_name,
        probability_of_default=round(pd_val, 6),
        credit_score=round(score, 4),
        decision=decision,
    )


# ── Corporate Prediction — Bank Employee only ─────────────────────────────────

@router.post("/predict-corporate", response_model=PredictionResponse)
def predict_corporate_loan(
    req: CorporateLoanRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_bank_employee),
):
    features = engineer_corporate_features(req)

    try:
        pd_val = predict_corporate(features)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Model prediction failed: {str(e)}")

    score    = corporate_pd_to_score(pd_val)
    decision = make_decision(score)

    logger.info(f"[corporate] pd={pd_val:.6f}  score={score:.4f}  decision={decision}  submitted_by={current_user.username}")

    if decision == "AUTO_APPROVE" and score <= 8:
        raise HTTPException(status_code=500, detail="Internal scoring error: score/decision mismatch")
    if decision == "AUTO_REJECT" and score >= 3:
        raise HTTPException(status_code=500, detail="Internal scoring error: score/decision mismatch")

    record = CorporateApplication(
        company_name=req.company_name,
        a1=req.a1, a2=req.a2, a3=req.a3, a4=req.a4,
        a6=req.a6, a7=req.a7, a9=req.a9, a19=req.a19,
        a34=req.a34, a36=req.a36,
        operating_volatility_3y=req.operating_volatility_3y,
        probability_of_default=pd_val,
        credit_score=score,
        initial_decision=decision,
        final_decision=None,
        manual_override=False,
        created_by=current_user.username,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    if decision in ("AUTO_APPROVE", "AUTO_REJECT"):
        bc = store_on_blockchain(record.id, req.company_name, score, decision, loan_type="corporate")
        record.blockchain_hash = bc["hash"]
        record.blockchain_tx   = bc["tx"]
        db.commit()

    return PredictionResponse(
        id=record.id,
        name=req.company_name,
        probability_of_default=round(pd_val, 6),
        credit_score=round(score, 4),
        decision=decision,
    )


# ── Manual Decision — Loan Officer only ──────────────────────────────────────

@router.post("/decide", response_model=DecisionOverrideResponse)
def manual_decision(
    req: DecisionOverrideRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_loan_officer),
):
    if req.decision not in ("APPROVED", "REJECTED"):
        raise HTTPException(status_code=400, detail="Decision must be APPROVED or REJECTED")

    if req.application_type == "individual":
        record = db.query(IndividualApplication).filter(IndividualApplication.id == req.application_id).first()
        name   = record.applicant_name if record else None
        score  = record.credit_score   if record else 0
    elif req.application_type == "corporate":
        record = db.query(CorporateApplication).filter(CorporateApplication.id == req.application_id).first()
        name   = record.company_name if record else None
        score  = record.credit_score if record else 0
    else:
        raise HTTPException(status_code=400, detail="application_type must be 'individual' or 'corporate'")

    if not record:
        raise HTTPException(status_code=404, detail="Application not found")

    record.final_decision  = req.decision
    record.manual_override = True
    record.override_reason = req.reason
    record.overridden_by   = current_user.username
    record.overridden_at   = datetime.utcnow()

    bc = store_on_blockchain(record.id, name, score, req.decision)
    record.blockchain_hash = bc["hash"]
    record.blockchain_tx   = bc["tx"]

    db.commit()
    logger.info(f"[decide] app_id={req.application_id} decision={req.decision} by={current_user.username} reason='{req.reason}'")

    return DecisionOverrideResponse(
        success=True,
        message=f"Application {req.application_id} marked as {req.decision}",
        blockchain_hash=bc["hash"],
        blockchain_tx=bc["tx"],
    )


# ── Override AUTO Decision — Loan Officer only ────────────────────────────────

@router.post("/override/{application_type}/{application_id}", response_model=DecisionOverrideResponse)
def override_auto_decision(
    application_type: str,
    application_id:   int,
    req: DecisionOverrideRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_loan_officer),
):
    if req.decision not in ("APPROVED", "REJECTED"):
        raise HTTPException(status_code=400, detail="Decision must be APPROVED or REJECTED")

    if application_type == "individual":
        record = db.query(IndividualApplication).filter(IndividualApplication.id == application_id).first()
        name   = record.applicant_name if record else None
        score  = record.credit_score   if record else 0
    elif application_type == "corporate":
        record = db.query(CorporateApplication).filter(CorporateApplication.id == application_id).first()
        name   = record.company_name if record else None
        score  = record.credit_score if record else 0
    else:
        raise HTTPException(status_code=400, detail="application_type must be 'individual' or 'corporate'")

    if not record:
        raise HTTPException(status_code=404, detail="Application not found")

    if record.initial_decision == "MANUAL_REVIEW" and record.final_decision in ("APPROVED", "REJECTED"):
        raise HTTPException(status_code=400, detail="Use /decide for manual review applications")

    prev_decision = record.final_decision or record.initial_decision

    ai_implied = "APPROVED" if record.initial_decision == "AUTO_APPROVE" else "REJECTED"
    record.final_decision  = req.decision
    record.manual_override = (req.decision != ai_implied)
    record.override_reason = req.reason
    record.overridden_by   = current_user.username
    record.overridden_at   = datetime.utcnow()

    bc = store_on_blockchain(record.id, name, score, req.decision)
    record.blockchain_hash = bc["hash"]
    record.blockchain_tx   = bc["tx"]

    db.commit()
    logger.info(
        f"[override] app_id={application_id} type={application_type} "
        f"prev={prev_decision} new={req.decision} by={current_user.username} reason='{req.reason}'"
    )

    return DecisionOverrideResponse(
        success=True,
        message=f"Application {application_id} overridden from {prev_decision} to {req.decision}",
        blockchain_hash=bc["hash"],
        blockchain_tx=bc["tx"],
    )


# ── Confirm AUTO Decision — Loan Officer only ─────────────────────────────────

@router.post("/confirm/{application_type}/{application_id}", response_model=DecisionOverrideResponse)
def confirm_auto_decision(
    application_type: str,
    application_id:   int,
    db: Session = Depends(get_db),
    current_user=Depends(get_loan_officer),
):
    if application_type == "individual":
        record = db.query(IndividualApplication).filter(IndividualApplication.id == application_id).first()
    elif application_type == "corporate":
        record = db.query(CorporateApplication).filter(CorporateApplication.id == application_id).first()
    else:
        raise HTTPException(status_code=400, detail="application_type must be 'individual' or 'corporate'")

    if not record:
        raise HTTPException(status_code=404, detail="Application not found")

    if record.initial_decision not in ("AUTO_APPROVE", "AUTO_REJECT"):
        raise HTTPException(status_code=400, detail="Can only confirm AUTO_APPROVE or AUTO_REJECT decisions")

    if record.confirmed_by:
        raise HTTPException(status_code=400, detail="Application has already been confirmed")

    if record.manual_override:
        raise HTTPException(status_code=400, detail="Application has already been overridden")

    record.confirmed_by = current_user.username
    record.confirmed_at = datetime.utcnow()
    if record.initial_decision == "AUTO_APPROVE":
        record.final_decision = "APPROVED"
    else:
        record.final_decision = "REJECTED"

    db.commit()
    logger.info(
        f"[confirm] app_id={application_id} type={application_type} "
        f"decision={record.final_decision} confirmed_by={current_user.username}"
    )

    return DecisionOverrideResponse(
        success=True,
        message=f"Application {application_id} confirmed as {record.final_decision}",
        blockchain_hash=record.blockchain_hash,
        blockchain_tx=record.blockchain_tx,
    )


# ── History — role-filtered with pagination ───────────────────────────────────

@router.get("/history/individual")
def individual_history(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    page: dict = Depends(pagination),
):
    query = db.query(IndividualApplication).order_by(IndividualApplication.created_at.desc())

    if current_user.role == "bank_employee":
        query = query.filter(IndividualApplication.created_by == current_user.username)

    total = query.count()
    rows  = query.offset(page["skip"]).limit(page["limit"]).all()

    return {
        "total": total,
        "skip":  page["skip"],
        "limit": page["limit"],
        "data":  rows,
    }


@router.get("/history/corporate")
def corporate_history(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    page: dict = Depends(pagination),
):
    query = db.query(CorporateApplication).order_by(CorporateApplication.created_at.desc())

    if current_user.role == "bank_employee":
        query = query.filter(CorporateApplication.created_by == current_user.username)

    total = query.count()
    rows  = query.offset(page["skip"]).limit(page["limit"]).all()

    return {
        "total": total,
        "skip":  page["skip"],
        "limit": page["limit"],
        "data":  rows,
    }


# ── Single Application Detail — Loan Officer & Admin only ────────────────────

@router.get("/application/individual/{application_id}", response_model=IndividualApplicationDetail)
def get_individual_application(
    application_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_officer_or_admin),
):
    record = db.query(IndividualApplication).filter(IndividualApplication.id == application_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Application not found")
    return record


@router.get("/application/corporate/{application_id}", response_model=CorporateApplicationDetail)
def get_corporate_application(
    application_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_officer_or_admin),
):
    record = db.query(CorporateApplication).filter(CorporateApplication.id == application_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Application not found")
    return record