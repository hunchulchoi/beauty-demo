# Anonymous Selection Analytics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 고객의 비식별 설문 답변과 최종 시술 한 건을 멱등 저장하고, 인증된 관리자에게 기간별 선택 통계를 제공한다.

**Architecture:** 고객 앱은 상담 흐름마다 UUID 제출 키를 만들고 공개 API로 답변·설정 버전·시술 ID를 보낸다. Express API는 게시 설정을 기준으로 참조를 검증한 뒤 전용 PostgreSQL 저장소에 upsert하며, 관리자 화면은 원본 행이 아닌 서버 집계만 조회한다.

**Tech Stack:** React 19, TypeScript, Express 5, PostgreSQL, Zod, Vitest, Testing Library, Playwright

**Spec:** `docs/superpowers/specs/2026-09-02-anonymous-selection-analytics-design.md`

## Global Constraints

- 한 상담 흐름에서는 한 시술만 최종 선택하며 동일 제출 키 재전송은 행을 추가하지 않고 갱신한다.
- 이름, 연락처, 생년월일, 자유 입력, IP 주소, 브라우저 식별값을 분석 데이터에 저장하지 않는다.
- 관리자 추천 테스트 모달은 선택 이벤트를 생성하지 않는다.
- 공개 저장 API는 UUID, locale, 설정 버전, 단계별 답변, 시술 참조, Origin, Content-Type, 요청 빈도를 검증한다.
- 원본 선택 이벤트의 운영 보관 기간은 12개월이다.
- 네트워크 오류가 고객의 탐색을 막지 않으며 명시적 재시도를 제공한다.
- 통계 API는 기존 관리자 세션으로 보호하고 제출 키나 원본 이벤트 목록을 반환하지 않는다.
- 모든 변경은 실패 테스트를 먼저 확인하고 기존 iPad 흐름을 회귀 검증한다.

---

### Task 1: Selection Contracts and Browser Submission State

**Files:**
- Create: `src/shared/selection-analytics.ts`
- Create: `src/shared/selection-analytics.test.ts`
- Create: `src/lib/selection-state.ts`
- Create: `src/lib/selection-state.test.ts`
- Modify: `src/lib/runtime-config.ts`
- Modify: `src/lib/runtime-config.test.ts`

**Interfaces:**
- Produces: `SelectionSubmission`, `StatisticsRange`, `SelectionStatistics`, `parseSelectionSubmission(value)`
- Produces: `loadSubmissionKey(storage, randomUUID)`, `resetSubmissionKey(storage, randomUUID)`
- Produces: runtime configuration metadata `{ config, version }`
- Consumes: `Locale`, `Answers`, `AppConfig`

- [ ] **Step 1: Write failing contract tests**

```ts
import { describe, expect, it } from 'vitest'
import { parseSelectionSubmission } from './selection-analytics'

const valid = {
  submissionKey: '123e4567-e89b-42d3-a456-426614174000',
  configVersion: 3,
  locale: 'ko',
  answers: { concern: ['lifting'], goal: ['firm'] },
  treatmentId: 'ultherapy-prime',
}

describe('selection submission contract', () => {
  it('accepts the complete anonymous payload', () => {
    expect(parseSelectionSubmission(valid)).toEqual(valid)
  })

  it.each([
    { ...valid, submissionKey: 'not-a-uuid' },
    { ...valid, answers: { concern: [], goal: ['firm'] } },
    { ...valid, answers: { concern: ['lifting', 'lifting'], goal: ['firm'] } },
    { ...valid, locale: 'fr' },
    { ...valid, treatmentId: '' },
  ])('rejects malformed anonymous payloads', value => {
    expect(() => parseSelectionSubmission(value)).toThrow()
  })
})
```

- [ ] **Step 2: Run the contract test and verify RED**

Run: `npm test -- --run src/shared/selection-analytics.test.ts`

Expected: FAIL because `selection-analytics.ts` does not exist.

