from pydantic import BaseModel, field_validator
from typing import Optional, List
from datetime import datetime


# ── Auth ──────────────────────────────────────────────────────────────────────

class SignupRequest(BaseModel):
    username: str
    email: str
    password: str
    role: str = "bank_employee"  # "bank_employee" | "loan_officer" | "admin"

    @field_validator("password")
    @classmethod
    def pwd_len(cls, v):
        if len(v) < 6:
            raise ValueError("Password must be at least 6 characters")
        return v

    @field_validator("role")
    @classmethod
    def valid_role(cls, v):
        allowed = {"bank_employee", "loan_officer", "admin"}
        if v not in allowed:
            raise ValueError(f"Role must be one of: {', '.join(allowed)}")
        return v

class LoginRequest(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    username: str
    role: str  # NEW — returned on login so frontend can redirect correctly


# ── Individual ────────────────────────────────────────────────────────────────

class IndividualLoanRequest(BaseModel):
    applicant_name: str
    age: int
    annual_income: float
    loan_amount: float
    term: int
    emp_length: float
    dti: float
    revol_util: float
    delinq_2yrs: int
    open_acc: int
    pub_rec: int

    @field_validator("age")
    @classmethod
    def validate_age(cls, v):
        if v < 18 or v > 100:
            raise ValueError("Age must be between 18 and 100")
        return v

    @field_validator("annual_income")
    @classmethod
    def validate_income(cls, v):
        if v <= 0:
            raise ValueError("Annual income must be greater than 0")
        return v

    @field_validator("loan_amount")
    @classmethod
    def validate_loan(cls, v):
        if v <= 0:
            raise ValueError("Loan amount must be greater than 0")
        return v

    @field_validator("term")
    @classmethod
    def validate_term(cls, v):
        if v <= 0:
            raise ValueError("Loan term must be greater than 0")
        return v

    @field_validator("emp_length")
    @classmethod
    def validate_emp_length(cls, v):
        if v < 0:
            raise ValueError("Employment length cannot be negative")
        return v

    @field_validator("dti")
    @classmethod
    def validate_dti(cls, v):
        if v < 0:
            raise ValueError("Debt-to-Income ratio cannot be negative")
        if v > 100:
            raise ValueError("Debt-to-Income ratio cannot exceed 100%")
        return v

    @field_validator("revol_util")
    @classmethod
    def validate_revol_util(cls, v):
        if v < 0:
            raise ValueError("Revolving utilization cannot be negative")
        if v > 100:
            raise ValueError("Revolving utilization cannot exceed 100%")
        return v

    @field_validator("delinq_2yrs")
    @classmethod
    def validate_delinq(cls, v):
        if v < 0:
            raise ValueError("Delinquencies count cannot be negative")
        return v

    @field_validator("open_acc")
    @classmethod
    def validate_open_acc(cls, v):
        if v < 0:
            raise ValueError("Open accounts count cannot be negative")
        return v

    @field_validator("pub_rec")
    @classmethod
    def validate_pub_rec(cls, v):
        if v < 0:
            raise ValueError("Public records count cannot be negative")
        return v


# ── Corporate ─────────────────────────────────────────────────────────────────

class CorporateLoanRequest(BaseModel):
    company_name: str
    a1:  float
    a2:  float
    a3:  float
    a4:  float
    a6:  float
    a7:  float
    a9:  float
    a19: float
    a34: float
    a36: float
    operating_volatility_3y: float


# ── Prediction Response ───────────────────────────────────────────────────────

class PredictionResponse(BaseModel):
    id: int
    name: str
    probability_of_default: float
    credit_score: float
    decision: str


# ── Decision Override ─────────────────────────────────────────────────────────

class DecisionOverrideRequest(BaseModel):
    application_id:   int
    application_type: str   # "individual" | "corporate"
    decision:         str   # "APPROVED" | "REJECTED"
    reason:           str   # mandatory written reason

    @field_validator("reason")
    @classmethod
    def reason_not_empty(cls, v):
        if not v or not v.strip():
            raise ValueError("A reason must be provided when overriding a decision")
        if len(v.strip()) < 10:
            raise ValueError("Reason must be at least 10 characters")
        return v.strip()

class DecisionOverrideResponse(BaseModel):
    success: bool
    message: str
    blockchain_hash: Optional[str] = None
    blockchain_tx:   Optional[str] = None


# ── Application Detail (full — for Loan Officer & Admin) ─────────────────────

class IndividualApplicationDetail(BaseModel):
    id:               int
    applicant_name:   str
    age:              Optional[int]
    annual_income:    Optional[float]
    loan_amount:      Optional[float]
    term:             Optional[int]
    emp_length:       Optional[float]
    dti:              Optional[float]
    revol_util:       Optional[float]
    delinq_2yrs:      Optional[int]
    open_acc:         Optional[int]
    pub_rec:          Optional[int]
    probability_of_default: Optional[float]
    credit_score:     Optional[float]
    initial_decision: Optional[str]
    final_decision:   Optional[str]
    manual_override:  bool
    override_reason:  Optional[str]
    overridden_by:    Optional[str]
    overridden_at:    Optional[datetime]
    confirmed_by:     Optional[str]
    confirmed_at:     Optional[datetime]
    blockchain_hash:  Optional[str]
    blockchain_tx:    Optional[str]
    created_at:       datetime
    created_by:       Optional[str]

    class Config:
        from_attributes = True

class CorporateApplicationDetail(BaseModel):
    id:               int
    company_name:     str
    a1:               Optional[float]
    a2:               Optional[float]
    a3:               Optional[float]
    a4:               Optional[float]
    a6:               Optional[float]
    a7:               Optional[float]
    a9:               Optional[float]
    a19:              Optional[float]
    a34:              Optional[float]
    a36:              Optional[float]
    operating_volatility_3y: Optional[float]
    probability_of_default:  Optional[float]
    credit_score:     Optional[float]
    initial_decision: Optional[str]
    final_decision:   Optional[str]
    manual_override:  bool
    override_reason:  Optional[str]
    overridden_by:    Optional[str]
    overridden_at:    Optional[datetime]
    confirmed_by:     Optional[str]
    confirmed_at:     Optional[datetime]
    blockchain_hash:  Optional[str]
    blockchain_tx:    Optional[str]
    created_at:       datetime
    created_by:       Optional[str]

    class Config:
        from_attributes = True


# ── Employee-safe Application Summary (no score, no PD) ──────────────────────

'''class ApplicationSummary(BaseModel):
    id:             int
    name:           str   # applicant_name or company_name
    type:           str   # "individual" | "corporate"
    final_decision: Optional[str]
    created_at:     datetime

    class Config:
        from_attributes = True'''


# ── Admin — User Management ───────────────────────────────────────────────────

class UserOut(BaseModel):
    id:         int
    username:   str
    email:      str
    role:       str
    is_active:  bool
    created_at: datetime

    class Config:
        from_attributes = True

class RoleUpdateRequest(BaseModel):
    role: str

    @field_validator("role")
    @classmethod
    def valid_role(cls, v):
        allowed = {"bank_employee", "loan_officer", "admin"}
        if v not in allowed:
            raise ValueError(f"Role must be one of: {', '.join(allowed)}")
        return v