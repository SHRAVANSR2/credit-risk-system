# CreditAI — Full-Stack Credit Risk Scoring System

## Stack
- **Frontend**: React 18 + Tailwind CSS
- **Backend**: FastAPI (Python 3.11)
- **ML Models**: LightGBM (individual + corporate)
- **Database**: MySQL 8
- **Blockchain**: Ganache + Web3.py (Ethereum private chain)
- **Auth**: JWT + bcrypt

## Quick Start

### 1. Prerequisites
- Docker + Docker Compose
- Node.js 20 (for local frontend dev)
- Python 3.11 (for local backend dev)

### 2. Start Everything
```bash
docker compose up --build
```

Services:
| Service    | URL                        |
|------------|----------------------------|
| Frontend   | http://localhost:3000      |
| Backend    | http://localhost:8000      |
| API Docs   | http://localhost:8000/docs |
| Ganache    | http://localhost:8545      |
| MySQL      | localhost:3306             |

### 3. Deploy Smart Contract (optional)
```bash
cd blockchain
pip install web3 py-solc-x
python deploy.py
# Copy the printed CONTRACT_ADDRESS into backend/.env
```

### 4. First Login
Go to http://localhost:3000/signup and create your first bank employee account.

## API Endpoints
| Method | Path                   | Description                  |
|--------|------------------------|------------------------------|
| POST   | /auth/signup           | Register bank employee       |
| POST   | /auth/login            | Login, get JWT token         |
| POST   | /predict-individual    | Score individual loan        |
| POST   | /predict-corporate     | Score corporate loan         |
| POST   | /decide                | Manual approve/reject        |
| GET    | /history/individual    | Recent individual records    |
| GET    | /history/corporate     | Recent corporate records     |
| GET    | /health                | Health check                 |
| GET    | /docs                  | Swagger UI (interactive)     |

## Models
- `ml_models/Individual_credit_lgbm_model.pkl` — 10-feature LightGBM
- `ml_models/Corp_credit_risk_lgbm_model.pkl` — 15-feature LightGBM

## Decision Thresholds
| Score   | Decision        |
|---------|-----------------|
| > 8     | AUTO APPROVE    |
| 3 – 8   | MANUAL REVIEW   |
| < 3     | AUTO REJECT     |

## Environment Variables
Copy `.env.example` to `backend/.env` and fill in values.
