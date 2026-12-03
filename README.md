# LimitForge / Finora: Credit Decision and Risk Management Platform

Backend for **Finora**, a credit decision platform built for UCS503 (Software Engineering).
An AI model (LimitForge) advises; humans decide. All data is **synthetic** (academic prototype).

## Architecture

```
Browser (frontend)  --HTTP/JSON-->  backend (FastAPI, :8000)
                                      routers/   receive requests, check role (RBAC)
                                      services/  workflow, rules, decisions, audit
                                      models/    database tables (SQLAlchemy)
                                      schemas/   input validation (Pydantic)
                                         |
        PostgreSQL (:5433)   LimitForge AI (:8001)   Credit Bureau (:8002)   Mailpit (:8025)
                                         ^
        worker  -> same code as backend; sends queued emails and checks SLA breaches
```

Why a separate worker? The backend runs 2 processes. A scheduler inside it would run every job twice.
One worker container makes each job run exactly once.

## Run it

Requires Docker.

```bash
cp .env.example .env
docker compose up --build -d
docker compose exec backend python -m scripts.seed     # demo users + default rules
```

- API docs: http://localhost:8000/docs
- Fake email inbox (Mailpit): http://localhost:8025
- Health: http://localhost:8000/health

Database migrations (Alembic) run automatically when the backend starts.

## Demo accounts (created by the seed script)

| Role | Email | Password |
|---|---|---|
| Customer | customer@finora.dev | Customer@123 |
| Credit Analyst | analyst@finora.dev | Analyst@123 |
| Credit Analyst | analyst2@finora.dev | Analyst@123 |
| Bank Manager | manager@finora.dev | Manager@123 |
| Bank Manager (second approver) | manager2@finora.dev | Manager@123 |
| System Administrator | admin@finora.dev | Admin@123 |

## Run the tests

Tests use a separate PostgreSQL database named `finora_test`.

```bash
docker compose up -d db
docker compose exec db psql -U finora -c "CREATE DATABASE finora_test;"
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
pytest -q          # 211 tests
```

## Features

| # | Feature | Where |
|---|---|---|
| 1 | Reason codes: top factors behind the AI score | `limitforge_service`, assessments |
| 2 | Mock credit bureau (fake CIBIL 300-900, synthetic) | `bureau_service` |
| 3 | Maker-checker (four-eyes): big overrides need a second manager | `services/decisions.py` |
| 4 | Tamper-proof audit log: each entry stores the hash of the previous one | `services/audit.py` |
| 5 | Login protection: lockout after 5 failures, rate limiting | `routers/auth.py`, `core/rate_limit.py` |
| 6 | Email notifications via an outbox; the worker sends to Mailpit | `services/mailer.py`, `worker.py` |
| 7 | Password reset by single-use, expiring email link (30 min) | `routers/auth.py` |
| 8 | Background SLA alerts (cases waiting longer than the rule allows) | `worker.py` |
| 9 | Customer appeal: once only, rejected applications only, decided by a manager | `routers/appeals.py` |
| 10 | Document upload: CSV bank statement fills income and expenses | `services/statement_parser.py` |
| 11 | Data masking: staff see `pri***@gmail.com` in user references | `core/masking.py` |
| 12 | Model monitoring: approval rate, risk mix, override rate per model version | `services/monitoring.py` |
| 13 | Two-factor login (OTP app) | Not implemented |

Other rules: role-based access control (Customer, Analyst, Manager, Admin), a versioned rules engine,
a state machine for application status, and a single error format for every endpoint.

## API (all under `/api/v1`)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`; `GET /auth/me` |
| Admin | `GET /admin/users`, `GET /admin/analysts`, `POST /admin/users`, `PATCH /admin/users/{id}/role`, `PATCH /admin/users/{id}/status`, `POST /admin/users/{id}/unlock` |
| Profile | `GET/PUT /profile/me`, `POST /profile/me/statement`, `GET /profile/me/statements` |
| Rules | `GET /rules`, `GET /rules/active`, `POST /rules`, `PUT /rules/{id}`, `PATCH /rules/{id}/activate`, `GET /rules/{id}/versions` |
| Applications | `POST /applications/draft`, `PUT /applications/{id}`, `POST /applications`, `POST /applications/{id}/submit`, `/submit-info`, `/withdraw`; `GET /applications`, `/applications/{id}`, `/applications/{id}/audit` |
| Reviews | `POST /reviews/{id}/claim`, `/assign`, `/notes`, `/request-info`, `/reassess`, `/recommend` |
| Decisions | `POST /decisions/{id}/decide`, `POST /decisions/{id}/second-approval` |
| Appeals | `POST /appeals/{id}` (customer), `GET /appeals` (manager queue) |
| Notifications | `GET /notifications`, `PATCH /notifications/{id}/read`, `POST /notifications/read-all` |
| Alerts | `GET /alerts`, `PATCH /alerts/{id}/acknowledge` |
| Dashboard | `GET /dashboard/summary`, `/dashboard/export.csv`, `/dashboard/model-monitoring` |

The full, always-current list with request and response shapes is at `/docs`.

## Project layout

```
finora/
  docker-compose.yml      starts every service
  .env.example            settings template (secrets go in .env, never in git)
  backend/                FastAPI app, worker, Alembic migrations, seed script, tests
  limitforge_service/     AI model + reason codes
  bureau_service/         fake credit bureau
  docs/                   sample CSV statement
```