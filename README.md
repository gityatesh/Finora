# Finora — Credit Decision & Risk Management Platform

**Finora** is a full-stack credit limit underwriting and risk management platform built for **UCS503 (Software Engineering)** at Thapar Institute of Engineering and Technology. A customer submits a credit-limit application, an AI risk engine (**LimitForge**) and a mock **Credit Bureau** evaluate the application in parallel, and human bank staff make the final credit decision under role-based governance, maker-checker controls, and a tamper-evident audit chain.

> **Synthetic Data Notice:** All customer profiles, bank statements, bureau scores, and credit decisions in Finora are synthetic and intended solely for academic demonstration.

---

## Key Features

- **Role-Based Access Control (4 Roles):** Dedicated interfaces and API permissions for `CUSTOMER`, `ANALYST`, `MANAGER`, and `ADMIN`, secured with HTTP-only JWT cookies (`finora_token`), rate limiting, and 5-attempt account lockout protection.
- **Customer Portal & CSV Statement Parsing:** Financial profile management, automated income/expense extraction from uploaded `.csv` bank statements (`docs/sample_statement.csv`), draft/submit application lifecycle, info-request responses, conditional withdrawal, and single-use rejection appeals.
- **Parallel AI & Bureau Underwriting:** Submitting an application triggers concurrent calls to **LimitForge** (risk score, risk category, spending forecast, recommended limit, recommendation, and explainable reason codes) and the **Mock Credit Bureau** (300–900 score and band).
- **Analyst & Manager Case Workbench:** Case claiming and assignment, internal staff notes, customer information requests, AI reassessment, analyst-to-manager recommendations, and override detection with mandatory written reasons.
- **Maker-Checker (Four-Eyes) Governance:** Manager override approvals exceeding the active rule's dual-approval threshold transition to `PENDING_SECOND_APPROVAL` and require confirmation from a second, independent manager.
- **Operations, Monitoring & Administration:** Real-time polling notifications, staff alerts, background email outbox and SLA breach worker, analytics dashboard with CSV export, AI model version monitoring, versioned policy rules engine, hash-chained audit logs, and user administration.

---

## System Architecture

| Component | Port | Tech Stack & Responsibility |
| :--- | :--- | :--- |
| **Frontend (`frontend/`)** | `3000` | React 18, TypeScript, Vite, Tailwind CSS, React Router SPA |
| **Backend API (`backend/`)** | `8000` | Python 3.11, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic 2 (`/api/v1`, 211 passing tests) |
| **Background Worker** | — | APScheduler worker sending queued outbox emails every 10s and checking SLA breaches every 5m |
| **LimitForge AI (`limitforge_service/`)** | `8001` | ML risk scoring, credit limit recommendation, and reason-code microservice |
| **Credit Bureau (`bureau_service/`)** | `8002` | Synthetic credit bureau microservice returning scores (`300–900`) and score bands |
| **PostgreSQL 16** | `5433` | Primary relational database (`19` tables managed via Alembic) |
| **Mailpit** | `1025` / `8025` | Local SMTP server (`1025`) and web inbox (`8025`) for password-reset emails |

---

## Repository Structure

```text
limitforge/
├── backend/               # FastAPI REST API, Alembic migrations, services, worker, and 211 pytest tests
├── bureau_service/        # Mock credit bureau microservice
├── limitforge_service/    # LimitForge AI risk scoring & reason-code microservice
├── frontend/              # React + TypeScript + Vite web application
├── docs/                  # FRONTEND_GUIDE.md, openapi.json, and sample_statement.csv
├── docker-compose.yml     # Multi-container orchestration for backend, worker, DB, AI, bureau, and Mailpit
├── .env.example           # Environment template
└── README.md              # Project overview and setup instructions
```

---

## Quick Start (Local Development)

### Prerequisites
- **Docker Desktop** (running)
- **Node.js 20+ LTS** and `npm`

### 1. Start the Backend & Microservices (Docker)
From the repository root:

```bash
cp .env.example .env
docker compose up --build -d
docker compose exec backend python -m scripts.seed
```

> **Note:** Do not run `docker compose down -v` unless you intend to wipe the PostgreSQL volume and re-seed the demo accounts.

### 2. Start the Frontend (`http://localhost:3000`)
In a new terminal window:

```bash
cd frontend
npm install
npm run dev
```

The frontend runs strictly on **`http://localhost:3000`** to match the backend's `CORS_ORIGINS` policy.

### 3. Access the Services
- **Finora Web Application:** http://localhost:3000
- **Interactive API Docs (Swagger UI):** http://localhost:8000/docs
- **OpenAPI Specification:** http://localhost:8000/openapi.json
- **Backend Health Check:** http://localhost:8000/health
- **Mailpit Email Inbox:** http://localhost:8025

---

## Seeded Demo Accounts

All demo accounts below are created automatically by `python -m scripts.seed` (and are available as one-click fill pills on the `/login` screen):

| Role | Email | Password |
| :--- | :--- | :--- |
| **Customer** | `customer@finora.dev` | `Customer@123` |
| **Credit Analyst** | `analyst@finora.dev` | `Analyst@123` |
| **Credit Analyst 2** | `analyst2@finora.dev` | `Analyst@123` |
| **Bank Manager** | `manager@finora.dev` | `Manager@123` |
| **Bank Manager 2 (Second Approver)** | `manager2@finora.dev` | `Manager@123` |
| **System Administrator** | `admin@finora.dev` | `Admin@123` |

---

## Running Backend Tests

To run the 211 automated backend tests against PostgreSQL:

```bash
docker compose exec backend pytest -q
```

---


## UML Diagrams

All design diagrams (use cases, activity, data flow, class, sequence, collaboration, state, component, deployment and ER) are in [docs/uml](docs/uml/README.md). Editable sources are in `docs/uml/src`.
