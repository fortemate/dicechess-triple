import { preview } from 'vite'
import { expect, test, type Page } from '@playwright/test'
import { solution } from '../src/review.ts'
import { position } from '../src/rules.ts'

import { opening, ready, playLine } from './play.ts'
function apiRequests(page: Page) {
  const calls: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.includes('/api/')) calls.push(request.url())
  })
  return calls
}

async function retrySet(page: Page, seconds: number) {
  await page.locator('#repeat').click()
  await expect(page.locator('#retry')).toBeVisible()
  const pace = page.locator(`#retry-paces [data-pace="${seconds}"]`)
  await pace.click()
  await expect(pace).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#retry-start').click()
}

async function timeoutRounds(page: Page, first: number, seconds: number) {
  for (let i = first; i <= 10; i++) {
    await ready(page, i)
    await page.clock.fastForward(seconds * 1000 + 100)
    await expect(page.locator('#flash')).toContainText('Time’s up')
    await page.clock.fastForward(1300)
  }
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'finish')
}

test.beforeEach(async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'home')
  await expect(page.locator('#board')).toHaveAttribute('inert', '')
})

test('win all ten rounds and retry the same set', async ({ page, hasTouch }) => {
  const press = async (selector: string) => {
    const target = page.locator(selector)
    if (hasTouch) await target.tap()
    else await target.click()
  }
  await press('#start')
  const seen = new Set<string>()
  for (let i = 1; i <= 10; i++) {
    await ready(page, i)
    const dfen = await opening(page)
    expect(seen.has(dfen)).toBe(false)
    seen.add(dfen)
    const line = solution(position(dfen))
    for (const move of line) {
      await press(`#board [data-square="${move.slice(0, 2)}"]`)
      await press(`#board [data-square="${move.slice(2, 4)}"]`)
    }
    if (i < 10) {
      await expect(page.locator('#board')).toHaveAttribute('inert', '')
      await expect(page.locator('#flash')).toBeVisible()
      await page.clock.fastForward(1250)
    }
  }

  await expect(page.locator('body')).toHaveAttribute('data-screen', 'finish')
  await expect(page.locator('#splits button[data-outcome="capture"]')).toHaveCount(10)
  const points = Number((await page.locator('#points').innerText()).replaceAll(',', ''))
  expect(points).toBeGreaterThan(0)
  expect(points).toBeLessThanOrEqual(100_000)
  await expect(page.locator('#stats')).toContainText('10s per round')
  await press('#repeat')
  await press('#retry-paces [data-pace="15"]')
  await press('#retry-start')
  await ready(page, 1)
  expect(await opening(page)).toBe([...seen][0])
  await expect(page.locator('#whole')).toHaveText('14')
  await expect(page.locator('#score')).toHaveText('0')
  await press('#leave')
  await expect(page.locator('#quit')).toBeVisible()
  await press('#quit [value="end"]')
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'home')
})

test('a live puzzle improvement stays provisional and never carries over to practice', async ({
  page,
}) => {
  // WebKit can bypass page.route after a service worker takes control.
  // Serve the fixture over HTTP and verify that the controlled page reaches it.
  const calls: string[] = []
  const server = await preview({
    configFile: false,
    preview: { host: '127.0.0.1', port: 0 },
    plugins: [
      {
        name: 'puzzle-record-fixture',
        configurePreviewServer({ middlewares }) {
          middlewares.use('/api', (req, res) => {
            calls.push(req.method + ' ' + req.url)
            if (req.url !== '/start') return res.writeHead(404).end()
            res.setHeader('Content-Type', 'application/json')
            res.end(
              JSON.stringify({
                runId: '00000000-0000-4000-8000-000000000001',
                deck: Array.from({ length: 10 }, (_, i) => i * 400),
                bests: [{ name: 'Ace', ms: 9812 }, ...Array(9).fill(null)],
              }),
            )
          })
        },
      },
    ],
  })
  try {
    await page.goto(server.resolvedUrls!.local[0])
    await expect(page.locator('#offline-status')).toHaveText('Ready to play offline.')
    await page.locator('#audio').click()
    await page.reload()
    expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
    await expect(page.locator('#audio')).toHaveAccessibleName('Enable sound')
    await page.locator('#start').click()
    await ready(page, 1)
    await expect(page.locator('#target')).toHaveText('9.812s')
    await page.clock.fastForward(1450)
    await playLine(page, solution(position(await opening(page))))
    await expect(page.locator('#flash')).toHaveAttribute('data-effect', 'record')
    await expect(page.locator('#flash')).toContainText('faster!')
    await expect(page.locator('#flash .crown')).toBeVisible()
    await expect(page.locator('#flash .confetti')).toHaveCount(0) // Reduced motion.
    await page.clock.fastForward(1200)
    await ready(page, 2)
    await expect(page.locator('#target')).toBeHidden()
    await page.locator('#leave').click()
    await page.locator('#quit [value="end"]').click()
    await page.locator('#practice').click()
    await expect(page.locator('body')).toHaveAttribute('data-screen', 'practice')
    await expect(page.locator('#target')).toBeHidden()
    await page.locator('#audio').click()
    await expect(page.locator('#audio')).toHaveAccessibleName('Mute sound')
    expect(calls).toEqual(['POST /start'])
  } finally {
    await server.close()
  }
})

