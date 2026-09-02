# Admin Configuration Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PostgreSQL과 MinIO를 사용하는 보안 관리자 페이지에서 설문 선택지별 추천 우선순위와 시술 콘텐츠를 관리하고 고객 앱에 게시한다.

**Architecture:** 기존 Nginx 정적 웹 컨테이너 뒤에 Node/Express API 컨테이너를 추가한다. API는 PostgreSQL에 버전별 JSON 설정과 세션을 저장하고 MinIO에 이미지를 업로드하며, React의 `/admin` 화면은 인증된 API만 사용한다. 고객 앱은 공개 게시 설정을 우선 사용하고 실패 시 번들 기본값으로 복구한다.

**Tech Stack:** React 19, TypeScript, Vite, Express, PostgreSQL (`pg`), Zod, AWS SDK S3 client, Multer, Vitest, Playwright, Docker Compose, Nginx, Traefik

**Spec:** `docs/superpowers/specs/2026-09-02-admin-config-design.md`

## Global Constraints

- DB·MinIO·관리자 비밀값은 API 컨테이너에만 주입하고 Vite 번들에 포함하지 않는다.
- 관리자 세션 쿠키는 `HttpOnly`, `Secure`, `SameSite=Strict`로 발급하고 8시간 만료한다.
- 고객 공개 API 실패 시 현재 정적 콘텐츠와 추천 흐름이 계속 동작해야 한다.
- PostgreSQL 설정은 초안과 게시 버전을 구분하고 optimistic concurrency로 덮어쓰기를 방지한다.
- 이미지 업로드는 JPEG, PNG, WebP만 허용하며 최대 10MiB로 제한한다.
- 모든 기능은 테스트 실패를 먼저 확인한 뒤 최소 구현하고 각 작업마다 커밋한다.
- 사용자가 만든 `.env`, `.env.example`, `.gitignore` 변경은 보존한다.

---

### Task 1: Shared Configuration Contract and Recommendation Rules

**Files:**
- Create: `src/shared/app-config.ts`
- Create: `src/shared/app-config.test.ts`
- Modify: `src/lib/recommend.ts`
- Modify: `src/lib/recommend.test.ts`
- Modify: `src/data/content.ts`
- Modify: `src/data/treatments.ts`

**Interfaces:**
- Produces: `AppConfig`, `RecommendationMap`, `parseAppConfig(value)`, `defaultAppConfig`, `rankConfiguredTreatments(answers, config)`
- Consumes: existing `Locale`, `Answers`, `Treatment`, and survey content types

- [ ] **Step 1: Write failing contract tests**

Test that `parseAppConfig` accepts the bundled four-language content and rejects duplicate IDs, missing locale values, dangling treatment IDs, and fewer than three globally ordered treatments.

- [ ] **Step 2: Run the contract tests and verify RED**

Run: `npm test -- --run src/shared/app-config.test.ts`

Expected: FAIL because `parseAppConfig` and `defaultAppConfig` do not exist.

- [ ] **Step 3: Implement the shared contract**

Define:

```ts
export type RecommendationMap = Record<string, string[]>
export type AppConfig = {
  schemaVersion: 1
  surveySteps: SurveyStep[]
  treatments: Treatment[]
  recommendations: RecommendationMap
  globalOrder: string[]
}
export function parseAppConfig(value: unknown): AppConfig
export const defaultAppConfig: AppConfig
```

Use Zod refinements for uniqueness and reference integrity. Build `defaultAppConfig` from the existing content without changing visible copy.

- [ ] **Step 4: Write and verify failing recommendation tests**

Assert that selected option lists contribute descending points, multiple selections aggregate, ties follow `globalOrder`, and missing scores are filled from `globalOrder`.

- [ ] **Step 5: Implement configured ranking and verify GREEN**

Run: `npm test -- --run src/shared/app-config.test.ts src/lib/recommend.test.ts`

Expected: all shared contract and recommendation tests PASS.

- [ ] **Step 6: Commit checkpoint**

```bash
git add src/shared src/lib/recommend.ts src/lib/recommend.test.ts src/data/content.ts src/data/treatments.ts package.json package-lock.json
git commit -m "feat: define managed consultation configuration"
```

### Task 2: PostgreSQL Repository, Migration, and Authentication Core

**Files:**
- Create: `server/env.ts`
- Create: `server/db.ts`
- Create: `server/migrate.ts`
- Create: `server/config-repository.ts`
- Create: `server/config-repository.test.ts`
- Create: `server/auth.ts`
- Create: `server/auth.test.ts`
- Create: `server/types.ts`
- Create: `tsconfig.server.json`
- Modify: `package.json`
- Modify: `.env.example`

