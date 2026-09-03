import { expect, test } from '@playwright/test'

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
    await route.fulfill({ status: 201, json: { status: 'created' } })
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

  await expect(page.getByText('선택이 저장되었습니다')).toBeVisible()
  expect(submitted).toMatchObject({
    configVersion: 0,
    locale: 'ko',
    answers: { concern: ['lifting'], goal: ['firm'] },
  })
  expect(submitted).toHaveProperty('submissionKey')
  expect(submitted).toHaveProperty('treatmentId')
  expect(Object.keys(submitted!)).toHaveLength(5)
})