test('a timed retry stays local and New run returns to ten-second competition', async ({
  page,
}) => {
  await page.locator('#start').click()
  await timeoutRounds(page, 1, 10)

  const calls = apiRequests(page)
  await retrySet(page, 5)
  await timeoutRounds(page, 1, 5)
  await expect(page.locator('#splits button[data-outcome="timeout"]')).toHaveCount(10)
  await expect(page.locator('#points')).toHaveText('0')
  await expect(page.locator('#summary')).toHaveText('Set complete')
  await expect(page.locator('#ranking')).toBeHidden()
  expect(calls).toEqual([])

  await page.getByRole('button', { name: 'New run' }).click()
  await ready(page, 1)
  await expect(page.locator('#whole')).toHaveText('09')
  expect(calls).toHaveLength(1)
  expect(calls[0]).toContain('/api/start')
})

test('all 64 squares fit inside the frame, including mobile WebKit', async ({ page }) => {
  const verify = async () => {
    const dims = await page.locator('#board').evaluate((board) => {
      const rect = board.getBoundingClientRect()
      const cells = [...board.children].map((c) => c.getBoundingClientRect())
      const frame = board.parentElement!.getBoundingClientRect()
      return {
        count: cells.length,
        aspect: Math.abs(rect.width - rect.height),
        overflows: rect.bottom > frame.bottom,
        maxError: Math.max(...cells.map((c) => Math.abs(c.width - c.height))),
        onScreen: frame.bottom <= window.innerHeight && frame.right <= window.innerWidth,
      }
    })
    expect(dims.count).toBe(64)
    expect(dims.aspect).toBeLessThan(0.1)
    expect(dims.maxError).toBeLessThan(0.1)
    expect(dims.overflows).toBe(false)
    expect(dims.onScreen).toBe(true)
  }
  await verify()
  await page.locator('#start').click()
  await ready(page, 1)
  await verify()
  await page.setViewportSize({ width: 320, height: 568 })
  await verify()
  await page.setViewportSize({ width: 844, height: 390 })
  await verify()
})

test('drag, keyboard, die shortcut and late third move', async ({ page, hasTouch }) => {
  await page.locator('#start').click()
  await ready(page, 1)
  const [a, b, c] = solution(position(await opening(page)))
  const tile = (sq: string) => page.locator(`[data-square="${sq}"]`)
  if (hasTouch) {
    await tile(a.slice(0, 2)).tap()
    await tile(a.slice(2)).tap()
  } else await tile(a.slice(0, 2)).dragTo(tile(a.slice(2)))
  await expect(page.locator('.die.used')).toHaveCount(1)
  if (hasTouch) {
    await tile(b.slice(0, 2)).tap()
    await tile(b.slice(2)).tap()
  } else {
    await tile(b.slice(0, 2)).press('Enter')
    await tile(b.slice(2)).press('Enter')
  }
  await expect(page.locator('.die.used')).toHaveCount(2)
  const shortcut = page.locator('.die:enabled').first()
  if (hasTouch) await shortcut.tap()
  else await shortcut.click()
  await expect(page.locator('.chosen')).toHaveCount(1)
  await page.clock.fastForward(10100)
  await expect(page.locator('#flash')).toContainText('Time’s up')
  await expect(page.locator('#score')).toHaveText('0')
  await expect(tile(c.slice(2))).toHaveAttribute('data-piece', 'k')
})

