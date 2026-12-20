import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4173'
const OUT = '/opt/cursor/artifacts'
mkdirSync(OUT, { recursive: true })

async function assert(condition, message) {
  if (!condition) throw new Error(message)
}

async function runScenario(page, mode) {
  const results = []
  const interact = async (locator) => {
    if (mode === 'mobile-touch') await locator.tap()
    else await locator.click()
  }

  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForSelector('.select-trigger')

  const unitRoot = page.locator('.side-panel').first().locator('.search-select').first()
  const unitTrigger = unitRoot.locator('.select-trigger')
  const menu = unitRoot.locator('.select-menu')
  const initialLabel = (await unitTrigger.locator('strong').innerText()).trim()
  results.push(`${mode}: initial unit = ${initialLabel}`)

  await interact(unitTrigger)
  await assert(await menu.isVisible(), `${mode}: dropdown should open`)
  await assert((await unitTrigger.getAttribute('aria-expanded')) === 'true', `${mode}: aria-expanded true`)

  const triggerBox = await unitTrigger.boundingBox()
  const menuBox = await menu.boundingBox()
  await assert(triggerBox && menuBox, `${mode}: expected trigger/menu boxes`)
  await assert(menuBox.y >= triggerBox.y + triggerBox.height - 1, `${mode}: menu must render below trigger (no overlap)`)
  results.push(`${mode}: dropdown opened below trigger`)

  const options = menu.locator('.select-list button')
  const count = await options.count()
  await assert(count > 1, `${mode}: expected multiple unit options`)

  let target = options.nth(0)
  let targetLabel = (await target.locator('strong').innerText()).trim()
  if (targetLabel === initialLabel) {
    target = options.nth(1)
    targetLabel = (await target.locator('strong').innerText()).trim()
  }

  await interact(target)
  await page.waitForTimeout(200)
  await assert(!(await menu.isVisible()), `${mode}: dropdown should close after selecting ${targetLabel}`)
  await assert((await unitTrigger.getAttribute('aria-expanded')) === 'false', `${mode}: aria-expanded false after select`)
  const afterLabel = (await unitTrigger.locator('strong').innerText()).trim()
  await assert(afterLabel === targetLabel, `${mode}: unit should change to ${targetLabel}, got ${afterLabel}`)
  results.push(`${mode}: selected ${targetLabel} and dropdown closed`)

  await interact(unitTrigger)
  await assert(await menu.isVisible(), `${mode}: dropdown should reopen`)

  const outside = page.locator('.hero h1')
  await interact(outside)
  await page.waitForTimeout(200)
  await assert(!(await menu.isVisible()), `${mode}: dropdown should close on outside tap/click`)
  results.push(`${mode}: outside dismiss works`)

  await interact(unitTrigger)
  await assert(await menu.isVisible(), `${mode}: dropdown should open for toggle test`)
  await interact(unitTrigger)
  await page.waitForTimeout(200)
  await assert(!(await menu.isVisible()), `${mode}: dropdown should close when trigger toggled`)
  results.push(`${mode}: trigger toggle close works`)

  await interact(unitTrigger)
  await assert(await menu.isVisible(), `${mode}: dropdown should open for Escape test`)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  await assert(!(await menu.isVisible()), `${mode}: dropdown should close on Escape`)
  results.push(`${mode}: Escape close works`)

  // Touch-scroll should not select or dismiss
  if (mode === 'mobile-touch') {
    await interact(unitTrigger)
    await assert(await menu.isVisible(), `${mode}: dropdown open for scroll test`)
    const list = menu.locator('.select-list')
    const before = await unitTrigger.locator('strong').innerText()
    await list.evaluate((el) => {
      el.scrollTop = Math.min(el.scrollHeight, 120)
    })
    await page.waitForTimeout(100)
    await assert(await menu.isVisible(), `${mode}: scroll must not dismiss dropdown`)
    await assert((await unitTrigger.locator('strong').innerText()) === before, `${mode}: scroll must not change selection`)
    await page.keyboard.press('Escape')
    results.push(`${mode}: list scroll keeps dropdown open without selecting`)
  }

  await page.screenshot({ path: `${OUT}/search-select-${mode}.png`, fullPage: true })
  return results
}

const browser = await chromium.launch({ headless: true })
const all = []

try {
  const mobile = await browser.newContext({
    ...devices['Pixel 5'],
    hasTouch: true,
    isMobile: true,
  })
  const mobilePage = await mobile.newPage()
  all.push(...(await runScenario(mobilePage, 'mobile-touch')))
  await mobile.close()

  const desktop = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    hasTouch: false,
  })
  const desktopPage = await desktop.newPage()
  all.push(...(await runScenario(desktopPage, 'desktop-mouse')))
  await desktop.close()

  console.log(all.join('\n'))
  console.log('E2E_OK')
} finally {
  await browser.close()
}
