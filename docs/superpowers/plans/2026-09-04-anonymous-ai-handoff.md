# Anonymous AI Consultation Handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn an anonymous treatment selection into a stable consultation number and multilingual staff-handoff screen whose summary is generated through the deployed agy OpenAI-compatible gateway with a deterministic fallback.

**Architecture:** Keep the existing strict anonymous selection payload, resolve all prompt text from the validated server configuration, and inject a provider-neutral `ConsultationSummaryProvider` into the API. The OpenAI-compatible remote provider is wrapped by a timeout/concurrency/fallback layer; the client receives a validated receipt and stores it only in same-tab session storage for handoff refresh recovery.

**Tech Stack:** React 19, TypeScript 7, Express 5, Zod 4, Vitest, Testing Library, Playwright, Docker Compose, OpenAI-compatible HTTP API (`agy-api`).

**Spec:** `docs/superpowers/specs/2026-09-04-anonymous-ai-handoff-design.md`

## Global Constraints

- Do not add names, phone numbers, birth dates, gender, photos, free text, or consent fields.
- Do not persist consultation numbers, prompts, or model responses in PostgreSQL.
- The browser must never receive `OPENAI_API_KEY` or `CONSULTATION_NUMBER_SECRET`.
- Current deployment base URL is exactly `http://agy-api:8000/v1/`.
- Remote generation timeout defaults to 15 seconds (`OPENAI_TIMEOUT_MS`) and per-process concurrency is 2.
- LLM output is advisory summary copy only; it may not diagnose, promise results, or invent facts.
- Provider failure must not undo a successfully stored anonymous selection.
- Existing configuration version `0` continues to resolve to `defaultAppConfig`.

---

### Task 1: Receipt contract and stable consultation number

**Files:**
- Create: `src/shared/consultation-receipt.ts`
- Create: `server/consultation-number.ts`
- Test: `src/shared/consultation-receipt.test.ts`
- Test: `server/consultation-number.test.ts`

**Interfaces:**
- Produces: `ConsultationSummary`, `ConsultationReceipt`, `parseConsultationReceipt(value)`.
- Produces: `deriveConsultationNumber(submissionKey, secret): string`.

- [ ] **Step 1: Write failing receipt-schema tests**

```ts
it('accepts a provider-neutral anonymous receipt', () => {
  expect(parseConsultationReceipt({
    id: 'selection-1', consultationNumber: 'EC-7K4M2Q', summarySource: 'remote',
    summary: { headline: '상담 준비 완료', body: '탄력 개선에 관심이 있습니다.', staffNote: '의료진과 최종 계획을 확인하세요.' },
  }).consultationNumber).toBe('EC-7K4M2Q')
})

it.each([
  { name: '홍길동' }, { summarySource: 'agy' },
  { summary: { headline: 'x'.repeat(81), body: 'ok', staffNote: 'ok' } },
])('rejects unknown, provider-specific, or oversized receipt data', override => {
  expect(() => parseConsultationReceipt({ ...validReceipt, ...override })).toThrow()
})
```

- [ ] **Step 2: Run the receipt test and verify RED**

Run: `npm test -- --run src/shared/consultation-receipt.test.ts`

Expected: FAIL because `consultation-receipt.ts` does not exist.

- [ ] **Step 3: Implement the strict shared receipt schema**

Use Zod `.strict()` objects, `summarySource: z.enum(['remote', 'fallback'])`, consultation number regex `/^EC-[0-9A-HJKMNP-TV-Z]{6}$/`, and code-point length refinements implemented with `[...value].length` for 80/320/200 limits.

- [ ] **Step 4: Run the receipt test and verify GREEN**

Run: `npm test -- --run src/shared/consultation-receipt.test.ts`

Expected: all receipt tests pass.

- [ ] **Step 5: Write failing consultation-number tests**

```ts
it('derives a stable opaque Crockford Base32 display number', () => {
  const first = deriveConsultationNumber('123e4567-e89b-42d3-a456-426614174000', 's'.repeat(32))
  expect(first).toMatch(/^EC-[0-9A-HJKMNP-TV-Z]{6}$/)
  expect(deriveConsultationNumber('123e4567-e89b-42d3-a456-426614174000', 's'.repeat(32))).toBe(first)
  expect(deriveConsultationNumber('223e4567-e89b-42d3-a456-426614174000', 's'.repeat(32))).not.toBe(first)
  expect(first).not.toContain('123e4567')
})
```

