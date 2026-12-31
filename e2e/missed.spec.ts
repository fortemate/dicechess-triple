import { expect, test } from '@playwright/test'
import { opening, playLine, ready } from './play.ts'
import { position } from '../src/rules.ts'
import { solution } from '../src/review.ts'

test('practice restores only mistakes and timeouts, then returns to the verified result', async ({
  page,
  hasTouch,
}) => {
  const requests: string[] = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path.startsWith('/api/')) requests.push(path)
  })
  await page.clock.install()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route('**/api/start', (route) =>
    route.fulfill({
      json: {
        runId: '00000000-0000-4000-8000-000000000001',
        deck: Array.from({ length: 10 }, (_, i) => i * 400),
        bests: Array(10).fill({ ms: 9600, name: 'Ace' }),
      },
    }),
  )
  // The original run can finish verification while its puzzles are being practiced.
  await page.route('**/api/finish', async (route) => {
    await page.locator('#practice-panel').waitFor()
    const score = Number((await page.locator('#points').textContent())?.replaceAll(',', ''))
    await route.fulfill({ json: { score } })
  })
  await page.goto('/')
  await page.locator('#start').click()
  const boards: string[] = []
  for (let round = 1; round <= 10; round++) {
    await ready(page, round)
    const board = await opening(page)
    boards.push(board)
    const start = position(board)
    const [a, b, take] = solution(start)
    if (round === 2) {
      const miss = Object.keys(start.moves[a][b]).find((m) => m.slice(2, 4) !== take.slice(2, 4))!
      await playLine(page, [a, b, miss])
    } else if (round === 7) {
      await playLine(page, [a])
      await page.clock.fastForward(10100)
    } else await playLine(page, [a, b, take])
    await expect(page.locator('#flash')).toBeVisible()
    await page.clock.fastForward(1300)
  }

  await expect(page.locator('#missed-count')).toHaveText('2')
  await expect(page.locator('#splits [data-outcome=miss]')).toHaveCount(1)
  await expect(page.locator('#splits [data-outcome=timeout]')).toHaveCount(1)
  const score = await page.locator('#points').innerText()
  const splits = await page.locator('#splits').innerText()
  await page.clock.fastForward(1700)
  // The initial review must not give away the first move.
  await expect(page.locator('#trail g, #path span, #board .chosen')).toHaveCount(0)
  await expect(page.locator('#toggle')).toHaveAccessibleName('Show solution')
  const practice = page.locator('#practice-missed')
  if (hasTouch) await practice.tap()
  else await practice.click()
  await expect(page.locator('#verification')).toHaveText('Verified · Private')
  await expect(page.locator('#practice-number')).toHaveText('1/2')
  await expect(page.locator('#practice-mode')).toHaveText('Round 02')
  await expect(
    page.locator('#holder, #clock, #post, #target').filter({ visible: true }),
  ).toHaveCount(0)
  expect(await opening(page)).toBe(boards[1])
  await page.clock.fastForward(60000)
  await page.locator('#practice-hint').click()
  await expect(page.locator('#trail g')).toBeVisible()
  await playLine(page, solution(position(boards[1])))
  await page.locator('#practice-next').click()
  expect(await opening(page)).toBe(boards[6])
  await expect(page.locator('#practice-mode')).toHaveText('Round 07')
  await expect(page.locator('#practice-number')).toHaveText('2/2')
  await expect(page.locator('#dice .used')).toHaveCount(0)
  await expect(page.locator('#practice-next')).toHaveText('View recap')
  await playLine(page, solution(position(boards[6])))
  await page.locator('#practice-next').click()
  const rows = page.locator('#practice-results button')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toHaveAttribute('data-outcome', 'assisted')
  await expect(rows.last()).toHaveAttribute('data-outcome', 'independent')
  await expect(rows.locator('span:first-child')).toHaveText(['02', '07'])
  await rows.last().click()
  await expect(page.locator('#example-label')).toContainText('Your line 07')
  await page.locator('#back-to-run').click()
  await expect(page.locator('#post')).toBeVisible()
  await expect(page.locator('#holder')).toContainText('Ace')
  await expect(page.locator('#points')).toHaveText(score)
  expect(await page.locator('#splits').innerText()).toBe(splits)
  await page.setViewportSize(hasTouch ? { width: 320, height: 568 } : { width: 1366, height: 768 })
  await expect(practice).toBeInViewport({ ratio: 1 })
  if (!hasTouch) await expect(page.locator('#actions')).toBeInViewport({ ratio: 1 })
  await page.locator('#toggle').click()
  await expect(page.locator('#trail g')).toBeVisible()
  await expect(page.locator('#example-label')).toContainText('Solution 02')
  await page.locator('#leave').click()
  await expect(page.locator('#best')).toHaveText(score + ' pts')
  expect(requests).toEqual(['/api/start', '/api/finish'])
})
