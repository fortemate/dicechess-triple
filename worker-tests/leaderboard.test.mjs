import assert from 'node:assert/strict'
import test from 'node:test'
import { localWorker } from './local.ts'
import { publish, RankingError, rename, standings, withdraw } from '../worker/leaderboard.ts'

const cutoff = 1_800_000_000_000
const a = 'a'.repeat(64)
const b = 'b'.repeat(64)
const c = 'c'.repeat(64)

async function setup(t) {
  const { mf, db } = await localWorker()
  t.after(() => mf.dispose())
  return db
}

function session(db, player, id, score, kings, started = cutoff) {
  return db
    .prepare('INSERT INTO sessions (id,player,started,deck,score,kings) VALUES (?,?,?,?,?,?)')
    .bind(id, player, started, '[]', score, kings)
    .run()
}

function rejects(promise, code) {
  return assert.rejects(promise, (e) => e instanceof RankingError && e.code === code)
}

async function attempt(db, player, id, score, ms, started = cutoff) {
  await session(db, player, id, score, 1, started)
  await db
    .prepare('UPDATE sessions SET puzzles=? WHERE id=?')
    .bind(
      JSON.stringify([
        { dfen: 'same board QQQ', ms },
        { dfen: 'same board RRR', ms: null },
      ]),
      id,
    )
    .run()
}

test('puzzle bests improve on a lower total, keep the first holder on ties and respect withdrawal', async (t) => {
  const db = await setup(t)
  await attempt(db, a, 'first', 50_000, 3000)
  await attempt(db, b, 'tie', 60_000, 3000)
  await attempt(db, a, 'faster', 40_000, 2500)
  const current = async () => (await standings(db, b, 'tie')).bests
  await publish(db, a, 'first', 'Ada', cutoff, true)
  await publish(db, b, 'tie', 'Bee', cutoff, true)
  assert.deepEqual(await current(), [{ name: 'Ada', ms: 3000 }, null])
  await publish(db, a, 'faster', 'Ada', cutoff, true)
  await publish(db, b, 'tie', 'Bee', cutoff, true)
  assert.equal((await standings(db, a)).me.score, 50_000)
  assert.deepEqual(await current(), [{ name: 'Ada', ms: 2500 }, null])
  await withdraw(db, a)
  assert.deepEqual(await current(), [null, null])
})

test('a failed attempt to change nickname or an expired run cannot replace a record', async (t) => {
  const db = await setup(t)
  await attempt(db, a, 'first', 20_000, 3000)
  await session(db, b, 'old', 9000, 1)
  await attempt(db, b, 'fast', 30_000, 1650)
  await attempt(db, b, 'expired', 90_000, 750, cutoff - 1)
  await publish(db, a, 'first', 'Ada', cutoff, true)
  // A verified, pre-migration session has no per-puzzle evidence.
  await publish(db, b, 'old', 'Bee', cutoff, true)
  assert.equal((await standings(db, b, 'old')).bests, undefined)
  await rejects(publish(db, b, 'fast', 'ADA', cutoff, true), 'name_taken')
  await rejects(publish(db, b, 'expired', 'Bee', cutoff, true), 'invalid_run')
  assert.deepEqual((await standings(db, b, 'fast')).bests, [{ name: 'Ada', ms: 3000 }, null])
  await publish(db, b, 'fast', 'Bee', cutoff, true)
  await withdraw(db, a)
  assert.deepEqual((await standings(db, b, 'fast')).bests, [{ name: 'Bee', ms: 1650 }, null])
})

test('concurrent posts and stale retries can only lower the winning time', async (t) => {
  const db = await setup(t)
  await attempt(db, a, 'slow', 70_000, 2300)
  await attempt(db, b, 'fast', 60_000, 2200)
  await Promise.all([
    publish(db, a, 'slow', 'Ada', cutoff, true),
    publish(db, b, 'fast', 'Bee', cutoff, true),
  ])
  await publish(db, a, 'slow', 'Ada', cutoff, true)
  assert.deepEqual((await standings(db, a, 'slow')).bests, [{ name: 'Bee', ms: 2200 }, null])
})

test('posting requires an owned, completed, positive session inside the posting window', async (t) => {
  const db = await setup(t)
  await session(db, a, 'unfinished', null, null)
  await session(db, a, 'partial', 100, null)
  await session(db, a, 'zero', 0, 0)
  await session(db, a, 'expired', 100, 1, cutoff - 1)
  await session(db, b, 'other', 100, 1)
  await session(db, a, 'valid', 200, 2)
  for (const id of ['missing', 'unfinished', 'partial', 'zero', 'expired', 'other']) {
    await rejects(publish(db, a, id, 'Ada', cutoff), 'invalid_run')
  }
  assert.deepEqual(await standings(db, a), { top: [], me: null, total: 0, gap: null })
  await publish(db, a, 'valid', 'Ada', cutoff)
  await publish(db, a, 'valid', 'Ada', cutoff)
  await db.prepare('DELETE FROM sessions').run()
  const first = { name: 'Ada', score: 200, kings: 2, rank: 1 }
  assert.deepEqual(await standings(db, a), { top: [first], me: first, total: 1, gap: null })
  assert.deepEqual(await standings(db, b), { top: [first], me: null, total: 1, gap: null })
})

