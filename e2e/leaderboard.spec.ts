import { expect, test } from '@playwright/test'
import catalog from '../src/catalog.json' with { type: 'json' }
import { solution } from '../src/review.ts'
import { position } from '../src/rules.ts'
import { localWorker } from '../worker-tests/local.ts'

test('plays ten real rounds, then posts, edits and removes a verified score', async ({ page }) => {
  test.setTimeout(90_000)
  const { mf, db } = await localWorker()
  try {
    // Serve API calls from the exact deployment bundle, with an isolated D1 per browser.
    await page.route('**/api/**', async (route) => {
      const req = route.request()
      const response = await mf.dispatchFetch(req.url(), {
        method: req.method(),
        headers: await req.allHeaders(),
        body: req.postData(),
      })
      await route.fulfill({
        status: response.status,
        contentType: 'application/json',
        body: await response.text(),
      })
    })
    await page.goto('/')
    const started = page.waitForResponse('**/api/start')
    await page.locator('#start').click()
    const { deck, bests } = await (await started).json()
    expect(deck).toHaveLength(10)
    expect(bests).toEqual(Array(10).fill(null))
    for (const slot of deck) {
      await expect(page.locator('#board:not([inert])')).toBeVisible()
      // Real wall clock, including on fast CI runners. Qualify for puzzle records.
      if (slot === deck[0]) await expect(page.locator('#clock')).toHaveText(/^\s*0[0-9]\.[0-6]/)
      for (const move of solution(position(catalog[slot]))) {
        await page.locator('[data-square=' + move.slice(0, 2) + ']').click()
        await page.locator('[data-square=' + move.slice(2) + ']').click()
      }
      await expect(page.locator('#flash')).toHaveClass('win')
    }
    await expect(page.locator('#post')).toBeVisible()
    await expect(page.locator('#splits .crown')).toHaveCount(0)
    await expect(page.locator('#holder')).toBeHidden()
    await expect(page.locator('#finish')).toHaveClass(/perfect/)
    const points = await page.locator('#points').innerText()
    const count = () => db.prepare('SELECT count(*) AS n FROM leaderboard').first('n')
    expect(await count()).toBe(0)
    await page.locator('#post').click()
    const dialog = page.locator('#leaderboard')
    const name = dialog.getByRole('textbox', { name: 'Nickname' })
    const click = (label: string) =>
      dialog.getByRole('button', { name: label, exact: true }).click()
    await name.fill('!oops')
    await click('Post score')
    await expect(dialog.getByRole('alert')).toBeVisible()
    expect(await count()).toBe(0)
    await name.fill('Swift Knight')
    await click('Post score')
    await expect(dialog.locator('#your-rank')).toContainText('#1 of 1')
    await expect(dialog.locator('#your-rank')).not.toContainText('%')
    await expect(dialog.locator('tr[aria-current]')).toContainText(points)
    await click('Close')
    const records = () => db.prepare('SELECT count(*) AS n FROM puzzle_records').first<number>('n')
    const n = await records()
    expect(n).toBeGreaterThan(0)
    await expect(page.locator('#splits .crown')).toHaveCount(n!)
    await page.locator('#splits button').first().click()
    await expect(page.locator('#holder')).toContainText('Swift Knight')
    await page.locator('#post').click()
    await click('Edit nickname')
    await expect(name).toHaveValue('Swift Knight')
    await name.fill('Рыцарь')
    await click('Save changes')
    await expect(dialog.locator('tr[aria-current]')).toContainText('Рыцарь')
    await expect(page.locator('#holder')).toContainText('Рыцарь')
    await click('Leave leaderboard')
    await click('Remove score')
    await expect(dialog).toContainText('No scores yet')
    expect(await count()).toBe(0)
    expect(await records()).toBe(0)
    await click('Close')
    await expect(page.locator('#holder')).toBeHidden()
    await expect(page.locator('#splits .crown')).toHaveCount(0)
    await page.reload()
    await expect(page.locator('#best')).toContainText(points)
  } finally {
    await mf.dispose()
  }
})

test('shows personal place beyond the top 20 and recovers from an unavailable board', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const top = Array.from({ length: 20 }, (_, i) => ({
    name: 'Knight ' + (i + 1),
    rank: i + 1,
    kings: 10,
    score: 50000 - i,
  }))
  const me = { name: 'Me', rank: 21, kings: 8, score: 48000 }
  let online = false
  await page.route('**/api/leaderboard', (route) =>
    online ? route.fulfill({ json: { top, me, gap: 1982, total: 24 } }) : route.abort(),
  )
  await page.goto('/')
  await page.locator('#scores').click()
  const dialog = page.locator('#leaderboard')
  await expect(dialog.getByRole('alert')).toBeVisible()
  online = true
  await dialog.getByRole('button', { name: 'Try again' }).click()
  await expect(dialog.locator('tbody tr')).toHaveCount(21)
  await expect(dialog.locator('tr.outside')).toContainText('Me')
  await expect(dialog.locator('#your-rank')).toContainText('Top 87.5%')
  await expect(dialog.locator('#your-rank')).toContainText('1,982 more points')
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})
