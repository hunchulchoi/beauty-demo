# Treatment and Package CMS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add staff-operated treatment and package settings with safe visibility controls and review-before-apply AI translation.

**Architecture:** Extend the versioned `AppConfig` with backward-compatible treatment visibility, keep all content changes inside the existing draft/publish repository, and add one authenticated translation endpoint behind a provider interface. Build the admin editor as a focused React component and filter hidden treatments at the public ranking boundary.

**Tech Stack:** React 19, TypeScript, Zod, Express, Vitest, Testing Library, Playwright, OpenAI-compatible agy endpoint

**Spec:** `docs/superpowers/specs/2026-09-04-treatment-package-cms-design.md`

## Global Constraints

- Existing version-1 configs without `visible` must parse as visible.
- Treatments are archived by visibility; no hard-delete action is exposed.
- AI output never overwrites editor content without explicit operator action.
- Existing draft, publish, authentication, origin, and provider environment settings remain authoritative.

---

### Task 1: Visibility-compatible config and ranking

**Files:**
- Modify: `src/types.ts`
- Modify: `src/shared/app-config.ts`
- Modify: `src/lib/recommend.ts`
- Test: `src/shared/app-config.test.ts`
- Test: `src/lib/recommend.test.ts`

**Interfaces:**
- Produces: `Treatment.visible: boolean`
- Produces: `parseAppConfig(value): AppConfig` with a default of `true`
- Produces: public ranking that returns only visible treatments

- [ ] Write failing tests proving legacy visibility defaults to true and hidden treatments do not rank.
- [ ] Run `npm test -- --run src/shared/app-config.test.ts src/lib/recommend.test.ts` and confirm those cases fail for the missing behavior.
- [ ] Add the visibility field, parser default, and visible filter.
- [ ] Re-run the focused tests and confirm they pass.

### Task 2: Treatment editor state operations

**Files:**
- Create: `src/admin/treatment-editor.ts`
- Test: `src/admin/treatment-editor.test.ts`

**Interfaces:**
- Produces: `createTreatment(config): { config: AppConfig; treatmentId: string }`
- Produces: `duplicateTreatment(config, treatmentId): { config: AppConfig; treatmentId: string }`
- Produces: `movePackage`, `addPackage`, and `removePackage`

- [ ] Write failing behavior tests for stable unique IDs, synchronized recommendation references, duplication, and package mutations.
- [ ] Run `npm test -- --run src/admin/treatment-editor.test.ts` and confirm missing-module failure.
- [ ] Implement immutable state helpers with localized defaults and a minimum-one-package guard.
- [ ] Re-run the focused tests and confirm they pass.

### Task 3: Provider-independent AI translation endpoint

**Files:**
- Create: `src/shared/treatment-translation.ts`
- Create: `server/treatment-translation.ts`
- Modify: `server/app.ts`
- Modify: `server/index.ts`
- Test: `server/treatment-translation.test.ts`
- Test: `server/app.test.ts`

**Interfaces:**
- Produces: `TreatmentTranslationInput`, `TreatmentTranslation`, and strict parsers
- Produces: `TreatmentTranslationProvider.translate(input, signal?)`
- Produces: authenticated `POST /api/admin/translations`

- [ ] Write failing schema/provider/API tests for a valid translation, malformed output, unauthenticated access, and provider failure.
- [ ] Run the focused server tests and confirm they fail for missing behavior.
- [ ] Implement the OpenAI-compatible provider using the configured agy endpoint and register the protected route.
- [ ] Re-run the focused tests and confirm they pass.

### Task 4: Admin treatment and package editor

**Files:**
- Create: `src/admin/TreatmentSettings.tsx`
- Create: `src/admin/treatment-settings.css`
- Modify: `src/admin/AdminApp.tsx`
- Modify: `src/admin/api.ts`
- Test: `src/admin/AdminApp.test.tsx`

**Interfaces:**
- Consumes: config mutation helpers from Task 2
- Consumes: `requestTreatmentTranslation(input)` from `src/admin/api.ts`
- Produces: `시술·패키지` admin view and review-before-apply translation panel

- [ ] Write failing interaction tests for editing, adding, hiding, package management, translation preview, explicit apply, and draft persistence.
- [ ] Run the focused admin tests and confirm the new controls are absent.
- [ ] Implement the master-detail editor, language tabs, status messaging, and translation review panel.
- [ ] Add responsive styles with 44px minimum controls, 16px inputs, overflow protection, empty/error/loading states, and existing visual tokens.
- [ ] Re-run the focused tests and confirm they pass.

### Task 5: Full verification and deployment readiness

**Files:**
- Modify if needed: `tests/admin.spec.ts`
- Create: `docs/qa/2026-09-04-treatment-package-cms-verification.md`

**Interfaces:**
- Verifies the complete admin-to-public workflow.

- [ ] Add an E2E path that edits a package, previews an AI translation, applies it, saves a draft, and verifies a hidden treatment is absent publicly.
- [ ] Run `npm test -- --run`, `npm run build`, `npm run build:server`, and `npm run test:e2e`.
- [ ] Inspect the admin editor at iPad landscape and portrait widths, fix the bounded defect batch, and rerun affected checks once.
- [ ] Record exact verification evidence and any fallback behavior in the QA note.
