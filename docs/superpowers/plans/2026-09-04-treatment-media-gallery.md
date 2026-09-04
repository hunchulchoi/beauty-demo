# Treatment Media Gallery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let staff publish treatment galleries, YouTube/Vimeo links, and multiple Before & After sets through the existing versioned CMS.

**Architecture:** Extend `Treatment` with backward-compatible media arrays validated by the shared configuration schema. Keep images in the existing authenticated MinIO upload path, normalize external video links through one shared pure parser, and split admin/customer media rendering into focused components so the current treatment editor and detail dialog remain understandable.

**Tech Stack:** React 19, TypeScript, Zod, Express, Multer, MinIO/S3, Vitest, Testing Library, Playwright

**Spec:** `docs/superpowers/specs/2026-09-04-treatment-media-gallery-design.md`

## Global Constraints

- Gallery images are limited to 10 per treatment.
- YouTube/Vimeo links are limited to 5 per treatment; video files are not uploaded.
- Before & After sets are limited to 10 per treatment.
- Existing schema-version-1 configurations without media fields parse to empty arrays.
- Removing media from a treatment removes only the configuration reference, not the stored MinIO object.
- External video players are not created until the customer selects play.
- All interactive controls have a minimum 44px touch target and the page must not overflow at 1194×834 or 834×1194.

---

### Task 1: Backward-compatible media configuration

**Files:**
- Modify: `src/types.ts`
- Modify: `src/shared/app-config.ts`
- Modify: `src/data/treatments.ts`
- Modify: `src/admin/treatment-editor.ts`
- Test: `src/shared/app-config.test.ts`
- Test: `src/admin/treatment-editor.test.ts`

**Interfaces:**
- Produces: `TreatmentGalleryImage`, `TreatmentVideo`, and `BeforeAfterSet`
- Produces: `Treatment.gallery`, `Treatment.videos`, and `Treatment.beforeAfter`
- Produces: `moveMediaItem<T>(items: T[], index: number, delta: -1 | 1): T[]`
- Produces: `removeMediaItem<T>(items: T[], id: string): T[]`

- [ ] **Step 1: Write failing legacy and constraint tests**

```ts
it('defaults missing treatment media arrays for legacy configs', () => {
  const legacy = structuredClone(defaultAppConfig) as any
  delete legacy.treatments[0].gallery
  delete legacy.treatments[0].videos
  delete legacy.treatments[0].beforeAfter
  expect(parseAppConfig(legacy).treatments[0]).toEqual(expect.objectContaining({ gallery: [], videos: [], beforeAfter: [] }))
})

it('rejects media beyond the published limits', () => {
  const invalid = structuredClone(defaultAppConfig)
  invalid.treatments[0].gallery = Array.from({ length: 11 }, (_, index) => ({ id: `g-${index}`, image: `/g-${index}.jpg`, alt: text(`사진 ${index}`) }))
  expect(() => parseAppConfig(invalid)).toThrow()
})
```

- [ ] **Step 2: Run tests and verify RED**

Run: `npm test -- --run src/shared/app-config.test.ts src/admin/treatment-editor.test.ts`

Expected: FAIL because treatment media fields and helpers do not exist.

- [ ] **Step 3: Add the typed media schema and immutable list helpers**

```ts
export type TreatmentGalleryImage = { id: string; image: string; alt: LocalizedText }
export type TreatmentVideo = { id: string; provider: 'youtube' | 'vimeo'; url: string; title: LocalizedText }
export type BeforeAfterSet = { id: string; beforeImage: string; afterImage: string; caption: LocalizedText; disclaimer: LocalizedText }

gallery: z.array(galleryImageSchema).max(10).default([]),
videos: z.array(videoSchema).max(5).default([]),
beforeAfter: z.array(beforeAfterSchema).max(10).default([]),
```

Add `superRefine` checks that reject duplicate IDs inside each treatment media collection. Initialize all three arrays in seeded, newly-created, and duplicated treatments.

- [ ] **Step 4: Re-run focused tests and verify GREEN**

Run: `npm test -- --run src/shared/app-config.test.ts src/admin/treatment-editor.test.ts`

Expected: all focused tests pass.