- [ ] **Step 3: Implement exact shared contracts**

```ts
import { z } from 'zod'
import type { Answers, Locale } from '../types.js'

const uniqueNonEmptyIds = z.array(z.string().min(1)).min(1).refine(ids => new Set(ids).size === ids.length)
const submissionSchema = z.object({
  submissionKey: z.uuid(),
  configVersion: z.number().int().nonnegative(),
  locale: z.enum(['ko', 'en', 'ja', 'zh']),
  answers: z.object({ concern: uniqueNonEmptyIds, goal: uniqueNonEmptyIds }),
  treatmentId: z.string().min(1),
}).strict()

export type SelectionSubmission = {
  submissionKey: string
  configVersion: number
  locale: Locale
  answers: Required<Pick<Answers, 'concern' | 'goal'>>
  treatmentId: string
}
export type StatisticsRange = '7d' | '30d' | 'all'
export type CountedStat = { id: string; count: number; percentage: number }
export type SelectionStatistics = {
  total: number
  topTreatment: CountedStat | null
  treatments: CountedStat[]
  choices: Record<'concern' | 'goal', CountedStat[]>
  combinations: Array<{ choiceId: string; treatmentId: string; count: number }>
  timeline: Array<{ date: string; count: number }>
}
export const parseSelectionSubmission = (value: unknown): SelectionSubmission => submissionSchema.parse(value)
```

- [ ] **Step 4: Write failing submission-key and runtime-version tests**

```ts
it('reuses one key until reset creates a new consultation', () => {
  const randomUUID = vi.fn().mockReturnValueOnce('first').mockReturnValueOnce('second')
  expect(loadSubmissionKey(localStorage, randomUUID)).toBe('first')
  expect(loadSubmissionKey(localStorage, randomUUID)).toBe('first')
  expect(resetSubmissionKey(localStorage, randomUUID)).toBe('second')
})

it('returns the server config with its published version', async () => {
  const loaded = await loadRuntimeConfig(async () => Response.json({ source: 'database', version: 7, config: defaultAppConfig }))
  expect(loaded).toEqual({ config: defaultAppConfig, version: 7 })
})
```

- [ ] **Step 5: Implement browser key lifecycle and versioned runtime result**

Use storage key `eclat-selection-submission-v1`. `loadSubmissionKey` returns the existing non-empty value or calls `randomUUID`, stores, and returns it. `resetSubmissionKey` always replaces it. Change runtime fallback to `{ config: defaultAppConfig, version: 0 }` and update all callers.

- [ ] **Step 6: Verify Task 1 GREEN**

Run: `npm test -- --run src/shared/selection-analytics.test.ts src/lib/selection-state.test.ts src/lib/runtime-config.test.ts`

Expected: all Task 1 tests PASS.

- [ ] **Step 7: Commit Task 1**

```bash
git add src/shared/selection-analytics.ts src/shared/selection-analytics.test.ts src/lib/selection-state.ts src/lib/selection-state.test.ts src/lib/runtime-config.ts src/lib/runtime-config.test.ts
git commit -m "feat: define anonymous selection analytics contracts"
```

### Task 2: PostgreSQL Selection Repository and Retention

**Files:**
- Modify: `server/migrate.ts`
- Create: `server/selection-repository.ts`
- Create: `server/selection-repository.test.ts`
- Create: `server/prune-selections.ts`
- Modify: `server/types.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: `SelectionRepository.upsert(submission, now)`, `getStatistics(range, now)`, `deleteExpired(now)`
- Produces: `StoredSelection = SelectionSubmission & { id: string; createdAt: Date; updatedAt: Date }`
- Consumes: `QueryAdapter`, `SelectionSubmission`, `SelectionStatistics`, `StatisticsRange`

- [ ] **Step 1: Write failing migration and repository tests**

```ts
it('creates an indexed anonymous selection table', async () => {
  const query = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
  await migrate({ query })
  const sql = query.mock.calls.map(([text]) => text).join('\n')
  expect(sql).toContain('eclat.consultation_selections')
  expect(sql).toContain('submission_key UUID NOT NULL UNIQUE')
  expect(sql).not.toMatch(/name|phone|ip_address/i)
})

