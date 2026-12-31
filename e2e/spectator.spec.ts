import { expect, test, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import catalog from '../src/catalog.json' with { type: 'json' }
import { keepVisitActive, opening, pauseClock, playLine, ready } from './play.ts'
import { position } from '../src/rules.ts'
import { solution } from '../src/review.ts'

async function startGuest(page: Page, screen: Page, name: string) {
  await page.locator('#start').click()
  await page.locator('#booth-name').fill(name)
  await expect(screen.locator('.entrant')).toBeEmpty()
  await page.locator('#booth-go').click()
  await expect(screen.locator('#flash.ready')).toBeVisible()
  await expect(screen.locator('.entrant')).toHaveText(name)
  await expect(screen.locator('.mirror .piece, #path span')).toHaveCount(0)
  await expect(screen.locator('#score')).toHaveText('0')
}

async function openDisplay(page: Page) {
  await page.locator('#booth').click()
  const popup = page.waitForEvent('popup')
  await page.locator('#booth-display').click()
  const screen = await popup
  await screen.setViewportSize({ width: 1280, height: 720 })
  await expect(screen.locator('.mirror[inert] .cell')).toHaveCount(64)
  await expect(screen.locator('#dice[inert] .die')).toHaveCount(3)
  await expect(screen.locator('.phase')).toHaveText('Demo')
  await expect(screen.locator('.arena')).toHaveCSS('display', 'grid')
  await expect(screen.locator('.standings .vacant')).toHaveCount(5)
  return screen
}

async function cleanDemo(screen: Page) {
  await expect(screen.locator('.phase')).toHaveText('Demo')
  await expect(screen.locator('.entrant')).toBeEmpty()
  await expect(screen.locator('#clock, #flash')).toHaveCount(0)
  for (const id of ['score', 'progress', 'number', 'target'])
    await expect(screen.locator('#' + id)).toBeEmpty()
}

test('the spectator opens after Wi-Fi drops without leaking data from a previous ranked run', async ({
  page,
  context,
}) => {
  const deck = Array.from({ length: 10 }, (_, i) => (i * catalog.length) / 10)
  await page.route('**/api/start', (route) =>
    route.fulfill({
      json: {
        runId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        deck,
        bests: deck.map(() => ({ name: 'OtherPlayer', ms: 9876 })),
      },
    }),
  )
  await pauseClock(page)
  await page.goto('/')
  await page.locator('#start').click()
  await expect(page.locator('#progress i')).toHaveCount(10)
  await page.clock.fastForward(1100)
  await page.clock.runFor(40)
  await ready(page, 1)
  await expect(page.locator('#target')).toContainText('9.876s')
  await page.clock.fastForward(800)
  await playLine(page, solution(position(await opening(page))))
  await expect(page.locator('#flash')).toHaveClass('win')
  await page.locator('#leave').click()
  await page.locator('#quit [value="end"]').click()
  await expect(page.locator('#booth')).toBeVisible()

  await context.setOffline(true)
  const requests: string[] = []
  context.on('request', (req) => {
    if (req.url().startsWith('http') && req.frame().page() !== page) requests.push(req.url())
  })
  const screen = await openDisplay(page)
  await cleanDemo(screen)
  await expect(screen.locator('.phone-qr')).toBeInViewport({ ratio: 1 })
  await screen.locator('.phone-qr').evaluate((img: HTMLImageElement) => img.decode())
  await expect(screen.locator('body')).not.toContainText('OtherPlayer')
  const board = await screen.locator('#board').boundingBox()
  expect(board!.width).toBeGreaterThan(450)
  expect(board!.height).toBeCloseTo(board!.width, 0)
  await startGuest(page, screen, 'Knight')
  await page.clock.fastForward(1000)
  await page.clock.runFor(40)
  await ready(page, 1)
  expect(await opening(screen)).toBe(await opening(page))
  await expect(screen.locator('#target')).toBeEmpty()
  expect(requests).toEqual([])
})

test('standalone spectator mirrors play, the final score and the idle reset without Wi-Fi', async ({
  page,
  context,
}) => {
  const requests: string[] = []
  context.on('request', (request) => {
    if (request.url().startsWith('http')) requests.push(request.url())
  })
  await context.setOffline(true)
  await pauseClock(page)
  await page.goto(pathToFileURL('dist/Triple-Rush.html').href)
  const screen = await openDisplay(page)
  expect(await screen.evaluate(() => window.opener === null)).toBe(true)
  await expect(screen.locator('script, audio, input')).toHaveCount(0)
  const qr = screen.locator('.phone-qr')
  await screen.setViewportSize({ width: 768, height: 1024 })
  await screen.evaluate(() => document.fonts.ready)
  await expect(qr).toBeInViewport({ ratio: 1 })
  await screen.setViewportSize({ width: 1280, height: 720 })
  await expect(qr).toBeInViewport({ ratio: 1 })
  await expect(qr).toHaveAttribute('src', (await page.locator('.phone-qr').getAttribute('src'))!)
  const location = await qr.boundingBox()
  await startGuest(page, screen, 'Knight')
  await page.clock.fastForward(1000)
  await page.clock.runFor(40)
  await ready(page, 1)
  await expect(screen.locator('.entrant')).toHaveText('Knight')
  expect(await qr.boundingBox()).toEqual(location)
  const board = await opening(page)
  expect(await opening(screen)).toBe(board)
  const tile = await screen.locator('.cell').first().elementHandle()
  await page.clock.fastForward(800)
  await expect(screen.locator('#clock')).toHaveText((await page.locator('#clock').textContent())!)
  // A tick must not re-create all 64 tiles.
  expect(await tile.isVisible()).toBe(true)
  const moves = solution(position(board))
  await playLine(page, moves.slice(0, 1))
  await expect(screen.locator('#dice .used')).toHaveCount(1)
  expect(await opening(screen)).toBe(await opening(page))
  await playLine(page, moves.slice(1))
  await expect(screen.locator('#flash')).toHaveClass('win')
  const points = await page.locator('#score').innerText()
  await expect(screen.locator('#score')).toHaveText(points)
  for (let i = 2; i <= 10; i++) {
    await page.clock.fastForward(1250)
    await page.clock.runFor(40)
    await ready(page, i)
    await expect(screen.locator('#number')).toHaveText(String(i).padStart(2, '0'))
    await page.clock.fastForward(10100)
    await expect(screen.locator('#flash')).toHaveClass('loss')
  }
  await page.clock.fastForward(1250)
  await expect(screen.locator('.phase')).toHaveText('Final score')
  await expect(screen.locator('.captures')).toHaveText('1 / 10 kings')
  expect(await qr.boundingBox()).toEqual(location)
  await expect(screen.locator('#score')).toHaveText(points)
  await expect(screen.locator('.entrant')).toHaveText('Knight')
  await page.clock.fastForward(11000)
  await cleanDemo(screen)
  expect(await qr.boundingBox()).toEqual(location)
  await expect(screen.locator('.standings li').first()).toContainText('Knight')
  await expect(screen.locator('.standings li').first()).toContainText(points)
  await startGuest(page, screen, 'Next guest')
  await page.locator('#leave').click()
  await page.locator('#quit [value="end"]').click()
  await cleanDemo(screen)
  await page.locator('#booth').click()
  await page.locator('#booth-disable').click()
  await expect.poll(() => screen.isClosed()).toBe(true)
  expect(requests).toEqual([])
})

test('active replays cannot keep the results on either screen beyond the visit', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await context.setOffline(true)
  await pauseClock(page)
  await page.goto(pathToFileURL('dist/Triple-Rush.html').href)
  const screen = await openDisplay(page)
  const invite = page.locator('.phone-invite')
  await expect(invite).toBeInViewport({ ratio: 1 })
  const start = await page.evaluate(() => Date.now())
  await startGuest(page, screen, 'Rook')
  await page.clock.fastForward(1100)
  await page.clock.runFor(40)
  await ready(page, 1)
  await page.clock.fastForward(800)
  await playLine(page, solution(position(await opening(page))))
  for (let i = 2; i <= 10; i++) {
    await page.clock.fastForward(1250)
    await page.clock.runFor(40)
    await ready(page, i)
    await page.clock.fastForward(10100)
  }
  await page.clock.fastForward(1250)
  await expect(screen.locator('.phase')).toHaveText('Final score')
  await expect(invite).toBeInViewport({ ratio: 1 })
  const replay = page.locator('#splits button').last()
  await keepVisitActive(page, start, () => replay.click())
  await page.clock.fastForward(250)
  await expect(page.locator('#booth-seconds')).toHaveText('4')
  await page.clock.fastForward(3749)
  await expect(screen.locator('.phase')).toHaveText('Final score')
  await page.clock.fastForward(1)
  await cleanDemo(screen)
  await expect(invite).toBeInViewport({ ratio: 1 })
  await expect(page.locator('#booth-top li')).toContainText(['Rook'])
  await startGuest(page, screen, 'Next')
  await page.clock.fastForward(1100)
  await page.clock.runFor(40)
  await ready(page, 1)
})

test('closing the second screen does not interrupt the game or prevent reopening it', async ({
  page,
}) => {
  await page.goto('/')
  const screen = await openDisplay(page)
  await page.locator('#start').click()
  await page.locator('#booth-go').click()
  await ready(page, 1)
  await screen.close()
  await playLine(page, solution(position(await opening(page))))
  await expect(page.locator('#flash')).toHaveClass('win')
  await page.locator('#leave').click()
  await page.locator('#quit [value="end"]').click()
  const reopened = await openDisplay(page)
  await page.reload()
  await expect.poll(() => reopened.isClosed()).toBe(true)
})

test('a blocked popup leaves the single-screen option available', async ({ page }) => {
  await page.addInitScript(() => {
    window.open = () => null
  })
  await page.goto('/')
  await page.locator('#booth').click()
  await page.locator('#booth-display').click()
  await expect(page.locator('#booth-settings')).toContainText(/blocked/i)
  await page.locator('#booth-enable').click()
  await page.locator('#start').click()
  await page.locator('#booth-go').click()
  await ready(page, 1)
})
