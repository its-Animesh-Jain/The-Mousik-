# SQLite Database Administration Guide

This guide covers the configured local database at `backend/mousike.db`. The audit inspected it read-only; it contained one user, no playlist/playlist-track/liked-song rows, and passed SQLite integrity and foreign-key checks. Do not run update/delete examples against the real file until you have a verified backup and have confirmed the target account.

## Before opening or changing data

1. Stop the backend so it cannot write during a manual edit. In its terminal, press `Ctrl+C`.
2. Make a backup as described below and verify that the backup file exists and opens.
3. Open `backend/mousike.db` in DB Browser for SQLite (`File` → `Open Database…`). Use **Browse Data** to inspect tables and **Execute SQL** for the queries below.
4. In the DB Browser SQL tab or a `sqlite3` session, execute `PRAGMA foreign_keys=ON;` before a transaction. SQLite enables this per connection; DB Browser is a separate connection from the backend.
5. After a successful write in DB Browser, click **Write Changes**. Use **Revert Changes** before writing if you need to cancel pending edits.

Do not share or publish database files, exported dumps, email addresses, or `hashed_password` values.

## Tables and relationships

| Table | Purpose and important columns |
| --- | --- |
| `users` | `id` (UUID stored as text, primary key), `email` (unique, required), `hashed_password` (bcrypt hash, never plaintext), `display_name`, `created_at`. |
| `playlists` | `id`, `user_id` → `users.id`, `name`, nullable `description`, `created_at`, nullable/update-set `updated_at`. |
| `playlist_tracks` | `id`, `playlist_id` → `playlists.id`, `video_id`, `title`, `artist`, optional `album`, `duration_seconds`, `thumbnail_url`, `position`, `added_at`. Tracks are ordered by `position`. |
| `liked_songs` | `id`, `user_id` → `users.id`, `video_id`, `title`, `artist`, optional `album`, `duration_seconds`, `thumbnail_url`, `liked_at`. |

Relationships: one user has many playlists and liked songs; one playlist has many track rows. Deleting a playlist through the ORM removes its track rows, but a manual SQL delete must explicitly delete them first. Foreign keys have no database-level `ON DELETE CASCADE`; do not assume deleting a parent automatically removes children. The API checks for an existing liked song, but there is no unique database constraint on `(user_id, video_id)`.

## Read-only inspection queries

Run these in DB Browser's **Execute SQL** tab or the SQLite CLI. The user-list query intentionally excludes the password hash.

```sql
PRAGMA integrity_check;
PRAGMA foreign_keys = ON;
PRAGMA foreign_key_check;

SELECT id, email, display_name, created_at
FROM users
ORDER BY created_at DESC;

SELECT 'users' AS table_name, COUNT(*) AS row_count FROM users
UNION ALL SELECT 'playlists', COUNT(*) FROM playlists
UNION ALL SELECT 'playlist_tracks', COUNT(*) FROM playlist_tracks
UNION ALL SELECT 'liked_songs', COUNT(*) FROM liked_songs;
```

`integrity_check` should return `ok`; `foreign_key_check` should return no rows. To inspect one account's related-record counts, replace `TARGET_USER_UUID` with the exact `users.id` value:

```sql
SELECT id, email, display_name, created_at
FROM users
WHERE id = 'TARGET_USER_UUID';

SELECT COUNT(*) AS playlist_count
FROM playlists
WHERE user_id = 'TARGET_USER_UUID';

SELECT COUNT(*) AS liked_song_count
FROM liked_songs
WHERE user_id = 'TARGET_USER_UUID';

SELECT COUNT(*) AS playlist_track_count
FROM playlist_tracks
JOIN playlists ON playlists.id = playlist_tracks.playlist_id
WHERE playlists.user_id = 'TARGET_USER_UUID';
```

Use DB Browser's **Browse Data** tab, choose `users`, and inspect the row there if you prefer a graphical view. Avoid copying `hashed_password` into chat, tickets, or spreadsheets.

## Updating a user's email or display name

Back up first. Check the target row and the new email for duplicates. Then run one transaction; replace the placeholder values and escape an apostrophe in SQL text by doubling it (`O''Brien`).

```sql
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

UPDATE users
SET display_name = 'New display name'
WHERE id = 'TARGET_USER_UUID';
SELECT changes() AS rows_updated;

-- Optional: change email only after confirming it is not already registered.
-- UPDATE users SET email = 'new-address@example.com'
-- WHERE id = 'TARGET_USER_UUID';
-- SELECT changes() AS rows_updated;

SELECT id, email, display_name, created_at
FROM users
WHERE id = 'TARGET_USER_UUID';

COMMIT;
```

