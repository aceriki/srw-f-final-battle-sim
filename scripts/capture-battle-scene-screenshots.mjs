import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4173'
const OUT = new URL('../docs/battle-scene-screenshots/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ headless: true })

try {
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await desktop.newPage()
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForSelector('[data-testid="battle-scene"]')
  await page.locator('[data-testid="battle-scene"] .primary').first().click()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}/battle-scene-desktop-1280.png`, fullPage: true })
  await desktop.close()

  const mobile = await browser.newContext({
    ...devices['Pixel 5'],
    viewport: { width: 400, height: 820 },
    hasTouch: true,
    isMobile: true,
  })
  const mpage = await mobile.newPage()
  await mpage.goto(BASE, { waitUntil: 'networkidle' })
  await mpage.waitForSelector('[data-testid="battle-scene"]')
  await mpage.locator('[data-testid="battle-scene"] .primary').first().click()
  await mpage.waitForTimeout(500)
  await mpage.screenshot({ path: `${OUT}/battle-scene-mobile-400.png`, fullPage: true })
  await mobile.close()

  console.log('Screenshots written to', OUT)
} finally {
  await browser.close()
}