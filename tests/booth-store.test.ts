import assert from 'node:assert/strict'
import { test } from 'node:test'
import catalog from '../src/catalog.json' with { type: 'json' }
import { rounds } from '../src/draw.ts'
import { BoothStore } from '../src/booth-store.ts'
import type { Split } from '../src/run.ts'

const pool = Array.from({ length: 40 }, (_, i) => i + ' ' + ['NNN', 'BBB', 'RRR', 'QQQ'][i % 4])
const deck = pool.filter((_, i) => i % 4 === 0)
const before = new Date(2027, 0, 3, 23, 59, 59)
const after = new Date(2027, 0, 4)

function storage() {
  let value = ''
  return {
    getItem: () => value,
    setItem: (key: string, data: string) => {
      assert.equal(key, 'fortemate.triple.booth.1')
      value = data
    },
  }
}

function run(...captures: number[]): Split[] {
  return deck.map((dfen, i) => {
    const elapsed = captures[i] ?? 10000
    return {
      dfen,
      elapsed,
      moves: [],
      points: 10000 - elapsed,
      outcome: elapsed === 10000 ? 'timeout' : 'capture',
    }
  })
}

test('rotates through every band across visitors, reloads and midnight, with fresh cycle boundaries', () => {
  const saved = storage()
  const dealt: string[][] = []
  for (let i = 0; i < 8; i++) {
    const store = new BoothStore(pool, saved)
    store.top(i < 2 ? before : after)
    const set = store.deal(() => 0)
    set.forEach((value, j) => assert.equal(Math.floor(pool.indexOf(value) / 4), j))
    if (i % 4 === 0) assert.match(set[0], / (BBB|RRR|QQQ)$/)
    if (i) assert.ok(!set.some((p) => dealt[i - 1].includes(p)))
    dealt.push(set)
  }
  for (const start of [0, 4])
    assert.equal(new Set(dealt.slice(start, start + 4).flat()).size, pool.length)
  assert.equal(new Set(dealt[0].map((p) => p.slice(-3))).size, 4)
  assert.notEqual(new BoothStore(pool).deal(() => 0.99)[0], dealt[0][0])
  assert.throws(() => new BoothStore([]), RangeError)
  assert.throws(() => new BoothStore(pool.slice(1)), RangeError)
  assert.throws(() => new BoothStore([...pool, ...pool]), RangeError)
})

test('changing the catalog resets slot indices while records follow their exact positions', () => {
  const saved = storage()
  const first = new BoothStore(pool, saved)
  first.deal(() => 0)
  first.finish('Ace', run(500), before)
  const updated = [...pool]
  ;[updated[0], updated[1]] = [updated[1], updated[0]]
  const reload = new BoothStore(updated, saved)
  assert.deepEqual(
    reload.deal(() => 0),
    new BoothStore(updated).deal(() => 0),
  )
  assert.deepEqual(reload.bests(updated.slice(0, 2), before), [null, { name: 'Ace', ms: 500 }])
})

test('top five retain first ties and the best run for each normalized nickname', () => {
  const board = new BoothStore(pool)
  assert.equal(board.finish('Zero', run()).rank, null)
  assert.equal(board.finish(' Ａ  Team ', run(5000)).rank, 1)
  assert.equal(board.finish('a team', run(6000)).rank, null)
  assert.equal(board.finish('A team', run(5000)).rank, null)
  assert.deepEqual(board.top(), [{ name: 'A Team', score: 5000, kings: 1 }])
  assert.equal(board.finish('a team', run(4000)).rank, 1)
  assert.equal(board.finish('Tied', run(7000, 7000)).rank, 2)
  for (const name of ['B', 'C', 'D']) board.finish(name, run(4000))
  assert.equal(board.finish('E', run(4000)).rank, null)
  assert.equal(board.finish('Slow', run(9000)).rank, null)
  assert.equal(board.finish('C', run(6000, 6000)).rank, 1)
  assert.deepEqual(
    board.top().map((row) => row.name),
    ['C', 'a team', 'Tied', 'B', 'D'],
  )
  assert.deepEqual(board.top()[0], { name: 'C', score: 8000, kings: 2 })
})

