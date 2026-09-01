# iPad Consultation MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a production-ready React MVP that guides iPad visitors through a four-language visual survey into personalized treatment recommendations and a browsable price catalog.

**Architecture:** A Vite-powered React single-page app owns a small explicit screen state machine. Localized survey and treatment records stay separate from UI components, while pure functions handle translation fallback, recommendation ranking, persistence validation, and reset behavior.

**Tech Stack:** React 19, TypeScript 5, Vite 7, Vitest, Testing Library, Playwright, plain CSS

**Spec:** `docs/superpowers/specs/2026-09-01-ipad-consultation-mvp-design.md`

## Global Constraints

- Support Korean, English, Japanese, and Simplified Chinese across every core screen and treatment record.
- Store only language and non-identifying survey progress in browser storage.
- Keep all primary touch targets at least 48×48px.
- Support iPad portrait and landscape using `100dvh` and safe-area insets without horizontal overflow.
- Use transform and opacity for motion and honor `prefers-reduced-motion`.
- Use warm ivory, espresso, sand, and restrained brass; do not use conventional medical blue, neon, or dense card grids.
- Do not add a server, database, login, admin page, personal-information form, payment, booking, CRM, EMR, or signature integration.

## File Map

- `package.json`: scripts and runtime/test dependencies.
- `vite.config.ts`, `tsconfig.json`, `index.html`: build and document shell.
- `src/types.ts`: shared locale, survey, treatment, and app-state contracts.
- `src/data/content.ts`: translated interface copy and survey choices.
- `src/data/treatments.ts`: localized treatment catalog and pricing.
- `src/lib/i18n.ts`: translation fallback.
- `src/lib/recommend.ts`: deterministic tag scoring and ranking.
- `src/lib/persistence.ts`: versioned local state parsing, saving, and clearing.
- `src/components/`: reusable brand mark, navigation, selection card, treatment card, and detail dialog.
- `src/screens/`: Welcome, Language, Survey, Results, and Catalog screens.
- `src/App.tsx`: screen-state orchestration and reset behavior.
- `src/styles.css`: design tokens, responsive layout, motion, safe areas, and focus states.
- `src/**/*.test.ts(x)`: unit and component behavior.
- `tests/mvp.spec.ts`: iPad browser journey and layout checks.

---

### Task 1: Project foundation, domain contracts, and localization

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`
- Create: `src/main.tsx`, `src/types.ts`, `src/data/content.ts`, `src/lib/i18n.ts`
- Test: `src/lib/i18n.test.ts`

**Interfaces:**
- Produces: `Locale = 'ko' | 'en' | 'ja' | 'zh'`
- Produces: `LocalizedText = Record<Locale, string>`
- Produces: `localize(value: LocalizedText, locale: Locale): string`
- Produces: `uiCopy: Record<string, LocalizedText>` and `surveySteps: SurveyStep[]`

- [ ] **Step 1: Scaffold the testable Vite application and write the failing localization test**

```ts
import { describe, expect, it } from 'vitest'
import { localize } from './i18n'

describe('localize', () => {
  it('returns the selected language and falls back to Korean', () => {
    const value = { ko: '시작', en: 'Start', ja: '', zh: '开始' }
    expect(localize(value, 'en')).toBe('Start')
    expect(localize(value, 'ja')).toBe('시작')
  })
})
```

- [ ] **Step 2: Run the focused test and confirm the red state**

Run: `npm test -- --run src/lib/i18n.test.ts`
Expected: FAIL because `./i18n` does not exist.

- [ ] **Step 3: Define contracts, four-language copy, two survey steps, and fallback behavior**

```ts
export function localize(value: LocalizedText, locale: Locale): string {
  const translated = value[locale]?.trim()
  if (translated) return translated
  if (import.meta.env.DEV) console.warn(`Missing ${locale} translation`, value)
  return value.ko
}
```

Define nine concern choices and eight goal choices with stable IDs, localized labels, and tags. Add scripts `dev`, `build`, `test`, and `test:e2e`.

- [ ] **Step 4: Install dependencies and prove the unit test and production build pass**

Run: `npm install`
Run: `npm test -- --run src/lib/i18n.test.ts`
Run: `npm run build`
Expected: localization test passes and Vite writes `dist/` without TypeScript errors.

- [ ] **Step 5: Commit the foundation**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts index.html src/main.tsx src/types.ts src/data/content.ts src/lib/i18n.ts src/lib/i18n.test.ts
git commit -m "chore: scaffold multilingual consultation app"
```

### Task 2: Treatment catalog and recommendation engine

**Files:**
- Create: `src/data/treatments.ts`
- Create: `src/lib/recommend.ts`
- Test: `src/lib/recommend.test.ts`

**Interfaces:**
- Consumes: `Locale`, `LocalizedText`, and survey tag strings from Task 1.
- Produces: `Treatment` records with `id`, `category`, localized copy, `duration`, `downtime`, `pain`, `prices`, `tags`, and `order`.
- Produces: `rankTreatments(treatments: Treatment[], selectedTags: string[]): Treatment[]`.

