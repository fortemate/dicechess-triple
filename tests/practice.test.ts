import assert from 'node:assert/strict'
import { test } from 'node:test'
import catalog from '../src/catalog.json' with { type: 'json' }
import { missedPuzzles, Practice, practiceOutcome, practiceStats } from '../src/practice.ts'
import { solution } from '../src/review.ts'
import { Run } from '../src/run.ts'

const kings = '8/8/8/8/5k2/2K5/8/8 w - - 0 1 KKK'
const clearance = 'rn1k1b2/pp3pp1/4p3/1b2r2p/8/2P1P3/P1PBpPPP/2RQKB1R w - - 0 1 BQR'
const deck = Array.from({ length: 10 }, (_, i) => (i % 2 ? clearance : kings))

test('missed practice restores original boards and dice in order without changing a scored run', () => {
  const run = new Run(deck, 10)
  for (let i = 0; i < deck.length; i++) {
    run.start(0)
    if (i === 1) {
      run.play(solution(run.turn)[0], 500)
      run.expire(10000)
    } else if (i === 6) {
      for (const move of ['c3b2', 'b2a1', 'a1a2']) run.play(move, 750)
    } else {
      for (const move of solution(run.turn)) run.play(move, 1000)
    }
  }
  const original = structuredClone(run.splits)
  const missed = missedPuzzles(run.splits)
  assert.deepEqual(missed, [
    { round: 2, dfen: clearance },
    { round: 7, dfen: kings },
  ])
  const p = new Practice({ missed }, 0)
  assert.equal(p.turn.dfen, clearance)
  assert.equal(p.lastPuzzle, false)
  for (const move of solution(p.turn)) p.play(move, 60000)
  assert.ok(p.next(61000))
  assert.equal(p.turn.dfen, kings)
  assert.deepEqual(p.moves, [])
  assert.ok(p.lastPuzzle)
  p.showSolution(63000)
  p.retry(64000)
  assert.equal(p.next(65000), false)
  assert.deepEqual(
    p.results(65000).map((r) => [r.round, practiceOutcome(r)]),
    [
      [2, 'independent'],
      [7, 'viewed'],
    ],
  )
  assert.deepEqual(run.splits, original)
  assert.equal(run.score, 72000)
})

test('a single missed puzzle ends at the recap and never draws a random board', () => {
  const p = new Practice({ missed: [{ round: 10, dfen: kings }] }, 0)
  assert.ok(p.lastPuzzle)
  assert.equal(p.next(100), false)
  assert.equal(p.results(200).length, 1)
  assert.equal(p.results(200)[0].round, 10)
  assert.throws(() => new Practice({ missed: [] }, 0), RangeError)
})

test('practice keeps drawing fresh difficulty waves after ten positions', () => {
  const size = catalog.length / 10
  const p = new Practice(catalog, 0, catalog.slice(0, size - 1))
  assert.equal(p.dfen, catalog[size - 1])
  for (let i = 0; i < 21; i++) {
    assert.equal(Math.floor(catalog.indexOf(p.dfen) / size), i % 10)
    p.next(i + 1)
  }
  assert.equal(p.history.length, 21)
  assert.equal(new Set(p.results(22).map((row) => row.dfen)).size, 22)
})

test('there is no deadline, even after half an hour, and a capture freezes the result', () => {
  const p = new Practice(deck, 100)
  p.play('c3d3', 1_800_000)
  p.play('d3e4', 1_801_000)
  p.play('e4f4', 1_802_100.5)
  assert.ok(p.solved)
  p.undo(1_803_000)
  p.showSolution(1_804_000)
  p.retry(1_805_000)
  p.play('e4f4', 1_806_000)
  assert.equal(p.hint(1_807_000), undefined)
  const rows = p.results(1_900_000)
  assert.deepEqual(rows, [
    {
      dfen: kings,
      moves: ['c3d3', 'd3e4', 'e4f4'],
      elapsed: 1_802_000,
      solved: true,
      hinted: false,
      viewed: false,
    },
  ])
  p.next(2_000_000)
  assert.deepEqual(p.history, rows)
  assert.deepEqual(p.moves, [])
  assert.equal(p.elapsed(2_000_100), 100)
})

