# Phase 0 authentication and migration setup

## Database migration

The migrations in `apps/api/db/migrations` are ordered SQL files. The runner creates
`schema_migrations`, applies each file in its own transaction, and records the
filename only after the SQL succeeds. Running it again skips already-applied files.

For Neon, set `MIGRATION_DATABASE_URL` to the **direct, non-pooled** connection
string for the preview branch. Do not use the production branch for this Phase 0
preview verification.

Run from the repository root:

```bash
npm run migrate --workspace apps/api
```

The migration creates the Study Materials, refresh-session, and password-reset
tables with `IF NOT EXISTS` and indexes with `IF NOT EXISTS`. It does not drop,
truncate, or rewrite existing student, question, attempt, or material records.

## API environment

Set these server-side on the preview API service:

- `JWT_SECRET`: a random secret of at least 32 characters.
- `JWT_EXPIRES_IN`: `15m`.
- `REFRESH_TOKEN_DAYS`: `30`.
- `WEB_ORIGIN`: exact frontend origin(s), comma-separated if needed.
- `MIGRATION_DATABASE_URL`: direct Neon preview connection, used only by the migration command.
- `RESEND_API_KEY`: Resend API key for password-reset email.
- `EMAIL_FROM`: sender address verified by Resend.
- `WEB_APP_URL`: preview frontend origin used to construct reset links.

Do not put any of these secrets in Vite variables or frontend code. The Cloudinary
API secret remains API-only. The Cloudinary API key may be returned for signed
browser uploads; the API secret must never be returned.

## Session behavior

- Access JWTs are short-lived and held in application memory.
- Refresh tokens are random, hashed in PostgreSQL, rotated on refresh, and stored
  in Secure/HttpOnly/SameSite cookies.
- Offline practice uses a device-local password verifier derived with PBKDF2;
  it does not create a server-authenticated session or authorize API requests.
- Offline packs and queued attempts remain local until the browser reconnects and
  a valid server session is available.

## Verification

The Phase 0 GitHub Actions workflow runs web typecheck, API/web tests, and the
Vite production build. It does not run database migrations or deploy services.
