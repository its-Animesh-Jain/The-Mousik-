# Deployment Preparation Guide

This guide prepares the repository for deployment. PostgreSQL support, an initial Alembic schema revision, production configuration validation, and CI are present. No GitHub push, hosting project, cloud database, deployment, or data migration has been performed. The initial schema revision creates empty tables; it does not transfer or modify the local SQLite database.

## Recommended architecture

- **Source:** the supplied GitHub monorepo currently exists as a public repository. The local changes remain uncommitted and have not been pushed.
- **Frontend:** Vercel static Vite project with its Root Directory set to `frontend/`. The existing `frontend/vercel.json` handles SPA deep links.
- **Backend:** Railway web service with Root Directory `backend/`; `backend/Procfile` runs `uvicorn main:app --host 0.0.0.0 --port $PORT`.
- **Database:** managed PostgreSQL, configured using an asyncpg SQLAlchemy URL. The backend now contains an initial Alembic migration. Run `alembic upgrade head` as a one-off pre-deploy step against the new, empty production database. Migrating existing SQLite records is a separate operation and still requires a verified backup and explicit approval.

Vercel's Vite and monorepo documentation supports the frontend project/root-directory approach; Railway documents connecting application services to a database service over its private network. Provider plans, regions, backup/retention guarantees, and pricing change—verify them in the provider dashboards before selecting a plan.

## Current deployment state

- Vercel SPA rewrite: present in `frontend/vercel.json`.
- Backend process declaration: present in `backend/Procfile`.
- PostgreSQL driver (`asyncpg`), Alembic setup, initial schema migration, and GitHub Actions CI are present. Docker and automated deployment are not configured.
- Backend health endpoint now checks the database and returns HTTP 503 if it cannot execute `SELECT 1`.
- CORS allows only the configured `FRONTEND_URL`; in production set it to the exact frontend origin (scheme + host, no path).
- `APP_ENV=production` makes the backend reject SQLite and a non-HTTPS frontend origin, and disables public API documentation routes. Production frontend builds fail when `VITE_API_URL` is missing or not an HTTPS origin.
- `VITE_API_URL` is embedded into the frontend build. Set it before the production build/redeploy to the public backend HTTPS origin (without an API path prefix).

## Environment variables

Set these in the hosting provider's secret/environment settings, never in GitHub source:

| Variable | Service | Required value |
| --- | --- | --- |
| `APP_ENV` | Backend | `production`; enforces PostgreSQL and HTTPS-origin checks and disables public API docs. |
| `SECRET_KEY` | Backend | Unique random secret, at least 32 characters. The application refuses missing, short, or known placeholder values. Generate it locally with `python -c "import secrets; print(secrets.token_urlsafe(48))"` and paste it directly into the provider dashboard; do not send it in chat. |
| `ALGORITHM` | Backend | `HS256` unless you deliberately configure and test another supported algorithm. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Backend | `10080` is the current example/default (7 days); choose a shorter production lifetime if appropriate. |
| `FRONTEND_URL` | Backend | Exact Vercel origin, for example `https://the-mousike.vercel.app`; this is the only allowed CORS origin. |
| `DATABASE_URL` | Backend | Production PostgreSQL connection URL. The app accepts `postgresql+asyncpg://`, `postgresql://`, and `postgres://` schemes and normalizes the latter two. Keep credentials only in the backend provider settings. |
| `VITE_API_URL` | Vercel build | Backend base URL, e.g. `https://<your-backend-domain>`; Vite exposes this at build time. Do not put database credentials or secrets in any `VITE_*` variable. |

`backend/.env.example` and `frontend/.env.example` contain placeholders only. Copying an example is not enough: replace `SECRET_KEY` with a generated value and set the production origins/URLs. The frontend example leaves `VITE_API_URL` blank for local proxy development; set it to the real backend HTTPS origin in Vercel before the production build.

## Local pre-deployment checks (Windows PowerShell)

From the project root, configure the backend and frontend separately:

```powershell
Push-Location backend
# Copy the template only when no local config exists; do not overwrite .env.
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env: generate a unique SECRET_KEY; keep the local SQLite URL and localhost FRONTEND_URL.
if (-not (Test-Path .venv)) { py -m venv .venv }
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

In another PowerShell terminal:

```powershell
Push-Location frontend
# Copy the template only when no local config exists; do not overwrite .env.
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# For local development, set VITE_API_URL= (blank) so Vite proxies /api to localhost:8000.
npm ci
npm run dev
```

The deployment environment must use a real, persistent database. Do not replace or migrate the existing local database as part of this setup without explicit approval.

## GitHub and hosting setup (manual; not performed)

1. Review `git status --short` yourself. Confirm `.env`, `backend/mousike.db`, SQLite backups, tokens, and credentials are not staged. `.gitignore` excludes local environment/database files and `.idea/` while allowing `.env.example`.
2. The supplied GitHub repository is currently public. Review that visibility choice and all staged files before pushing; this session did not commit or push.
3. In Railway, create a backend service from that repository and set its Root Directory to `backend/`. Confirm the platform installs `requirements.txt` and honors the `Procfile`/`$PORT` command. Add the backend variables above through Railway's variable UI and set `APP_ENV=production`.
4. Provision PostgreSQL and place its private connection URL in the backend `DATABASE_URL`; never expose it to Vite or the browser. Before the backend release, from the `backend/` directory, run `alembic upgrade head` against the new, empty PostgreSQL database. This applies the schema only; it does not migrate SQLite records. Configure this as the provider's pre-deploy/release command if available, or run it once as an approved release step.
5. In Vercel, import the same repository as a separate project, set Root Directory to `frontend/`, build command to `npm run build`, and output directory to `dist`. Set `VITE_API_URL` to the backend public HTTPS base URL before the build.
6. Set Railway `FRONTEND_URL` to the exact Vercel origin, redeploy the backend, then rebuild/redeploy the frontend. Add a custom domain only after the default domains pass verification.

## Database persistence decision

Do not deploy the current relative SQLite file to a host with ephemeral storage: it may disappear on restart/redeploy. If SQLite is intentionally retained for a single-instance trial, configure a persistent volume, set `DATABASE_URL` to an absolute path on that volume (for example `sqlite+aiosqlite:////data/mousike.db` when the mount is `/data`), run exactly one backend instance, and verify backup/restore. This is a constrained interim option, not the recommended scaled production architecture.

For production, managed PostgreSQL is now supported. The checked-in initial migration creates the schema in an empty PostgreSQL database. If existing SQLite user/library records need to move, use the separate preservation/cutover/rollback sequence in [DATABASE_ADMIN_GUIDE.md](DATABASE_ADMIN_GUIDE.md); that data transfer has not been approved or run.

## Production verification checklist

After you approve and complete deployment, verify in staging first:

1. `GET https://<backend-domain>/health` returns HTTP 200 with `{"status":"ok","app":"The Mousikē","database":"ok"}`.
2. The browser can load `/login`, `/register`, and a nested route directly; the Vercel rewrite returns the SPA.
3. Browser network requests use the production backend HTTPS URL; CORS allows the deployed frontend origin and rejects an unrelated origin.
4. Register a staging-only user, test valid/invalid login, protected routes, logout, and expiry; confirm no test credentials are reused in production.
5. Test search and playback only with content you are authorized to access; test likes/playlists and confirm data survives a backend restart and database backup/restore.
6. Inspect logs for exceptions and ensure no tokens, passwords, database URLs, or secret values are logged.
7. Verify host storage, backups, retention, alerts, and rollback steps before inviting users.

## Remaining blockers before publishing

- **Source-code licensing:** the supplied GitHub repository is public and has no `LICENSE` file. Choose and add the intended license or explicitly document that no reuse license is granted; no license was created without your direction.
- **Rights/policy:** the owner confirms they have rights to use the current music integration and plans to add supporting information to GitHub. Keep the applicable permission/terms documentation and confirm it covers the intended public use; this guide is not a legal review.
- **Database:** PostgreSQL schema setup is implemented, but no production database is provisioned. Migrating existing SQLite data still requires a verified backup and a separately approved import/cutover.
- **Security/operations:** add account recovery and verification, rate limiting, token revocation/lifecycle decisions, production monitoring, backups/restore tests, a staging release, and review `localStorage` token exposure/XSS risk. CI is configured but has not yet run on GitHub.
- **Integration resilience:** external services can rate-limit/change behavior; live LRCLIB, expired URL recovery, and sustained playback were not verified.

## Provider references

- [Vercel Vite framework](https://vercel.com/docs/frameworks/frontend/vite)
- [Vercel monorepo FAQ](https://vercel.com/docs/monorepos/monorepo-faq)
- [Railway database service/private network](https://docs.railway.com/databases/build-a-database-service)
- [YouTube Terms of Service](https://www.youtube.com/t/terms)