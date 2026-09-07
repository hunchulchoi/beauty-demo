import { expect, test } from '@playwright/test'
import { defaultAppConfig } from '../src/shared/app-config'

test('administrator edits both survey stages on iPad', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 })
  await page.route('**/api/admin/session', route => route.fulfill({ status: 204 }))
  await page.route('**/api/admin/config', async route => {
    if (route.request().method() === 'PUT') return route.fulfill({ json: { version: 2, status: 'draft', config: defaultAppConfig } })
    return route.fulfill({ json: { draft: null, published: { version: 1, status: 'published', config: defaultAppConfig } } })
  })
  await page.goto('/admin')
  await page.getByLabel('관리자 비밀번호').fill('test-password')
  await page.getByRole('button', { name: '로그인' }).click()

  await expect(page.getByRole('heading', { name: '추천 설정' })).toBeVisible()
  await page.getByRole('button', { name: /2단계 ·/ }).click()
  await expect(page.getByLabel('선택지 1 이름')).toHaveValue('자연스러운 변화')
  await page.getByRole('button', { name: '자연스러운 변화 추천 순서 편집' }).first().click()
  await page.getByTestId('ranked-treatment').first().getByRole('button', { name: '아래로 이동' }).click()
  await page.getByRole('button', { name: '초안 저장' }).click()
  await expect(page.getByText('초안 v2 저장됨')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('administrator views anonymous selection statistics', async ({ page }) => {
  await page.route('**/api/admin/session', route => route.fulfill({ status: 204 }))
  await page.route('**/api/admin/config', route => route.fulfill({
    json: { draft: null, published: { version: 1, status: 'published', config: defaultAppConfig } },
  }))
  await page.route('**/api/admin/statistics?range=30d', route => route.fulfill({ json: {
    total: 4,
    topTreatment: { id: 'ultherapy-prime', count: 3, percentage: 75 },
    treatments: [{ id: 'ultherapy-prime', count: 3, percentage: 75 }],
    choices: {
      concern: [{ id: 'lifting', count: 4, percentage: 100 }],
      goal: [{ id: 'firm', count: 3, percentage: 75 }],
    },
    timeline: [{ date: '2026-09-02', count: 4 }],
    combinations: [{ choiceId: 'lifting', treatmentId: 'ultherapy-prime', count: 3 }],
  } }))

  await page.goto('/admin')
  await page.getByLabel('관리자 비밀번호').fill('test-password')
  await page.getByRole('button', { name: '로그인' }).click()
  await page.getByRole('button', { name: '통계' }).click()

  await expect(page.getByText('완료 상담 4건')).toBeVisible()
  await expect(page.getByText('Ultherapy Prime').first()).toBeVisible()
  await expect(page.getByText('75%').first()).toBeVisible()
})

test('administrator can log out', async ({ page }) => {
  await page.route('**/api/admin/session', route => route.fulfill({ status: 204 }))
  await page.route('**/api/admin/config', route => route.fulfill({
    json: { draft: null, published: { version: 1, status: 'published', config: defaultAppConfig } },
  }))
  await page.goto('/admin')
  await page.getByLabel('관리자 비밀번호').fill('test-password')
  await page.getByRole('button', { name: '로그인' }).click()

  await page.getByRole('button', { name: '로그아웃' }).click()

  await expect(page.getByRole('heading', { name: '관리자 로그인' })).toBeVisible()
})

test('administrator manages treatments, packages, and reviewed AI translations on iPad', async ({ page }) => {
  const translation = {
    en: { name: 'Ultherapy', subtitle: 'Precision lifting', description: 'Ultrasound treatment.', benefits: ['Firmness', 'Jawline'], candidate: 'For firmness concerns', packageLabels: ['300 shots', '600 shots'] },
    ja: { name: 'ウルセラ', subtitle: '精密リフト', description: '超音波施術です。', benefits: ['弾力', '輪郭'], candidate: '弾力が気になる方', packageLabels: ['300ショット', '600ショット'] },
    zh: { name: '超声刀', subtitle: '精准提升', description: '超声波项目。', benefits: ['弹性', '轮廓'], candidate: '适合关注弹性的人群', packageLabels: ['300发', '600发'] },
  }
  await page.route('**/api/admin/session', route => route.fulfill({ status: 204 }))
  await page.route('**/api/admin/config', route => route.fulfill({ json: { draft: null, published: { version: 1, status: 'published', config: defaultAppConfig } } }))
  await page.route('**/api/admin/translations', route => route.fulfill({ json: translation }))
  await page.setViewportSize({ width: 1194, height: 834 })
  await page.goto('/admin')
  await page.getByLabel('관리자 비밀번호').fill('test-password')
  await page.getByRole('button', { name: '로그인' }).click()
  await page.getByRole('button', { name: '시술·패키지' }).click()

  await expect(page.getByRole('heading', { name: '시술·패키지' })).toBeVisible()
  await page.getByRole('button', { name: 'AI 번역 추천' }).click()
  await expect(page.getByText('Ultherapy', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '번역 적용' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: '/tmp/treatment-settings-landscape.png', fullPage: true })

  await page.setViewportSize({ width: 834, height: 1194 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: '/tmp/treatment-settings-portrait.png', fullPage: true })
})