it('upserts one row for the same consultation key', async () => {
  const db = fakeDbReturning({ id: 'event-1', created: false })
  const result = await new SelectionRepository(db).upsert(validSubmission, now)
  expect(result).toEqual({ id: 'event-1', created: false })
  expect(db.lastQuery).toContain('ON CONFLICT (submission_key) DO UPDATE')
})

it('returns aggregate statistics without raw submission keys', async () => {
  const statistics = await repository.getStatistics('30d', now)
  expect(statistics.total).toBe(4)
  expect(statistics.treatments[0]).toEqual({ id: 'ultherapy-prime', count: 3, percentage: 75 })
  expect(JSON.stringify(statistics)).not.toContain('submissionKey')
})

it('deletes rows older than twelve months', async () => {
  expect(await repository.deleteExpired(new Date('2026-09-02T00:00:00Z'))).toBe(2)
  expect(db.lastParams).toEqual([new Date('2025-09-02T00:00:00Z')])
})
```

- [ ] **Step 2: Run repository tests and verify RED**

Run: `npm test -- --run server/selection-repository.test.ts server/deployment.test.ts`

Expected: FAIL because the table and repository do not exist.

- [ ] **Step 3: Add the migration**

Add `eclat.consultation_selections` with the columns from the spec, checks for supported locale and non-negative config version, plus indexes on `created_at`, `treatment_id`, and a GIN index on `answers`.

- [ ] **Step 4: Implement repository queries**

Use one `INSERT ... ON CONFLICT (submission_key) DO UPDATE` returning `(xmax = 0) AS created`. Implement range start as 7 days, 30 days, or no lower bound. Aggregate treatments, JSONB answer arrays, combinations, and UTC calendar dates in SQL; normalize numeric strings to numbers and calculate percentages against `total` in TypeScript.

- [ ] **Step 5: Add the retention command**

```ts
import { pool } from './db.js'
import { SelectionRepository } from './selection-repository.js'

const repository = new SelectionRepository(pool)
repository.deleteExpired(new Date())
  .then(count => console.log(`Deleted ${count} expired anonymous selection rows`))
  .finally(() => pool.end())
```

Add script: `"selections:prune": "npm run build:server && node server-dist/server/prune-selections.js"`.

- [ ] **Step 6: Verify Task 2 GREEN**

Run: `npm test -- --run server/selection-repository.test.ts server/deployment.test.ts`

Expected: migration, upsert, aggregation, and retention tests PASS.

- [ ] **Step 7: Commit Task 2**

```bash
git add server/migrate.ts server/selection-repository.ts server/selection-repository.test.ts server/prune-selections.ts server/types.ts package.json
git commit -m "feat: persist anonymous consultation selections"
```

### Task 3: Public Selection and Authenticated Statistics API

**Files:**
- Modify: `server/app.ts`
- Modify: `server/app.test.ts`
- Modify: `server/index.ts`

**Interfaces:**
- Extends `ApiDependencies` with `selectionRepository`
- Produces: `POST /api/public/selections`
- Produces: `GET /api/admin/statistics?range=7d|30d|all`
- Consumes: `parseSelectionSubmission`, `SelectionRepository`, current/published `AppConfig`

- [ ] **Step 1: Write failing HTTP behavior tests**

```ts
it('stores a valid anonymous choice and updates duplicate submissions', async () => {
  selectionRepository.upsert.mockResolvedValueOnce({ id: 'one', created: true })
    .mockResolvedValueOnce({ id: 'one', created: false })
  expect((await request(app).post('/api/public/selections').set('Origin', allowedOrigin).send(validSubmission)).status).toBe(201)
  expect((await request(app).post('/api/public/selections').set('Origin', allowedOrigin).send({ ...validSubmission, treatmentId: 'thermage-flx' })).status).toBe(200)
})

