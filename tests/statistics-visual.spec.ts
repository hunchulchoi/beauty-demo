import { expect, test } from '@playwright/test'
import { defaultAppConfig } from '../src/shared/app-config'

test('statistics distributions and paths fit desktop, iPad and mobile', async ({ page }) => {
  const treatments = defaultAppConfig.treatments.slice(0, 5).map((t, i) => ({ id: t.id, count: 50 - i * 8, percentage: 30 - i * 4 }))
  const choices = Object.fromEntries(defaultAppConfig.surveySteps.map(s => [s.id, s.choices.slice(0, 5).map((c, i) => ({ id: c.id, count: 60 - i * 9, percentage: 60 - i * 9 }))]))
  await page.route('**/api/admin/session', r => r.fulfill({ status: 204 }))
  await page.route('**/api/admin/config', r => r.fulfill({ json: { draft: null, published: { version: 1, config: defaultAppConfig } } }))
  await page.route('**/api/admin/statistics**', r => r.fulfill({ json: { total: 170, topTreatment: treatments[0], treatments, choices, combinations: Array.from({ length: 8 }, (_, i) => ({ choiceId: defaultAppConfig.surveySteps[0].choices[i % 4].id, treatmentId: treatments[i % 5].id, count: 24 - i * 2 })), timeline: Array.from({ length: 30 }, (_, i) => ({ date: '2026-08-' + String(i + 1).padStart(2, '0'), count: i % 7 + 1 })) } }))
  await page.goto('/admin')
  await page.getByLabel('관리자 비밀번호').fill('test')
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await page.getByRole('button', { name: '통계', exact: true }).click()
  await expect(page.locator('.distribution-visual')).toHaveCount(3)
  await page.locator('.path-legend button').first().click()
  await expect(page.locator('.path-chart path').first()).toHaveAttribute('opacity', '0.85')
  for (const width of [1440, 834, 390]) {
    await page.setViewportSize({ width, height: 1100 })
    await page.evaluate(() => scrollTo(0, 0))
    await page.screenshot({ path: '/tmp/statistics-new-' + width + '.png', fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await page.getByRole('button', { name: '7일', exact: true }).click()
  await expect(page.getByRole('button', { name: '7일', exact: true })).toHaveAttribute('aria-current', 'true')
})
