// Run from the repository root after npm run build. No preview server or clock mocking.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium, expect } from '@playwright/test'

import { opening, playLine, ready } from '../e2e/play.ts'
import { solution } from '../src/review.ts'
import { position } from '../src/rules.ts'
import { rounds } from '../src/draw.ts'
import catalog from '../src/catalog.json' with { type: 'json' }

const bands = new Map(
  catalog.map((dfen, index) => [dfen, Math.floor((index * rounds) / catalog.length) + 1]),
)
const { values } = parseArgs({
  options: {
    runs: { type: 'string' },
    minutes: { type: 'string' },
    spectator: { type: 'boolean', default: false },
    timeout: { type: 'boolean', default: false },
    width: { type: 'string', default: '1920' },
    height: { type: 'string', default: '1080' },
  },
})
function positive(s) {
  const n = Number(s)
  assert.ok(Number.isSafeInteger(n) && n > 0, 'Expected a positive integer')
  return n
}
assert.ok(!values.minutes || !values.runs, 'Choose either --runs or --minutes')
const runs = values.runs === undefined ? undefined : positive(values.runs)
const durationMs = positive(values.minutes ?? '60') * 60000
const viewport = { width: positive(values.width), height: positive(values.height) }
const log = (event) => console.log(JSON.stringify(event))

// Keep only one run's callback intervals. These measure frame pacing, not GPU throughput.
async function monitor(page) {
  const samples = await page.evaluateHandle(() => {
    const gaps = []
    let previous
    function tick(time) {
      if (document.body.dataset.screen === 'play') {
        if (previous !== undefined) gaps.push(time - previous)
        previous = time
      } else previous = undefined
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    return () => {
      previous = undefined
      return gaps.splice(0)
    }
  })
  return async () => {
    const gaps = await samples.evaluate((read) => read())
    assert.ok(gaps.length, 'No animation frames')
    gaps.sort((a, b) => a - b)
    return {
      frames: gaps.length,
      fps: Math.round((1000 * gaps.length) / gaps.reduce((sum, n) => sum + n, 0)),
      p95ms: Math.round(gaps[Math.ceil(gaps.length * 0.95) - 1]),
      maxMs: Math.round(gaps.at(-1)),
      over50ms: gaps.filter((n) => n > 50).length,
    }
  }
}

async function memory(session) {
  // Compare retained memory only after handoff. A same-origin popup shares the player heap.
  const before = await session.send('Runtime.getHeapUsage')
  await session.send('HeapProfiler.collectGarbage')
  const after = await session.send('Runtime.getHeapUsage')
  const dom = await session.send('Memory.getDOMCounters')
  return { beforeBytes: before.usedSize, retainedBytes: after.usedSize, ...dom }
}

async function fits(page) {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement
    return [root.scrollWidth - innerWidth, root.scrollHeight - innerHeight]
  })
  assert.ok(
    overflow.every((v) => v <= 1),
    'Page overflow (width, height): ' + overflow,
  )
}

const seen = new Set()
async function puzzle(page, screen, round, timeout) {
  await ready(page, round)
  const dfen = await opening(page)
  assert.equal(bands.get(dfen), round, 'Wrong puzzle band or stale standalone build')
  if (seen.size === catalog.length) seen.clear()
  assert.ok(!seen.has(dfen), 'Position repeated before the catalog was exhausted')
  seen.add(dfen)
  if (round === 1) {
    await fits(page)
    if (screen) await fits(screen)
  }
  if (screen) {
    await expect(screen.locator('body')).toHaveAttribute('data-screen', 'play')
    await expect.poll(() => opening(screen)).toBe(dfen)
  }
  const flash = page.locator('#flash')
  if (timeout) {
    await expect(flash).toContainText('Time’s up', { timeout: 13000 })
    return
  }
  await playLine(page, solution(position(dfen)))
  await expect(flash).toHaveClass('win')
}

// A run belongs to the date it finished on. Either the game or the results
// countdown can cross midnight, before Playwright has time to read the score.
async function watchFinish(page) {
  return page.evaluateHandle(() => {
    let day
    new MutationObserver(() => {
      if (document.body.dataset.screen === 'finish') day = new Date().toDateString()
    }).observe(document.body, { attributeFilter: ['data-screen'] })
    return () => day
  })
}