it.each([
  { ...validSubmission, configVersion: 999 },
  { ...validSubmission, treatmentId: 'missing-treatment' },
  { ...validSubmission, answers: { concern: ['missing-choice'], goal: ['firm'] } },
])('rejects references absent from the matching configuration', async body => {
  expect((await request(app).post('/api/public/selections').set('Origin', allowedOrigin).send(body)).status).toBe(400)
})

it('protects aggregate statistics with the admin session', async () => {
  expect((await request(app).get('/api/admin/statistics?range=30d')).status).toBe(401)
  const response = await authenticatedAgent.get('/api/admin/statistics?range=30d')
  expect(response.status).toBe(200)
  expect(response.body).toEqual(statisticsFixture)
})
```

- [ ] **Step 2: Run API tests and verify RED**

Run: `npm test -- --run server/app.test.ts`

Expected: new endpoint assertions FAIL with 404.

- [ ] **Step 3: Implement public request validation and reference checks**

Resolve config version `0` to `defaultAppConfig`; otherwise load the exact published version through a repository method `getVersion(version)`. Reject absent or non-published versions. Validate every answer ID within its matching step and validate `treatmentId` within `config.treatments`. Apply JSON-only, allowed-Origin, and a 60-requests-per-15-minutes in-memory IP limiter before upsert. Do not persist or log the limiter key.

- [ ] **Step 4: Implement the protected statistics endpoint**

Accept only `7d`, `30d`, or `all`, default to `30d`, invoke `selectionRepository.getStatistics(range, now())`, and return its aggregate result. Return `400 { error: 'invalid_range' }` for any other value.

- [ ] **Step 5: Wire the production repository**

Construct `SelectionRepository(pool)` in `server/index.ts` and pass it to `createApi`. Keep configuration and selection repositories separate.

- [ ] **Step 6: Verify Task 3 GREEN**

Run: `npm test -- --run server/app.test.ts server/selection-repository.test.ts`

Expected: public selection and authenticated statistics tests PASS.

- [ ] **Step 7: Commit Task 3**

```bash
git add server/app.ts server/app.test.ts server/index.ts server/config-repository.ts server/config-repository.test.ts
git commit -m "feat: expose anonymous selection analytics api"
```

### Task 4: Customer Final Treatment Selection

**Files:**
- Create: `src/lib/selection-api.ts`
- Create: `src/lib/selection-api.test.ts`
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`
- Modify: `src/data/content.ts`
- Modify: `src/styles.css`

**Interfaces:**
- Produces: `submitSelection(submission, fetcher): Promise<'created' | 'updated'>`
- Extends `Detail` with `answers`, `configVersion`, `submissionKey`, `selectedTreatmentId`, `onSelected`
- Consumes: `SelectionSubmission`, `loadSubmissionKey`, `resetSubmissionKey`

- [ ] **Step 1: Write failing client and component tests**

```ts
it('posts an anonymous selection and distinguishes create from update', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 201 }))
  expect(await submitSelection(validSubmission, fetcher)).toBe('created')
  expect(fetcher).toHaveBeenCalledWith('/api/public/selections', expect.objectContaining({ method: 'POST' }))
})

it('selects one recommended treatment with the completed survey', async () => {
  await completeKoreanSurvey(user)
  await user.click(screen.getAllByRole('button', { name: '상세 보기' })[0])
  await user.click(screen.getByRole('button', { name: '이 시술 선택' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Ultherapy Prime 선택이 저장되었습니다')
  const payload = JSON.parse(fetchMock.mock.calls.at(-1)[1].body)
  expect(payload.answers).toEqual({ concern: ['lifting'], goal: ['firm'] })
  expect(payload.treatmentId).toBe('ultherapy-prime')
  expect(payload).not.toHaveProperty('name')
})

it('keeps the modal usable and offers retry when saving fails', async () => {
  fetchMock.mockRejectedValueOnce(new Error('offline'))
  await user.click(screen.getByRole('button', { name: '이 시술 선택' }))
  expect(await screen.findByRole('button', { name: '다시 시도' })).toBeVisible()
  expect(screen.getByRole('button', { name: '닫기' })).toBeEnabled()
})
```

