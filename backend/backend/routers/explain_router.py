"""
Explain Router — XAI endpoints for CreditAI.

Endpoints:
  GET /explain/individual/{id}        → JSON  (SHAP + waterfall data + Neo4j reasoning + Gemini report)
  GET /explain/individual/{id}/pdf    → PDF download
  GET /explain/corporate/{id}         → JSON
  GET /explain/corporate/{id}/pdf     → PDF download

All endpoints require loan_officer or admin role.

New in this version:
  - Response now includes `expected_value` and `predicted_value` for waterfall charts.
  - Response now surfaces the `reasoning` array so the front-end can render
    the Neo4j knowledge-graph context per feature.
"""

import logging
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

from database import get_db, IndividualApplication, CorporateApplication
from auth import get_officer_or_admin
from xai_service import explain_individual, explain_corporate
from report_service import (
    generate_individual_report,
    generate_corporate_report,
    generate_pdf,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/explain", tags=["Explainability"])


# ── Helpers ───────────────────────────────────────────────────────────────────

def _get_individual_or_404(db: Session, application_id: int):
    record = db.query(IndividualApplication).filter(
        IndividualApplication.id == application_id
    ).first()
    if not record:
        raise HTTPException(status_code=404, detail="Individual application not found")
    return record


def _get_corporate_or_404(db: Session, application_id: int):
    record = db.query(CorporateApplication).filter(
        CorporateApplication.id == application_id
    ).first()
    if not record:
        raise HTTPException(status_code=404, detail="Corporate application not found")
    return record


def _run_xai(explain_fn, record, app_id: int):
    """Run the XAI pipeline; wrap exceptions in a 500."""
    try:
        return explain_fn(record)
    except Exception as exc:
        logger.error(f"[explain] XAI failed for app {app_id}: {exc}")
        raise HTTPException(status_code=500, detail=f"Explanation generation failed: {exc}")


def _run_report(report_fn, app_id: int, **kwargs):
    """Run the Gemini report generator; wrap exceptions in a 500."""
    try:
        return report_fn(**kwargs)
    except Exception as exc:
        logger.error(f"[explain] Report generation failed for app {app_id}: {exc}")
        raise HTTPException(status_code=500, detail=f"Report generation failed: {exc}")


# ── Individual — JSON ─────────────────────────────────────────────────────────

@router.get("/individual/{application_id}")
def explain_individual_application(
    application_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_officer_or_admin),
):
    """
    Full XAI response for an individual loan application.

    Response includes:
      - shap_contributions: per-feature SHAP values (sorted by |value|)
      - expected_value:     model base rate — use as waterfall starting point
      - predicted_value:    base + Σ contributions (≈ model raw output)
      - reasoning:          Neo4j concept/explanation per feature (may be empty)
      - report:             Gemini-generated analyst narrative
    """
    record   = _get_individual_or_404(db, application_id)
    xai_data = _run_xai(explain_individual, record, application_id)

    report_text = _run_report(
        generate_individual_report,
        application_id,
        applicant_name=record.applicant_name,
        probability_of_default=xai_data["probability_of_default"],
        credit_score=xai_data["credit_score"],
        reasoning_data=xai_data["reasoning"],
    )

    logger.info(
        f"[explain] individual app_id={application_id} user={current_user.username}"
    )

    return {
        "application_id":         application_id,
        "application_type":       "individual",
        "applicant_name":         record.applicant_name,
        "probability_of_default": xai_data["probability_of_default"],
        "credit_score":           xai_data["credit_score"],
        "shap_contributions":     xai_data["shap_contributions"],
        "expected_value":         xai_data["expected_value"],    # ← new
        "predicted_value":        xai_data["predicted_value"],   # ← new
        "reasoning":              xai_data["reasoning"],         # ← now always present
        "report":                 report_text,
    }


# ── Individual — PDF ──────────────────────────────────────────────────────────

@router.get("/individual/{application_id}/pdf")
def explain_individual_pdf(
    application_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_officer_or_admin),
):
    record      = _get_individual_or_404(db, application_id)
    xai_data    = _run_xai(explain_individual, record, application_id)
    report_text = _run_report(
        generate_individual_report,
        application_id,
        applicant_name=record.applicant_name,
        probability_of_default=xai_data["probability_of_default"],
        credit_score=xai_data["credit_score"],
        reasoning_data=xai_data["reasoning"],
    )

    try:
        pdf_bytes = generate_pdf(
            report_text=report_text,
            title=f"Loan Evaluation — {record.applicant_name}",
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"PDF generation failed: {exc}")

    filename = (
        f"loan_evaluation_{application_id}_"
        f"{record.applicant_name.replace(' ', '_')}.pdf"
    )
    logger.info(
        f"[explain/pdf] individual app_id={application_id} user={current_user.username}"
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ── Corporate — JSON ──────────────────────────────────────────────────────────

@router.get("/corporate/{application_id}")
def explain_corporate_application(
    application_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_officer_or_admin),
):
    """
    Full XAI response for a corporate loan application.
    Same structure as individual — see that docstring for field details.
    """
    record   = _get_corporate_or_404(db, application_id)
    xai_data = _run_xai(explain_corporate, record, application_id)

    report_text = _run_report(
        generate_corporate_report,
        application_id,
        company_name=record.company_name,
        probability_of_default=xai_data["probability_of_default"],
        credit_score=xai_data["credit_score"],
        reasoning_data=xai_data["reasoning"],
    )

    logger.info(
        f"[explain] corporate app_id={application_id} user={current_user.username}"
    )

    return {
        "application_id":         application_id,
        "application_type":       "corporate",
        "company_name":           record.company_name,
        "probability_of_default": xai_data["probability_of_default"],
        "credit_score":           xai_data["credit_score"],
        "shap_contributions":     xai_data["shap_contributions"],
        "expected_value":         xai_data["expected_value"],
        "predicted_value":        xai_data["predicted_value"],
        "reasoning":              xai_data["reasoning"],
        "report":                 report_text,
    }


# ── Corporate — PDF ───────────────────────────────────────────────────────────

@router.get("/corporate/{application_id}/pdf")
def explain_corporate_pdf(
    application_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_officer_or_admin),
):
    record      = _get_corporate_or_404(db, application_id)
    xai_data    = _run_xai(explain_corporate, record, application_id)
    report_text = _run_report(
        generate_corporate_report,
        application_id,
        company_name=record.company_name,
        probability_of_default=xai_data["probability_of_default"],
        credit_score=xai_data["credit_score"],
        reasoning_data=xai_data["reasoning"],
    )

    try:
        pdf_bytes = generate_pdf(
            report_text=report_text,
            title=f"Corporate Risk Evaluation — {record.company_name}",
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"PDF generation failed: {exc}")

    filename = (
        f"corporate_evaluation_{application_id}_"
        f"{record.company_name.replace(' ', '_')}.pdf"
    )
    logger.info(
        f"[explain/pdf] corporate app_id={application_id} user={current_user.username}"
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )