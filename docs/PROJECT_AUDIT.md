# Project Audit

**Audit date:** 2026-12-06  
**Scope:** local source, configured SQLite file (read-only inspection), isolated API tests, production frontend build, and the browser workflows described below. No database migration, deployment, GitHub push, or edits to existing database records were performed.

## Overall status

The application works for the locally verified core flows, including authenticated search, browser playback state, and liked-song operations. PostgreSQL support, an initial Alembic schema revision, production configuration checks, and CI have now been added. It is **not yet ready to launch**: no cloud database has been provisioned, the existing SQLite records have not been migrated, account-security/operational controls remain incomplete, and provider/repository owner tasks remain.

## Architecture and configuration

- **Frontend:** React 18, React Router 6, Vite 5, Tailwind CSS, Zustand, Axios, and Howler. Vercel SPA rewrites are configured in `frontend/vercel.json`.
- **Backend:** FastAPI, SQLAlchemy async, `aiosqlite` for development, `asyncpg` for PostgreSQL, bcrypt, and JWTs using `python-jose`. `backend/Procfile` starts Uvicorn using the host-provided port.
- **Database:** `backend/mousike.db` remains the local SQLite database. SQLite development startup uses `Base.metadata.create_all`; PostgreSQL startup requires the Alembic version table. `backend/migrations/versions/0001_initial_schema.py` creates the initial schema in a new database; it does not migrate SQLite records.
- **External integrations:** `ytmusicapi` for search/home, `yt-dlp` to resolve a direct YouTube audio URL that the browser streams, LRCLIB for lyrics, and Google Fonts.
- **Environment:** backend uses `APP_ENV`, `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `DATABASE_URL`, and `FRONTEND_URL`; Vite uses build-time `VITE_API_URL`. Examples are in `backend/.env.example` and `frontend/.env.example`.
- **Deployment assets:** `frontend/vercel.json` supports SPA routes, the backend has a `Procfile`, and `.github/workflows/ci.yml` runs backend tests and the frontend production build. There is no Dockerfile or automated deployment workflow.

## Routes and authorization

Except for health and account creation/login, API routes require a bearer JWT.

| Method and path | Purpose |
| --- | --- |
| `GET /health` | Database-backed health check. |
| `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | Register, authenticate, and read the current profile. |
| `GET /search`, `GET /search/home` | Search songs and retrieve recommendation shelves. |
| `GET /stream/{video_id}` | Resolve an external audio stream URL; audio bytes do not pass through this backend. |
| `GET /lyrics` | Retrieve lyrics from LRCLIB. |
| `GET/POST /library/liked`, `GET /library/liked/{video_id}/status`, `DELETE /library/liked/{video_id}` | List, add, check, and remove liked songs. |
| `GET/POST /library/playlists`, `GET/DELETE /library/playlists/{playlist_id}` | List, create, read, and delete owned playlists. |
| `POST/DELETE /library/playlists/{playlist_id}/tracks[/{track_id}]` | Add/remove a playlist track. |

## Verification completed

### Automated backend suite

Final command: `python -m unittest discover -s tests -v` from `backend/`, with test-only `DATABASE_URL=sqlite+aiosqlite:///:memory:`, `SECRET_KEY`, and `FRONTEND_URL` overrides.

- **Result:** 8 tests passed in 3.596 seconds.
- Covered auth validation, registration/login and duplicate email, wrong/oversized passwords, expired tokens, health/readiness and CORS, liked-song and playlist CRUD/ownership, track removal and playlist cleanup, SQLite foreign-key enforcement, a temporary-file SQLite close/reopen persistence check, search/stream validation and response mapping, and lyrics success/not-found/upstream-failure mapping.
- External YouTube Music, stream extraction, and LRCLIB responses were stubbed in the API suite. Stubbed responses validate route handling only and are not evidence that an external service is available.
- The expected simulated LRCLIB connection failure was logged and mapped to HTTP 502.

### Frontend and browser

- Final `npm run build` passed with Vite 5.4.21 and `VITE_API_URL=https://api.example.com`: 110 modules transformed; generated JS 296.55 kB (93.69 kB gzip) and CSS 16.59 kB (4.06 kB gzip).
- Browser verification at 320×720 showed live YouTube Music search results, a stream URL resolution, and the player timer advancing during a track. The like action added the track to the liked list; unlike removed it immediately.
- Registration accepted/rejected flows were exercised; an oversized password displayed the server validation message without blanking the page. Sign-out navigated to login, removed local auth entries, and stopped/removed the audio element.
- The document did not overflow horizontally at 320 px. This is a narrow viewport spot check, not a complete responsive/accessibility certification.
- The browser session used an isolated in-memory backend database. It did not modify the configured `backend/mousike.db`.

### PostgreSQL preparation

- `alembic upgrade head --sql` successfully generated the initial PostgreSQL schema SQL without opening a database connection. No PostgreSQL service was provisioned or migrated.
- GitHub Actions CI is configured for backend tests, offline PostgreSQL migration generation, and the frontend production build; it has not run on GitHub because no commit or push was made.

### Database inspection

- `backend/mousike.db` passed SQLite `integrity_check`; the inspected schema has four tables and no foreign-key violations.
- At inspection time it contained one user and no playlists, playlist tracks, or liked songs. No email, password hash, token, or other account value is included here.
- The real database was not changed. The automated persistence test used a separate temporary SQLite file; persistence across a restart using the configured database and a real registered account was not tested.

## Fixes made during this audit

- Enabled SQLite foreign-key enforcement for each application SQLite connection and added a database-backed `/health` response (HTTP 503 when the database is unavailable).
- Rejected blank playlist names and passwords longer than bcrypt's 72-byte input limit; moved bcrypt, YouTube Music, and `yt-dlp` synchronous work off the async request loop.
- Required a non-placeholder JWT secret of at least 32 characters at startup; limited CORS to the configured frontend origin.
- Returned clear upstream failure statuses instead of treating failed YouTube Music calls as successful empty results.
- Fixed login/register error handling for HTTP 401 and structured HTTP 422 responses, surfaced library request failures, and refreshed the liked-song view after like/unlike actions.
- Fixed player failure/retry state and stop-on-logout behavior; added small-screen layout adjustments, form labels/identifiers, control names, and a favicon.
- Expanded `.gitignore` to cover local environment files, SQLite database files, and `.idea/` while retaining `.env.example` files.
- Added PostgreSQL URL normalization, production-only PostgreSQL/HTTPS checks, Alembic schema setup, production API-doc hiding, and frontend production API URL validation.

## Database overview

The schema has `users`, `playlists`, `playlist_tracks`, and `liked_songs`. `users` owns playlists and liked songs; each playlist owns its ordered track rows. Raw SQL deletion must remove child rows first: the declared foreign keys do **not** specify `ON DELETE CASCADE`. See [DATABASE_ADMIN_GUIDE.md](DATABASE_ADMIN_GUIDE.md) for table columns and safe SQL.

## Security, reliability, and remaining production blockers

1. **YouTube use and rights:** the current resolver extracts a direct audio URL using `yt-dlp`; search uses `ytmusicapi`. The owner confirms they have rights to use this integration and will add supporting information to GitHub. Keep evidence of rights/terms that cover the intended public use; this audit is not legal advice. URLs can expire or extraction can break when the upstream service changes.
2. **Production database rollout:** PostgreSQL (`asyncpg`) and an initial Alembic schema revision now exist. No cloud database has been provisioned and no local SQLite data was migrated. Provision a new database, apply `alembic upgrade head`, validate staging, then separately approve any data import from SQLite.
3. **SQLite hosting:** production SQLite requires a persistent mounted volume, a single backend instance, backups, and restore testing. An ephemeral filesystem or multiple app replicas can lose/diverge data.
4. **Account controls:** JWTs are stored in browser `localStorage` and have no refresh/revocation mechanism. There is no email verification, password reset, account deletion UI/API, or login/register rate limiting. Add these before a public account service.
5. **Operational hardening:** add rate limiting for expensive stream resolution, monitoring/alerting, log retention, and a staging environment. GitHub Actions CI is configured but has not yet run on GitHub; no frontend test/lint script is configured.
6. **Data constraints:** liked-song idempotence is implemented in application code, but the schema has no unique `(user_id, video_id)` constraint; concurrent duplicate likes could race. Several track text fields also have no explicit length bounds.
7. **External verification:** live LRCLIB lyrics and long-duration playback/recovery after an expired stream URL were not tested. Search/playback was verified for a sample track only.

## Manual steps before publishing

- Review the deployment and database guides; provision managed PostgreSQL and run the initial schema migration against the empty database. Any transfer of existing SQLite records remains a separately approved step.
- Add the production frontend origin and generate a unique secret directly in the hosting dashboard; do not commit secrets.
- The GitHub repository is public and no `LICENSE` file is present; decide the source-code license/reuse terms before inviting contributions. Review repository visibility and `git status`; confirm no `.env`, database, or credential files are staged before pushing. No commit, push, cloud resource, or deployment was made in this audit.
- Document the owner-confirmed content rights, then test backup/restore and staging workflows before accepting real users.

## References

- [YouTube Terms of Service](https://www.youtube.com/t/terms)
- [Vercel: Vite](https://vercel.com/docs/frameworks/frontend/vite)
- [Vercel: Monorepo FAQ](https://vercel.com/docs/monorepos/monorepo-faq)
- [Railway: Build a database service](https://docs.railway.com/databases/build-a-database-service)