test('a faster timed retry keeps the original 10s personal best', async ({ page }) => {
  await page.locator('#start').click()
  await ready(page, 1)
  const first = await opening(page)
  const line = solution(position(first))
  await page.clock.fastForward(3000)
  await playLine(page, line)
  await expect(page.locator('#flash')).toHaveClass('win')
  const score = await page.locator('#score').innerText()
  await page.clock.fastForward(1300)
  await timeoutRounds(page, 2, 10)
  await expect(page.locator('#points')).toHaveText(score)
  await expect(page.locator('#verification')).toContainText('Local result')
  await expect(page.locator('#post')).toBeHidden()
  await expect(page.locator('#splits button[aria-pressed=true]')).toHaveAttribute(
    'data-outcome',
    'timeout',
  )
  await page.locator('#splits button').first().click()
  await expect(page.locator('#example-label')).toContainText('Your line 01')
  await expect(page.locator('#path')).toHaveText(
    line.map((m) => m.slice(0, 2) + '–' + m.slice(2)).join(''),
  )
  const calls = apiRequests(page)
  await retrySet(page, 10)
  await ready(page, 1)
  expect(await opening(page)).toBe(first)
  await expect(page.locator('#whole')).toHaveText('09')
  await playLine(page, line)
  await page.clock.fastForward(1300)
  await timeoutRounds(page, 2, 10)
  await expect(page.locator('#stats')).toContainText('1/10 kings · 10s per round')
  const retry = await page.locator('#points').innerText()
  expect(Number(retry.replaceAll(',', ''))).toBeGreaterThan(Number(score.replaceAll(',', '')))
  await page.locator('#leave').click()
  await expect(page.locator('#best')).toHaveText(score + ' pts')
  expect(calls).toEqual([])
})

test('standalone HTML works without a network and exports a timed report', async ({
  page,
  context,
}) => {
  const { pathToFileURL } = await import('node:url')
  const { readFileSync } = await import('node:fs')
  const calls = apiRequests(page)
  await context.setOffline(true)
  await page.goto(pathToFileURL('dist/Triple-Rush.html').href)
  await expect(page.locator('#scores')).toBeHidden()
  await page.locator('#help').click()
  await page.getByText('Licenses and credits').click()
  await expect(page.locator('#licenses')).toBeVisible()
  await page.locator('#licenses button').click()
  await page.locator('#guide').getByRole('button', { name: 'Close', exact: true }).click()
  await page.locator('#start').click()
  for (let i = 1; i <= 10; i++) {
    await ready(page, i)
    if (i === 1) {
      const tree = position(await opening(page)).moves
      const line = solution(position(await opening(page)))
      // Complete a legal attempt that leaves the king standing.
      const wrong = Object.entries(tree).flatMap(([a, seconds]) =>
        Object.entries(seconds).flatMap(([b, last]) =>
          Object.keys(last)
            .filter((m) => m.slice(2) !== line[2].slice(2))
            .map((c) => [a, b, c]),
        ),
      )[0]
      await playLine(page, wrong)
      await expect(page.locator('#flash')).toContainText('Missed')
    } else await page.clock.fastForward(10200)
    await expect(page.locator('#flash')).toBeVisible()
    await page.clock.fastForward(1300)
  }
  await expect(page.locator('#splits [data-outcome=miss]')).toHaveCount(1)
  await expect(page.locator('#splits [data-outcome=timeout]')).toHaveCount(9)
  const download = page.waitForEvent('download')
  await page.locator('#download').click()
  const csv = readFileSync(await (await download).path(), 'utf8')
    .trim()
    .split('\r\n')
  expect(csv).toHaveLength(11)
  expect(csv[1]).toMatch(/,3,miss,\d+,0$/)
  expect(csv[10]).toMatch(/^fresh,10000,10,.*,0,timeout,10000,0$/)
  await page.locator('#leave').click()
  await page.locator('#practice').click()
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'practice')
  await playLine(page, solution(position(await opening(page))))
  await page.locator('#leave').click()
  await expect(page.locator('#practice-results [data-outcome=independent]')).toHaveCount(1)
  expect(calls).toEqual([])
})
