import { expect, test, type Page } from '@playwright/test'
import { solution } from '../src/review.ts'
import { position } from '../src/rules.ts'
import { opening, playLine } from './play.ts'

const notation = (move: string) => move.slice(0, 2) + '–' + move.slice(2, 4)

async function finish(page: Page) {
  await page.locator('#leave').click()
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'practice-finish')
  await expect(page.locator('#practice-stats')).toBeVisible()
  return page.locator('#practice-results button')
}

test.beforeEach(async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
})

test('practice allows half an hour to think without touching scores or the API', async ({
  page,
  hasTouch,
}) => {
  const calls: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/')) calls.push(r.url())
  })
  await page.evaluate(() => {
    localStorage.setItem('fortemate.triple.best.10', '123')
    localStorage.setItem('fortemate.triple.best.15', '456')
  })
  await page.reload()
  await expect(page.locator('#best')).toHaveText('123 pts')
  if (hasTouch) await page.locator('#practice').tap()
  else await page.locator('#practice').click()
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'practice')
  await expect(page.locator('#retry')).toBeHidden()
  await expect(page.locator('#board')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('#practice-next')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('#clock')).toBeHidden()
  await expect(page.locator('#score')).toBeHidden()

  const first = await opening(page)
  await page.clock.fastForward(30 * 60_000)
  expect(await opening(page)).toBe(first)
  await expect(page.locator('#flash')).toBeHidden()
  await playLine(page, solution(position(first)))
  await expect(page.locator('#practice-status')).toContainText('Solved')
  await page.clock.fastForward(60_000)
  await expect(page.locator('#practice-number')).toHaveText('01')
  const rows = await finish(page)
  await expect(rows).toHaveCount(1)
  await expect(rows).toHaveAttribute('data-outcome', 'independent')
  await expect(rows).toContainText('30m')
  await expect(page.locator('#ranking')).toBeHidden()
  await page.locator('#leave').click()
  await expect(page.locator('#best')).toHaveText('123 pts')
  const saved = await page.evaluate(() =>
    [5, 10, 15].map((s) => localStorage.getItem('fortemate.triple.best.' + s)),
  )
  expect(saved).toEqual([null, '123', '456'])
  expect(await page.evaluate(() => localStorage.getItem('fortemate.triple.player'))).toBeNull()
  expect(calls).toEqual([])
})

test('undo restores the last die after a miss and the hint continues from that position', async ({
  page,
}) => {
  await page.locator('#practice').click()
  const puzzle = position(await opening(page))
  const [a, b, take] = solution(puzzle)
  const miss = Object.keys(puzzle.moves[a][b]).find((m) => m.slice(2) !== take.slice(2))!
  await playLine(page, [a, b])
  const before = await opening(page)
  await playLine(page, [miss])
  await expect(page.locator('#dice .used')).toHaveCount(3)
  await expect(page.locator('#practice-status')).toContainText('Undo')
  await expect(page.locator('#undo')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#dice .used')).toHaveCount(2)
  expect(await opening(page)).toBe(before)
  await page.locator('#practice-hint').click()
  await expect(page.locator('#practice-status')).toContainText(notation(take))
  await expect(page.locator('#trail g')).toBeVisible()
  await page.clock.fastForward(5 * 60_000)
  await playLine(page, [take])
  await expect(page.locator('#practice-status')).toContainText('Solved')
  await expect(page.locator('#trail g')).toHaveCount(0)
  const rows = await finish(page)
  await expect(rows).toHaveAttribute('data-outcome', 'assisted')
  await expect(rows.locator('span').nth(1)).toHaveText(/^<?[0-9]+s$/)
})

test('with reduced motion the solution waits for each step, then lets the player try', async ({
  page,
}) => {
  await page.locator('#practice').click()
  const first = await opening(page)
  const line = solution(position(first))
  await playLine(page, [line[0]])
  await page.locator('#solution').click()
  await page.clock.fastForward(15_000)
  expect(await opening(page)).toBe(first)
  await expect(page.locator('#board')).toHaveAttribute('inert', '')
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('#trail g')).toBeVisible()
    await page.locator('#step-solution').click()
    await expect(page.locator('#dice .used')).toHaveCount(i + 1)
  }
  await expect(page.locator('#board .king')).toHaveCount(0)
  await page.locator('#try-yourself').click()
  expect(await opening(page)).toBe(first)
  await playLine(page, line)
  await expect(page.locator('#practice-status')).toContainText('Solved')
  const rows = await finish(page)
  await expect(rows).toHaveAttribute('data-outcome', 'viewed')
})

test('automatic playback stops when the player returns to the board', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('#practice').click()
  const first = await opening(page)
  await page.locator('#solution').click()
  await expect(page.locator('#dice .used')).toHaveCount(1)
  await page.locator('#pause-solution').click()
  await page.clock.fastForward(10_000)
  await expect(page.locator('#dice .used')).toHaveCount(1)
  await page.locator('#pause-solution').click()
  await expect(page.locator('#dice .used')).toHaveCount(2)
  await page.locator('#try-yourself').click()
  await page.clock.fastForward(10_000)
  expect(await opening(page)).toBe(first)
  await expect(page.locator('#board')).not.toHaveAttribute('inert', '')
})

test('manual Next goes beyond ten puzzles, with review and a clean restart', async ({ page }) => {
  await page.locator('#practice').click()
  const seen = new Set<string>()
  for (let i = 0; i < 11; i++) {
    seen.add(await opening(page))
    await page.locator('#practice-next').click()
  }
  await expect(page.locator('#practice-number')).toHaveText('12')
  const last = await opening(page)
  seen.add(last)
  expect(seen.size).toBe(12)
  await playLine(page, solution(position(last)))
  const rows = await finish(page)
  await expect(rows).toHaveCount(12)
  await expect(page.locator('#practice-results [data-outcome=skipped]')).toHaveCount(11)
  await expect(rows.last()).toHaveAttribute('data-outcome', 'independent')
  await rows.first().click()
  const first = [...seen][0]
  await expect(page.locator('#example-label')).toContainText('01')
  await expect(page.locator('#path')).toHaveText(solution(position(first)).map(notation).join(''))
  expect(await opening(page)).toBe(first)
  await page.locator('#new-practice').click()
  await expect(page.locator('#practice-number')).toHaveText('01')
  await expect(page.locator('#board')).not.toHaveAttribute('inert', '')
  await playLine(page, solution(position(await opening(page))))
  await expect(await finish(page)).toHaveCount(1)
})

test('a held Enter cannot advance a solved puzzle or dismiss the recap', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.locator('#practice').click()
  const board = page.locator('#board')
  const initial = await board.boundingBox()
  await expect(page.locator('#practice-next')).toBeInViewport({ ratio: 1 })
  const [a, b, take] = solution(position(await opening(page)))
  await playLine(page, [a, b])
  await page.locator('[data-square=' + take.slice(0, 2) + ']').click()
  await page.locator('[data-square=' + take.slice(2, 4) + ']').focus()
  async function holdEnter() {
    for (let i = 0; i < 5; i++) await page.keyboard.down('Enter')
    await page.keyboard.up('Enter')
  }
  await holdEnter()
  await expect(page.locator('#practice-status')).toContainText('Solved')
  await expect(page.locator('#practice-next')).toBeFocused()
  await expect(page.locator('#practice-line')).toContainText(notation(take))
  expect(await board.boundingBox()).toEqual(initial)
  await page.locator('#leave').focus()
  await holdEnter()
  await expect(page.locator('#practice-results button')).toHaveCount(1)
  await expect(page.locator('#practice-finish')).toBeVisible()
})
