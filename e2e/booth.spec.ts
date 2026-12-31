import { expect, test, type Page } from '@playwright/test'
import { keepVisitActive, loadFullStandings, opening, pauseClock, playLine, ready } from './play.ts'
import { position } from '../src/rules.ts'
import { solution } from '../src/review.ts'

async function station(page: Page) {
  await page.locator('#booth').click()
  await page.locator('#booth-enable').click()
  await expect(page.locator('#booth')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#practice')).toBeHidden()
  await expect(page.locator('#scores')).toBeHidden()
}
async function guest(page: Page, name = '') {
  await page.locator('#start').click()
  await expect(page.locator('#booth-name')).toHaveValue('')
  if (name) await page.locator('#booth-name').fill(name)
  await page.locator('#booth-go').click()
  await ready(page, 1)
}

test('the phone invitation fits beside a full booth board without adding a control', async ({
  page,
}) => {
  await loadFullStandings(page)
  const invite = page.locator('.phone-invite')
  await expect(invite).toBeHidden()
  await station(page)
  await expect(page.locator('#booth-top li')).toHaveCount(5)
  await expect(invite.locator('strong')).toHaveText('Play on your phone')
  await expect(invite.locator('small')).toHaveText('rush.fortemate.com')
  await expect(invite.locator('a, button, [tabindex]')).toHaveCount(0)
  const code = invite.locator('img')
  await expect(code).toHaveAttribute('src', /^data:image\/svg\+xml/)
  for (const [width, height, colorScheme] of [
    [1280, 720, 'light'],
    [1920, 1080, 'dark'],
    [1024, 768, 'light'],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    await code.evaluate((img: HTMLImageElement) => img.decode())
    await expect(invite).toBeInViewport({ ratio: 1 })
    await expect(page.locator('#start')).toBeInViewport({ ratio: 1 })
    const board = (await page.locator('.frame').boundingBox())!
    const box = (await code.boundingBox())!
    expect(box.x).toBeGreaterThan(board.x + board.width)
    expect(box.width).toBeGreaterThanOrEqual(100)
    expect(box.height).toBeCloseTo(box.width, 0)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(invite).toBeHidden()
  await expect(page.locator('#booth-standings')).toBeInViewport({ ratio: 1 })
})

test('visitors on one station get fresh sets and a daily board without a global profile', async ({
  page,
}) => {
  const calls: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/api/')) calls.push(req.url())
  })
  await page.clock.install()
  await page.goto('/')
  if (test.info().project.name === 'desktop') await page.context().setOffline(true)
  else await page.route('**/api/**', (route) => route.abort())
  await station(page)
  const invite = page.locator('.phone-invite')
  await page.locator('#start').click()
  await page.locator('#booth-name').fill('!oops')
  await page.locator('#booth-go').click()
  await expect(page.locator('#booth-error')).not.toBeEmpty()
  await page.locator('#booth-name').fill('White Knight')
  await page.locator('#booth-go').click()
  await expect(invite).toBeHidden()
  const seen = new Set<string>()
  for (let i = 1; i <= 10; i++) {
    await ready(page, i)
    const board = await opening(page)
    seen.add(board)
    await page.clock.fastForward(500)
    await playLine(page, solution(position(board)))
    await expect(page.locator('#flash')).toHaveClass('win')
    await page.clock.fastForward(1250)
  }
  await expect(page.locator('#booth-result')).toContainText('White Knight')
  await expect(page.locator('#booth-result')).toContainText('#1 today')
  await expect(page.locator('#splits .crown')).toHaveCount(10)
  await expect(page.locator('#ranking')).toBeHidden()
  await expect(page.locator('#repeat')).toBeHidden()
  await expect(page.locator('#download')).toBeHidden()
  const points = await page.locator('#points').innerText()
  await page.clock.fastForward(6500)
  await page.locator('#splits button').first().click()
  await page.clock.fastForward(5000)
  await expect(page.locator('#finish')).toBeVisible()
  await page.mouse.move(110, 120)
  await page.clock.fastForward(5500)
  await expect(page.locator('#booth-top li')).toContainText(['White Knight'])
  await expect(page.locator('#booth-top li')).toContainText([points])
  await guest(page)
  for (let i = 1; i <= 10; i++) {
    await ready(page, i)
    const board = await opening(page)
    seen.add(board)
    await page.clock.fastForward(10100)
    await expect(page.locator('#flash')).toHaveClass('loss')
    await page.clock.fastForward(1250)
  }
  expect(seen.size).toBe(20)
  await expect(page.locator('#booth-result bdi')).toHaveText('Guest 01')
  await page.locator('#again').click()
  await expect(page.locator('#booth-top li')).toHaveCount(1)
  await page.locator('#booth').click()
  await page.locator('#booth-disable').click()
  await expect(page.locator('#practice')).toBeVisible()
  await expect(page.locator('#scores')).toBeVisible()
  await expect(page.locator('#booth-standings')).toBeHidden()
  await expect(invite).toBeHidden()
  await expect(page.locator('#origin')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('fortemate.triple.player'))).toBeNull()
  expect(calls).toEqual([])
})

