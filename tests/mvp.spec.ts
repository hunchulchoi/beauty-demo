import { expect, test } from '@playwright/test'
import { defaultAppConfig } from '../src/shared/app-config'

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
