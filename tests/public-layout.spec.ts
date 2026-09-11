import { expect, test, type Page } from '@playwright/test'

async function openSurveyStep(page: Page, step: 1 | 2, locale: 'ko' | 'ja' = 'ko') {
  await page.goto('/')
  if (locale === 'ja') await page.getByRole('button', { name: '日本語' }).click()
  await page.getByRole('button', { name: locale === 'ja' ? '相談を始める' : '시작하기' }).click()
  if (step === 2) {
    await page.getByRole('checkbox').first().check()
    await page.getByRole('button', { name: locale === 'ja' ? '次へ' : '다음' }).click()
  }
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const root = document.scrollingElement ?? document.documentElement
    const nodes = [root, document.body, ...document.querySelectorAll('.shell, .survey-page, .choice-grid, .choice-card')]
    return nodes.map(node => ({
      className: node instanceof HTMLElement ? node.className : node.nodeName,
      overflow: node.scrollWidth - node.clientWidth,
    })).filter(item => item.overflow > 1)
  })
  expect(overflow, JSON.stringify(overflow)).toEqual([])
}

test('survey Q2 stays inside the mobile portrait viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSurveyStep(page, 2)
  await expect(page.getByRole('heading', { name: '어떤 변화를 기대하시나요?' })).toBeVisible()
  await assertNoHorizontalOverflow(page)
})

test('survey Q2 stays inside a landscape phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await openSurveyStep(page, 2)
  await assertNoHorizontalOverflow(page)
})

test('Japanese Q2 choice labels wrap instead of overflowing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSurveyStep(page, 2, 'ja')
  await expect(page.getByRole('heading', { name: 'どのような変化をご希望ですか？' })).toBeVisible()
  await assertNoHorizontalOverflow(page)
})

async function assertLastCardClearOfFooter(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const gap = await page.evaluate(() => {
    const last = document.querySelector('.choice-card:last-child')?.getBoundingClientRect()
    const footer = document.querySelector('.survey-actions')?.getBoundingClientRect()
    if (!last || !footer) return -999
    return Math.round(footer.top - last.bottom)
  })
  expect(gap).toBeGreaterThanOrEqual(0)
}

test('sticky survey footer does not cover the last Q2 choice card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSurveyStep(page, 2)
  await assertLastCardClearOfFooter(page)
})

test('sticky survey footer leaves the last Q1 card visible on a short landscape iPad', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await openSurveyStep(page, 1)
  await assertLastCardClearOfFooter(page)
})

test('moving to Q2 keeps the question heading fully below the demo notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSurveyStep(page, 1)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.getByRole('checkbox').first().check()
  await page.getByRole('button', { name: '다음' }).click()
  const heading = page.getByRole('heading', { name: '어떤 변화를 기대하시나요?' })
  await expect(heading).toBeFocused()
  const visibility = await page.evaluate(() => {
    const notice = document.querySelector('.demo-notice')?.getBoundingClientRect()
    const title = document.querySelector('.survey-heading h1')?.getBoundingClientRect()
    if (!notice || !title) return { ok: false, top: 0, noticeBottom: 0 }
    return { ok: title.top >= notice.bottom - 1 && title.bottom > notice.bottom, top: title.top, noticeBottom: notice.bottom }
  })
  expect(visibility.ok, JSON.stringify(visibility)).toBe(true)
})
