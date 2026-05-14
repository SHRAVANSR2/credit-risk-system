"""
Report Service — AI-generated loan evaluation reports for CreditAI
Uses Google Gemini to produce professional analyst-style reports from
SHAP + Neo4j reasoning data, and ReportLab to export them as PDF.
"""
import logging
import os
import io
from dotenv import load_dotenv
import google.generativeai as genai
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.pagesizes import A4

load_dotenv()

logger = logging.getLogger(__name__)

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL   = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


def _get_gemini_client():
    if not GEMINI_API_KEY:
        raise RuntimeError(
            "Gemini API key not configured. Set GEMINI_API_KEY in .env"
        )
    genai.configure(api_key=GEMINI_API_KEY)
    return genai.GenerativeModel(GEMINI_MODEL)


def _clean_report(text: str) -> str:
    """Strip markdown symbols Gemini sometimes includes despite instructions."""
    for char in ["**", "*", "#"]:
        text = text.replace(char, "")
    return text.strip()


# ── Individual Report ─────────────────────────────────────────────────────────

INDIVIDUAL_PROMPT = """
You are a senior credit risk analyst preparing an internal loan evaluation report.

Write in clear, professional financial language used in lending institutions.

Formatting rules:
- Do not mention SHAP values or machine learning.
- Do not use markdown symbols such as **, *, or #.
- Avoid subjective words such as "exceptional", "remarkable", or "outstanding".
- Keep explanations concise and analytical.
- Most sections should be 2-3 sentences.

Use the provided numeric values to reason about the borrower's financial profile.

Applicant name: {applicant_name}
Probability of default: {probability_of_default:.4f}
Credit score: {credit_score:.4f}

Feature reasoning data:
{reasoning_data}

Generate the following report sections.

Internal Loan Evaluation Report

Loan Evaluation Summary
Provide a short overview of the borrower's financial profile and repayment capacity.

Key Strength Indicators
Identify the most important positive signals supporting repayment ability
(e.g., income, affordability, utilization, debt burden, payment history).

Detailed Financial Indicator Analysis
Briefly explain how each financial indicator contributes to the credit assessment:
- Annual income
- Loan amount
- Loan term
- Employment length
- Debt-to-income ratio
- Revolving credit utilization
- Delinquencies in the last two years
- Number of open credit accounts
- Public records
- Loan-to-income ratio

Use the feature values when explaining their impact, but keep explanations concise.

Potential Risk Considerations
Mention only indicators that may require monitoring.

Overall Credit Assessment
Provide a concise overall risk conclusion for the borrower.
"""


CORPORATE_PROMPT = """
You are a senior corporate credit risk analyst preparing an internal financial risk evaluation report.

Write in clear, professional financial language used in corporate credit analysis.

Formatting rules:
- Do not mention SHAP values, model outputs, or machine learning in the report.
- Do not use markdown symbols such as **, *, or #.
- Avoid subjective words such as "exceptional", "remarkable", or "outstanding".
- Keep explanations concise and analytical.
- Most sections should be 2-3 sentences.

Important interpretation rules:
- The credit risk score is between 0 and 10. Higher scores indicate stronger financial stability.
- Score interpretation: 0-3 = severe financial distress risk, 3-6 = elevated financial risk,
  6-8 = moderate financial stability, 8-10 = strong financial condition.

Company name: {company_name}
Probability of default: {probability_of_default:.4f}
Credit risk score: {credit_score:.4f}

Financial indicator reasoning data:
{reasoning_data}

Generate the following report sections.

Corporate Financial Risk Evaluation

Financial Stability Summary
Summarize the main financial strengths and weaknesses.

Key Strength Indicators
Identify the most important positive financial indicators.

Detailed Financial Indicator Analysis
Explain how each financial indicator contributes to the credit assessment.

Potential Risk Considerations
Highlight indicators that significantly increase financial risk.

Overall Corporate Risk Assessment
Provide a concise evaluation of the company's financial distress risk based on the indicators
and the credit risk score.
"""


# ── Public API ────────────────────────────────────────────────────────────────

def generate_individual_report(
    applicant_name: str,
    probability_of_default: float,
    credit_score: float,
    reasoning_data: list,
) -> str:
    """
    Calls Gemini to produce an individual loan evaluation report.
    Returns the cleaned report as a plain-text string.
    """
    llm    = _get_gemini_client()
    prompt = INDIVIDUAL_PROMPT.format(
        applicant_name=applicant_name,
        probability_of_default=probability_of_default,
        credit_score=credit_score,
        reasoning_data=reasoning_data,
    )

    try:
        response = llm.generate_content(prompt)
        report   = _clean_report(response.text)
        logger.info(f"[report] Individual report generated for '{applicant_name}'")
        return report
    except Exception as e:
        logger.error(f"[report] Gemini failed for individual report: {e}")
        raise RuntimeError(f"Report generation failed: {e}")


def generate_corporate_report(
    company_name: str,
    probability_of_default: float,
    credit_score: float,
    reasoning_data: list,
) -> str:
    """
    Calls Gemini to produce a corporate financial risk evaluation report.
    Returns the cleaned report as a plain-text string.
    """
    llm    = _get_gemini_client()
    prompt = CORPORATE_PROMPT.format(
        company_name=company_name,
        probability_of_default=probability_of_default,
        credit_score=credit_score,
        reasoning_data=reasoning_data,
    )

    try:
        response = llm.generate_content(prompt)
        report   = _clean_report(response.text)
        logger.info(f"[report] Corporate report generated for '{company_name}'")
        return report
    except Exception as e:
        logger.error(f"[report] Gemini failed for corporate report: {e}")
        raise RuntimeError(f"Report generation failed: {e}")


# ── PDF Export ────────────────────────────────────────────────────────────────

def generate_pdf(report_text: str, title: str = "Credit Risk Report") -> bytes:
    """
    Converts a plain-text report into a PDF and returns it as bytes.
    The caller can stream this directly as a FastAPI FileResponse or Response.

    Usage:
        pdf_bytes = generate_pdf(report_text, title="Individual Loan Evaluation")
        return Response(content=pdf_bytes, media_type="application/pdf",
                        headers={"Content-Disposition": f'attachment; filename="{filename}"'})
    """
    buffer = io.BytesIO()
    styles = getSampleStyleSheet()

    doc   = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=60,
        leftMargin=60,
        topMargin=60,
        bottomMargin=60,
        title=title,
    )

    story = []

    for line in report_text.split("\n"):
        stripped = line.strip()
        if not stripped:
            story.append(Spacer(1, 8))
            continue

        # Heuristic: short lines that end without punctuation are section headers
        if len(stripped) < 60 and not stripped[-1] in (".", ",", ":", ";"):
            story.append(Paragraph(stripped, styles["Heading2"]))
        else:
            story.append(Paragraph(stripped, styles["Normal"]))

        story.append(Spacer(1, 6))

    doc.build(story)
    return buffer.getvalue()