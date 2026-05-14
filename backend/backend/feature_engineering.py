import numpy as np
from typing import List


def engineer_individual_features(data) -> List[float]:
    """
    Build the 10-feature vector for the individual LightGBM model.
    Feature order must match what the model was trained on.
    """
    loan_to_income = data.loan_amount / (data.annual_income + 1)

    return [
        float(data.annual_income),
        float(data.loan_amount),
        float(data.term),
        float(data.emp_length),
        float(data.dti),
        float(data.revol_util),
        float(data.delinq_2yrs),
        float(data.open_acc),
        float(data.pub_rec),
        float(loan_to_income),
    ]


def engineer_corporate_features(data) -> List[float]:
    """
    Build the 15-feature vector for the corporate LightGBM model.
    Feature order must match what the model was trained on.
    """
    cash_flow_adequacy           = data.a9
    cash_interest_stress         = data.a3 - data.a9
    short_term_solvency_pressure = data.a34 - data.a36
    operating_volatility_3y      = data.operating_volatility_3y
    debt_expansion_risk          = data.a7 * data.a34

    return [
        float(data.a1),
        float(data.a4),
        float(data.a36),
        float(data.a9),
        float(data.a7),
        float(data.a2),
        float(data.a34),
        float(data.a3),
        float(data.a6),
        float(data.a19),
        float(cash_flow_adequacy),
        float(cash_interest_stress),
        float(short_term_solvency_pressure),
        float(operating_volatility_3y),
        float(debt_expansion_risk),
    ]


