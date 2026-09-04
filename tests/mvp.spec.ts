import { expect, test } from '@playwright/test'
import { defaultAppConfig } from '../src/shared/app-config'

const localized = (value: string) => ({ ko: value, en: value, ja: value, zh: value })

function mediaReadyConfig() {
  const config = structuredClone(defaultAppConfig)
  config.treatments[0].gallery = [
    { id: 'media-gallery-one', image: 'https://media.example.test/gallery-one.svg', alt: localized('첫 번째 시술 사진') },
    { id: 'media-gallery-two', image: 'https://media.example.test/gallery-two.svg', alt: localized('두 번째 시술 사진') },
  ]
  config.treatments[0].videos = [{
    id: 'media-video', provider: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: localized('시술 소개 영상'),
  }]
  config.treatments[0].beforeAfter = [{
    id: 'media-comparison',
    beforeImage: 'https://media.example.test/before.svg',
    afterImage: 'https://media.example.test/after.svg',
    caption: localized('개인별 상태를 고려한 사례입니다'),
    disclaimer: localized('촬영 조건과 결과는 개인마다 다를 수 있습니다'),
    consentConfirmed: true,
  }]
  return config
}

async function openCatalogDetail(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '시작하기' }).click()
  await page.getByRole('checkbox', { name: /리프팅/ }).click()
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('checkbox', { name: /탄력 개선/ }).click()
  await page.getByRole('button', { name: '추천 결과 보기' }).click()
  await page.getByRole('button', { name: '전체 메뉴 보기' }).click()
  await page.getByRole('button', { name: /상세 보기/ }).first().click()
}

