# PeakSuite

PeakSuite is a multi-organization billing and operations app. Each organization gets its own customers, stock, documents, and users. A separate admin console turns features on or off and sets the workspace theme.

## Apps

| App | Folder | Dev URL |
| --- | --- | --- |
| Workspace | `frontend` | http://localhost:5173 |
| Admin console | `admin_app` | http://localhost:5175 |
| API | `backend` | http://127.0.0.1:8000 |

API docs are at http://127.0.0.1:8000/docs. A database check is at http://127.0.0.1:8000/api/v1/health.

The product website in `portfolio/` generates its public sitemap and robots file during the production build. The signed-in workspace and admin frontends serve `robots.txt` and use `noindex` on their HTML shells. The public sitemap includes only the product website.

The workspace covers CRM (customers, leads, opportunities, activities), inventory, billing (quotations, sales orders, invoices, payments, credit notes), purchasing, expenses, and reports. Owners manage users and roles. A role grants modules such as CRM only, or CRM plus billing and inventory. The admin console manages organizations and can hide a module for everyone in that organization, including the owner.

## Requirements

- Python 3.11 or newer
- Node.js with pnpm
- PostgreSQL 14 or newer

## Database

Create an empty PostgreSQL database named `billing_app`. The backend's Alembic migration applies both SQL files. `ddl.sql` creates the `app` schema, tenant tables, triggers, and row-level security. `app_extras.sql` creates the `billing_app` login (`billing_app` / `billing_app`), session tables, grants, and the starter module catalog. The API connects as `billing_app` and sets the organization on each request.

Write schema changes as Alembic revisions. The ORM metadata describes mapped tables, and the SQL migrations also manage PostgreSQL policies, functions, triggers, grants, and indexes.

## API

```bash
cd backend
python -m venv .venv
```

Windows:

```powershell
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

macOS and Linux:

```bash
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` before the first start:

- `POSTGRES_PASSWORD` is the local PostgreSQL administrator password used by Alembic. To supply a complete migration connection URL, set `MIGRATION_DATABASE_URL`.
- `DATABASE_URL` is the `billing_app` connection the API uses.
- Point both connections at the same database. If Alembic reports that it cannot create `alembic_version`, use the database owner or migration administrator in `MIGRATION_DATABASE_URL`.
- `JWT_SECRET` must be changed before any shared or production deployment.
- `CORS_ORIGINS` must include the workspace and admin origins you actually open. Both `localhost` and `127.0.0.1` are different origins.

Apply the schema and start the API from `backend`. Docker Compose runs the migration automatically when the API container starts.

```bash
python -m alembic upgrade head
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## Workspace

```bash
cd frontend
pnpm install
```

Copy `frontend/.env.example` to `frontend/.env` (`copy` on Windows, `cp` on macOS and Linux).

Set `VITE_API_BASE_URL` to `http://localhost:8000/api/v1`, then start it:

```bash
pnpm dev
```

Open http://localhost:5173 and register the first organization. The first user is the owner and can open every module the admin has left enabled.

## Admin console

```bash
cd admin_app
pnpm install
```

`admin_app/.env` should contain:

```
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

```bash
pnpm dev
```

Open http://localhost:5175. Sign in with a platform administrator. On an organization page you can edit the profile, theme, brand color, billing defaults, and the feature switches. Role checkboxes on that page control what a role may open inside the modules that are still enabled.

For deployed sign-in pages, set `VITE_ADMIN_URL` in the frontend build environment to the full admin sign-in URL, and `VITE_WORKSPACE_URL` in the admin build environment to the full workspace sign-in URL. Development builds link to the default local Vite ports.

## Layout

```
backend/     FastAPI app, SQLAlchemy models, and API routes under /api/v1
frontend/    Workspace React app
admin_app/   Platform admin React app
database/    ddl.sql and app_extras.sql
```

Cancelled invoices stay in the invoice list and drop out of Recent invoices on the dashboard.