- [ ] **Step 5: Commit the model boundary**

```bash
git add src/types.ts src/shared/app-config.ts src/shared/app-config.test.ts src/data/treatments.ts src/admin/treatment-editor.ts src/admin/treatment-editor.test.ts
git commit -m "feat: add treatment media configuration"
```

### Task 2: Safe YouTube and Vimeo URL normalization

**Files:**
- Create: `src/shared/video-url.ts`
- Test: `src/shared/video-url.test.ts`
- Modify: `src/shared/app-config.ts`

**Interfaces:**
- Produces: `parseTreatmentVideoUrl(value: string): { provider: 'youtube' | 'vimeo'; canonicalUrl: string; embedUrl: string; thumbnailUrl: string | null }`
- Consumes: the parser from the treatment video Zod refinement

- [ ] **Step 1: Write failing table-driven URL tests**

```ts
it.each([
  ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
  ['https://youtu.be/dQw4w9WgXcQ', 'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
  ['https://youtube.com/shorts/dQw4w9WgXcQ', 'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
  ['https://vimeo.com/123456789', 'vimeo', 'https://vimeo.com/123456789'],
])('normalizes %s', (url, provider, canonicalUrl) => {
  expect(parseTreatmentVideoUrl(url)).toEqual(expect.objectContaining({ provider, canonicalUrl }))
})

it.each(['javascript:alert(1)', 'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', 'https://vimeo.com/not-a-number'])('rejects %s', url => {
  expect(() => parseTreatmentVideoUrl(url)).toThrow('unsupported_video_url')
})
```

- [ ] **Step 2: Run tests and verify RED**

Run: `npm test -- --run src/shared/video-url.test.ts`

Expected: FAIL with a missing module or function.

- [ ] **Step 3: Implement exact-host parsing and canonical outputs**

```ts
export function parseTreatmentVideoUrl(value: string): ParsedTreatmentVideoUrl {
  const url = new URL(value)
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  // Accept exact youtube.com, youtu.be, and vimeo.com hosts only.
  // Extract an 11-character YouTube ID or numeric Vimeo ID, then construct fixed HTTPS URLs.
  throw new Error('unsupported_video_url')
}
```

The implementation must reject credentials, non-HTTPS protocols, unexpected path segments, missing IDs, fragments carrying alternate IDs, and hosts that only end with a trusted hostname.

- [ ] **Step 4: Use the parser in configuration validation and verify GREEN**

Run: `npm test -- --run src/shared/video-url.test.ts src/shared/app-config.test.ts`

Expected: valid links parse and malicious or malformed links fail configuration validation.

- [ ] **Step 5: Commit the URL boundary**

```bash
git add src/shared/video-url.ts src/shared/video-url.test.ts src/shared/app-config.ts src/shared/app-config.test.ts
git commit -m "feat: validate treatment video links"
```

### Task 3: Purpose-aware image upload contract

**Files:**
- Modify: `server/assets.ts`
- Modify: `server/assets.test.ts`
- Modify: `server/app.ts`
- Modify: `server/app.test.ts`
- Modify: `src/admin/api.ts`

**Interfaces:**
- Produces: `AssetPurpose = 'cover' | 'gallery' | 'before' | 'after'`
- Produces: `uploadTreatmentImage(file: File, purpose: AssetPurpose): Promise<{ publicUrl: string }>`
- Maintains: JPEG, PNG, WebP and 10MB validation for every purpose

- [ ] **Step 1: Write failing API and storage tests**

```ts
it.each(['cover', 'gallery', 'before', 'after'])('stores an allowed %s image purpose', async purpose => {
  const asset = await uploadImage(file(), { ...dependencies, purpose })
  expect(asset.objectKey).toContain(`/`)
})

it('rejects an unknown upload purpose', async () => {
  const response = await agent.post('/api/admin/assets').field('purpose', 'avatar').attach('image', image)
  expect(response.status).toBe(400)
})
```

- [ ] **Step 2: Run tests and verify RED**

Run: `npm test -- --run server/assets.test.ts server/app.test.ts`

Expected: FAIL because the purpose is not accepted or validated.

- [ ] **Step 3: Thread the validated purpose through the existing upload path**