- [ ] **Step 6: Run the number test and verify RED**

Run: `npm test -- --run server/consultation-number.test.ts`

Expected: FAIL because `deriveConsultationNumber` does not exist.

- [ ] **Step 7: Implement HMAC and Crockford encoding**

Use `createHmac('sha256', secret).update('consultation-number:v1\0').update(submissionKey).digest()`, encode the digest bits with alphabet `0123456789ABCDEFGHJKMNPQRSTVWXYZ`, take six characters, and prefix `EC-`.

- [ ] **Step 8: Run Task 1 tests**

Run: `npm test -- --run src/shared/consultation-receipt.test.ts server/consultation-number.test.ts`

Expected: all tests pass.

- [ ] **Step 9: Commit Task 1**

```bash
git add src/shared/consultation-receipt.ts src/shared/consultation-receipt.test.ts server/consultation-number.ts server/consultation-number.test.ts
git commit -m "feat: define anonymous consultation receipt"
```

### Task 2: Replaceable summary provider with agy fallback

**Files:**
- Create: `server/consultation-summary.ts`
- Test: `server/consultation-summary.test.ts`

**Interfaces:**
- Consumes: `ConsultationSummary` from `src/shared/consultation-receipt.ts`.
- Produces: `ConsultationSummaryInput`, `ConsultationSummaryProvider`.
- Produces: `OpenAICompatibleSummaryProvider`, `FallbackSummaryProvider`, `ResilientSummaryProvider`.

- [ ] **Step 1: Write failing fallback-localization tests**

```ts
it.each(['ko', 'en', 'ja', 'zh'] as const)('creates a bounded %s fallback from supplied facts', async locale => {
  const result = await new FallbackSummaryProvider().generate({ ...input, locale })
  expect(result.body).toContain(input.treatment.name)
  expect([...result.headline].length).toBeLessThanOrEqual(80)
  expect([...result.body].length).toBeLessThanOrEqual(320)
})
```

- [ ] **Step 2: Run and verify RED**

Run: `npm test -- --run server/consultation-summary.test.ts`

Expected: FAIL because provider classes do not exist.

- [ ] **Step 3: Implement the interface and four-locale fallback**

Keep the provider input exactly as specified. Build fallback text only from localized labels already supplied in `ConsultationSummaryInput`; do not accept arbitrary extra fields.

- [ ] **Step 4: Run fallback tests and verify GREEN**

Run: `npm test -- --run server/consultation-summary.test.ts`

- [ ] **Step 5: Write failing remote-provider contract tests**

Use a capturing fake fetch and assert:

```ts
expect(url).toBe('http://agy-api:8000/v1/chat/completions')
expect(headers.authorization).toBe('Bearer test-key')
expect(request.model).toBe('test-model')
expect(JSON.stringify(request)).not.toContain('submissionKey')
expect(JSON.stringify(request)).not.toContain('phone')
```

Return a synthetic OpenAI response whose assistant content is the three-field JSON object, then assert it is parsed through the strict shared summary schema. Add RED cases for non-2xx, invalid JSON, unknown output fields, and a response body larger than 32 KiB.

- [ ] **Step 6: Run remote-provider tests and verify RED**

Run: `npm test -- --run server/consultation-summary.test.ts`

Expected: FAIL because remote generation is not implemented.

- [ ] **Step 7: Implement the OpenAI-compatible provider**

Normalize the base URL with one trailing slash and use `new URL('chat/completions', baseUrl)`. Send a system instruction that permits only supplied facts and JSON output. Read the response through a 32 KiB bounded reader before parsing. Render no model output as HTML.

- [ ] **Step 8: Write failing resilience tests**

Test a rejected remote promise, `AbortError`, invalid response, and three simultaneous requests where the third returns fallback without invoking remote generation. Assert diagnostics receive only `{ category, durationMs }` and never input or output data.

