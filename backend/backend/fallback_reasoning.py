"""
Fallback Reasoning — Embedded knowledge-graph substitute for CreditAI.

Used when Neo4j is unavailable.  Provides human-readable concept descriptions,
risk factors, and review hints for every feature used by both models.

Usage:
    from fallback_reasoning import build_individual_reasoning, build_corporate_reasoning
    reasoning = build_individual_reasoning(contributions, raw_values)
"""

# ── Individual feature knowledge base ─────────────────────────────────────────

_INDIVIDUAL_KB: dict[str, dict] = {
    "annual_inc": {
        "concept":     "Borrower Income Capacity",
        "risk_factor": "Insufficient income to service debt obligations",
        "explanation": (
            "Annual income is a primary indicator of repayment capacity. "
            "Lower income relative to the loan amount significantly increases "
            "default probability, as borrowers may struggle to maintain "
            "consistent monthly payments during financial stress."
        ),
        "review_hint": "Verify income with payslips or tax returns. Cross-check against declared employer.",
    },
    "loan_amnt": {
        "concept":     "Loan Exposure Size",
        "risk_factor": "High principal relative to borrower financial profile",
        "explanation": (
            "The loan amount sets the absolute repayment burden. Larger loans "
            "demand proportionally larger cash flows and leave less buffer against "
            "income shocks. High loan amounts combined with moderate income "
            "materially elevate credit risk."
        ),
        "review_hint": "Compare loan amount to annual income and existing obligations. Consider staging disbursements.",
    },
    "term": {
        "concept":     "Loan Duration Risk",
        "risk_factor": "Extended exposure window increases uncertainty",
        "explanation": (
            "Longer loan terms increase cumulative default exposure — the longer "
            "a borrower carries debt, the more life events (job loss, illness, "
            "divorce) can disrupt repayment. Shorter terms reduce this risk but "
            "raise monthly payment burdens."
        ),
        "review_hint": "Assess whether the borrower's income is stable enough for the full term duration.",
    },
    "emp_length": {
        "concept":     "Employment Stability",
        "risk_factor": "Short or unstable employment history signals income volatility",
        "explanation": (
            "Employment length is a proxy for income stability. Borrowers with "
            "fewer years at their current employer face higher risk of job loss. "
            "Longer tenures correlate with steady cash flows and lower default rates."
        ),
        "review_hint": "If employment length is short, check for continuous employment across employers.",
    },
    "dti": {
        "concept":     "Debt-to-Income Ratio",
        "risk_factor": "High existing debt burden leaves little repayment headroom",
        "explanation": (
            "DTI measures what fraction of gross income is already committed to "
            "debt service. High DTI signals financial stretch — the borrower has "
            "limited capacity to absorb this new obligation. Ratios above 35–40% "
            "are associated with significantly elevated default risk."
        ),
        "review_hint": "List all existing debts and verify their balances. A high DTI warrants a stress test at +2% rate.",
    },
    "revol_util": {
        "concept":     "Revolving Credit Utilisation",
        "risk_factor": "High utilisation suggests credit dependency or financial stress",
        "explanation": (
            "Revolving utilisation reflects how much of available credit the "
            "borrower is actively using. Utilisation above 70–80% often indicates "
            "reliance on credit for day-to-day expenses, which is a strong signal "
            "of financial difficulty and elevated default risk."
        ),
        "review_hint": "Request recent credit card statements. High utilisation with on-time payments may reflect a one-off event.",
    },
    "delinq_2yrs": {
        "concept":     "Recent Delinquency History",
        "risk_factor": "Past missed payments predict future default behaviour",
        "explanation": (
            "Delinquencies in the past two years are one of the strongest "
            "predictors of future default. Each missed payment event increases "
            "model-estimated default probability substantially. Even a single "
            "recent delinquency warrants careful review."
        ),
        "review_hint": "Obtain a full credit report. Investigate the cause of each delinquency and whether it has been resolved.",
    },
    "open_acc": {
        "concept":     "Active Credit Lines",
        "risk_factor": "Excessive open accounts may indicate credit seeking behaviour",
        "explanation": (
            "The number of open accounts reflects breadth of credit use. "
            "A moderate number suggests normal credit management, while a very "
            "high count may indicate the borrower is relying on multiple credit "
            "sources simultaneously, which can be a precursor to financial distress."
        ),
        "review_hint": "Verify which accounts are actively used vs. dormant. Look for recent account openings.",
    },
    "pub_rec": {
        "concept":     "Public Derogatory Records",
        "risk_factor": "Bankruptcies or judgements indicate severe past financial distress",
        "explanation": (
            "Public records — bankruptcies, civil judgements, or tax liens — "
            "represent the most serious credit events. Their presence strongly "
            "predicts future default. Even a single record warrants manual "
            "underwriting review before approval."
        ),
        "review_hint": "Obtain court records for any public filings. Assess whether the underlying cause has been resolved.",
    },
    "loan_to_income": {
        "concept":     "Loan-to-Income Ratio",
        "risk_factor": "Disproportionate loan amount relative to earning power",
        "explanation": (
            "Loan-to-income (LTI) normalises the loan amount by annual income, "
            "capturing affordability more precisely than either figure alone. "
            "Higher LTI ratios leave borrowers with less residual income and "
            "are strongly associated with default in economic downturns."
        ),
        "review_hint": "Apply a conservative income stress test (e.g. -20% income scenario) to evaluate survivability.",
    },
}

