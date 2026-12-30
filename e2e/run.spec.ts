import { expect, test, type Page } from '@playwright/test'
import { solution } from '../src/review.ts'
import { position, squares } from '../src/rules.ts'

// Reconstruct the puzzle from the visible pieces and dice, without reading the deck.
async function opening(page: Page) {
  const tiles = await page
    .locator('#board [data-square]')
    .evaluateAll((nodes) =>
      Object.fromEntries(
        nodes.map((el) => [el.getAttribute('data-square'), el.getAttribute('data-piece')]),
      ),
    )
  const roll = await page
    .locator('#dice [data-face]')
    .evaluateAll((nodes) => nodes.map((el) => el.getAttribute('data-face')).join(''))
  const board = squares.map((sq) => tiles[sq]).join('')
  expect(board).toHaveLength(64)
  expect(roll).toHaveLength(3)
  const ranks = board
    .match(/.{8}/g)!
    .map((rank) => rank.replace(/ +/g, (gap) => String(gap.length)))
  return ranks.join('/') + ' w - - 0 1 ' + roll
}

async function ready(page: Page, round: number) {
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'play')
  await expect(page.locator('#number')).toHaveText(new RegExp('^0?' + round + '$'))
  await expect(page.locator('#flash')).toBeHidden()
  await expect(page.locator('#board:not([inert])')).toBeVisible()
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
  expect(points).toBeLessThanOrEqual(150_000)
  await press('#repeat')
  await press('#retry-start')
  await ready(page, 1)
  expect(await opening(page)).toBe([...seen][0])
  await expect(page.locator('#score')).toHaveText('0')
  await press('#leave')
  await expect(page.locator('#quit')).toBeVisible()
  await press('#quit [value="end"]')
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'home')
})

test('each five-second deadline advances one round and awards zero', async ({ page }) => {
  const pace = page.locator('#paces [data-pace="5"]')
  await pace.click()
  await expect(pace).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#start').click()
  for (let i = 1; i <= 10; i++) {
    await ready(page, i)
    await page.clock.fastForward(5_100)
    if (i < 10) {
      await expect(page.locator('#flash')).toBeVisible()
      await page.clock.fastForward(1250)
    }
  }
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'finish')
  await expect(page.locator('#splits button[data-outcome="timeout"]')).toHaveCount(10)
  await expect(page.locator('#points')).toHaveText('0')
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
  await page.clock.fastForward(15100)
  await expect(page.locator('#flash')).toContainText('Time’s up')
  await expect(page.locator('#score')).toHaveText('0')
  await expect(tile(c.slice(2))).toHaveAttribute('data-piece', 'k')
})

test('changing pace keeps personal records separate, including practice', async ({ page }) => {
  const press = async (sq: string) => page.locator('[data-square=' + sq + ']').click()
  await page.locator('#start').click()
  await ready(page, 1)
  const first = await opening(page)
  const line = solution(position(first))
  for (const move of line) {
    await press(move.slice(0, 2))
    await press(move.slice(2))
  }
  await expect(page.locator('#flash')).toHaveClass('win')
  const score = await page.locator('#score').innerText()
  await page.clock.fastForward(1300)
  for (let i = 2; i <= 10; i++) {
    await ready(page, i)
    await page.clock.fastForward(15100)
    await expect(page.locator('#flash')).toBeVisible()
    await page.clock.fastForward(1300)
  }
  await expect(page.locator('#points')).toHaveText(score)
  await expect(page.locator('#splits button[aria-pressed=true]')).toHaveAttribute(
    'data-outcome',
    'timeout',
  )
  await page.locator('#splits button').first().click()
  await expect(page.locator('#example-label')).toContainText('Your line 01')
  await expect(page.locator('#path')).toHaveText(
    line.map((m) => m.slice(0, 2) + '–' + m.slice(2)).join(''),
  )
  await page.locator('#repeat').click()
  await page.locator('#retry-paces [data-pace="10"]').click()
  await page.locator('#retry-start').click()
  await ready(page, 1)
  expect(await opening(page)).toBe(first)
  await expect(page.locator('#whole')).toHaveText('09')
  for (const move of line) {
    await press(move.slice(0, 2))
    await press(move.slice(2))
  }
  await page.clock.fastForward(1300)
  for (let i = 2; i <= 10; i++) {
    await ready(page, i)
    await page.clock.fastForward(10100)
    await expect(page.locator('#flash')).toBeVisible()
    await page.clock.fastForward(1300)
  }
  await expect(page.locator('#summary')).toHaveText('Practice')
  await page.locator('#leave').click()
  await expect(page.locator('#best')).toHaveText(score + ' pts')
  await page.locator('#paces [data-pace="10"]').click()
  await expect(page.locator('#best')).not.toBeVisible()
})

test('standalone HTML works without a network and exports a timed report', async ({
  page,
  context,
}) => {
  const { pathToFileURL } = await import('node:url')
  const { readFileSync } = await import('node:fs')
  await context.setOffline(true)
  await page.goto(pathToFileURL('dist/Triple-Rush.html').href)
  await page.locator('#help').click()
  await page.getByText('Licenses and credits').click()
  await expect(page.locator('#licenses')).toBeVisible()
  await page.locator('#licenses button').click()
  await page.locator('#guide button').click()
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
      for (const m of wrong) {
        await page.locator('[data-square=' + m.slice(0, 2) + ']').click()
        await page.locator('[data-square=' + m.slice(2) + ']').click()
      }
      await expect(page.locator('#flash')).toContainText('Missed')
    } else await page.clock.fastForward(15200)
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
  expect(csv[10]).toMatch(/,0,timeout,15000,0$/)
})
