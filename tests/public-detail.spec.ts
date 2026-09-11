import { expect, test, type Page } from '@playwright/test'

async function openResults(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '시작하기' }).click()
  await page.getByRole('checkbox', { name: /리프팅/ }).click()
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('checkbox', { name: /탄력 개선/ }).click()
  await page.getByRole('button', { name: '추천 결과 보기' }).click()
}

async function openSofwaveDetail(page: Page) {
  await openResults(page)
  const named = page.locator('.treatment-card').filter({ hasText: 'Sofwave' }).getByRole('button', { name: /상세 보기/ })
  if (await named.count()) await named.click()
  else await page.getByRole('button', { name: /상세 보기/ }).first().click()
}

test('treatment detail panel stays opaque over the image on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSofwaveDetail(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  const paint = await dialog.evaluate(node => {
    const panel = node.querySelector('.detail-panel') as HTMLElement
    const image = node.querySelector('img') as HTMLElement
    const copy = node.querySelector('.lede, .detail-copy p') as HTMLElement
    const panelBg = getComputedStyle(panel).backgroundColor
    const copyColor = copy ? getComputedStyle(copy).color : ''
    const panelBox = panel.getBoundingClientRect()
    const imageBox = image.getBoundingClientRect()
    return {
      panelBg,
      copyColor,
      panelTop: panelBox.top,
      imageBottom: imageBox.bottom,
      overlap: Math.round(imageBox.bottom - panelBox.top),
    }
  })
  expect(paint.panelBg).toMatch(/^rgb\(244, 240, 233\)$/)
  expect(paint.overlap).toBeLessThanOrEqual(1)
})

test('recommendation cards keep metadata and the detail CTA inside the card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openResults(page)
  const clipped = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.treatment-card')]
    return cards.flatMap(card => {
      const box = card.getBoundingClientRect()
      return [...card.querySelectorAll('.card-meta, .price-row button')].map(node => {
        const rect = node.getBoundingClientRect()
        return {
          text: (node.textContent ?? '').trim().slice(0, 40),
          overflowX: Math.round(rect.right - box.right),
          overflowY: Math.round(rect.bottom - box.bottom),
        }
      }).filter(item => item.overflowX > 1 || item.overflowY > 1)
    })
  })
  expect(clipped, JSON.stringify(clipped)).toEqual([])
})

test('featured recommendation overlay spans the card instead of a thin left column', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openResults(page)
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    const featured = await page.evaluate(() => {
      const card = document.querySelector('.treatment-card.featured') as HTMLElement | null
      const copy = card?.querySelector('.treatment-copy') as HTMLElement | null
      const title = card?.querySelector('h2') as HTMLElement | null
      const cta = card?.querySelector('.price-row button') as HTMLElement | null
      if (!card || !copy || !title || !cta) return null
      const cardBox = card.getBoundingClientRect()
      const copyBox = copy.getBoundingClientRect()
      const ctaBox = cta.getBoundingClientRect()
      return {
        copyRatio: copyBox.width / cardBox.width,
        titleLines: title.getClientRects().length,
        titleText: (title.textContent ?? '').trim(),
        ctaInside: ctaBox.right <= cardBox.right + 1 && ctaBox.bottom <= cardBox.bottom + 1,
      }
    })
    expect(featured, JSON.stringify({ viewport, featured })).not.toBeNull()
    expect(featured!.copyRatio, JSON.stringify({ viewport, featured })).toBeGreaterThan(0.75)
    expect(featured!.titleLines, JSON.stringify({ viewport, featured })).toBeLessThanOrEqual(2)
    expect(featured!.ctaInside).toBe(true)
  }
})

test('side recommendation cards keep a readable copy column on iPad landscape', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await openResults(page)
  const side = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.side-results .treatment-card')]
    return cards.map(card => {
      const copy = card.querySelector('.treatment-copy')?.getBoundingClientRect()
      const title = card.querySelector('h2')?.getBoundingClientRect()
      const cta = card.querySelector('.price-row button')?.getBoundingClientRect()
      const box = card.getBoundingClientRect()
      return {
        copyWidth: Math.round(copy?.width ?? 0),
        titleVisible: !!title && title.width > 40 && title.height > 16,
        ctaInside: !!cta && cta.right <= box.right + 1 && cta.bottom <= box.bottom + 1,
      }
    })
  })
  expect(side.length).toBe(2)
  for (const card of side) {
    expect(card.copyWidth, JSON.stringify(side)).toBeGreaterThanOrEqual(220)
    expect(card.titleVisible).toBe(true)
    expect(card.ctaInside).toBe(true)
  }
})