# ── Corporate feature knowledge base ──────────────────────────────────────────

_CORPORATE_KB: dict[str, dict] = {
    "A1": {
        "concept":     "Working Capital Position",
        "risk_factor": "Negative or weak working capital signals liquidity stress",
        "explanation": (
            "Working capital (current assets minus current liabilities) measures "
            "a company's ability to meet its short-term obligations from its "
            "operating cycle. Negative working capital is a leading indicator "
            "of insolvency risk."
        ),
    },
    "A2": {
        "concept":     "Equity Ratio",
        "risk_factor": "Low equity implies high leverage and creditor exposure",
        "explanation": (
            "The equity ratio measures shareholder equity as a proportion of total "
            "assets. A low ratio means the company is heavily debt-financed, "
            "increasing sensitivity to earnings downturns and interest rate rises."
        ),
    },
    "A3": {
        "concept":     "Operating Profitability",
        "risk_factor": "Weak operating margins constrain debt service capacity",
        "explanation": (
            "Operating profit as a percentage of assets reflects core business "
            "efficiency. Thin or negative operating margins reduce the cash "
            "available to service debt, directly elevating default probability."
        ),
    },
    "A4": {
        "concept":     "Current Ratio",
        "risk_factor": "Ratio below 1.0 signals inability to cover current liabilities",
        "explanation": (
            "The current ratio (current assets / current liabilities) is a core "
            "short-term liquidity metric. Values below 1.0 mean the company cannot "
            "cover its near-term liabilities with liquid assets, raising insolvency risk."
        ),
    },
    "A6": {
        "concept":     "Net Profitability",
        "risk_factor": "Net losses erode equity and signal business model weakness",
        "explanation": (
            "Net profit margin captures bottom-line earnings after all expenses "
            "and taxes. Persistent net losses lead to equity erosion, reducing "
            "the buffer available to absorb losses before default occurs."
        ),
    },
    "A7": {
        "concept":     "Financial Leverage",
        "risk_factor": "High leverage amplifies losses and interest burden",
        "explanation": (
            "The leverage ratio measures total liabilities relative to equity. "
            "Highly leveraged companies face amplified downturns — a small "
            "revenue decline can be sufficient to trigger covenant breaches "
            "or inability to service debt."
        ),
    },
    "A9": {
        "concept":     "Cash Flow from Operations",
        "risk_factor": "Negative or insufficient operating cash flow impairs debt service",
        "explanation": (
            "Operating cash flow is the most direct measure of a company's "
            "ability to service debt from its core business. Negative cash flow "
            "forces the company to rely on asset sales or external financing, "
            "which is unsustainable long-term."
        ),
    },
    "A19": {
        "concept":     "Retained Earnings Base",
        "risk_factor": "Accumulated losses signal prolonged financial distress",
        "explanation": (
            "Retained earnings represent cumulative net profits reinvested in "
            "the business. A negative balance (accumulated deficit) signals "
            "years of losses that have eroded the equity cushion, significantly "
            "increasing the risk of default."
        ),
    },
    "A34": {
        "concept":     "Short-term Debt Burden",
        "risk_factor": "High short-term debt creates near-term refinancing risk",
        "explanation": (
            "Short-term debt must be repaid or refinanced within 12 months. "
            "Heavy reliance on short-term funding exposes the company to "
            "refinancing risk, especially during credit market tightenings "
            "when rollover may not be available."
        ),
    },
    "A36": {
        "concept":     "Cash and Liquid Buffer",
        "risk_factor": "Low liquidity buffer leaves no margin against disruption",
        "explanation": (
            "Cash and liquid assets provide the immediate buffer against "
            "unexpected cash flow shortfalls. Companies with thin cash buffers "
            "have no operational cushion and are highly vulnerable to any "
            "disruption in receivables or unexpected outflows."
        ),
    },
    "cash_flow_adequacy": {
        "concept":     "Cash Flow Adequacy",
        "risk_factor": "Inadequate cash generation relative to obligations",
        "explanation": (
            "Cash flow adequacy measures whether operating cash generation is "
            "sufficient to meet debt obligations without external funding. "
            "A ratio below 1.0 signals that the company is structurally "
            "cash-deficient and cannot sustain its obligations independently."
        ),
    },
    "cash_interest_stress": {
        "concept":     "Cash-Interest Coverage Stress",
        "risk_factor": "Interest payments consume an unsustainable share of cash flow",
        "explanation": (
            "This metric captures the gap between operating profit and cash "
            "flow, adjusted for interest burden. A high stress score indicates "
            "that interest payments are consuming most available cash, leaving "
            "little room for principal repayment or reinvestment."
        ),
    },
    "short_term_solvency_pressure": {
        "concept":     "Short-term Solvency Pressure",
        "risk_factor": "Short-term liabilities exceed liquid asset coverage",
        "explanation": (
            "Solvency pressure quantifies the mismatch between short-term "
            "debt obligations and available liquid assets. Rising pressure "
            "indicates the company is increasingly reliant on new borrowing "
            "or asset sales to meet near-term obligations."
        ),
    },
    "operating_volatility_3y": {
        "concept":     "3-Year Operating Volatility",
        "risk_factor": "High earnings volatility increases probability of a bad year coinciding with debt maturity",
        "explanation": (
            "Operating volatility over three years measures the consistency "
            "of a company's earnings. High volatility means the company may "
            "face significantly worse performance in any given year, raising "
            "the probability that a debt maturity date falls during a trough."
        ),
    },
    "debt_expansion_risk": {
        "concept":     "Debt Expansion Risk",
        "risk_factor": "Combined leverage and short-term debt indicate aggressive debt growth",
        "explanation": (
            "This composite metric captures the interaction between financial "
            "leverage and short-term debt accumulation. Companies that rapidly "
            "expand their debt relative to earnings and equity take on "
            "disproportionate risk, particularly when interest rates rise."
        ),
    },
}


