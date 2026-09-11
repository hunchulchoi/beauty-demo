import { expect, test } from '@playwright/test'

const locales = [
  { button: '한국어', heading: /당신의 아름다움/ },
  { button: 'English', heading: /closer look/i },
  { button: '日本語', heading: /あなたらしい美しさ/ },
  { button: '简体中文', heading: /细致看见/ },
] as const

for (const locale of locales) {
  test(`${locale.button} welcome headline fits phone and desktop without overlapping the hero`, async ({ page }) => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }] as const) {
      await page.setViewportSize(viewport)
      await page.goto('/')
      if (locale.button !== '한국어') await page.getByRole('button', { name: locale.button }).click()
      const heading = page.getByRole('heading', { name: locale.heading })
      await expect(heading).toBeVisible()
      const layout = await page.evaluate(() => {
        const copy = document.querySelector('.welcome-copy')?.getBoundingClientRect()
        const art = document.querySelector('.welcome-art')?.getBoundingClientRect()
        const title = document.querySelector('.welcome h1')?.getBoundingClientRect()
        if (!copy || !art || !title) return { ok: false }
        const overlapsArt = viewportLooksSideBySide(copy, art)
          && title.right > art.left + 2 && title.left < art.right - 2
          && title.bottom > art.top + 2 && title.top < art.bottom - 2
        function viewportLooksSideBySide(a: DOMRect, b: DOMRect) {
          return Math.abs(a.top - b.top) < Math.min(a.height, b.height) / 2 && a.right <= b.left + 8
        }
        return {
          ok: title.right <= copy.right + 2 && title.left >= copy.left - 2 && title.right <= innerWidth + 1 && !overlapsArt,
          titleRight: Math.round(title.right),
          copyRight: Math.round(copy.right),
          overlapsArt,
        }
      })
      expect(layout.ok, `${locale.button} ${viewport.width} ${JSON.stringify(layout)}`).toBe(true)
    }
  })
}

function relativeLuminance(rgb: string) {
  const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/)
  if (!match) return 0
  const toLin = (value: number) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * toLin(Number(match[1])) + 0.7152 * toLin(Number(match[2])) + 0.0722 * toLin(Number(match[3]))
}

function contrastRatio(fg: string, bg: string) {
  const a = relativeLuminance(fg)
  const b = relativeLuminance(bg)
  const hi = Math.max(a, b)
  const lo = Math.min(a, b)
  return (hi + 0.05) / (lo + 0.05)
}

test('welcome secondary text meets AA contrast on the beige palette', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const ratios = await page.evaluate(() => {
    const sample = (selector: string) => {
      const node = document.querySelector(selector) as HTMLElement | null
      if (!node) return { selector, fg: 'rgb(0, 0, 0)', bg: 'rgb(255, 255, 255)' }
      const styles = getComputedStyle(node)
      return { selector, fg: styles.color, bg: styles.backgroundColor === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : styles.backgroundColor }
    }
    return [sample('.eyebrow'), sample('.lede')]
  })
  for (const item of ratios) {
    expect(contrastRatio(item.fg, item.bg), item.selector).toBeGreaterThanOrEqual(4.5)
  }
})
