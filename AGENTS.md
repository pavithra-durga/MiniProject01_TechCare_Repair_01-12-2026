# TechCare repository guide

## Architecture and conventions

- `frontend/` is the React 19/Vite app deployed on Vercel. Put screens in `src/pages/`, shared UI in `src/components/`, and HTTP calls in `src/api/client.js`. Match existing JSX with PascalCase components, two-space indentation, and ES modules.
- `backend/main.py` hosts FastAPI. Put HTTP handlers in `backend/routers/`, Pydantic models in `backend/schemas.py`, and `Depends` wiring in `backend/dependencies.py`. Use typed Python signatures, `snake_case` modules and functions, and four-space indentation.
- `api/index.py` adapts the same FastAPI app for Vercel. `vercel.json` routes `/api/*` to the backend and other paths to the frontend.
- Put workflows in `services/` and table queries in `dao/`. DAOs take an injected Supabase client, use PostgREST query chains ending in `.execute()`, and typically return row dictionaries, lists, or `None` for a missing row. `ReportService` also reads Supabase directly and uses `ReportDAO` to log reports.
- Check table and column names against the target Supabase PostgreSQL schema and DAO mappings before changing queries. The checked-in `schema.sql` differs from current DAO mappings. Some existing multi-step writes use separate requests, so account for partial failures and concurrent updates when changing them.
- Put Python tests in `tests/test_*.py` using `unittest`. Use fakes or mocks for Supabase and Gemini in unit tests.

## Local commands

Use Python 3.12 (`.python-version`) and Node.js 20.19+ or 22.12+ with npm. Use the root and frontend `.env.example` files to configure root `.env` and `frontend/.env.local` for a development Supabase project. Keep server credentials out of frontend variables.

| Task | Directory | Command |
| --- | --- | --- |
| Create and activate Python environment (PowerShell) | Root | `python -m venv .venv` then `.\.venv\Scripts\Activate.ps1` |
| Install Python dependencies | Root | `python -m pip install -r requirements.txt -r backend/requirements.txt` |
| Start FastAPI | Root | `python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000` |
| Install frontend dependencies | `frontend/` | `npm ci` |
| Start Vite at `127.0.0.1:5179` | `frontend/` | `npm run dev` |
| Run Python tests | Root | `python -m unittest discover -s tests -v` |
| Build the frontend | `frontend/` | `npm run build` |

Use the activated Python environment for Python commands. The repo has no configured linter or frontend test script.

## Before completing a task

- Run at least one relevant check for every task. Run the Python suite for backend, API, service, DAO, or Python test changes. Run the frontend build for frontend changes, and run both for cross-stack changes.
- Report the commands and outcomes, including any failed or blocked checks.
