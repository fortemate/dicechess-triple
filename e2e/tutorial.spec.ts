import { test, expect } from '@playwright/test'
import { playLine } from './play.ts'

test('the demo explains repeated dice and keeps the notation for run reviews', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await expect(page.locator('#path')).toHaveText('Move the white rook')
  await page.click('#toggle')
  await page.clock.fastForward(1900)
  await expect(page.locator('#path')).toHaveText('Move the same rook again')
  await expect(page.locator('.die.used')).toHaveCount(1)
  await page.clock.fastForward(1900)
  await expect(page.locator('#path')).toHaveText('Take the black king')
  await expect(page.locator('.die.used')).toHaveCount(2)
})

test('rehearsing a capture never spends a booth set or creates a score', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.click('#booth')
  await page.click('#booth-enable')
  await page.click('#help')
  await page.click('#try-guide')
  await expect(page.locator('#path')).toContainText('b1')
  await expect(page.locator('#board .enabled')).toHaveCount(1)
  await page.click('[data-square=e1]')
  await expect(page.locator('#board .chosen')).toHaveCount(0)
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('[data-square=b1]')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-square=b3]')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.die.used')).toHaveCount(1)
  await playLine(page, ['b3h3', 'h3h5'])
  await expect(page.locator('#example-label')).toHaveText('Captured!')
  await expect(page.locator('#board .king')).toHaveCount(0)
  await page.clock.fastForward(3100)
  await expect(page.locator('#example-label')).toContainText('Demo')
  await expect(page.locator('#booth-top li')).toHaveCount(0)
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('fortemate.triple.booth.1')!).used),
  ).toEqual([])
})

test('the walkthrough can be abandoned, skipped or interrupted by a real game', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/')
  const guide = async () => {
    await page.click('#help')
    await page.click('#try-guide')
    await expect(page.locator('#board')).not.toHaveAttribute('inert', '')
  }
  await guide()
  await page.clock.fastForward(31000)
  await expect(page.locator('#board')).toHaveAttribute('inert', '')
  await guide()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect(page.locator('#example-label')).toContainText('Demo')
  await guide()
  await page.route('**/api/start', (route) => route.abort())
  await page.click('#start')
  await expect(page.locator('#board:not([inert])')).toBeVisible()
  await page.clock.fastForward(31000)
  await expect(page.locator('#play')).toBeVisible()
})

test('a held Enter cannot skip the example and deal a real set', async ({ page }) => {
  await page.goto('/')
  await page.click('#booth')
  await page.click('#booth-enable')
  await page.click('#help')
  await page.click('#try-guide')
  for (let i = 0; i < 9; i++) await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(page.locator('#board .chosen')).toHaveCount(1)
  await expect(page.locator('#example-label')).toContainText('1/3')
  await expect(page.locator('#booth-entry')).not.toBeVisible()
})

test('the guided board stays still on a small phone with five scores', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.evaluate(() =>
    localStorage.setItem(
      'fortemate.triple.booth.1',
      JSON.stringify({
        day: new Date().toDateString(),
        rows: Array.from({ length: 5 }, (_, i) => ({
          name: 'Visitor ' + i,
          score: 40000 - i,
          kings: 8,
        })),
      }),
    ),
  )
  await page.reload()
  await page.click('#booth')
  await page.click('#booth-enable')
  await expect(page.locator('#booth-top li')).toHaveCount(5)
  await page.click('#help')
  await page.click('#try-guide')
  const board = page.locator('#board')
  const start = await board.boundingBox()
  for (const tile of ['b1', 'b3', 'b3', 'h3', 'h3', 'h5']) {
    await page.locator('[data-square=' + tile + ']').click()
    expect(await board.boundingBox()).toEqual(start)
    await expect(page.locator('#path')).toBeInViewport({ ratio: 1 })
  }
})