**Interfaces:**
- Produces: `loadServerEnv()`, `migrate(pool)`, `ConfigRepository`, `createSessionToken()`, `hashSessionToken()`, `verifyAdminPassword()`
- Consumes: `AppConfig` and `parseAppConfig` from Task 1

- [ ] **Step 1: Write failing environment and authentication tests**

Assert that missing `DATABASE_URL`, S3 fields, `ADMIN_PASSWORD`, or `ADMIN_SESSION_SECRET` fails closed; password comparison accepts only the configured password; stored session values are SHA-256 hashes rather than raw tokens.

- [ ] **Step 2: Run tests and verify RED**

Run: `npm test -- --run server/auth.test.ts server/config-repository.test.ts`

Expected: FAIL because server modules do not exist.

- [ ] **Step 3: Implement environment parsing, session primitives, and migration**

Create schema `eclat`, tables `eclat.app_config_versions`, `eclat.admin_sessions`, and `eclat.assets` with `CREATE ... IF NOT EXISTS`. Store config as JSONB and token hashes as fixed hex text.

- [ ] **Step 4: Implement repository with optimistic concurrency**

Define repository methods:

```ts
getPublished(): Promise<StoredConfig | null>
getLatestDraft(): Promise<StoredConfig | null>
saveDraft(config: AppConfig, expectedVersion: number | null): Promise<StoredConfig>
publish(draftVersion: number): Promise<StoredConfig>
createSession(tokenHash: string, expiresAt: Date): Promise<void>
getSession(tokenHash: string): Promise<AdminSession | null>
deleteSession(tokenHash: string): Promise<void>
```

Return a typed conflict error when `expectedVersion` is stale.

- [ ] **Step 5: Verify repository/auth tests GREEN**

Run: `npm test -- --run server/auth.test.ts server/config-repository.test.ts`

Expected: all tests PASS with a fake query adapter; no external DB mutation in unit tests.

- [ ] **Step 6: Add required example environment keys**

Append only key names `ADMIN_PASSWORD=` and `ADMIN_SESSION_SECRET=` to the user-owned `.env.example`; do not replace existing connection examples.

- [ ] **Step 7: Commit checkpoint**

```bash
git add server tsconfig.server.json package.json package-lock.json .env.example
git commit -m "feat: add postgres configuration repository"
```

### Task 3: Public and Authenticated Admin API

