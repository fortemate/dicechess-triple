import { expect, type Page } from '@playwright/test'
import { squares } from '../src/rules.ts'

export async function loadFullStandings(page: Page) {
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
}

export async function pauseClock(page: Page) {
  await page.clock.install({ time: new Date(2027, 0, 1, 13) })
  await page.clock.pauseAt(new Date(2027, 0, 1, 13, 1))
}

// Keep interacting before each idle timeout and stop four seconds before handoff.
export async function keepVisitActive(page: Page, start: number, interact: () => Promise<void>) {
  const left = () => page.evaluate((end) => end - Date.now(), start + 180_000)
  while ((await left()) > 12000) {
    await page.clock.fastForward(8000)
    await interact()
  }
  await page.clock.fastForward((await left()) - 4000)
  await interact()
}

// Reconstruct the puzzle from the visible pieces and dice, without reading the deck.
export async function opening(page: Page) {
  const tiles = await page
    .locator('#board [data-square]')
    .evaluateAll((nodes: HTMLElement[]) =>
      Object.fromEntries(nodes.map((el) => [el.dataset.square, el.dataset.piece])),
    )
  const roll = await page
    .locator('#dice [data-face]')
    .evaluateAll((nodes: HTMLElement[]) => nodes.map((el) => el.dataset.face).join(''))
  const board = squares.map((sq) => tiles[sq]).join('')
  expect(board).toHaveLength(64)
  expect(roll).toHaveLength(3)
  const ranks = board
    .match(/.{8}/g)!
    .map((rank) => rank.replace(/ +/g, (gap) => String(gap.length)))
  return ranks.join('/') + ' w - - 0 1 ' + roll
}

export async function ready(page: Page, round: number) {
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'play')
  await expect(page.locator('#number')).toHaveText(new RegExp('^0?' + round + '$'))
  await expect(page.locator('#flash')).toBeHidden()
  await expect(page.locator('#board:not([inert])')).toBeVisible()
}

export async function playLine(page: Page, line: string[]) {
  for (const move of line) {
    await page.locator(`#board [data-square="${move.slice(0, 2)}"]`).click()
    await page.locator(`#board [data-square="${move.slice(2)}"]`).click()
  }
}
