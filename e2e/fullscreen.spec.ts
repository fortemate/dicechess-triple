import { expect, test } from '@playwright/test'
import { ready } from './play.ts'
import { pathToFileURL } from 'node:url'

test('player can stay fullscreen through practice and respond to browser exit', async ({
  page,
}) => {
  await page.goto('/')
  const enter = page.getByRole('button', { name: 'Enter fullscreen' })
  const exit = page.getByRole('button', { name: 'Exit fullscreen' })
  if (!(await page.evaluate(() => document.fullscreenEnabled))) {
    await expect(page.locator('#fullscreen')).toBeHidden()
    return
  }
  await enter.click()
  await expect(exit).toBeVisible()
  await page.locator('#practice').click()
  await expect(page.locator('#practice-panel')).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement === document.documentElement))
    .toBe(true)
  await page.evaluate(() => document.exitFullscreen())
  await expect(enter).toBeVisible()
  await enter.click()
  await exit.click()
  await expect(enter).toBeVisible()
  await expect(page.locator('#practice-panel')).toBeVisible()
})

test('unsupported and embedded players do not offer a duplicate control', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(document, 'fullscreenEnabled', { value: window !== window.top }),
  )
  await page.goto('/')
  await expect(page.locator('#start')).toBeVisible()
  await expect(page.locator('#fullscreen')).toBeHidden()
  await page.setContent('<iframe src="/" allowfullscreen></iframe>')
  const frame = page.frameLocator('iframe')
  await expect(frame.locator('#start')).toBeVisible()
  await expect(frame.locator('#fullscreen')).toBeHidden()
})

test('a denied request leaves the standalone player usable on narrow screens', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: true })
    HTMLElement.prototype.requestFullscreen = () => Promise.reject(new Error('Denied'))
  })
  await page.goto(pathToFileURL('dist/Triple-Rush.html').href)
  const button = page.locator('#fullscreen')
  await button.click()
  await expect(button).toHaveAccessibleName('Enter fullscreen')
  await expect(button).toHaveAttribute('title', /browser/)
  for (const width of [320, 355, 390, 405, 456, 768]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(button).toBeInViewport({ ratio: 1 })
    await expect(page.locator('#audio')).toBeInViewport({ ratio: 1 })
    expect(
      await page.locator('header').evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1)
  }
  await page.locator('#practice').click()
  await expect(page.locator('#practice-panel')).toBeVisible()
})

test('fullscreen across ten timed rounds keeps the results toolbar on screen', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(() => {
    let active: Element | null = null
    function change(next: Element | null) {
      active = next
      document.dispatchEvent(new Event('fullscreenchange'))
    }
    Object.defineProperties(document, {
      fullscreenEnabled: { value: true },
      fullscreenElement: { get: () => active },
    })
    HTMLElement.prototype.requestFullscreen = async function () {
      change(this)
    }
    document.exitFullscreen = async () => change(null)
  })
  await page.goto(pathToFileURL('dist/Triple-Rush.html').href)
  await page.locator('#fullscreen').click()
  await page.locator('#start').click()
  for (let round = 1; round <= 10; round++) {
    await ready(page, round)
    await page.clock.fastForward(10100)
    await page.clock.fastForward(1300)
  }
  await expect(page.locator('#download')).toBeVisible()
  await expect(page.locator('#fullscreen')).toHaveAccessibleName('Exit fullscreen')
  for (const width of [320, 360, 390, 405, 491]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(page.locator('#audio')).toBeInViewport({ ratio: 1 })
    expect(
      await page.locator('header').evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1)
  }
})