# ── Public API ─────────────────────────────────────────────────────────────────

def build_individual_reasoning(contributions: dict, raw_values: dict) -> list[dict]:
    """
    Generate reasoning entries for individual loan features from embedded KB.
    Returns a list in the same schema as enrich_features_individual().
    """
    result = []
    for feature, shap_val in contributions.items():
        kb = _INDIVIDUAL_KB.get(feature)
        if kb is None:
            # Unknown feature — produce a minimal generic entry
            kb = {
                "concept":     feature.replace("_", " ").title(),
                "risk_factor": "Feature contribution identified by model",
                "explanation": (
                    f"This feature contributed {'positively (risk-increasing)' if shap_val > 0 else 'negatively (risk-reducing)'} "
                    f"to the model's prediction with a SHAP value of {shap_val:+.4f}."
                ),
                "review_hint": None,
            }
        result.append({
            "feature":     feature,
            "value":       float(raw_values.get(feature, 0)),
            "shap":        float(shap_val),
            "direction":   "risk" if shap_val > 0 else "protective",
            "concept":     kb["concept"],
            "risk_factor": kb["risk_factor"],
            "explanation": kb["explanation"],
            "review_hint": kb.get("review_hint"),
        })
    return result


def build_corporate_reasoning(contributions: dict, raw_values: dict) -> list[dict]:
    """
    Generate reasoning entries for corporate loan features from embedded KB.
    Returns a list in the same schema as enrich_features_corporate().
    """
    result = []
    for feature, shap_val in contributions.items():
        kb = _CORPORATE_KB.get(feature)
        if kb is None:
            kb = {
                "concept":     feature.replace("_", " ").title(),
                "risk_factor": "Feature contribution identified by model",
                "explanation": (
                    f"This feature contributed {'positively (risk-increasing)' if shap_val > 0 else 'negatively (risk-reducing)'} "
                    f"to the model's prediction with a SHAP value of {shap_val:+.4f}."
                ),
            }
        result.append({
            "feature":     feature,
            "value":       float(raw_values.get(feature, 0)),
            "shap":        float(shap_val),
            "direction":   "risk" if shap_val > 0 else "protective",
            "concept":     kb["concept"],
            "risk_factor": kb["risk_factor"],
            "explanation": kb["explanation"],
            "review_hint": kb.get("review_hint"),
        })
    return result