- [ ] **Step 2: Run customer tests and verify RED**

Run: `npm test -- --run src/lib/selection-api.test.ts src/App.test.tsx`

Expected: FAIL because selection API and CTA do not exist.

- [ ] **Step 3: Implement the selection client and localized copy**

Add localized strings for select, saving, saved, replace confirmation, failure, and retry in all four locales. `submitSelection` sends JSON, accepts only 200/201, maps these statuses to `updated`/`created`, and throws a stable error otherwise.

- [ ] **Step 4: Add selection state to the customer flow**

Keep runtime `{ config, version }`, answers, one submission key, and selected treatment ID in `App`. Pass them only into the real customer `Detail`. On reset, clear answers and create a new submission key. If a different treatment was previously selected, use a localized confirmation before submitting the replacement. Disable the CTA while pending and keep close/navigation enabled.

- [ ] **Step 5: Verify Task 4 GREEN**

Run: `npm test -- --run src/lib/selection-api.test.ts src/App.test.tsx`

Expected: creation, update, failure, retry, and anonymous payload tests PASS.

- [ ] **Step 6: Commit Task 4**

```bash
git add src/lib/selection-api.ts src/lib/selection-api.test.ts src/App.tsx src/App.test.tsx src/data/content.ts src/styles.css
git commit -m "feat: let guests choose one recommended treatment"
```

### Task 5: Admin Statistics Dashboard

**Files:**
- Create: `src/admin/statistics.tsx`
- Create: `src/admin/statistics.test.tsx`
- Modify: `src/admin/api.ts`
- Modify: `src/admin/AdminApp.tsx`
- Modify: `src/admin/AdminApp.test.tsx`
- Modify: `src/admin/admin.css`

**Interfaces:**
- Produces: `loadStatistics(range): Promise<SelectionStatistics>`
- Produces: `StatisticsDashboard({ config })`
- Consumes: `SelectionStatistics`, `StatisticsRange`, current `AppConfig` for ID-to-label mapping

- [ ] **Step 1: Write failing API and dashboard tests**

```tsx
it('loads and labels the last 30 days of aggregate statistics', async () => {
  fetchMock.mockResolvedValueOnce(Response.json(statisticsFixture))
  render(<StatisticsDashboard config={defaultAppConfig}/>)
  expect(await screen.findByText('완료 상담 4건')).toBeVisible()
  expect(screen.getByText('Ultherapy Prime')).toBeVisible()
  expect(screen.getByText('75%')).toBeVisible()
})

it('changes periods and renders a clear empty state', async () => {
  fetchMock.mockResolvedValueOnce(Response.json(statisticsFixture)).mockResolvedValueOnce(Response.json(emptyStatistics))
  render(<StatisticsDashboard config={defaultAppConfig}/>)
  await screen.findByText('완료 상담 4건')
  await user.click(screen.getByRole('button', { name: '7일' }))
  expect(await screen.findByText('선택 데이터가 아직 없습니다.')).toBeVisible()
})

it('keeps recommendation settings available when statistics fail', async () => {
  fetchMock.mockRejectedValueOnce(new Error('offline'))
  await openAuthenticatedAdmin(user)
  await user.click(screen.getByRole('button', { name: '통계' }))
  expect(await screen.findByRole('button', { name: '통계 다시 불러오기' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: '추천 설정' }))
  expect(screen.getByRole('heading', { name: '추천 설정' })).toBeVisible()
})
```

- [ ] **Step 2: Run admin tests and verify RED**

Run: `npm test -- --run src/admin/statistics.test.tsx src/admin/AdminApp.test.tsx`