- [ ] **Step 9: Implement timeout, concurrency, and fallback wrapper**

Give the remote provider an injected `AbortSignal`; `ResilientSummaryProvider` creates a configurable timeout (15 seconds in deployment), tracks two active calls, decrements in `finally`, and returns fallback on every remote failure or saturation.

- [ ] **Step 10: Run Task 2 tests**

Run: `npm test -- --run server/consultation-summary.test.ts`

Expected: all provider and resilience tests pass.

- [ ] **Step 11: Commit Task 2**

```bash
git add server/consultation-summary.ts server/consultation-summary.test.ts
git commit -m "feat: add replaceable consultation summary provider"
```

### Task 3: Extend the anonymous selection API

**Files:**
- Modify: `server/app.ts`
- Modify: `server/app.test.ts`
- Modify: `src/shared/selection-analytics.test.ts`

**Interfaces:**
- Consumes: `ConsultationSummaryProvider`, `deriveConsultationNumber`, and existing `ApiSelectionRepository`.
- Produces: receipt JSON from `POST /api/public/selections` while retaining 201/200 semantics.

- [ ] **Step 1: Add failing API receipt and privacy tests**

Inject a fake provider into `setup()` and assert the 201 response equals a complete receipt, the provider receives localized labels rather than IDs or request text, and the repository is upserted before `generate()` runs. Add requests containing `name`, `phone`, and `birthDate`; each must return 400 because the existing selection schema is strict.

- [ ] **Step 2: Add failing API fallback-order test**

Use a provider that returns the fallback source after repository upsert and assert the endpoint still returns 201/200. Assert repository submissions retain exactly `submissionKey`, `configVersion`, `locale`, `answers`, and `treatmentId`.

- [ ] **Step 3: Run API tests and verify RED**

Run: `npm test -- --run server/app.test.ts src/shared/selection-analytics.test.ts`

Expected: receipt assertions fail against the current `{ id }` response.

- [ ] **Step 4: Inject summary dependencies into `createApi`**

Add `summaryProvider` and `consultationNumberSecret` to `ApiDependencies`. After strict validation and `selectionRepository.upsert`, derive the number, resolve localized choice/treatment fields from `config`, call the provider, parse the returned summary, and respond with `{ id, consultationNumber, summary, summarySource }`.

- [ ] **Step 5: Preserve version-0 and error semantics**

Keep the current `configVersion === 0 ? defaultAppConfig : repository.getVersion(...)` branch and invalid-reference 400 responses. Provider failure must be absorbed by the resilient provider, not converted to `invalid_selection`.

- [ ] **Step 6: Run Task 3 tests**

Run: `npm test -- --run server/app.test.ts src/shared/selection-analytics.test.ts`

Expected: all tests pass.

- [ ] **Step 7: Commit Task 3**

```bash
git add server/app.ts server/app.test.ts src/shared/selection-analytics.test.ts
git commit -m "feat: return anonymous consultation receipts"
```

### Task 4: Server environment and deployed agy wiring

**Files:**
- Modify: `server/env.ts`
- Modify: `server/env.test.ts`
- Modify: `server/index.ts`
- Modify: `.env.example`
- Modify: `compose.yaml`

**Interfaces:**
- Consumes: provider classes from Task 2 and API dependency contract from Task 3.
- Produces: validated `OPENAI_BASE_URL`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `CONSULTATION_NUMBER_SECRET` server configuration.

- [ ] **Step 1: Write failing environment tests**

Extend the valid fixture with:

```ts
OPENAI_BASE_URL: 'http://agy-api:8000/v1/',
OPENAI_API_KEY: 'test-key',
OPENAI_MODEL: 'gemini-3.8-flash-medium',
CONSULTATION_NUMBER_SECRET: 'c'.repeat(32),
```

Assert missing/invalid base URL, empty key/model, and secrets shorter than 32 characters are rejected.

- [ ] **Step 2: Run and verify RED**

Run: `npm test -- --run server/env.test.ts`

Expected: parsed environment lacks the four new fields or accepts invalid fixtures.

- [ ] **Step 3: Add strict environment validation and provider construction**

