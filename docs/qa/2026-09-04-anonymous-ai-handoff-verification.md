# Anonymous AI Handoff Verification — 2026-09-04

## Verified outcome

- Choosing a treatment stores the existing five-field anonymous submission and returns an opaque `EC-XXXXXX` consultation number.
- The deployed API reaches `agy-api` through `agy_default` and returns `summarySource=remote`.
- No name, phone number, birth date, gender, free text, prompt, model response, or consultation number is added to PostgreSQL.
- The receipt is retained only in same-tab `sessionStorage` and **Next guest** creates a new session key.
- Provider errors, malformed output, timeouts, and concurrency saturation return localized fallback copy after the selection is stored.

## Evidence

- Baseline before implementation: `npm test -- --run` — 18 files, 81 tests passed.
- Final unit/integration suite: `npm test -- --run` — 23 files, 109 tests passed.
- Frontend production build: `npm run build` — passed.
- Server TypeScript build: `npm run build:server` — passed.
- Full browser suite: `npm run test:e2e` — 9 tests passed, including 768×1024, 834×1194, and 1180×820 viewports.
- Compose inspection confirmed `agy_default` is attached to `api` and not to `web`.
- `docker compose up -d --build api web` completed with both services healthy.
- A synthetic request containing only `submissionKey`, `configVersion`, `locale`, `answers`, and `treatmentId` returned a valid receipt and printed `agy smoke: remote receipt received`.
- External health endpoint returned `{ "ok": true }` after the web health check completed.
- `git diff --check` passed.

## Independent review

- agy: no blocking issues. Its session-key isolation and untrusted-admin-content prompt recommendations were reproduced with failing tests and implemented.
- cursor: initial local review stalled; the narrowed retry was blocked because external source-code egress was not approved by the execution policy. No cursor result was used as evidence.

## Operational note

The observed agy response completed just after 10 seconds. `OPENAI_TIMEOUT_MS` therefore defaults to 15000 and remains bounded to 1000–60000 milliseconds. Remote failure still returns an immediate deterministic fallback at the boundary.