```ts
export type AssetPurpose = 'cover' | 'gallery' | 'before' | 'after'

export async function uploadTreatmentImage(file: File, purpose: AssetPurpose) {
  const body = new FormData()
  body.append('purpose', purpose)
  body.append('image', file)
  return json(await fetch('/api/admin/assets', { method: 'POST', body }))
}
```

Use purpose-specific object-key folders while preserving randomized IDs, persisted Asset metadata, file-type checks, and size checks.

- [ ] **Step 4: Re-run focused tests and verify GREEN**

Run: `npm test -- --run server/assets.test.ts server/app.test.ts`

Expected: all upload-purpose, authentication, type, and size checks pass.

- [ ] **Step 5: Commit the upload contract**

```bash
git add server/assets.ts server/assets.test.ts server/app.ts server/app.test.ts src/admin/api.ts
git commit -m "feat: support treatment media upload purposes"
```

### Task 4: Staff media editor

**Files:**
- Create: `src/admin/TreatmentMediaSettings.tsx`
- Create: `src/admin/treatment-media-settings.css`
- Modify: `src/admin/TreatmentSettings.tsx`
- Modify: `src/admin/AdminApp.tsx`
- Modify: `src/admin/treatment-editor.ts`
- Test: `src/admin/AdminApp.test.tsx`

**Interfaces:**
- Consumes: media arrays and helpers from Task 1
- Consumes: `parseTreatmentVideoUrl` from Task 2
- Consumes: purpose-aware upload API from Task 3
- Produces: `<TreatmentMediaSettings treatment locale onChange upload setStatus />`

- [ ] **Step 1: Write failing staff interaction tests**

```tsx
await user.upload(screen.getByLabelText('갤러리 이미지 추가'), [firstImage, secondImage])
expect(await screen.findAllByRole('img', { name: /갤러리 미리보기/ })).toHaveLength(2)

await user.type(screen.getByLabelText('영상 주소'), 'https://youtu.be/dQw4w9WgXcQ')
await user.type(screen.getByLabelText('영상 제목'), '울쎄라 소개')
await user.click(screen.getByRole('button', { name: '영상 추가' }))
expect(screen.getByText('YouTube')).toBeVisible()

await user.click(screen.getByRole('button', { name: 'Before & After 세트 추가' }))
await user.upload(screen.getByLabelText('세트 1 Before 이미지'), beforeImage)
await user.upload(screen.getByLabelText('세트 1 After 이미지'), afterImage)
```

Assert that `초안 저장` sends stable IDs, ordered arrays, normalized video URLs, localized text, and both comparison URLs. Add separate cases for the maximum-count disabled state, duplicate video error, partial upload failure, removal, and keyboard-accessible ordering controls.

- [ ] **Step 2: Run the admin tests and verify RED**

Run: `npm test -- --run src/admin/AdminApp.test.tsx`

Expected: FAIL because the media controls are absent.

- [ ] **Step 3: Implement the isolated editor component**

```tsx
type TreatmentMediaSettingsProps = {
  treatment: Treatment
  locale: Locale
  onChange: (treatment: Treatment) => void
  upload: (file: File, purpose: AssetPurpose) => Promise<string>
  setStatus: (message: string) => void
}
```

Upload selected gallery files sequentially, append only successful URLs, preserve failed filenames in an inline recovery message, and disable only the operation in progress. Render gallery, video, and comparison editors as distinct sections without nested modal workflows.

- [ ] **Step 4: Add responsive, complete control states**

Define 44px controls, 16px form inputs, loading/disabled/error/empty states, text wrapping, `min-width: 0`, portrait stacking, visible focus treatment, and image aspect ratios in `treatment-media-settings.css`. Preserve the existing warm admin visual system.

- [ ] **Step 5: Re-run focused tests and verify GREEN**

Run: `npm test -- --run src/admin/AdminApp.test.tsx src/admin/treatment-editor.test.ts`

Expected: all editor interactions and existing treatment/package flows pass.

- [ ] **Step 6: Commit the staff editor**

```bash
git add src/admin/TreatmentMediaSettings.tsx src/admin/treatment-media-settings.css src/admin/TreatmentSettings.tsx src/admin/AdminApp.tsx src/admin/treatment-editor.ts src/admin/AdminApp.test.tsx
git commit -m "feat: add treatment media editor"
```

