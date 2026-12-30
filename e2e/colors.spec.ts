import { expect, test, type Locator } from '@playwright/test'

// Compare the playing surface, excluding the rounded corners where the page shows through.
// Computed fill and stroke alone cannot detect a browser repainting SVGs at paint time.
async function surface(element: Locator) {
  const box = await element.boundingBox()
  if (!box) throw new Error('Missing playing surface')
  const inset = Math.ceil(box.width * 0.08)
  return element.page().screenshot({
    clip: {
      x: box.x + inset,
      y: box.y + inset,
      width: box.width - 2 * inset,
      height: box.height - 2 * inset,
    },
    animations: 'disabled',
  })
}

test('board and dice preserve their colors when the browser darkens the page', async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await page.locator('#board .piece.black').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  const board = page.locator('#board')
  const die = page.locator('#dice .die').first()
  const lightBoard = await surface(board)
  const lightDie = await surface(die)

  await page.emulateMedia({ colorScheme: 'dark' })
  if (browserName === 'chromium') {
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setAutoDarkModeOverride', { enabled: true })
  }
  expect((await surface(board)).equals(lightBoard), 'Board colors changed').toBe(true)
  expect((await surface(die)).equals(lightDie), 'Die colors changed').toBe(true)
})