test('only a higher score replaces the first best and its position among ties', async (t) => {
  const db = await setup(t)
  await session(db, b, 'first', 800, 1)
  await publish(db, b, 'first', 'Bee', cutoff)
  await db.prepare('UPDATE leaderboard SET posted=1').run()
  await session(db, a, 'second', 800, 3)
  await publish(db, a, 'second', 'Ace', cutoff)
  await session(db, b, 'equal', 800, 4)
  await publish(db, b, 'equal', 'Bee', cutoff)
  await session(db, b, 'lower', 600, 5)
  await publish(db, b, 'lower', 'Bee', cutoff)
  await session(db, c, 'third', 500, 2)
  await publish(db, c, 'third', 'Cat', cutoff)
  const tied = await standings(db, c)
  assert.deepEqual(tied.top, [
    { name: 'Bee', score: 800, kings: 1, rank: 1 },
    { name: 'Ace', score: 800, kings: 3, rank: 1 },
    { name: 'Cat', score: 500, kings: 2, rank: 3 },
  ])
  assert.equal(tied.total, 3)
  assert.equal(tied.gap, 301)
  assert.equal((await standings(db, a)).gap, null)

  await session(db, b, 'higher', 950, 2)
  await publish(db, b, 'higher', 'Bee', cutoff)
  const better = await standings(db, a)
  assert.deepEqual(better.top[0], { name: 'Bee', score: 950, kings: 2, rank: 1 })
  assert.equal(better.me.rank, 2)
  assert.equal(better.gap, 151)
  assert.equal((await standings(db, c)).gap, 301)
})

test('a nickname is normalized and reserved atomically on both posting and editing', async (t) => {
  const db = await setup(t)
  await session(db, a, 'a', 100, 1)
  await session(db, b, 'b', 200, 2)
  await rejects(rename(db, a, 'Ada'), 'not_posted')
  for (const invalid of ['', '  ', '<name>', 'x\u202e', '🐈', 'a'.repeat(17), {}, null]) {
    await rejects(publish(db, a, 'a', invalid, cutoff), 'invalid_name')
  }
  await publish(db, a, 'a', '  Ri\u0304ga   7 ', cutoff)
  assert.equal((await standings(db, a)).me.name, 'Rīga 7')
  await rejects(publish(db, b, 'b', 'ＲĪＧＡ 7', cutoff), 'name_taken')
  await publish(db, b, 'b', 'Блиц', cutoff)
  await rejects(rename(db, b, 'rīga 7'), 'name_taken')
  await rejects(rename(db, b, '-bad'), 'invalid_name')
  await session(db, a, 'better', 300, 2)
  await rejects(publish(db, a, 'better', 'блиц', cutoff), 'name_taken')
  assert.deepEqual((await standings(db, a)).me, { rank: 2, name: 'Rīga 7', score: 100, kings: 1 })
  await rename(db, a, 'Šahs')
  await rename(db, b, 'Rīga 7')
  assert.deepEqual(
    (await standings(db, a)).top.map((row) => row.name),
    ['Rīga 7', 'Šahs'],
  )
})

test('simultaneous claims of the same nickname have one winner', async (t) => {
  const db = await setup(t)
  await session(db, a, 'a', 100, 1)
  await session(db, b, 'b', 200, 2)
  const claims = await Promise.allSettled([
    publish(db, a, 'a', 'Dice', cutoff),
    publish(db, b, 'b', 'ＤＩＣＥ', cutoff),
  ])
  const rejected = claims.filter((claim) => claim.status === 'rejected')
  assert.equal(rejected.length, 1)
  assert.ok(rejected[0].reason instanceof RankingError)
  assert.equal(rejected[0].reason.code, 'name_taken')
  assert.equal((await standings(db, a)).total, 1)
})

test('withdrawal releases the name and invalidates only the owner’s prior sessions', async (t) => {
  const db = await setup(t)
  await session(db, a, 'first', 100, 1)
  await session(db, a, 'other', 300, 3)
  await session(db, a, 'active', null, null)
  await session(db, b, 'second', 200, 2)
  await publish(db, a, 'first', 'Ada', cutoff)
  await withdraw(db, a)
  await withdraw(db, a)
  await rejects(publish(db, a, 'first', 'Ada', cutoff), 'invalid_run')
  await rejects(publish(db, a, 'other', 'Ada', cutoff), 'invalid_run')
  assert.deepEqual(await db.prepare('SELECT id FROM sessions').raw(), [['second']])
  await publish(db, b, 'second', 'Ada', cutoff)
  assert.equal((await standings(db, a)).me, null)
  await session(db, a, 'fresh', 50, 1)
  await publish(db, a, 'fresh', 'Ace', cutoff)
  assert.equal((await standings(db, a)).me.score, 50)
})

test('personal place stays exact through a tie crossing the 20-row cutoff', async (t) => {
  const db = await setup(t)
  const player = (n) => n.toString(16).padStart(64, '0')
  await db.batch(
    Array.from({ length: 22 }, (_, i) => {
      const n = 22 - i
      const score = n < 20 ? 300 : n < 22 ? 200 : 100
      return db
        .prepare(
          'INSERT INTO leaderboard (player,name,name_key,score,kings,posted) VALUES (?,?,?,?,1,1)',
        )
        .bind(player(n), 'P' + n, 'p' + n, score)
    }),
  )
  const tied = await standings(db, player(21))
  assert.equal(tied.total, 22)
  assert.equal(tied.top.length, 20)
  assert.equal(tied.top.at(-1).name, 'P20')
  assert.equal(tied.top.at(-1).rank, 20)
  assert.deepEqual(tied.me, { rank: 20, name: 'P21', score: 200, kings: 1 })
  assert.equal(tied.gap, 101)
  const last = await standings(db, player(22))
  assert.equal(last.me.rank, 22)
  assert.equal(last.gap, 101)
  assert.deepEqual(last.top, tied.top)
})
