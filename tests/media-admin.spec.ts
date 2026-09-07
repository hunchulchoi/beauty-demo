import { expect, test } from '@playwright/test'
import { defaultAppConfig } from '../src/shared/app-config'

const localized = (value: string) => ({ ko: value, en: value, ja: value, zh: value })

function addSeedGallery(config: typeof defaultAppConfig, count: number) {
  config.treatments[0].gallery = Array.from({ length: count }, (_, index) => ({
    id: `seed-gallery-${index + 1}`,
    image: `/seed-gallery-${index + 1}.jpg`,
    alt: localized(`기존 갤러리 ${index + 1}`),
  }))
}

async function completeConsultationToCatalog(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '시작하기' }).click()
  await page.getByRole('checkbox', { name: /리프팅/ }).click()
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('checkbox', { name: /탄력 개선/ }).click()
  await page.getByRole('button', { name: '추천 결과 보기' }).click()
  await page.getByRole('button', { name: '전체 메뉴 보기' }).click()
}

test('administrator publishes uploaded media and the customer sees it in the full-size detail', async ({ page }) => {
  const initial = structuredClone(defaultAppConfig)
  addSeedGallery(initial, 8)
  let draft: typeof defaultAppConfig | null = null
  let published: typeof defaultAppConfig = initial
  let nextVersion = 7
  const uploadPurposes: string[] = []

  await page.route('**/api/admin/session', route => route.fulfill({ status: 204 }))
  await page.route('**/api/admin/config/publish', async route => {
    expect(route.request().method()).toBe('POST')
    expect((await route.request().postDataJSON()).version).toBe(nextVersion)
    expect(draft).not.toBeNull()
    published = structuredClone(draft!)
    await route.fulfill({ json: { version: nextVersion, status: 'published', config: published } })
  })
  await page.route('**/api/admin/config', async route => {
    if (route.request().method() === 'PUT') {
      const body = await route.request().postDataJSON()
      draft = body.config
      nextVersion += 1
      return route.fulfill({ json: { version: nextVersion, status: 'draft', config: draft } })
    }
    return route.fulfill({ json: { draft: null, published: { version: 7, status: 'published', config: initial } } })
  })
  await page.route('**/api/admin/assets', async route => {
    const postData = route.request().postData() ?? ''
    const purpose = postData.match(/(?:^|\r\n)Content-Disposition: form-data; name="purpose"\r\n\r\n([^\r\n]*)\r\n/)?.[1]
    const filename = postData.match(/(?:^|\r\n)Content-Disposition: form-data; name="image"; filename="([^"]+)"/)?.[1]
    expect(['gallery', 'before', 'after']).toContain(purpose)
    expect(filename).toMatch(/^image-[a-d]\.webp$/)
    uploadPurposes.push(purpose as string)
    await route.fulfill({ json: { publicUrl: `/uploaded-${purpose}-${uploadPurposes.length}.webp` } })
  })
  await page.route('**/{seed-gallery-*.jpg,uploaded-*.webp}', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#bda38f"/><circle cx="180" cy="160" r="100" fill="#ead4c1"/></svg>',
  }))
  await page.route('**/api/public/config', route => route.fulfill({ json: { source: 'database', version: nextVersion, config: published } }))

  await page.setViewportSize({ width: 1194, height: 834 })
  await page.goto('/admin')
  await page.getByLabel('관리자 비밀번호').fill('test-password')
  await page.getByRole('button', { name: '로그인' }).click()
  await page.getByRole('button', { name: '시술·패키지' }).click()

  await page.getByLabel('갤러리 이미지 추가').setInputFiles([
    { name: 'image-a.webp', mimeType: 'image/webp', buffer: Buffer.from('image-a') },
    { name: 'image-b.webp', mimeType: 'image/webp', buffer: Buffer.from('image-b') },
  ])
  await expect(page.getByText('10 / 10')).toBeVisible()
  await expect(page.getByLabel('갤러리 이미지 추가')).toBeDisabled()

  await page.getByLabel('영상 주소').fill('https://youtu.be/dQw4w9WgXcQ')
  await page.getByLabel('영상 제목').fill('상담 전 시술 소개')
  await page.getByRole('button', { name: '영상 추가' }).click()
  await expect(page.getByText('YouTube', { exact: true })).toBeVisible()
  const providerLabel = page.locator('.video-provider strong').first()
  await expect(providerLabel).toHaveText('YouTube')
  const providerBounds = await providerLabel.boundingBox()
  expect(providerBounds?.width).toBeGreaterThanOrEqual(64)
  await expect(providerLabel).toHaveCSS('white-space', 'nowrap')

  await page.getByRole('button', { name: 'Before & After 세트 추가' }).click()
  await page.getByLabel('세트 1 Before 이미지').setInputFiles({ name: 'image-c.webp', mimeType: 'image/webp', buffer: Buffer.from('image-c') })
  await page.getByLabel('세트 1 After 이미지').setInputFiles({ name: 'image-d.webp', mimeType: 'image/webp', buffer: Buffer.from('image-d') })
  for (const [language, caption, disclaimer] of [
    ['한국어', '개인별 상태를 고려한 사례입니다', '촬영 조건과 결과는 개인마다 다를 수 있습니다'],
    ['English', 'An individualized reference case', 'Conditions and results vary by individual'],
    ['日本語', '個別の状態を考慮した事例です', '撮影条件と結果には個人差があります'],
    ['中文', '结合个人状态的案例', '拍摄条件和结果因人而异'],
  ]) {
    await page.getByRole('tab', { name: language }).click()
    await page.getByLabel(new RegExp(`세트 1 ${language} 설명`)).fill(caption)
    await page.getByLabel(new RegExp(`세트 1 ${language} 촬영 조건 및 안내`)).fill(disclaimer)
  }
  await page.getByLabel('세트 1 사용 동의 확인').check()
  await expect(page.getByText('게시 준비됨')).toBeVisible()
  await page.screenshot({ path: 'docs/qa/evidence/treatment-media-gallery/admin-1194x834.png', fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.setViewportSize({ width: 834, height: 1194 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'docs/qa/evidence/treatment-media-gallery/admin-834x1194.png', fullPage: true })
  await page.setViewportSize({ width: 1194, height: 834 })

  await page.getByRole('button', { name: '초안 저장' }).click()
  await expect(page.getByText(`초안 v${nextVersion} 저장됨`)).toBeVisible()
  await page.getByRole('button', { name: '게시' }).click()
  await expect(page.getByText(`v${nextVersion} 게시됨`)).toBeVisible()
  expect(uploadPurposes).toEqual(['gallery', 'gallery', 'before', 'after'])
  expect(published.treatments[0]).toMatchObject({
    gallery: expect.arrayContaining([
      expect.objectContaining({ image: '/uploaded-gallery-1.webp' }),
      expect.objectContaining({ image: '/uploaded-gallery-2.webp' }),
    ]),
    videos: [expect.objectContaining({ provider: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })],
    beforeAfter: [expect.objectContaining({ beforeImage: '/uploaded-before-3.webp', afterImage: '/uploaded-after-4.webp', consentConfirmed: true })],
  })

  await page.goto('/')
  await completeConsultationToCatalog(page)
  await page.getByRole('button', { name: /상세 보기/ }).first().click()
  const detail = page.getByRole('dialog')
  await expect(detail).toBeVisible()
  await expect(detail).toHaveClass(/detail--fullscreen/)
  await page.waitForTimeout(750)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(await detail.evaluate(element => {
    const rect = element.getBoundingClientRect()
    return rect.width >= window.innerWidth - 28 && rect.height >= window.innerHeight - 28
  })).toBe(true)
  await expect(page.getByRole('heading', { name: '갤러리' })).toBeVisible()
  await expect(page.getByText('Before & After')).toBeVisible()
  await expect(page.getByText('개인별 상태를 고려한 사례입니다')).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(0)
  await page.getByRole('button', { name: '상담 전 시술 소개 재생' }).click()
  const iframe = page.getByTitle('상담 전 시술 소개')
  await expect(iframe).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  await expect(iframe).toHaveAttribute('sandbox', /allow-scripts/)
  await expect(iframe).toHaveAttribute('referrerpolicy', 'no-referrer')
  await page.getByRole('button', { name: '닫기' }).focus()
  await expect(page.getByRole('button', { name: '닫기' })).toBeFocused()
})