### Task 5: Customer gallery, video, and Before & After sections

**Files:**
- Create: `src/TreatmentMedia.tsx`
- Create: `src/treatment-media.css`
- Modify: `src/App.tsx`
- Test: `src/App.test.tsx`

**Interfaces:**
- Consumes: `Treatment` media arrays and `parseTreatmentVideoUrl`
- Produces: `<TreatmentMedia treatment locale />`
- Guarantees: no iframe exists until its matching play button is selected

- [ ] **Step 1: Write failing customer behavior tests**

```tsx
expect(screen.queryByRole('heading', { name: '갤러리' })).not.toBeInTheDocument()

renderDetail(treatmentWithMedia)
await user.click(screen.getByRole('button', { name: '두 번째 이미지 보기' }))
expect(screen.getByRole('img', { name: '두 번째 시술 사진' })).toHaveAttribute('src', '/gallery-2.jpg')

expect(screen.queryByTitle('시술 소개 영상')).not.toBeInTheDocument()
await user.click(screen.getByRole('button', { name: '시술 소개 영상 재생' }))
expect(screen.getByTitle('시술 소개 영상')).toHaveAttribute('src', expect.stringContaining('youtube-nocookie.com/embed/'))

expect(screen.getByText('Before')).toBeVisible()
expect(screen.getByText('After')).toBeVisible()
```

- [ ] **Step 2: Run customer tests and verify RED**

Run: `npm test -- --run src/App.test.tsx`

Expected: FAIL because customer media sections do not exist.

- [ ] **Step 3: Implement the customer media component**

Build a large active gallery image with labeled thumbnail buttons, consent-based video player activation, and equal-width fixed Before/After figures. Use the configured localized alt text, title, caption, and disclaimer. Return `null` when all media arrays are empty.

- [ ] **Step 4: Place media sections in the approved detail order**

Insert `<TreatmentMedia>` after the treatment introduction and before benefits, recommendation target, packages, and selection controls. Do not change anonymous selection submission fields.

- [ ] **Step 5: Re-run focused tests and verify GREEN**

Run: `npm test -- --run src/App.test.tsx src/App.visibility.test.tsx`

Expected: media and existing customer journey tests pass.

- [ ] **Step 6: Commit the customer experience**

```bash
git add src/TreatmentMedia.tsx src/treatment-media.css src/App.tsx src/App.test.tsx src/App.visibility.test.tsx
git commit -m "feat: show treatment media in customer details"
```

### Task 6: End-to-end verification and deployment evidence

**Files:**
- Modify: `tests/admin.spec.ts`
- Modify: `tests/mvp.spec.ts`
- Create: `docs/qa/2026-09-04-treatment-media-gallery-verification.md`

**Interfaces:**
- Verifies: staff configuration through customer rendering at target iPad sizes

- [ ] **Step 1: Add an admin-to-customer browser scenario**

Use intercepted authenticated APIs to upload two gallery images, register one YouTube URL, configure one complete Before & After set, save the draft, and render the resulting published config in the customer detail. Assert no horizontal document overflow at 1194×834 and 834×1194.

- [ ] **Step 2: Run complete automated verification**

Run:

```bash
npm test -- --run
npm run build
npm run build:server
npm run test:e2e
git diff --check
```

Expected: every command exits zero with no failed tests or TypeScript errors.

- [ ] **Step 3: Perform one bounded visual inspection pass**

Capture the staff media editor and customer detail at both target iPad sizes. Check text expansion, image cropping, fixed comparison sizing, video activation, disabled limits, focus visibility, and 44px controls. Apply one defect batch and run the affected tests once more.

- [ ] **Step 4: Record exact evidence**

Write command results, test counts, viewport results, upload constraints, and external-player behavior to `docs/qa/2026-09-04-treatment-media-gallery-verification.md`.

- [ ] **Step 5: Commit verification artifacts**

```bash
git add tests/admin.spec.ts tests/mvp.spec.ts docs/qa/2026-09-04-treatment-media-gallery-verification.md
git commit -m "test: verify treatment media workflow"
```
