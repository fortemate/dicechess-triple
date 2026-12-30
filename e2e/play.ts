import { expect, type Page } from '@playwright/test'
import { squares } from '../src/rules.ts'

// Reconstruct the puzzle from the visible pieces and dice, without reading the deck.
export async function opening(page: Page) {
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