- [ ] **Step 1: Write deterministic ranking tests**

```ts
it('ranks treatments by matching tags then curated order', () => {
  const ranked = rankTreatments(treatments, ['lifting', 'jawline'])
  expect(ranked.slice(0, 2).map(item => item.id)).toEqual(['ultherapy-prime', 'thermage-flx'])
})

it('returns curated catalog order when no tags are selected', () => {
  expect(rankTreatments(treatments, []).map(item => item.order))
    .toEqual([...treatments].sort((a, b) => a.order - b.order).map(item => item.order))
})
```

- [ ] **Step 2: Run the recommendation tests and confirm they fail**

Run: `npm test -- --run src/lib/recommend.test.ts`
Expected: FAIL because treatment data and `rankTreatments` are missing.

- [ ] **Step 3: Add eight complete localized treatment records and minimal scoring**

```ts
export function rankTreatments(items: Treatment[], tags: string[]): Treatment[] {
  const selected = new Set(tags)
  return [...items].sort((a, b) => {
    const scoreA = a.tags.filter(tag => selected.has(tag)).length
    const scoreB = b.tags.filter(tag => selected.has(tag)).length
    return scoreB - scoreA || a.order - b.order
  })
}
```

Include Ultherapy Prime, Thermage FLX, Sofwave, Skin Botox, Pico Toning, Potenza, InMode FX, and Body Tight across lifting, skin, contour, and body categories. Every record must contain four-language description, benefits, candidate, duration, downtime, pain, and at least one KRW package price.

- [ ] **Step 4: Run ranking tests**

Run: `npm test -- --run src/lib/recommend.test.ts`
Expected: both tests pass with stable ordering.

- [ ] **Step 5: Commit catalog behavior**

```bash
git add src/data/treatments.ts src/lib/recommend.ts src/lib/recommend.test.ts
git commit -m "feat: add treatment catalog and recommendation ranking"
```

### Task 3: Versioned progress persistence

**Files:**
- Create: `src/lib/persistence.ts`
- Test: `src/lib/persistence.test.ts`

**Interfaces:**
- Consumes: `Locale` and `AppProgress` from `src/types.ts`.
- Produces: `loadProgress(storage: Storage): AppProgress | null`.
- Produces: `saveProgress(storage: Storage, progress: AppProgress): void`.
- Produces: `clearProgress(storage: Storage): void`.

- [ ] **Step 1: Write tests for valid, corrupt, and outdated saved state**

```ts
it('loads only version 1 non-identifying progress', () => {
  storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, locale: 'en', screen: 'survey', stepIndex: 1, answers: { concern: ['lifting'] } }))
  expect(loadProgress(storage)?.locale).toBe('en')
})

it('clears corrupt or outdated progress', () => {
  storage.setItem(STORAGE_KEY, '{bad json')
  expect(loadProgress(storage)).toBeNull()
  expect(storage.getItem(STORAGE_KEY)).toBeNull()
})
```

- [ ] **Step 2: Run the persistence tests and confirm failure**

Run: `npm test -- --run src/lib/persistence.test.ts`
Expected: FAIL because persistence functions are undefined.

- [ ] **Step 3: Implement strict version and shape checks**

Parse inside `try/catch`; accept only version `1`, a supported locale, a known screen, numeric step index, and string-array answers. Remove the key and return `null` for every other value. Never persist names, dates of birth, phone numbers, or free text.

- [ ] **Step 4: Run persistence and full unit suites**

Run: `npm test -- --run src/lib/persistence.test.ts`
Run: `npm test -- --run`
Expected: all unit tests pass.

- [ ] **Step 5: Commit safe local progress**

```bash
git add src/lib/persistence.ts src/lib/persistence.test.ts src/types.ts
git commit -m "feat: persist anonymous consultation progress"
```

### Task 4: Touch-first screen flow and accessible interactions

**Files:**
- Create: `src/App.tsx`
- Create: `src/components/BrandMark.tsx`, `src/components/AppHeader.tsx`, `src/components/SelectionCard.tsx`, `src/components/TreatmentCard.tsx`, `src/components/TreatmentDetail.tsx`
- Create: `src/screens/WelcomeScreen.tsx`, `src/screens/LanguageScreen.tsx`, `src/screens/SurveyScreen.tsx`, `src/screens/ResultsScreen.tsx`, `src/screens/CatalogScreen.tsx`
- Test: `src/App.test.tsx`

**Interfaces:**
- Consumes: `localize`, `uiCopy`, `surveySteps`, `treatments`, `rankTreatments`, and persistence functions.
- Produces: `App({ initialScreen?: Screen })` component with Welcome → Language → Survey → Results → Catalog flow.
- Produces: modal treatment detail closed by close button, backdrop, or Escape.

- [ ] **Step 1: Write a failing complete-journey component test**

