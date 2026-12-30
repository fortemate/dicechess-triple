import assert from 'node:assert/strict'
import { test } from 'node:test'
import { packReplay } from '../scripts/pack-replay.ts'
import catalog from '../src/catalog.json' with { type: 'json' }
import { solution } from '../src/review.ts'
import { Run } from '../src/run.ts'
import { replay } from '../worker/replay.ts'

const deck = Array.from({ length: 10 }, (_, i) => i)
const puzzles = deck.map((i) => catalog[i * 400])
const data = packReplay(puzzles)
const capture = ['c1d2', 'd2b4', 'b4f8']
const miss = ['c1d2', 'd2a5', 'a5b4']
const timeout = { moves: [], elapsed: 10_000 }
const run = (first: unknown) => [first, ...Array(9).fill(timeout)]

test('replays a browser run across all bands with the issued puzzle order', () => {
  const order = deck.toReversed()
  const game = new Run(
    order.map((i) => puzzles[i]),
    10,
  )
  let elapsed = 0
  for (const i of order) {
    game.start(0)
    const ms = i * 1111
    for (const move of solution(game.turn)) game.play(move, ms)
    elapsed += ms
  }
  assert.equal(game.score, 100_000 - elapsed)
  assert.deepEqual(replay(data, order, game.splits), {
    score: game.score,
    kings: 10,
    elapsed,
    captures: order.map((i) => i * 1111),
  })
  assert.throws(() => replay(data, deck, game.splits), /Illegal move/)
})

test('credits only legal captures and includes misses and timeouts in elapsed time', () => {
  const win = { moves: capture, elapsed: 1234, points: 0, outcome: 'miss' }
  const loss = { moves: miss, elapsed: 1234, points: 9999, outcome: 'capture' }
  const empty = Array(10).fill(null)
  assert.deepEqual(replay(data, deck, run(win)), {
    score: 8766,
    kings: 1,
    elapsed: 91_234,
    captures: [1234, ...empty.slice(1)],
  })
  assert.deepEqual(replay(data, deck, run(loss)), {
    score: 0,
    kings: 0,
    elapsed: 91_234,
    captures: empty,
  })
  for (const moves of [[], capture.slice(0, 1), miss.slice(0, 2)]) {
    assert.deepEqual(replay(data, deck, run({ moves, elapsed: 10_000 })), {
      score: 0,
      kings: 0,
      elapsed: 100_000,
      captures: empty,
    })
    assert.throws(() => replay(data, deck, run({ moves, elapsed: 9999 })), /round ending/)
  }
  for (const moves of [capture, miss])
    assert.throws(() => replay(data, deck, run({ moves, elapsed: 10_000 })), /round ending/)
})

test('checks every move against its branch, including prefixes in timeout rounds', () => {
  for (const moves of [
    ['c1d2', 'd2a5', 'b4f8'],
    ['c1d2', 'd2a5', 'a5f8'],
    [...capture, 'a1a2'],
    [...miss, 'a1a2'],
  ])
    assert.throws(() => replay(data, deck, run({ moves, elapsed: 2345 })), /move/)
  for (const move of ['c1a8', 'C1D2', 'c1d2q', 'c1d2\n', '__proto__', ['c1d2'], null])
    assert.throws(() => replay(data, deck, run({ moves: [move], elapsed: 10_000 })), /move/)
  assert.throws(() => replay(data, deck, run({ moves: ['c1d2', 'a1a2'], elapsed: 10_000 })))
})

test('rejects invalid counts, puzzle indices, split shapes and clocks', () => {
  const splits = run(timeout)
  for (const bad of [null, {}, splits.slice(1), splits.concat(timeout)])
    assert.throws(() => replay(data, deck, bad), /length/)
  assert.throws(() => replay(data, deck.slice(1), splits), /length/)
  for (const i of [-1, 0.1, 10]) assert.throws(() => replay(data, [i, ...deck.slice(1)], splits))
  for (const bad of [null, {}, { elapsed: 10_000, moves: '' }, { moves: capture }])
    assert.throws(() => replay(data, deck, run(bad)))
  for (const elapsed of [-1, 1.5, '0', null, NaN, 10_001])
    assert.throws(() => replay(data, deck, run({ moves: capture, elapsed })), /elapsed/)
})

test('shared roots cost one slot each and mismatched or truncated binaries fail', () => {
  const one = packReplay([puzzles[0]])
  assert.equal(packReplay([puzzles[0], puzzles[0]]).byteLength, one.byteLength + 4)
  for (const end of [0, 8, data.byteLength - 4, data.byteLength - 1])
    assert.throws(() => replay(data.slice(0, end), deck, run(timeout)), /Invalid replay/)
  const bad = data.slice(0)
  new DataView(bad).setUint8(0, 0)
  assert.throws(() => replay(bad, deck, run(timeout)), /Invalid replay format/)
})
