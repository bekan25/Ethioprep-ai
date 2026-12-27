# EthioPrep AI

An Ethiopian Grade 12 university entrance examination preparation platform.

## Architecture
- `apps/web`: React + TypeScript + Vite student PWA.
- `apps/api`: Express API, JWT authentication, PostgreSQL/Neon.
- `apps/api/db/schema.sql`: core users, subjects, chapters, questions and practice attempts.
- `apps/api/db/exams.sql`: timed examination sessions and server-graded answers.
- `apps/api/db/seed.sql`: starter subject catalogue (subject rows only).

## Local setup
Requirements: Node.js 20+ and PostgreSQL/Neon.
1. Copy `.env.example` to `.env`.
2. Set `DATABASE_URL`, `WEB_ORIGIN` and a random `JWT_SECRET` with at least 32 characters.
3. Run `npm install`.
4. Apply `apps/api/db/schema.sql`, then `apps/api/db/exams.sql` to a development database.
5. Optionally apply `apps/api/db/seed.sql` to create the starter subject catalogue.
6. Run `npm run dev`.

Web: http://localhost:5173  
API health: http://localhost:4000/api/health

## Administrator setup
Public registration always creates a `student` role. Never expose an admin-role choice in public signup. After creating your own account, promote the intended administrator directly in the trusted database console:

```sql
UPDATE users SET role = 'admin' WHERE email = 'your-admin-email@example.com';
```

Sign out and sign in again to receive a token containing the administrator role. Keep database access restricted; do not commit administrator credentials.

## Implemented application flows
- Student registration, sign-in and sign-out.
- Student progress from saved practice attempts and submitted exam answers.
- Database-backed timed exams selected from published questions; answer correctness and score are calculated by the API, not the browser.
- Admin-only overview, subject/chapter/question authoring and publish/unpublish controls.
- Exam history for each signed-in student.

## Scripts
- `npm run dev` — web and API.
- `npm run typecheck` — TypeScript checks.
- `npm run test` — automated API and web tests.
- `npm run build` — production web build.

## Security, AI and offline status
- Never commit credentials or API keys. Configure a strong JWT secret in the deployment environment.
- The browser stores the bearer token in tab-scoped `sessionStorage`; use HTTPS in deployed environments.
- AI tutor is still setup-required until a provider adapter, key management, usage limits and safety tests are implemented.
- Current service-worker caching covers the app shell only. Downloadable question packs, offline answer storage and conflict-safe background synchronization are not yet implemented.
- Starter content and any generated practice questions are not official past-exam questions. Verify content against the applicable Ethiopian curriculum/blueprint and label its source and year before publication.

## Deployment
No deployment has been configured or performed. Do not merge or deploy without explicit owner approval.