```tsx
it('completes a Korean survey, opens catalog, and resets for a new guest', async () => {
  render(<App />)
  await user.click(screen.getByRole('button', { name: '시작하기' }))
  await user.click(screen.getByRole('button', { name: '한국어' }))
  await user.click(screen.getByRole('checkbox', { name: '리프팅' }))
  await user.click(screen.getByRole('button', { name: '다음' }))
  await user.click(screen.getByRole('checkbox', { name: '탄력 저하' }))
  await user.click(screen.getByRole('button', { name: '추천 결과 보기' }))
  expect(screen.getByText('당신을 위한 추천')).toBeVisible()
  await user.click(screen.getByRole('button', { name: '전체 메뉴 보기' }))
  expect(screen.getByRole('heading', { name: '시술 메뉴' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: '새 고객 시작' }))
  expect(screen.getByRole('button', { name: '시작하기' })).toBeVisible()
})
```

- [ ] **Step 2: Run the app test and confirm failure**

Run: `npm test -- --run src/App.test.tsx`
Expected: FAIL because the app and screens do not exist.

- [ ] **Step 3: Implement the smallest complete accessible flow**

Use buttons for navigation, checkboxes for multi-select cards, `role="dialog" aria-modal="true"` for details, `aria-current` for the active catalog category, and a disabled next action until the current survey answer is non-empty. Save progress after each state transition and call `clearProgress` when starting a new guest.

- [ ] **Step 4: Add language-switch and detail-dialog tests**

```tsx
it('switches all navigation copy to Japanese', async () => {
  render(<App />)
  await user.click(screen.getByRole('button', { name: '시작하기' }))
  await user.click(screen.getByRole('button', { name: '日本語' }))
  expect(screen.getByRole('heading', { name: '最も気になることは何ですか？' })).toBeVisible()
})

it('closes treatment detail with Escape', async () => {
  render(<App initialScreen="catalog" />)
  await user.click(screen.getAllByRole('button', { name: /詳しく見る|상세 보기/ })[0])
  expect(screen.getByRole('dialog')).toBeVisible()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
```

- [ ] **Step 5: Run component and full unit suites**

Run: `npm test -- --run src/App.test.tsx`
Run: `npm test -- --run`
Expected: all flow, localization, recommendation, and persistence tests pass.

- [ ] **Step 6: Commit the functional application**

```bash
git add src/App.tsx src/components src/screens src/App.test.tsx
git commit -m "feat: build multilingual consultation journey"
```

### Task 5: Premium responsive styling and browser verification

**Files:**
- Create: `src/styles.css`
- Create: `playwright.config.ts`, `tests/mvp.spec.ts`
- Modify: `src/main.tsx`, all component and screen files as required for styling hooks

**Interfaces:**
- Consumes: semantic components and UI state from Task 4.
- Produces: warm editorial visual system with portrait/landscape layouts and motion preferences.
- Produces: Playwright checks at `768×1024` and `1180×820`.

- [ ] **Step 1: Write failing iPad journey and overflow checks**

```ts
for (const viewport of [{ width: 768, height: 1024 }, { width: 1180, height: 820 }]) {
  test(`journey fits ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    await page.getByRole('button', { name: '시작하기' }).click()
    await page.getByRole('button', { name: '한국어' }).click()
    await page.getByRole('checkbox', { name: '리프팅' }).click()
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', viewport.width)
  })
}
```

- [ ] **Step 2: Run Playwright and confirm the unstyled or missing-browser red state**

Run: `npm run test:e2e`
Expected: FAIL before the configured preview server and finished layout are present.

- [ ] **Step 3: Implement design tokens and every responsive state**

Define CSS custom properties for ivory, espresso, sand, brass, text, muted text, 48px controls, radii, and the spring curve `cubic-bezier(0.16, 1, 0.3, 1)`. Add safe-area padding, `min-height: 100dvh`, asymmetric survey and results grids, scrollable category tabs, visible focus rings, selected checkmarks, dialog layering, image fallbacks, portrait collapse, landscape split layouts, and a reduced-motion media query that removes transitions.

- [ ] **Step 4: Run browser checks and inspect both iPad screenshots**

Run: `npm run test:e2e`
Run: `playwright-cli screenshot --viewport-size=768,1024 http://localhost:4173 /tmp/beauty-portrait.png`
Run: `playwright-cli screenshot --viewport-size=1180,820 http://localhost:4173 /tmp/beauty-landscape.png`
Expected: both journeys pass; screenshots show no clipping, tiny controls, conventional medical-blue styling, or dense equal-card grids.

- [ ] **Step 5: Run the release verification suite**

Run: `npm test -- --run`
Run: `npm run build`
Run: `npm run test:e2e`
Expected: every command exits 0.

- [ ] **Step 6: Commit the finished MVP**

```bash
git add src/styles.css src/main.tsx src/components src/screens playwright.config.ts tests/mvp.spec.ts package.json package-lock.json
git commit -m "feat: finish premium iPad consultation MVP"
```
