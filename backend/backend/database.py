from sqlalchemy import create_engine, Column, Integer, String, Float, Boolean, DateTime, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from datetime import datetime
import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "mysql+pymysql://root:password@db:3306/creditai_db_new")

engine = create_engine(DATABASE_URL, pool_pre_ping=True, pool_recycle=3600)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id              = Column(Integer, primary_key=True, index=True)
    username        = Column(String(100), unique=True, index=True, nullable=False)
    email           = Column(String(150), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    # Roles: bank_employee | loan_officer | admin
    role            = Column(String(50), default="bank_employee", nullable=False)
    is_active       = Column(Boolean, default=True, nullable=False)
    created_at      = Column(DateTime, default=datetime.utcnow)


class IndividualApplication(Base):
    __tablename__ = "individual_applications"
    id               = Column(Integer, primary_key=True, index=True)
    applicant_name   = Column(String(200), nullable=False)
    age              = Column(Integer)
    annual_income    = Column(Float)
    loan_amount      = Column(Float)
    term             = Column(Integer)
    emp_length       = Column(Float)
    dti              = Column(Float)
    revol_util       = Column(Float)
    delinq_2yrs      = Column(Integer)
    open_acc         = Column(Integer)
    pub_rec          = Column(Integer)
    probability_of_default = Column(Float)
    credit_score     = Column(Float)
    initial_decision = Column(String(50))
    final_decision   = Column(String(50))
    manual_override  = Column(Boolean, default=False)
    # Override audit fields
    override_reason  = Column(Text, nullable=True)
    overridden_by    = Column(String(100), nullable=True)
    overridden_at    = Column(DateTime, nullable=True)
    # Confirm audit fields
    confirmed_by     = Column(String(100), nullable=True)
    confirmed_at     = Column(DateTime, nullable=True)
    # Blockchain
    blockchain_hash  = Column(String(255))
    blockchain_tx    = Column(String(255))
    created_at       = Column(DateTime, default=datetime.utcnow)
    created_by       = Column(String(100))


class CorporateApplication(Base):
    __tablename__ = "corporate_applications"
    id               = Column(Integer, primary_key=True, index=True)
    company_name     = Column(String(200), nullable=False)
    a1               = Column(Float)
    a2               = Column(Float)
    a3               = Column(Float)
    a4               = Column(Float)
    a6               = Column(Float)
    a7               = Column(Float)
    a9               = Column(Float)
    a19              = Column(Float)
    a34              = Column(Float)
    a36              = Column(Float)
    operating_volatility_3y = Column(Float)
    probability_of_default  = Column(Float)
    credit_score     = Column(Float)
    initial_decision = Column(String(50))
    final_decision   = Column(String(50))
    manual_override  = Column(Boolean, default=False)
    # Override audit fields
    override_reason  = Column(Text, nullable=True)
    overridden_by    = Column(String(100), nullable=True)
    overridden_at    = Column(DateTime, nullable=True)
    # Confirm audit fields
    confirmed_by     = Column(String(100), nullable=True)
    confirmed_at     = Column(DateTime, nullable=True)
    # Blockchain
    blockchain_hash  = Column(String(255))
    blockchain_tx    = Column(String(255))
    created_at       = Column(DateTime, default=datetime.utcnow)
    created_by       = Column(String(100))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    Base.metadata.create_all(bind=engine)