test('an unattended guest, guide, setup or quit dialog cannot strand the booth', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/')
  await station(page)
  for (const [button, id, seconds] of [
    ['#start', '#booth-entry', 30],
    ['#help', '#guide', 60],
    ['#booth', '#booth-settings', 30],
  ] as const) {
    await page.locator(button).click()
    const modal = page.locator(id)
    await page.clock.fastForward((seconds - 2) * 1000)
    await expect(modal).toBeVisible()
    await page.keyboard.press('Tab')
    await page.clock.fastForward(3000)
    await expect(modal).toBeVisible()
    await page.clock.fastForward(seconds * 1000)
    await expect(modal).toBeHidden()
  }
  await guest(page)
  await page.locator('#leave').click()
  await page.clock.fastForward(10500)
  await expect(page.locator('#home')).toBeVisible()
  await expect(page.locator('#booth-top li')).toHaveCount(0)
})

test('active nickname entry leaves time for all ten rounds and a fresh visit', async ({ page }) => {
  await pauseClock(page)
  await page.goto('/')
  await station(page)
  await page.locator('#start').click()
  await expect(page.locator('#entry-seconds')).toHaveText('30')
  await page.clock.fastForward(25000)
  await page.locator('#booth-name').fill('Still typing')
  await page.clock.fastForward(19999)
  await expect(page.locator('#booth-entry')).toBeVisible()
  await expect(page.locator('#entry-seconds')).toHaveText('1')
  await page.clock.fastForward(1)
  await expect(page.locator('#booth-entry')).toBeHidden()
  await expect(page.locator('#start')).toBeFocused()
  await page.locator('#start').click()
  await expect(page.locator('#booth-name')).toHaveValue('')
  await page.locator('#booth-go').click()
  await page.clock.fastForward(1100)
  await page.clock.runFor(40)
  await ready(page, 1)
  await expect(page.locator('#booth-top li')).toHaveCount(0)
})

test('an active exit prompt cannot hold the station past three minutes', async ({ page }) => {
  await pauseClock(page)
  await page.goto('/')
  await station(page)
  const start = await page.evaluate(() => Date.now())
  await page.locator('#start').click()
  await page.clock.fastForward(20000)
  await page.locator('#booth-go').click()
  await page.clock.fastForward(1000)
  await page.clock.runFor(40)
  await ready(page, 1)
  await playLine(page, solution(position(await opening(page))))
  await page.locator('#leave').click()
  await keepVisitActive(page, start, () => page.keyboard.press('Tab'))
  await page.clock.fastForward(3999)
  await expect(page.locator('#quit')).toBeVisible()
  await page.clock.fastForward(1)
  await expect(page.locator('#quit')).toBeHidden()
  await expect(page.locator('#home')).toBeVisible()
  await expect(page.locator('#booth-top li')).toHaveCount(0)
  await page.clock.fastForward(2000)
  await expect(page.locator('#home')).toBeVisible()
})

