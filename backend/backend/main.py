"""
CreditAI — Credit Risk Scoring System
FastAPI Backend
"""
import logging
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from dotenv import load_dotenv

from limiter import limiter
from database import init_db
from ml_loader import _load_models
from routers.auth_router    import router as auth_router
from routers.predict_router import router as predict_router
from routers.admin_router   import router as admin_router
from routers.explain_router import router as explain_router

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY environment variable is not set. Refusing to start.")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 Starting CreditAI API...")
    init_db()
    logger.info("✅ Database tables ready")
    _load_models()
    yield
    logger.info("👋 Shutting down")


app = FastAPI(
    title="CreditAI — Credit Risk Scoring API",
    description="AI-powered credit risk assessment for individual and corporate loan applicants",
    version="2.0.0",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS — reads from .env FRONTEND_URL, falls back to localhost for development
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(predict_router)
app.include_router(admin_router)
app.include_router(explain_router)


@app.get("/health")
def health():
    return {"status": "ok", "service": "creditai-api", "version": "2.0.0"}