Extend `serverEnvSchema`, build `OpenAICompatibleSummaryProvider` and `FallbackSummaryProvider` in `server/index.ts`, wrap them with `ResilientSummaryProvider`, and inject it plus `CONSULTATION_NUMBER_SECRET` into `createApi`.

- [ ] **Step 4: Update deployment configuration**

Document blank placeholders in `.env.example`. In `compose.yaml`, add `agy` to `api.networks` and declare:

```yaml
networks:
  traefik:
    external: true
    name: traefik_default
  agy:
    external: true
    name: agy_default
```

Do not attach `web` to `agy`.

- [ ] **Step 5: Run environment tests and server build**

Run: `npm test -- --run server/env.test.ts`

Run: `npm run build:server`

Expected: both exit 0.

- [ ] **Step 6: Validate rendered Compose configuration without exposing secrets**

Run: `docker compose config --services`

Run: `docker compose config --format json | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const c=JSON.parse(s);if(!c.services.api.networks.agy||c.services.web.networks.agy)process.exit(1)})"`

Expected: API has `agy`; web does not.

- [ ] **Step 7: Commit Task 4**

```bash
git add server/env.ts server/env.test.ts server/index.ts .env.example compose.yaml
git commit -m "feat: connect consultation summaries to agy gateway"
```

### Task 5: Client receipt parsing, refresh recovery, and handoff screen