test('puzzle times survive reload, update on slower runs, skip invalid times and retain first ties', () => {
  const saved = storage()
  const first = new BoothStore(pool, saved)
  first.finish('Pilot', run(300, 299, 9999, 3500, 3500), before)
  const second = new BoothStore(pool, saved)
  const { rank, bests } = second.finish('Challenger', run(300, 10000, 10000, 3050), before)
  assert.equal(rank, 2)
  assert.deepEqual(bests.slice(0, 5), [
    { name: 'Pilot', ms: 300 },
    null,
    { name: 'Pilot', ms: 9999 },
    { name: 'Challenger', ms: 3050 },
    { name: 'Pilot', ms: 3500 },
  ])
  assert.equal(second.finish('Pilot', run(10000, 800), before).rank, null)
  assert.deepEqual(second.bests(deck, before)[1], { name: 'Pilot', ms: 800 })
  assert.deepEqual(second.top(after), [])
  assert.deepEqual(second.bests(deck, after), Array(10).fill(null))
  assert.equal(second.finish('Next', run(6800), after).rank, 1)
  const third = new BoothStore(pool, saved)
  assert.deepEqual(third.top(after), [{ name: 'Next', score: 3200, kings: 1 }])
  assert.deepEqual(third.bests(deck, after)[0], { name: 'Next', ms: 6800 })
})

test('guest names avoid existing rows and record holders who left the top five', () => {
  const board = new BoothStore(pool)
  assert.equal(board.guest(before), 'Guest 01')
  board.finish('guest 01', run(400), before)
  for (const name of ['Ｇuest 02', 'A', 'B', 'C', 'D']) board.finish(name, run(1000, 1000), before)
  assert.equal(
    board.top(before).some((row) => row.name === 'guest 01'),
    false,
  )
  assert.equal(board.guest(before), 'Guest 03')
  assert.equal(board.guest(after), 'Guest 01')
})

test('blocked storage, malformed state, invalid runs and damaged rotation do not poison a station', () => {
  const deny = () => {
    throw new Error('Access denied')
  }
  const station = new BoothStore(pool, { getItem: deny, setItem: deny })
  station.finish('Guest 01', run(700), before)
  assert.equal(station.guest(before), 'Guest 02')
  assert.notEqual(station.deal(() => 0)[0], station.deal(() => 0)[0])
  const saved = storage()
  const fresh = new BoothStore(pool, saved)
  fresh.deal(() => 0)
  const data = JSON.parse(saved.getItem())
  data.day = before.toDateString()
  data.rows = [
    null,
    { name: 'bad!', score: 5, kings: 1 },
    { name: 'Impossible', kings: 2, score: 20001 },
  ]
  data.records = [
    null,
    { dfen: deck[0], name: 'X', ms: 0 },
    { dfen: 'unknown', name: 'Guest 01', ms: 500 },
  ]
  data.used = Array(10).fill(0)
  saved.setItem('fortemate.triple.booth.1', JSON.stringify(data))
  const reloaded = new BoothStore(pool, saved)
  assert.equal(reloaded.guest(before), 'Guest 01')
  assert.deepEqual(
    reloaded.deal(() => 0),
    new BoothStore(pool).deal(() => 0),
  )
  reloaded.finish('A', run(650).slice(1), before)
  reloaded.finish('B', run(-1), before)
  reloaded.finish('C', run(1300).reverse(), before)
  reloaded.finish('<>', run(700), before)
  assert.deepEqual(reloaded.top(before), [])
  assert.deepEqual(reloaded.bests(deck, before), Array(10).fill(null))
  assert.deepEqual(new BoothStore(pool, { getItem: () => '{', setItem: deny }).top(), [])
})

test('deals the whole shipped catalog once before repeating any opening or later puzzle', () => {
  const station = new BoothStore(catalog)
  const seen = new Set<string>()
  const openings = new Set<string>()
  const visits = catalog.length / rounds
  let last: string[] = []
  for (let i = 0; i < visits; i++) {
    // Even a constant random source cannot cause an early repeat.
    last = station.deal(() => 0.5)
    openings.add(last[0])
    for (const puzzle of last) seen.add(puzzle)
  }
  assert.equal(openings.size, visits)
  assert.deepEqual(seen, new Set(catalog))
  assert.ok(station.deal(() => 0.5).every((p) => !last.includes(p)))
})
