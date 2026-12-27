# EthioPrep AI

An Ethiopian Grade 12 university entrance examination preparation platform.

## Architecture
- `apps/web`: React + TypeScript + Vite student PWA.
- `apps/api`: Express API, JWT authentication, PostgreSQL/Neon.
- `apps/api/db/schema.sql`: core users, subjects, chapters, questions and practice attempts.
- `apps/api/db/exams.sql`: timed examination sessions and server-graded answers.
- `apps/api/db/curriculum_questions.sql`: repeatable migration for curriculum/source metadata and editorial review.
- `apps/api/db/attempt_sync.sql`: repeatable migration for idempotent offline-attempt synchronization.
- `apps/api/db/seed.sql`: starter subject catalogue (subject rows only), based on the current Ministry fact sheet.
- `docs/curriculum-scope.md`: subject-scope reference and explicit limits; this is not a detailed exam blueprint.

## Local setup
Requirements: Node.js 20+ and PostgreSQL/Neon.
1. Copy `.env.example` to `.env`.
2. Set `DATABASE_URL`, `WEB_ORIGIN` and a random `JWT_SECRET` with at least 32 characters.
3. Run `npm install`.
4. Apply `apps/api/db/schema.sql`, then `apps/api/db/exams.sql`, then `apps/api/db/curriculum_questions.sql`, then `apps/api/db/attempt_sync.sql` to a development database.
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
- Admin-only overview, subject/chapter/question authoring, curriculum/source metadata, reviewer notes, and publish/unpublish controls. Questions remain drafts until an administrator records a review decision with their own notes; only approved questions can be published. Students can practice by subject, review their submitted exam answers and explanations after grading, and synchronize offline attempts using client-generated idempotency keys.
- Question provenance includes grade, curriculum version, language, source type and source year. `official_past_exam` labels require a source year; use them only when the official origin has been verified.
- Exam history for each signed-in student.

## Scripts
- `npm run dev` — web and API.
- `npm run typecheck` — TypeScript checks.
- `npm run test` — automated API and web tests.
- `npm run build` — production web build.

## Security, AI and offline status

The API uses Zod `4.6.7+`; the earlier Zod 3 dependency was upgraded because the current high-severity advisory affects releases below 4.6.6. CI prints the dependency audit report for verification.

AI configuration example (API server environment only): `AI_API_KEY`, `AI_MODEL=gpt-4o-mini`, `AI_BASE_URL=https://api.openai.com/v1`. Never add the key to frontend variables such as `VITE_*`.
- Never commit credentials or API keys. Configure a strong JWT secret in the deployment environment.
- The browser stores the bearer token in tab-scoped `sessionStorage`; use HTTPS in deployed environments.
- AI tutor supports an OpenAI-compatible chat-completions provider. Configure `AI_API_KEY`, `AI_BASE_URL` and `AI_MODEL` on the API server only; requests are authenticated and rate-limited. Without a key, the API clearly returns setup-required guidance instead of pretending to generate AI answers.
- Service-worker caching covers the app shell. Students can download published question packs into IndexedDB, practice while offline, queue attempts locally and synchronize them when connectivity returns. Offline attempts are graded only after they reach the server; question packs are limited to the first 100 questions per subject.
- The current starter catalogue follows the Ministry fact sheet subject streams documented in `docs/curriculum-scope.md`; it is not a detailed exam blueprint and has no verified chapter/question distribution. Starter content and generated practice questions are not official past-exam questions. The review gate records an administrator decision but does not independently verify a curriculum or official source. Verify content against the applicable Ethiopian curriculum/blueprint and retain supporting source evidence before publication.

## Deployment
No deployment has been configured or performed. Do not merge or deploy without explicit owner approval.