Expected: FAIL because dashboard and navigation do not exist.

- [ ] **Step 3: Implement aggregate API client and dashboard states**

Fetch `/api/admin/statistics?range=${range}` with credentials. Render loading, error with retry, empty, and populated states. Map treatment and choice IDs through the current config, falling back to the raw ID only when historical content is no longer present.

- [ ] **Step 4: Implement accessible statistics views**

Use semantic headings and tables for exact values. Use CSS bars whose visible width represents percentage while the same number remains text. Render timeline, treatment ranking, concern/goal frequency, and choice-to-treatment combinations. Do not introduce a chart dependency.

- [ ] **Step 5: Add admin top-level navigation**

Add `추천 설정` and `통계` buttons after authentication. Preserve unsaved recommendation state while switching views. Do not render `RecommendationTester` inside the statistics view and do not connect it to `submitSelection`.

- [ ] **Step 6: Verify Task 5 GREEN**

Run: `npm test -- --run src/admin/statistics.test.tsx src/admin/AdminApp.test.tsx`

Expected: period, populated, empty, error, retry, and view-preservation tests PASS.

- [ ] **Step 7: Commit Task 5**

```bash
git add src/admin/statistics.tsx src/admin/statistics.test.tsx src/admin/api.ts src/admin/AdminApp.tsx src/admin/AdminApp.test.tsx src/admin/admin.css
git commit -m "feat: show anonymous selection statistics to admins"
```

### Task 6: iPad Journeys and Production Verification

**Files:**
- Modify: `tests/mvp.spec.ts`
- Modify: `tests/admin.spec.ts`
- Modify: `tests/api-smoke.sh`
- Modify: `docs/qa/2026-09-01-mvp-verification.md`

**Interfaces:**
- Consumes: customer selection endpoint and admin statistics endpoint from Tasks 3–5
- Produces: automated end-to-end proof for anonymous selection and aggregate display

- [ ] **Step 1: Write failing Playwright journeys**

Add a customer journey that completes both survey stages, opens the first recommendation, presses `이 시술 선택`, observes the saved state, and verifies the intercepted JSON contains only `submissionKey`, `configVersion`, `locale`, `answers`, and `treatmentId`. Add an admin journey that opens `통계`, changes from 30 days to 7 days, and verifies summary, ranking, and empty states at 834×1194.

- [ ] **Step 2: Run E2E and verify RED if integration is incomplete**

Run: `npm run test:e2e`

Expected: new selection/statistics journeys fail until all route fixtures and production wiring are correct.

- [ ] **Step 3: Complete route fixtures and responsive fixes**

Extend test routes with deterministic 201/200 selection responses and aggregate statistics fixtures. At 768×1024, 834×1194, and 1180×820 assert `document.documentElement.scrollWidth === document.documentElement.clientWidth`; correct only feature-related overflow, focus, and touch-target issues.

- [ ] **Step 4: Extend the API smoke test**

Create one UUID selection through the public endpoint, resend it with a different treatment, assert one logical consultation in authenticated `30d` statistics, and assert an invalid treatment returns 400. Do not print the submission payload or admin cookie.

- [ ] **Step 5: Run the full verification suite**

Run:

```bash
npm test -- --run
npm run build
npm run build:server
npm run test:e2e
bash tests/api-smoke.sh
git diff --check
```

Expected: 0 failing unit/component tests, successful client and server builds, all iPad journeys PASS, API smoke PASS, and no whitespace errors.

- [ ] **Step 6: Update the QA record with exact evidence**

Append the actual test counts and commands from Step 5, the tested viewports, confirmation that duplicate submission keys update rather than increment, and confirmation that administrator test simulations do not create events.

- [ ] **Step 7: Commit Task 6**

```bash
git add tests/mvp.spec.ts tests/admin.spec.ts tests/api-smoke.sh docs/qa/2026-09-01-mvp-verification.md
git commit -m "test: verify anonymous selection analytics journeys"
```