for (const viewport of [{ width: 768, height: 1024 }, { width: 834, height: 1194 }, { width: 1180, height: 820 }]) {
  test(`complete consultation fits ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    await page.getByRole('button', { name: '시작하기' }).click()
    await page.getByRole('checkbox', { name: /리프팅/ }).click()
    await page.getByRole('button', { name: '다음' }).click()
    await page.getByRole('checkbox', { name: /탄력 개선/ }).click()
    await page.getByRole('button', { name: '추천 결과 보기' }).click()
    await expect(page.getByRole('heading', { name: '당신을 위한 추천' })).toBeVisible()
    await page.getByRole('button', { name: /상세 보기/ }).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.getByRole('button', { name: '전체 메뉴 보기' }).click()
    await expect(page.getByRole('heading', { name: '시술 메뉴' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: `test-results/ipad-${viewport.width}x${viewport.height}.png`, fullPage: true })
    await page.getByRole('button', { name: '처음부터' }).click()
    await expect(page.getByRole('button', { name: '시작하기' })).toBeVisible()
  })
}

test('treatment detail rises from the bottom', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 })
  await page.goto('/')
  await page.getByRole('button', { name: '시작하기' }).click()
  await page.getByRole('checkbox', { name: /리프팅/ }).click()
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('checkbox', { name: /탄력 개선/ }).click()
  await page.getByRole('button', { name: '추천 결과 보기' }).click()
  await page.getByRole('button', { name: '전체 메뉴 보기' }).click()
  await page.getByRole('button', { name: /상세 보기/ }).first().click()
  await page.waitForTimeout(800)

  const motion = await page.getByRole('dialog').evaluate(element => {
    const style = getComputedStyle(element)
    const rect = element.getBoundingClientRect()
    return {
      name: style.animationName,
      duration: style.animationDuration,
      centerOffset: Math.abs(rect.top + rect.height / 2 - window.innerHeight / 2),
    }
  })

  expect(motion.name).toBe('detail-sheet-enter')
  expect(motion.duration).toBe('0.7s')
  expect(motion.centerOffset).toBeLessThan(2)
})

test('treatment detail overlays the persistent demo notice', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 })
  await page.goto('/')
  await page.getByRole('button', { name: '시작하기' }).click()
  await page.getByRole('checkbox', { name: /리프팅/ }).click()
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('checkbox', { name: /탄력 개선/ }).click()
  await page.getByRole('button', { name: '추천 결과 보기' }).click()
  await page.getByRole('button', { name: /상세 보기/ }).first().click()

  const layers = await page.evaluate(() => ({
    backdrop: Number(getComputedStyle(document.querySelector('.dialog-backdrop')!).zIndex),
    notice: Number(getComputedStyle(document.querySelector('.demo-notice')!).zIndex),
  }))
  expect(layers.backdrop).toBeGreaterThan(layers.notice)
  await expect(page.getByRole('button', { name: '닫기' })).toBeVisible()
})

test('treatment video focus stays inside an inert catalog dialog and restores on close', async ({ page }) => {
  const config = structuredClone(defaultAppConfig)
  config.treatments[0].gallery = []
  config.treatments[0].beforeAfter = []
  config.treatments[0].videos = [{
    id: 'focus-video', provider: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    title: { ko: '포커스 영상', en: 'Focus video', ja: 'フォーカス動画', zh: '焦点视频' },
  }]
  await page.route('**/api/public/config', route => route.fulfill({ json: { source: 'database', version: 7, config } }))
  await page.setViewportSize({ width: 834, height: 1194 })
  await page.goto('/')
  await page.getByRole('button', { name: '시작하기' }).click()
  await page.getByRole('checkbox', { name: /리프팅/ }).click()
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('checkbox', { name: /탄력 개선/ }).click()
  await page.getByRole('button', { name: '추천 결과 보기' }).click()
  await page.getByRole('button', { name: '전체 메뉴 보기' }).click()
  const opener = page.getByRole('button', { name: /상세 보기/ }).first()
  await opener.click()
  await expect(page.locator('.catalog-page')).toHaveJSProperty('inert', true)
  await expect(page.locator('.catalog-page')).toHaveAttribute('aria-hidden', 'true')
  await page.getByRole('button', { name: '포커스 영상 재생' }).click()
  const iframe = page.getByTitle('포커스 영상')
  await expect(iframe).toBeFocused()
  await iframe.focus()

  for (let index = 0; index < 6; index++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]')
      return dialog?.contains(document.activeElement) ?? false
    })).toBe(true)
  }

  await page.getByRole('button', { name: '닫기' }).focus()
  for (let index = 0; index < 6; index++) {
    await page.keyboard.press('Shift+Tab')
    expect(await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]')
      return dialog?.contains(document.activeElement) ?? false
    })).toBe(true)
  }

  await page.getByRole('button', { name: '닫기' }).click()
  await expect(opener).toBeFocused()
  await expect(page.locator('.catalog-page')).toHaveJSProperty('inert', false)
  await expect(page.locator('.catalog-page')).not.toHaveAttribute('aria-hidden')
})

test('screen and cards use a relaxed transition pace', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 })
  await page.goto('/')
  await page.getByRole('button', { name: '시작하기' }).click()

  const motion = await page.evaluate(() => ({
    screen: getComputedStyle(document.querySelector('.screen-enter')!).animationDuration,
    card: getComputedStyle(document.querySelector('.choice-card')!).animationDuration,
  }))

  expect(motion).toEqual({ screen: '0.76s', card: '0.68s' })
})

test('saves the selected treatment with anonymous survey answers', async ({ page }) => {
  let submitted: Record<string, unknown> | undefined
  await page.route('**/api/public/selections', async route => {
    submitted = await route.request().postDataJSON()
    await route.fulfill({ status: 201, json: {
      id: 'selection-1', consultationNumber: 'EC-7K4M2Q', summarySource: 'remote',
      summary: { headline: '상담 준비가 완료되었습니다', body: 'Ultherapy Prime 상담 요약입니다.', staffNote: '의료진과 최종 계획을 확인해 주세요.' },
    } })
  })

  await page.goto('/')
  await page.getByRole('button', { name: '시작하기' }).click()
  await page.getByRole('checkbox', { name: /리프팅/ }).click()
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('checkbox', { name: /탄력 개선/ }).click()
  await page.getByRole('button', { name: '추천 결과 보기' }).click()
  await page.getByRole('button', { name: /상세 보기/ }).first().click()
  await expect(page.getByRole('button', { name: '이 시술 선택' })).toBeInViewport()
  await page.getByRole('button', { name: '이 시술 선택' }).click()

  await expect(page.getByRole('heading', { name: '상담 준비가 완료되었습니다' })).toBeVisible()
  await expect(page.getByText('EC-7K4M2Q')).toBeVisible()
  await expect(page.getByText('상담 직원에게 iPad를 전달해 주세요')).toBeVisible()
  expect(submitted).toMatchObject({
    configVersion: 0,
    locale: 'ko',
    answers: { concern: ['lifting'], goal: ['firm'] },
  })
  expect(submitted).toHaveProperty('submissionKey')
  expect(submitted).toHaveProperty('treatmentId')
  expect(Object.keys(submitted!)).toHaveLength(5)
  await page.getByRole('button', { name: '다음 고객' }).click()
  await expect(page.getByRole('button', { name: '시작하기' })).toBeVisible()
})

test('customer media detail is full-size, accessible, and contained at iPad target sizes', async ({ page }) => {
  const config = mediaReadyConfig()
  await page.route('**/api/public/config', route => route.fulfill({ json: { source: 'database', version: 11, config } }))
  await page.route('https://media.example.test/**', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#bda38f"/><circle cx="300" cy="260" r="170" fill="#ead4c1"/></svg>',
  }))

  for (const viewport of [{ width: 1194, height: 834 }, { width: 834, height: 1194 }]) {
    await page.setViewportSize(viewport)
    await page.goto('/')
    await page.evaluate(() => { sessionStorage.clear(); localStorage.clear() })
    await page.reload()
    await openCatalogDetail(page)

    const dialog = page.getByRole('dialog')
    await expect(dialog).toHaveClass(/detail--fullscreen/)
    await page.waitForTimeout(750)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const detailBounds = await dialog.evaluate(element => {
      const rect = element.getBoundingClientRect()
      return { width: rect.width, height: rect.height, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight }
    })
    expect(detailBounds.width).toBeGreaterThanOrEqual(detailBounds.viewportWidth - 28)
    expect(detailBounds.height).toBeGreaterThanOrEqual(detailBounds.viewportHeight - 28)

    const hero = page.locator('.treatment-gallery-active img')
    await expect(hero).toHaveAttribute('alt', '첫 번째 시술 사진')
    await expect(hero).toHaveAttribute('loading', 'eager')
    await expect(page.locator('.treatment-gallery-thumbnail img').first()).toHaveAttribute('loading', 'lazy')
    await expect(page.locator('.treatment-comparison img').first()).toHaveAttribute('loading', 'lazy')
    const secondGallery = page.getByRole('button', { name: '두 번째 이미지 보기' })
    await secondGallery.click()
    await expect(secondGallery).toBeFocused()
    await expect(hero).toHaveAttribute('src', 'https://media.example.test/gallery-two.svg')
    await expect(secondGallery).toHaveAttribute('aria-pressed', 'true')

    await expect(page.locator('iframe')).toHaveCount(0)
    const play = page.getByRole('button', { name: '시술 소개 영상 재생' })
    await play.click()
    const iframe = page.getByTitle('시술 소개 영상')
    await expect(iframe).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
    await expect(iframe).toHaveAttribute('sandbox', /allow-scripts/)
    await expect(iframe).toHaveAttribute('allow', /encrypted-media/)
    await expect(iframe).toHaveAttribute('referrerpolicy', 'no-referrer')
    await expect(page.getByText('Before', { exact: true })).toBeVisible()
    await expect(page.getByText('After', { exact: true })).toBeVisible()
    const mediaWidths = await page.locator('.treatment-media-section').evaluateAll(elements => elements.map(element => {
      const container = element.parentElement!.getBoundingClientRect()
      return { sectionWidth: element.getBoundingClientRect().width, containerWidth: container.width }
    }))
    expect(mediaWidths).toHaveLength(3)
    mediaWidths.forEach(({ sectionWidth, containerWidth }) => expect(sectionWidth).toBeGreaterThanOrEqual(containerWidth - 1))

    const [beforeBox, afterBox, closeBox] = await Promise.all([
      page.locator('.treatment-comparison-images > div').first().boundingBox(),
      page.locator('.treatment-comparison-images > div').nth(1).boundingBox(),
      page.getByRole('button', { name: '닫기' }).boundingBox(),
    ])
    expect(beforeBox?.width).toBeGreaterThan(0)
    expect(beforeBox?.width).toBeCloseTo(afterBox?.width ?? 0, 0)
    expect(closeBox?.width).toBeGreaterThanOrEqual(44)
    expect(closeBox?.height).toBeGreaterThanOrEqual(44)
    await page.screenshot({ path: `docs/qa/evidence/treatment-media-gallery/customer-${viewport.width}x${viewport.height}.png`, fullPage: true })
  }
})
