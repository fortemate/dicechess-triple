import { expect, test, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { opening, playLine, ready } from './play.ts'
import { position } from '../src/rules.ts'
import { solution } from '../src/review.ts'

async function openGuide(page: Page) {
  await page.locator('#help').click()
  await page.locator('#install-title').click()
  await expect(page.locator('#offline-status')).toHaveText('Ready to play offline.')
}

test('launch offline, play and practice without losing the browser profile', async ({
  page,
  context,
}) => {
  await page.clock.install()
  await page.goto('/')
  await openGuide(page)
  const id = await page.evaluate(() => {
    const key = crypto.randomUUID()
    localStorage.setItem('fortemate.triple.player', key)
    return key
  })
  await context.setOffline(true)
  await page.goto('/?source=homescreen')
  await page.locator('#start').click()
  await ready(page, 1)
  await playLine(page, solution(position(await opening(page))))
  await expect(page.locator('#flash')).toHaveClass('win')
  await page.clock.fastForward(1300)
  for (let round = 2; round <= 10; round++) {
    await ready(page, round)
    await page.clock.fastForward(10100)
    await page.clock.fastForward(1300)
  }
  await expect(page.locator('#post')).toBeHidden()
  const points = await page.locator('#points').innerText()
  await page.reload()
  await expect(page.locator('#best')).toContainText(points)
  expect(await page.evaluate(() => localStorage.getItem('fortemate.triple.player'))).toBe(id)
  await page.locator('#practice').click()
  await page.getByRole('button', { name: 'Hint', exact: true }).click()
  await expect(page.locator('#practice-panel')).toContainText('Hint')
})

test('the offline cache contains the game and icons but no scores or API responses', async ({
  page,
}) => {
  await page.goto('/')
  await openGuide(page)
  const manifest = await (await page.request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({
    display: 'standalone',
    scope: './',
    id: './',
    start_url: './',
    short_name: 'Triple Rush',
  })
  const touch = await page.locator('link[rel=apple-touch-icon]').getAttribute('href')
  expect(touch).toBe('./rush-180.png')
  const files = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    const name = (await caches.keys()).find((key) =>
      key.startsWith('dicechess-triple:' + registration.scope + ':'),
    )
    if (!name) return []
    return (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname)
  })
  expect(files).toEqual(
    expect.arrayContaining(['/', '/manifest.webmanifest', '/die.svg', '/notices.txt']),
  )
  for (const path of files)
    expect(path).toMatch(
      /^\/(?:manifest\.webmanifest|[\w-]+\.(?:png|svg)|notices\.txt|assets\/[\w.-]+)?$/,
    )
  for (const { src, sizes } of [...manifest.icons, { src: touch, sizes: '180x180' }]) {
    const dimensions = await page.evaluate(async (path) => {
      const img = new Image()
      img.src = path
      await img.decode()
      return img.naturalWidth + 'x' + img.naturalHeight
    }, src)
    expect(dimensions).toBe(sizes)
    expect(files).toContain(new URL(src, page.url()).pathname)
  }
})

test('the installation prompt is used once and never offered in the booth', async ({ page }) => {
  await page.goto('/')
  await openGuide(page)
  await expect(page.locator('#install-steps')).toContainText('Add to Home Screen')
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      async prompt() {
        window.dispatchEvent(new Event('appinstalled'))
      },
    })
    window.dispatchEvent(event)
  })
  await page.getByRole('button', { name: 'Install Triple Rush' }).click()
  await expect(page.locator('#install-title')).toHaveText('Offline play')
  await expect(page.locator('#install-app')).toBeHidden()
  await page.locator('#guide [aria-label=Close]').click()
  await page.locator('#booth').click()
  await page.locator('#booth-enable').click()
  await page.locator('#help').click()
  await expect(page.locator('#guide')).toBeVisible()
  await expect(page.locator('#installation')).toBeHidden()
})

test('portable files have no manifest, service worker or install UI', async ({ page }) => {
  await page.goto(pathToFileURL('dist/Triple-Rush.html').href)
  await page.locator('#help').click()
  await expect(page.locator('#installation')).toBeHidden()
  await expect(page.locator('link[rel=manifest],link[rel=apple-touch-icon]')).toHaveCount(0)
  expect(await page.evaluate(() => !!navigator.serviceWorker?.controller)).toBe(false)
})

test('a waiting update leaves the current practice board and offline version available', async ({
  page,
}) => {
  await page.goto('/')
  await openGuide(page)
  await page.reload()
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await page.locator('#practice').click()
  const board = await opening(page)
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('./sw.js?v=2')
  })
  await expect
    .poll(() =>
      page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state),
    )
    .toBe('installed')
  await expect(page.locator('#offline-status')).toContainText('Close all game windows to update')
  expect(await opening(page)).toBe(board)
})

test('offline setup failure never blocks play', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined })
  })
  await page.goto('/')
  await page.locator('#help').click()
  await page.locator('#install-title').click()
  await expect(page.locator('#offline-status')).toContainText('Offline setup unavailable')
  await page.locator('#guide [aria-label=Close]').click()
  await page.locator('#practice').click()
  await expect(page.locator('#practice-panel')).toBeVisible()
})