test('a final capture just before handoff keeps the score and puzzle record', async ({ page }) => {
  await pauseClock(page)
  await page.goto('/')
  await station(page)
  const start = await page.evaluate(() => Date.now())
  await page.locator('#start').click()
  await page.locator('#booth-name').fill('Knight')
  await page.locator('#booth-go').click()
  for (let i = 1; i <= 9; i++) {
    await page.clock.fastForward(1250)
    await page.clock.runFor(40)
    await ready(page, i)
    await page.clock.fastForward(10100)
  }
  await page.locator('#leave').click()
  await keepVisitActive(page, start, () => page.keyboard.press('Tab'))
  await page.locator('#quit [value="stay"]').click()
  await page.clock.runFor(3500)
  await ready(page, 10)
  await playLine(page, solution(position(await opening(page))))
  await expect(page.locator('#flash')).toHaveClass('win')
  const points = await page.locator('#score').innerText()
  // The visit ends half a second into the final capture animation.
  await page.clock.fastForward(500)
  await expect(page.locator('#home')).toBeVisible()
  await expect(page.locator('#booth-top li')).toContainText([points])
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('fortemate.triple.booth.1')!),
  )
  expect(saved.records).toMatchObject([{ name: 'Knight' }])
  await page.clock.fastForward(1500)
  await expect(page.locator('#home')).toBeVisible()
})

test('a late entry after sleep cannot start a run or interrupt solo practice', async ({ page }) => {
  await pauseClock(page)
  await page.goto('/')
  await station(page)
  await page.locator('#start').click()
  await page.locator('#booth-name').fill('Before sleep')
  // The wall clock jumps while the browser is suspended. Submit runs before the next timer.
  await page.clock.setSystemTime(new Date(2027, 0, 1, 13, 5))
  await page.locator('#booth-go').click()
  await expect(page.locator('#booth-entry')).toBeHidden()
  await expect(page.locator('#home')).toBeVisible()
  await page.locator('#start').click()
  await page.locator('#booth-go').click()
  await page.locator('#leave').click()
  await page.locator('#quit [value="end"]').click()
  await page.locator('#booth').click()
  await page.locator('#booth-disable').click()
  await page.locator('#practice').click()
  await page.clock.fastForward(181000)
  await expect(page.locator('#practice-panel')).toBeVisible()
})

test('a late ranked response cannot reserve a booth set', async ({ page }) => {
  await page.addInitScript(() => {
    window.fetch = () =>
      new Promise((resolve) => {
        window.addEventListener(
          'late-response',
          () => resolve(Response.json({}, { status: 409 })),
          { once: true },
        )
        document.body.dataset.pending = 'true'
      })
  })
  await page.goto('/')
  await page.locator('#start').click()
  await expect(page.locator('body')).toHaveAttribute('data-pending', 'true')
  await page.locator('#leave').click()
  await page.locator('#quit [value=end]').click()
  await station(page)
  await page.evaluate(() => window.dispatchEvent(new Event('late-response')))
  const count = await page.evaluate(
    () => JSON.parse(localStorage.getItem('fortemate.triple.booth.1')!).used.length,
  )
  expect(count).toBe(0)
})

test('only an abandoned hidden player tab ends an active booth run', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await station(page)
  await guest(page)
  const hide = (hidden: boolean) =>
    page.evaluate((state) => {
      Object.defineProperty(document, 'hidden', { value: state, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await hide(true)
  await page.clock.fastForward(2500)
  await hide(false)
  await ready(page, 1)
  await hide(true)
  await page.clock.fastForward(11000)
  await hide(false)
  await expect(page.locator('#home')).toBeVisible()
  await expect(page.locator('#booth-top li')).toHaveCount(0)
})