**Files:**
- Create: `server/app.ts`
- Create: `server/index.ts`
- Create: `server/app.test.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: `createApi(dependencies)`, public config endpoint, login/logout, draft save and publish endpoints
- Consumes: `ConfigRepository`, auth helpers, `parseAppConfig`, `defaultAppConfig`

- [ ] **Step 1: Write failing HTTP behavior tests**

Cover `GET /api/health`, fallback response from `GET /api/public/config`, unauthorized admin requests, successful login cookie flags, invalid login, draft save, stale version `409`, publish, logout, JSON-only state changes, and rejected cross-origin mutation requests.

- [ ] **Step 2: Run API tests and verify RED**

Run: `npm test -- --run server/app.test.ts`

Expected: FAIL because `createApi` does not exist.

- [ ] **Step 3: Implement minimal Express API**

Use dependency injection for repository and clock. Parse cookies without exposing token values, apply an in-memory IP login limiter, validate all config bodies, and return stable JSON error codes.

- [ ] **Step 4: Verify API tests GREEN**

Run: `npm test -- --run server/app.test.ts`

Expected: all API tests PASS.

- [ ] **Step 5: Commit checkpoint**

```bash
git add server/app.ts server/index.ts server/app.test.ts package.json package-lock.json
git commit -m "feat: expose secured configuration api"
```

### Task 4: Admin Login and Drag-and-Drop Rule Editor

**Files:**
- Create: `src/admin/AdminApp.tsx`
- Create: `src/admin/AdminApp.test.tsx`
- Create: `src/admin/admin.css`
- Create: `src/admin/api.ts`
- Create: `src/admin/rule-editor.ts`
- Create: `src/admin/rule-editor.test.ts`
- Modify: `src/main.tsx`
- Modify: `index.html`

**Interfaces:**
- Produces: `/admin` entry selection, authenticated editor, `reorderTreatment(map, optionId, activeId, overId)`, save/publish controls
- Consumes: admin API from Task 3 and `AppConfig` from Task 1

- [ ] **Step 1: Write failing pure reorder tests**

Assert same-list reorder, movement from unassigned to ranked, exclusion back to unassigned, no duplicates, and keyboard up/down behavior.

- [ ] **Step 2: Verify reorder tests RED, implement, and verify GREEN**

Run: `npm test -- --run src/admin/rule-editor.test.ts`

Expected after implementation: all reorder tests PASS.

- [ ] **Step 3: Write failing admin component tests**

Cover login, loading current draft, switching 1단계/2단계, selecting an option, pointer drag reorder, up/down fallback controls, dirty state, save success, conflict message, preview output, and publish confirmation.

- [ ] **Step 4: Implement the admin page**

Use native HTML Drag and Drop with touch pointer handlers for iPad, plus explicit move buttons. Keep touch targets at least 48px. Route by `window.location.pathname === '/admin'` without adding a router dependency.

- [ ] **Step 5: Verify admin tests GREEN**

Run: `npm test -- --run src/admin/AdminApp.test.tsx src/admin/rule-editor.test.ts`

Expected: all admin UI tests PASS.

- [ ] **Step 6: Commit checkpoint**

```bash
git add src/admin src/main.tsx index.html
git commit -m "feat: add admin recommendation editor"
```

### Task 5: Customer Runtime Configuration and MinIO Upload

**Files:**
- Create: `src/lib/runtime-config.ts`
- Create: `src/lib/runtime-config.test.ts`
- Create: `server/assets.ts`
- Create: `server/assets.test.ts`
- Modify: `server/app.ts`
- Modify: `src/App.tsx`
- Modify: `src/admin/AdminApp.tsx`
- Modify: `src/data/treatments.ts`

**Interfaces:**
- Produces: `loadRuntimeConfig(fetcher)`, authenticated `POST /api/admin/assets`, admin image upload and preview
- Consumes: public/admin API and `AppConfig`

- [ ] **Step 1: Write failing runtime fallback tests**

Assert valid published config is used, network failure uses `defaultAppConfig`, invalid server payload uses fallback, and fallback never blocks initial render.

- [ ] **Step 2: Implement runtime loader and verify GREEN**

Run: `npm test -- --run src/lib/runtime-config.test.ts`

Expected: all runtime loader tests PASS.

- [ ] **Step 3: Write failing upload tests**

Cover unauthenticated upload, supported MIME types, 10MiB limit, randomized safe object key, S3 failure cleanup response, and persisted asset metadata.

- [ ] **Step 4: Implement MinIO upload and admin image control**

Stream one file through Multer memory storage within the size cap, upload with AWS SDK `PutObjectCommand`, persist metadata only after success, and return the configured public URL.

- [ ] **Step 5: Wire customer app to managed config**

Replace direct static reads in the app with state initialized from `defaultAppConfig`, then asynchronously replace it with a valid published config. Existing localStorage survey state remains compatible by stable IDs.

- [ ] **Step 6: Run focused and full unit tests**

Run: `npm test -- --run`

Expected: all existing and new tests PASS.

- [ ] **Step 7: Commit checkpoint**

```bash
git add src server package.json package-lock.json
git commit -m "feat: publish managed content and minio assets"
```

### Task 6: Production Composition and End-to-End Verification

**Files:**
- Modify: `Dockerfile`
- Create: `Dockerfile.api`
- Modify: `compose.yaml`
- Modify: `nginx.conf`
- Modify: `tests/mvp.spec.ts`
- Create: `tests/admin.spec.ts`
- Create: `tests/api-smoke.sh`
- Modify: `docs/qa/2026-09-01-mvp-verification.md`

**Interfaces:**
- Produces: internal `api:3000`, Nginx `/api` proxy, API healthcheck, production admin/customer E2E
- Consumes: all earlier tasks and existing Traefik router

- [ ] **Step 1: Write failing proxy and admin E2E checks**

Admin E2E logs in, reorders one configured recommendation, saves a draft, publishes it, starts a new customer consultation, and verifies the resulting first recommendation. The test restores the original config in `finally`.

- [ ] **Step 2: Add API image and Compose build**

Build the TypeScript server into `server-dist`, run migrations before listening, inject `.env` only into `api`, keep only `web` on Traefik labels, and proxy `/api/` to `http://api:3000/api/`.

- [ ] **Step 3: Generate local admin secrets without printing them**

If absent, append cryptographically random `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` to `.env`. Store the generated login password in a root-readable local handoff file under `/tmp` for reporting once; never commit it.

- [ ] **Step 4: Run all automated verification**

Run:

```bash
npm test -- --run
npm run build
npm run build:server
npm run test:e2e
docker compose config
docker compose up -d --build
bash tests/api-smoke.sh https://eclat-demo.devfor.link
```

Expected: unit, integration, iPad customer/admin E2E, builds, API health, DB save/read, and MinIO upload smoke checks PASS.

- [ ] **Step 5: Run secret and bundle audit**

Search built assets and container environment output for the exact DB, S3, admin password, and session-secret values without printing them. Expected: no match in `dist`, Nginx image, or HTTP responses; secrets exist only in API runtime environment.

- [ ] **Step 6: Update QA evidence and commit checkpoint**

```bash
git add Dockerfile Dockerfile.api compose.yaml nginx.conf tests docs/qa package.json package-lock.json
git commit -m "feat: deploy managed admin configuration"
git push origin main
```