const leaders = []
let day
async function handoff(page, screen, { name, points, manual }, finishedOn) {
  if (screen) {
    await expect(screen.locator('body')).toHaveAttribute('data-screen', 'finish')
    await expect(screen.locator('.entrant')).toHaveText(name)
    await expect(screen.locator('#score')).toHaveText(points.toLocaleString('en-US'))
    await fits(screen)
  }
  if (day !== finishedOn) leaders.length = 0
  day = finishedOn
  leaders.push({ name, points })
  leaders.sort((a, b) => b.points - a.points)
  leaders.splice(5)
  if (manual) await page.click('#again')
  await expect(page.locator('body[data-booth] #start')).toBeVisible({ timeout: 15000 })
  const atHome = await page.evaluate(() => new Date().toDateString())
  if (day !== atHome) leaders.length = 0
  // Both lists render rank, nickname and score in adjacent nodes.
  const rows = leaders.map((x, i) => String(i + 1) + x.name + x.points.toLocaleString('en-US'))
  await expect(page.locator('#booth-top li')).toHaveText(rows.map((row) => row + ' pts'))
  await fits(page)
  if (screen) {
    await expect(screen.locator('body')).toHaveAttribute('data-screen', 'home')
    await expect(screen.locator('.standings li:not(.vacant)')).toHaveText(rows)
    await expect(screen.locator('.standings li.vacant')).toHaveCount(5 - rows.length)
    await fits(screen)
  }
}

async function visitor(page, screen, n) {
  const name = 'Player ' + n
  await page.click('#start')
  await expect(page.locator('#booth-name')).toHaveValue('')
  await page.fill('#booth-name', name)
  await page.click('#booth-go')
  const miss = values.timeout && n === 1
  for (let i = 1; i <= rounds; i++) await puzzle(page, screen, i, miss && i === rounds)
  await expect(page.locator('#booth-result bdi')).toHaveText(name)
  await fits(page)
  const points = Number((await page.innerText('#points')).replaceAll(',', ''))
  const kings = miss ? rounds - 1 : rounds
  await expect(page.locator('#splits [data-outcome=capture]')).toHaveCount(kings)
  await expect(page.locator('#splits [data-outcome=timeout]')).toHaveCount(rounds - kings)
  assert.ok(points > 0 && points <= kings * 10000)
  return { n, name, points, kings, manual: n % 2 === 1 }
}

async function play(browser) {
  const errors = []
  const context = await browser.newContext({ viewport, offline: true })
  context.setDefaultTimeout(7500)
  context.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  context.on('page', (newPage) => newPage.on('websocket', (socket) => errors.push(socket.url())))
  context.on('weberror', (e) => errors.push(e.error().message))
  context.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  const page = await context.newPage()
  await page.goto(pathToFileURL('dist/Triple-Rush.html').href)
  await page.click('#booth')
  const popup = values.spectator && page.waitForEvent('popup')
  await page.click(values.spectator ? '#booth-display' : '#booth-enable')
  const screen = await popup
  if (screen) await screen.setViewportSize(viewport)
  const windows = context.pages()
  assert.equal(windows.length, values.spectator ? 2 : 1)
  await expect(page.locator('body[data-booth] #start')).toBeVisible()
  await fits(page)
  const session = await context.newCDPSession(page)
  if (screen) {
    const secondary = await context.newCDPSession(screen)
    assert.deepEqual(
      await secondary.send('Runtime.getIsolateId'),
      await session.send('Runtime.getIsolateId'),
    )
    await secondary.detach()
  }
  const meters = await Promise.all(windows.map(monitor))
  log({
    chrome: browser.version(),
    viewport,
    spectator: values.spectator,
    runs,
    durationMs: runs ? undefined : durationMs,
  })
  await sessions(page, screen, errors, session, meters)
}

async function sessions(page, screen, errors, session, meters) {
  const finishedOn = await watchFinish(page)
  let completed = 0
  let captures = 0
  const start = performance.now()
  const elapsed = () => Math.round(performance.now() - start)
  do {
    const record = await visitor(page, screen, completed + 1)
    await handoff(page, screen, record, await finishedOn.evaluate((read) => read()))
    completed++
    captures += record.kings
    assert.deepEqual(errors, [])
    assert.equal(page.context().pages().length, meters.length)
    const pacing = await Promise.all(meters.map((read) => read()))
    const sample = completed === 1 || completed % 10 === 0 ? await memory(session) : undefined
    log({ ...record, elapsedMs: elapsed(), pacing, memory: sample })
  } while (runs ? completed < runs : elapsed() < durationMs)
  const last = await memory(session)
  assert.deepEqual(errors, [])
  log({
    completed,
    captures,
    puzzles: completed * rounds,
    elapsedMs: elapsed(),
    memory: last,
    errors,
  })
}

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
try {
  await play(browser)
} finally {
  await browser.close()
}