If the target row is not the intended account, or an update fails, run `ROLLBACK;` instead of `COMMIT;`. Never put a plaintext password into `hashed_password`; there is currently no password-reset endpoint. Password changes must use bcrypt through a reviewed application/admin process.

## Safely deleting one user's account and associated records

There is no account-deletion API. A direct SQL delete is destructive and must only be performed by an authorized administrator after confirming the UUID and backup. First run the read-only inspection queries above and inspect the exact account and associated counts. Do not combine that visual confirmation with an unattended script that continues into the deletes. After confirming the exact UUID, run this transaction to delete children before their parents:

```sql
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

-- Remove playlist tracks belonging to this user's playlists.
DELETE FROM playlist_tracks
WHERE playlist_id IN (
    SELECT id FROM playlists WHERE user_id = 'TARGET_USER_UUID'
);
SELECT changes() AS playlist_tracks_deleted;

DELETE FROM playlists
WHERE user_id = 'TARGET_USER_UUID';
SELECT changes() AS playlists_deleted;

DELETE FROM liked_songs
WHERE user_id = 'TARGET_USER_UUID';
SELECT changes() AS liked_songs_deleted;

DELETE FROM users
WHERE id = 'TARGET_USER_UUID';
SELECT changes() AS users_deleted;

PRAGMA foreign_key_check;
COMMIT;
```

Confirm the selected account and row counts before running the deletes. If any count is unexpected, the UUID is wrong, a statement errors, or you are unsure, issue `ROLLBACK;` and stop. Expect `users_deleted` to be exactly `1`; if it is `0`, do not assume the account was removed. In DB Browser, click **Write Changes** only after reviewing the transaction and results. Then rerun the read-only queries to verify the user and associated records are gone.

## Backup and restore

### Backup with DB Browser and Windows File Explorer

1. Stop the backend and close the database in DB Browser (`File` → `Close Database`).
2. In File Explorer, copy `backend\mousike.db` to a separate, access-controlled backup location with a dated name. Do not store the only backup in the project folder or commit it to Git.
3. If SQLite sidecar files named `mousike.db-wal` or `mousike.db-shm` exist, stop all users of the database and ensure the database has been cleanly closed before copying; do not copy a live SQLite file alone.
4. Open the copied database in DB Browser and run `PRAGMA integrity_check;` and `PRAGMA foreign_key_check;` to verify it.

### Restore

1. Stop the backend and close the database in DB Browser.
2. Preserve the current database as a separate backup before restoring anything.
3. Copy the chosen backup to `backend\mousike.db` (or to the exact path configured by `DATABASE_URL`).
4. Open the restored copy in DB Browser, run the integrity and foreign-key checks, then start the backend and verify `/health`.

Do not restore over an active database. A restore replaces the current file and loses any writes made after the backup; confirm the target path and approval before doing so.

## PostgreSQL recommendation and safe migration plan

PostgreSQL is the selected production database for concurrent web requests, managed backups, and a path to more than one backend instance. SQLite remains suitable for local development or a deliberately single-instance deployment with a persistent volume. **No production database was provisioned and no SQLite records were migrated.** `asyncpg`, Alembic, and the initial schema revision now exist; `create_all` remains only for SQLite development.

When explicitly approved, preserve data using this sequence:

1. Take and verify a SQLite backup; record row counts for all four tables and `PRAGMA foreign_key_check` output.
2. Provision a new, empty PostgreSQL database for staging and run `alembic upgrade head` from `backend/` using that database's `DATABASE_URL`. This applies only the schema in `backend/migrations/versions/0001_initial_schema.py`; it does not read or write `backend/mousike.db`.
3. If you separately approve transferring existing accounts/data, write a one-time import script using parameterized inserts and a transaction after the verified backup; copy parents before children (`users`, then `playlists`/`liked_songs`, then `playlist_tracks`). Preserve IDs, password hashes, and timestamps; do not export plaintext credentials.
4. Compare per-table counts, primary keys, unique email values, and orphan queries on both systems. Test login, user ownership, liked songs, playlist CRUD, and deletes against staging PostgreSQL.
5. For cutover, pause writes, make a final SQLite backup, import the final data, switch only the staging `DATABASE_URL`, and verify `/health` plus core workflows. For production, repeat only after approval and a documented rollback window.
6. Keep the source SQLite backup read-only and retained under the agreed policy. A rollback after new PostgreSQL writes requires a reverse-sync plan; merely pointing the app back at the old SQLite file would lose those writes.

## Notes

- The application enables foreign keys for its own SQLite connections. DB Browser and SQLite CLI use separate connections, so run `PRAGMA foreign_keys=ON;` in each connection before validation/transaction work.
- `.gitignore` excludes `*.db`, `*.sqlite`, `*.sqlite3`, and local `.env` files; verify that no real database or secret is tracked before publishing.