**Files:**
- Modify: `src/types.ts`
- Modify: `src/lib/selection-api.ts`
- Modify: `src/lib/selection-api.test.ts`
- Modify: `src/lib/persistence.ts`
- Modify: `src/lib/persistence.test.ts`
- Modify: `src/data/content.ts`
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`
- Modify: `src/selection.css`

**Interfaces:**
- Consumes: `ConsultationReceipt` and `parseConsultationReceipt` from Task 1.
- Produces: `submitSelection(...): Promise<ConsultationReceipt>` and `handoff` screen state.

- [ ] **Step 1: Write failing selection-client contract tests**

Return receipt JSON with status 201 and 200, then assert `submitSelection` returns the parsed receipt for both. Add malformed JSON and invalid receipt cases that throw `selection_submit_failed`.

- [ ] **Step 2: Run and verify RED**

Run: `npm test -- --run src/lib/selection-api.test.ts`

Expected: current implementation returns `'created'` or `'updated'`.

- [ ] **Step 3: Implement receipt parsing in the API client**

For 200/201, parse `await response.json()` through `parseConsultationReceipt`. Preserve the stable failure error for network, status, JSON, and schema errors.

- [ ] **Step 4: Run API-client tests and verify GREEN**

Run: `npm test -- --run src/lib/selection-api.test.ts`

- [ ] **Step 5: Write failing version-2 session persistence tests**

Test version-1 migration, version-2 handoff round trip in `sessionStorage`, rejection of a handoff screen without a valid receipt, and clearing both legacy local storage plus receipt session storage for **Next guest**.

- [ ] **Step 6: Run persistence tests and verify RED**

Run: `npm test -- --run src/lib/persistence.test.ts`

- [ ] **Step 7: Implement the handoff-capable progress contract**

Add `handoff` to `Screen`. Define version-2 progress with optional strict `receipt`, migrate valid version-1 records in memory, write new progress to `sessionStorage`, remove the legacy local-storage key after migration, and make `clearProgress` clear both stores.

- [ ] **Step 8: Add failing four-locale UI journey tests**

For each locale, mock a valid receipt response, complete the survey, choose a treatment, and assert the detail modal closes and the handoff page shows the number, treatment, selected chips, summary, localized pass-to-staff instruction, and localized **Next guest**. Assert refresh from version-2 session state restores handoff. Assert **Next guest** returns to Welcome and creates a different submission UUID.

- [ ] **Step 9: Run UI tests and verify RED**

Run: `npm test -- --run src/App.test.tsx`

Expected: current UI remains in the modal and has no handoff screen.

- [ ] **Step 10: Implement the handoff transition and view**

Have `Detail` deliver the parsed receipt through `onSelected(receipt, treatment)`. Store the receipt and selected treatment ID in App state, close the modal, set `screen` to `handoff`, and render the terminal view. Add four-locale fixed copy in `content.ts`; keep `summarySource` visually hidden from guests.

- [ ] **Step 11: Style the iPad handoff view**

Use a two-column treatment-image/receipt layout above 800 px and a single column below it. Keep the consultation number at least 44 px, controls at least 48 px, respect safe-area insets and reduced motion, and avoid horizontal overflow at 768×1024 and 1024×768.

- [ ] **Step 12: Run Task 5 tests and frontend build**

Run: `npm test -- --run src/lib/selection-api.test.ts src/lib/persistence.test.ts src/App.test.tsx`

Run: `npm run build`

Expected: all tests pass and build exits 0.

- [ ] **Step 13: Commit Task 5**

```bash
git add src/types.ts src/lib/selection-api.ts src/lib/selection-api.test.ts src/lib/persistence.ts src/lib/persistence.test.ts src/data/content.ts src/App.tsx src/App.test.tsx src/selection.css
git commit -m "feat: add anonymous staff handoff screen"
```

### Task 6: End-to-end, privacy, and live agy verification

**Files:**
- Modify: `tests/mvp.spec.ts`
- Create: `tests/agy-smoke.sh`
- Modify: `package.json`
- Create: `docs/qa/2026-09-04-anonymous-ai-handoff-verification.md`

**Interfaces:**
- Consumes: deployed receipt endpoint and handoff UI from Tasks 3–5.
- Produces: repeatable mocked E2E and opt-in live-gateway smoke verification.

- [ ] **Step 1: Replace the failing modal-only E2E expectation**

Mock a complete receipt from `POST /api/public/selections`. After selecting a treatment, assert the handoff page and `EC-7K4M2Q` are visible, request keys remain exactly the existing five anonymous fields, and **Next guest** returns to Welcome.

- [ ] **Step 2: Run E2E and verify RED**

Run: `npm run test:e2e -- tests/mvp.spec.ts`

Expected: FAIL because the handoff view is not yet connected in the current baseline.

- [ ] **Step 3: Complete any E2E-only accessibility or layout fixes**

Change only behavior demonstrated by a failing E2E assertion. Do not weaken viewport, accessible-name, payload-key, or reset assertions.

- [ ] **Step 4: Run E2E and verify GREEN**

Run: `npm run test:e2e -- tests/mvp.spec.ts`

Expected: all MVP E2E tests pass in both configured iPad viewports.

- [ ] **Step 5: Add a synthetic live-gateway smoke script**

`tests/agy-smoke.sh` must call the beauty-demo public selection endpoint from the API network path with only the five existing anonymous fields, check for 200/201, validate the receipt shape with Node, and assert `summarySource` is `remote`. It must print no API key, UUID, prompt, answer labels, or model response; only `agy smoke: remote receipt received` on success.

- [ ] **Step 6: Add and run the smoke command**

Add `"test:agy": "bash tests/agy-smoke.sh"` to `package.json`.

Run: `docker compose up -d --build api web`

Run: `npm run test:agy`

Expected: `agy smoke: remote receipt received`.

- [ ] **Step 7: Run complete verification**

Run: `npm test -- --run`

Run: `npm run test:e2e`

Run: `npm run build`

Run: `npm run build:server`

Run: `git diff --check`

Expected: zero failed tests, both builds exit 0, and no whitespace errors.

- [ ] **Step 8: Request independent agy and cursor reviews**

Ask agy to audit privacy egress, prompt constraints, fallback behavior, and deployment wiring. Ask cursor to audit React journey, API compatibility, refresh/reset behavior, and iPad UX. Verify every accepted issue with a focused failing test before changing production code.

- [ ] **Step 9: Document verification evidence**

Record exact commands, test counts, build results, live-gateway result, reviewer findings and dispositions, and the fact that no PII field or LLM output is persisted in `docs/qa/2026-09-04-anonymous-ai-handoff-verification.md`.

- [ ] **Step 10: Commit Task 6**

```bash
git add tests/mvp.spec.ts tests/agy-smoke.sh package.json package-lock.json docs/qa/2026-09-04-anonymous-ai-handoff-verification.md
git commit -m "test: verify anonymous agy handoff journey"
```
