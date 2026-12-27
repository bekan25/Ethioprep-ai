# EthioPrep AI

AI-powered, offline-first Ethiopian Grade 12 university entrance exam preparation platform.

## Structure
- `apps/web`: React + TypeScript + Vite student PWA.
- `apps/api`: Express API, JWT authentication, PostgreSQL/Neon access.
- `apps/api/db/schema.sql`: relational schema.
- `apps/api/db/seed.sql`: starter subject catalogue.

## Local setup
Requirements: Node.js 20+ and PostgreSQL/Neon.
1. Copy `.env.example` to `.env`.
2. Set `DATABASE_URL` and a random `JWT_SECRET` with at least 32 characters.
3. Run `npm install`.
4. Apply `apps/api/db/schema.sql` to a development database; optionally apply `apps/api/db/seed.sql`.
5. Run `npm run dev`.

Web: http://localhost:5173  
API health: http://localhost:4000/api/health

## Scripts
- `npm run dev` — web and API.
- `npm run typecheck` — TypeScript checks.
- `npm run test` — automated API and web tests.
- `npm run build` — production web build.

## Security and content integrity
- Never commit credentials or API keys.
- Configure a strong JWT secret in the deployment environment.
- AI tutor remains in setup-required mode until a provider is securely configured.
- UI questions are illustrative practice content, not official past-exam questions.
- Official content must be verified against the applicable Ethiopian curriculum/blueprint and labelled with its source and year.

## Deployment
No deployment has been configured or performed. Do not merge or deploy without explicit owner approval.
