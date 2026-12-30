import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import test from 'node:test'
import { localWorker } from './local.ts'
import { replayVersion as version } from '../scripts/version.ts'
import catalog from '../src/catalog.json' with { type: 'json' }
import { feedbackMs, readyMs, rounds } from '../src/draw.ts'
import { solution } from '../src/review.ts'
import { position } from '../src/rules.ts'

const site = 'https://rush.fortemate.com'
const owner = randomUUID()
const other = randomUUID()
const empty = { top: [], me: null, total: 0, gap: null }
const timeout = { moves: [], elapsed: 10_000 }

async function setup(t) {
  const { mf, db, rate } = await localWorker()
  t.after(() => mf.dispose())
  async function request(path, body, { token = owner, headers } = {}) {
    const response = await mf.dispatchFetch(site + '/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Origin: site,
        'Content-Type': 'application/json',
        ...(token && { Authorization: 'Bearer ' + token }),
        ...headers,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    return response
  }

  async function api(path, body, options) {
    const response = await request(path, body, options)
    const result = await response.json()
    assert.equal(
      response.status,
      options?.status ?? 200,
      path + ' returned ' + JSON.stringify(result),
    )
    return result
  }

  async function invalid(path, body, token = owner, error = 'invalid_run') {
    assert.deepEqual(await api(path, body, { token, status: 400 }), { error })
  }

  function age(runId, elapsed, overhead = 100) {
    const started = Date.now() - readyMs - feedbackMs * rounds - elapsed - overhead
    return db.prepare('UPDATE sessions SET started=? WHERE id=?').bind(started, runId).run()
  }

  return { db, api, invalid, age, request, rate }
}

test('health is public, game requests require authorization and bounded same-origin JSON', async (t) => {
  const { api } = await setup(t)
  assert.deepEqual(await api('health', undefined, { token: null }), { ok: true })
  await api('missing', {}, { status: 404 })
  await api('start', undefined, { status: 405 })
  for (const path of ['start', 'finish', 'leaderboard']) {
    await api(path, {}, { token: null, status: 401 })
    await api(path, {}, { token: 'bad-token', status: 401 })
    await api(path, {}, { headers: { Origin: 'https://example.org' }, status: 403 })
  }
  await api('start', { version }, { headers: { 'Content-Type': 'text/plain' }, status: 415 })
  await api('start', { version }, { headers: { 'Content-Encoding': 'identity' }, status: 413 })
  await api('start', { version: 'x'.repeat(4096) }, { status: 413 })
  for (const bad of ['{', null, [], 123]) await api('start', bad, { status: 400 })
})

test('starts pin the replay version, deal fresh bands and store only a hashed profile key', async (t) => {
  const { api, invalid, db, age } = await setup(t)
  await invalid('start', { version: 'old' })
  await invalid('start', {})
  const first = await api('start', { version })
  const next = await api('start', { version })
  assert.notEqual(first.runId, next.runId)
  assert.equal(first.deck.length, rounds)
  assert.match(catalog[first.deck[0]], / (BBB|QQQ|RRR)$/)
  for (const [i, slot] of first.deck.entries()) {
    assert.equal(Math.floor((slot * rounds) / catalog.length), i)
    assert.ok(!next.deck.includes(slot))
  }
  const session = await db.prepare('SELECT * FROM sessions WHERE id=?').bind(first.runId).first()
  assert.equal(session.player, createHash('sha256').update(owner).digest('hex'))
  assert.deepEqual(JSON.parse(session.deck), { version, deck: first.deck })
  assert.deepEqual(first, { runId: session.id, deck: first.deck })

  const splits = Array(rounds).fill(timeout)
  await age(first.runId, 100_000)
  await db
    .prepare('UPDATE sessions SET deck=? WHERE id=?')
    .bind(JSON.stringify({ version: 'old', deck: first.deck }), first.runId)
    .run()
  await invalid('finish', { runId: first.runId, splits })
  await age(next.runId, 3_600_000)
  await invalid('finish', { runId: next.runId, splits })
  await api('start', { version })
  assert.equal(
    await db.prepare('SELECT id FROM sessions WHERE id=?').bind(next.runId).first(),
    null,
  )
})

test('only the owner can finish once, then opt in, edit and withdraw a verified result', async (t) => {
  const { api, invalid, age } = await setup(t)
  const { runId, deck } = await api('start', { version })
  const post = { action: 'post', runId, name: '  Ace   7 ' }
  await invalid('leaderboard', post)
  const moves = solution(position(catalog[deck[0]]))
  const splits = [{ moves, elapsed: 1234, points: 9999 }, ...Array(9).fill(timeout)]
  const finish = { runId, splits }
  await age(runId, 91_234)
  await invalid('finish', finish, other)
  assert.deepEqual(await api('finish', finish), { score: 8766, kings: 1, elapsed: 91_234 })
  await invalid('finish', finish)
  await invalid('leaderboard', post, other)
  await invalid('leaderboard', { ...post, name: '<Ace>' }, owner, 'invalid_name')
  assert.deepEqual(await api('leaderboard', {}), empty)

  const me = { name: 'Ace 7', score: 8766, kings: 1, rank: 1 }
  const board = { top: [me], me, total: 1, gap: null }
  assert.deepEqual(await api('leaderboard', post), board)
  assert.deepEqual(await api('leaderboard', {}, { token: other }), { ...board, me: null })
  await invalid('leaderboard', { action: 'rename', name: 'Zed' }, other, 'not_posted')
  const renamed = await api('leaderboard', { action: 'rename', name: 'Zed' })
  assert.deepEqual(renamed.me, { ...me, name: 'Zed' })
  assert.deepEqual(await api('leaderboard', { action: 'withdraw' }), empty)
  await invalid('leaderboard', post)
})

test('illegal journals and implausible durations never consume a valid run', async (t) => {
  const { api, invalid, age } = await setup(t)
  const { runId, deck } = await api('start', { version })
  const splits = deck.map((slot) => ({ moves: solution(position(catalog[slot])), elapsed: 4000 }))
  await invalid('finish', { runId, splits })
  await age(runId, 40_000, 9000)
  await invalid('finish', { runId, splits })
  await age(runId, 40_000)
  for (const bad of [
    null,
    splits.slice(1),
    splits.concat(timeout),
    [{ moves: ['a1a1'], elapsed: 4000 }, ...splits.slice(1)],
    [{ moves: splits[0].moves.slice(0, 2), elapsed: 4000 }, ...splits.slice(1)],
    [{ ...splits[0], elapsed: 4000.5 }, ...splits.slice(1)],
  ])
    await invalid('finish', { runId, splits: bad })
  assert.deepEqual(await api('finish', { runId, splits }), {
    score: 60_000,
    kings: 10,
    elapsed: 40_000,
  })
})

test('a zero score finishes successfully but cannot be published', async (t) => {
  const { api, age, invalid } = await setup(t)
  const { runId } = await api('start', { version })
  const splits = Array(rounds).fill(timeout)
  await age(runId, 100_000)
  assert.deepEqual(await api('finish', { runId, splits }), { score: 0, kings: 0, elapsed: 100_000 })
  await invalid('leaderboard', { action: 'post', runId, name: 'Ace' })
})

test('competing finishes save exactly one of two plausible scores', async (t) => {
  const { db, api, age, request } = await setup(t)
  const { runId, deck } = await api('start', { version })
  const moves = solution(position(catalog[deck[0]]))
  const attempts = [1000, 1100]
  await age(runId, 91_100)
  const responses = await Promise.all(
    attempts.map((elapsed) =>
      request('finish', {
        runId,
        splits: [{ moves, elapsed }, ...Array(9).fill(timeout)],
      }),
    ),
  )
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400])
  const winner = responses.findIndex((r) => r.status === 200)
  const score = 10_000 - attempts[winner]
  assert.equal((await responses[winner].json()).score, score)
  assert.deepEqual(await responses[1 - winner].json(), { error: 'invalid_run' })
  assert.equal(
    await db.prepare('SELECT score FROM sessions WHERE id=?').bind(runId).first('score'),
    score,
  )
})

test('the request limit also applies across profiles and API routes', async (t) => {
  // Miniflare resets counters at wall-clock boundaries. Repeat on a fresh
  // instance if a window ended during the burst.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { rate, invalid, request } = await setup(t)
    const window = () => Math.floor(Date.now() / (rate.period * 1000))
    const start = window()
    for (let i = 0; i < rate.limit; i++) await invalid('start', { version: 'old' })
    const response = await request('leaderboard', {}, { token: other })
    const result = await response.json()
    if (attempt === 0 && response.status === 200 && window() !== start) continue
    assert.equal(response.status, 429)
    assert.deepEqual(result, { error: 'rate_limit' })
    break
  }
})
