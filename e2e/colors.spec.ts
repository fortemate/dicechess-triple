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

// Chromium can round a composited drop shadow one level differently after a repaint.
// Compare every channel of every pixel, including the SVGs and square backgrounds.
async function assertColors(el: Locator, kind: 'board' | 'die', light: Buffer) {
  const dark = await surface(el, kind)
  if (dark.equals(light)) return
  const difference = await el.page().evaluate(
    async (images) => {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')!
      async function pixels(data: string) {
        const img = new Image()
        img.src = 'data:image/png;base64,' + data
        await img.decode()
        canvas.width = img.width
        canvas.height = img.height
        ctx.drawImage(img, 0, 0)
        return ctx.getImageData(0, 0, img.width, img.height)
      }
      const a = await pixels(images[0])
      const b = await pixels(images[1])
      if (a.width !== b.width || a.height !== b.height) throw new Error('Surface resized')
      return a.data.reduce((max, v, i) => Math.max(max, Math.abs(v - b.data[i])), 0)
    },
    [light.toString('base64'), dark.toString('base64')],
  )
  expect(difference, kind + ' color channel delta').toBeLessThanOrEqual(1)
}

for (const screen of ['home', 'play']) {
  test(`${screen} follows the system theme while preserving board and dice colors`, async ({
    page,
    browserName,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
    await page.goto('/')
    await page.locator('#board .piece.black').first().waitFor()
    if (screen === 'play') {
      await page.locator('#start').click()
      await expect(page.locator('#board:not([inert])')).toBeVisible()
    }
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    const board = page.locator('#board')
    const die = page.locator('#dice .die').first()
    const lightBoard = await surface(board, 'board')
    const lightDie = await surface(die, 'die')

    const root = page.locator('html')
    await expect(root).toHaveCSS('background-color', 'rgb(238, 234, 255)')
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
    await expect(root).toHaveCSS('background-color', 'rgb(23, 20, 47)')
    await expect(root).toHaveCSS('color', 'rgb(255, 253, 246)')
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
    await expect(root).toHaveCSS('background-color', 'rgb(238, 234, 255)')
    await expect(page.locator('body')).toHaveAttribute('data-screen', screen)

    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
    if (browserName === 'chromium') {
      const session = await page.context().newCDPSession(page)
      await session.send('Emulation.setAutoDarkModeOverride', { enabled: true })
    }
    await assertColors(board, 'board', lightBoard)
    await assertColors(die, 'die', lightDie)
  })
}
