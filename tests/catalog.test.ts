import assert from 'node:assert/strict'
import { test } from 'node:test'
import catalog from '../src/catalog.json' with { type: 'json' }
import { replay, sample } from '../src/review.ts'
import { captured, cells } from '../src/rules.ts'
import { layoutKey, rank } from '../scripts/rank.ts'

test('4,000 normalized layouts are distinct even without dice and under horizontal reflection', () => {
  assert.equal(catalog.length, 4000)
  assert.equal(new Set(catalog.map(layoutKey)).size, catalog.length)
  for (const p of catalog) {
    assert.match(p, /^(?:[prnbqkPRNBQK1-8]+\/){7}[prnbqkPRNBQK1-8]+ w - - 0 1 [BNKPQR]{3}$/)
    const board = cells(p)
    assert.equal(board.length, 64)
    for (const king of ['K', 'k']) assert.equal(board.filter((c) => c === king).length, 1)
  }
  assert.equal(layoutKey('k7/8/8/8/8/8/8/4K3'), layoutKey('7k/8/8/8/8/8/8/3K4'))
})

test('all legal trees need exactly three moves, have no promotion and are ordered by difficulty', () => {
  let previous = -Infinity
  let sliders = 0
  let mixed = 0
  let unique = 0
  for (const [index, p] of catalog.entries()) {
    const metrics = rank(p)
    assert.equal(metrics.shortest, 3)
    assert.equal(metrics.hasPromotion, false)
    assert.ok(metrics.deadEnds > 0 && metrics.wins > 0)
    assert.ok(
      Number.isFinite(metrics.score) && metrics.score >= previous,
      'Unsorted puzzle ' + (index + 1),
    )
    previous = metrics.score
    if (index < 400 && metrics.slider) sliders++
    if (index >= 3600 && metrics.faces > 1) mixed++
    if (index >= 3600 && metrics.wins === 1) unique++
  }
  assert.ok(sliders >= 300)
  assert.equal(mixed, 400)
  assert.ok(unique >= 350)
})

test('a roll with three identical dice is rejected if the king falls sooner', () => {
  assert.throws(() => rank('r7/1p3k2/6p1/2n5/3P3b/1P3R2/2N3P1/1K6 w - - 0 1 RRR'), /three-move/)
  assert.throws(() => rank('r7/1p3k2/6p1/2n5/3P3b/1P2R3/2N3P1/1K6 w - - 0 1 RRR'), /three-move/)
})

test('the example is a separate three-move capture, never dealt or mirrored', () => {
  assert.ok(captured(replay(sample).frames.at(-1)!))
  assert.equal(rank(sample).shortest, 3)
  assert.ok(!catalog.some((d) => layoutKey(d) === layoutKey(sample)))
})

test('the result review shows a real three-step capture for every puzzle', () => {
  for (const dfen of catalog) {
    const { frames, path } = replay(dfen)
    assert.equal(path.length, 3)
    assert.equal(frames.length, 4)
    assert.ok(frames.slice(0, 3).every((p) => !captured(p)))
    assert.ok(captured(frames[3]))
  }
})