test('hints follow an alternate winning line, and undo restores dice and legal continuations', () => {
  const p = new Practice(deck, 0)
  p.next(100)
  const opening = p.turn
  const alternative = solution(opening)[0] === 'c1a1' ? 'c1b1' : 'c1a1'
  p.play(alternative, 200)
  const second = p.turn
  assert.equal(p.hint(300), 'd2c1')
  p.play('d2c1', 400)
  assert.equal(p.hintMove, undefined)
  assert.equal(p.hint(500), 'd1d8')
  p.undo(600)
  assert.equal(p.turn, second)
  assert.equal(p.hintMove, undefined)
  assert.deepEqual(p.moves, [alternative])
  p.undo(700)
  assert.equal(p.turn, opening)
  assert.equal(p.dfen, clearance)
  assert.ok(p.hinted)
})

test('a dead end never fabricates a hint or consumes the position', () => {
  const p = new Practice(deck, 0)
  const opening = p.turn
  assert.throws(() => p.play('c3f4', 10), /outside the turn/)
  p.play('c3b2', 100)
  assert.equal(p.hint(200), undefined)
  p.play('b2a1', 300)
  p.play('a1a2', 400)
  assert.equal(p.hint(500), undefined)
  assert.equal(p.hinted, false)
  assert.equal(p.solved, false)
  assert.equal(p.elapsed(800), 800)
  for (let i = 0; i < 4; i++) p.undo(900 + i)
  assert.equal(p.turn, opening)
  assert.equal(p.history.length, 0)
})

test('visibility and hint pauses overlap without charging for the same interval twice', () => {
  const p = new Practice(deck, 0)
  p.hint(100)
  p.setHidden(true, 200)
  p.clearHint(300)
  p.play('c3d3', 400)
  assert.deepEqual(p.moves, [])
  p.setHidden(false, 500)
  p.hint(600)
  p.setHidden(true, 700)
  p.setHidden(false, 800)
  assert.equal(p.elapsed(900), 200)
  p.play('c3d3', 1000)
  assert.equal(p.elapsed(1100), 300)
  assert.ok(p.hinted)
})

test('a demo pauses practice and retry keeps assistance and prior thinking time', () => {
  const p = new Practice(deck, 0)
  p.play('c3d3', 100)
  p.hint(200)
  p.showSolution(500)
  assert.ok(p.demonstrating)
  assert.equal(p.hintMove, undefined)
  p.play('d3e4', 600)
  p.undo(700)
  assert.deepEqual(p.moves, ['c3d3'])
  p.setHidden(true, 800)
  p.retry(900)
  assert.equal(p.demonstrating, false)
  assert.equal(p.turn.dfen, kings)
  assert.deepEqual(p.moves, [])
  p.setHidden(false, 1000)
  p.play('c3d3', 1100)
  p.play('d3e4', 1200)
  p.play('e4f4', 1300)
  assert.ok(p.solved && p.hinted && p.viewed)
  assert.equal(p.elapsed(1400), 500)
  assert.deepEqual(practiceStats(p.results(1500)), {
    attempted: 1,
    independent: 0,
    assisted: 0,
    viewed: 1,
    skipped: 0,
    average: undefined,
    fastest: undefined,
  })
  p.next(1600)
  assert.equal(p.hinted, false)
  assert.equal(p.viewed, false)
  assert.equal(p.solved, false)
})

test('stats count each position once and time only solves without a demonstration', () => {
  const p = new Practice(deck, 0)
  for (const move of solution(p.turn)) p.play(move, 300)
  p.next(400)
  p.hint(700)
  p.clearHint(800)
  for (const move of solution(p.turn)) p.play(move, 1000)
  p.next(1200)
  p.showSolution(1300)
  p.next(1400)
  p.hint(1500)
  const rows = p.results(1600)
  assert.deepEqual(rows.map(practiceOutcome), ['independent', 'assisted', 'viewed', 'skipped'])
  assert.deepEqual(practiceStats(rows), {
    attempted: 4,
    independent: 1,
    assisted: 1,
    viewed: 1,
    skipped: 1,
    average: 400,
    fastest: 300,
  })
})
