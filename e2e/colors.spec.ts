import { expect, test, type Locator } from '@playwright/test'

// Compare the playing surface, excluding the rounded corners where the page shows through.
// Computed fill and stroke alone cannot detect a browser repainting SVGs at paint time.
async function surface(element: Locator, kind: 'board' | 'die') {
  const box = await element.boundingBox()
  if (!box) throw new Error('Missing playing surface')
  // Allow two pixels for antialiasing at fractional CSS coordinates in WebKit.
  const inset = Math.ceil(box.width * (kind === 'board' ? 0.02 : 0.08)) + 2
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

for (const screen of ['home', 'play']) {
  test(`${screen} follows the system theme while preserving board and dice colors`, async ({
    page,
    browserName,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/')
    await page.locator('#board .piece.black').first().waitFor()
    if (screen === 'play') {
      await page.locator('#start').click()
      await expect(page.locator('#board:not([inert])')).toBeVisible()
    }
    await page.evaluate(() => document.fonts.ready)
    const board = page.locator('#board')
    const die = page.locator('#dice .die').first()
    const lightBoard = await surface(board, 'board')
    const lightDie = await surface(die, 'die')

    const root = page.locator('html')
    await expect(root).toHaveCSS('background-color', 'rgb(238, 234, 255)')
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(root).toHaveCSS('background-color', 'rgb(23, 20, 47)')
    await expect(root).toHaveCSS('color', 'rgb(255, 253, 246)')
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(root).toHaveCSS('background-color', 'rgb(238, 234, 255)')
    await expect(page.locator('body')).toHaveAttribute('data-screen', screen)

    await page.emulateMedia({ colorScheme: 'dark' })
    if (browserName === 'chromium') {
      const session = await page.context().newCDPSession(page)
      await session.send('Emulation.setAutoDarkModeOverride', { enabled: true })
    }
    expect((await surface(board, 'board')).equals(lightBoard), 'Board colors changed').toBe(true)
    expect((await surface(die, 'die')).equals(lightDie), 'Die colors changed').toBe(true)
  })
}
