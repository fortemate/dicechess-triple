import assert from 'node:assert/strict'
import { test } from 'node:test'
import { captured } from '../src/rules.ts'
import { best, draw, limits, Run, saveBest } from '../src/run.ts'

const kings = '8/8/8/8/5k2/2K5/8/8 w - - 0 1 KKK'
const clearance = 'rn1k1b2/pp3pp1/4p3/1b2r2p/8/2P1P3/P1PBpPPP/2RQKB1R w - - 0 1 BQR'
const deck = Array.from({ length: 10 }, (_, i) => (i % 2 ? clearance : kings))

test('draw one per band, preferring fresh long-range triples to open', () => {
  const pool = Array.from({ length: 40 }, (_, i) => i + ' ' + ['NNN', 'BBB', 'RRR', 'QQQ'][i % 4])
  const first = draw(pool, [], () => 0)
  assert.equal(first.length, 10)
  first.forEach((value, i) => assert.equal(Math.floor(pool.indexOf(value) / 4), i))
  assert.deepEqual(first.slice(0, 4), [pool[1], pool[4], pool[10], pool[15]])
  assert.equal(draw(pool, [], () => 0.999)[0], pool[3])
  const picks = [0.99, 0]
  assert.equal(draw(pool, [pool[4]], () => picks.shift() ?? 0)[0], pool[0])
  assert.equal(draw(pool, [pool[1], pool[2]], () => 0)[0], pool[3])
  assert.deepEqual(draw(pool, pool.slice(1, 8), () => 0).slice(0, 2), [pool[0], pool[5]])
  assert.throws(() => draw([]), RangeError)
  assert.throws(() => draw(pool.slice(1)), RangeError)
})

test('win with either legal route, no time charged between rounds', () => {
  for (const move of ['c1b1', 'c1a1']) {
    const game = new Run(deck, 15)
    assert.equal(game.active, false)
    game.play('c3d3', 100)
    assert.equal(game.remaining(400), 15000)
    assert.deepEqual(game.moves, [])
    game.start(500)
    game.play('c3d3', 700)
    game.start(800)
    game.play('d3e4', 900)
    game.play('e4f4', 1900.875)
    assert.ok(captured(game.turn))
    assert.deepEqual(game.splits, [
      {
        dfen: kings,
        moves: ['c3d3', 'd3e4', 'e4f4'],
        elapsed: 1400,
        points: 13600,
        outcome: 'capture',
      },
    ])
    assert.equal(game.remaining(33000), 13600)
    game.start(35000)
    assert.equal(game.turn.dfen, clearance)
    assert.deepEqual(game.moves, [])
    game.play(move, 36000)
    game.play('d2c1', 36500)
    game.play('d1d8', 37000)
    assert.equal(game.splits[1].points, 13000)
    assert.equal(game.score, 26600)
  }
})

test('a losing path still plays until the final legal move', () => {
  const game = new Run(deck, 10)
  game.start(0)
  assert.throws(() => game.play('c3f4', 200), /outside the turn/)
  assert.deepEqual(game.moves, [])
  game.play('c3b2', 1000)
  game.play('b2a1', 1500)
  assert.ok(game.active)
  game.play('a1a2', 1630)
  assert.equal(game.active, false)
  assert.deepEqual(game.splits, [
    { dfen: kings, moves: ['c3b2', 'b2a1', 'a1a2'], elapsed: 1630, points: 0, outcome: 'miss' },
  ])
  assert.equal(game.expire(10000), false)
  assert.equal(game.splits.length, 1)
})

test('deadline is exclusive even before a clock redraw', () => {
  for (const limit of limits) {
    const deadline = 100 + limit * 1000
    for (const offset of [-0.125, 0, 500]) {
      const game = new Run(deck, limit)
      game.start(100)
      game.play('c3d4', 250)
      game.play('d4e5', 260)
      game.play('e5f4', deadline + offset)
      const won = offset < 0
      assert.equal(captured(game.turn), won)
      assert.equal(game.score, won ? 1 : 0)
      assert.equal(game.splits[0].outcome, won ? 'capture' : 'timeout')
      assert.equal(game.splits[0].elapsed, limit * 1000 - game.score)
      assert.equal(game.moves.length, won ? 3 : 2)
    }
  }
})

test('ten timeout rounds record only one split each even on delayed clocks', () => {
  const game = new Run(deck, 5)
  for (let i = 0; i < 10; i++) {
    const start = i * 10000
    assert.ok(!game.done)
    game.start(start)
    assert.equal(game.expire(start + 4999.9), false)
    assert.equal(game.expire(start + 7000), true)
    assert.equal(game.expire(start + 7001), false)
    assert.equal(game.splits[i].elapsed, 5000)
  }
  game.start(200000)
  assert.ok(game.done)
  assert.equal(game.active, false)
  assert.equal(game.score, 0)
  assert.equal(game.splits.length, 10)
})

test('best scores stay separate per pace and survive unavailable storage for the session', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const saved = new Map([
    ['fortemate.triple.best.5', '50001'],
    ['fortemate.triple.best.10', '299'],
  ])
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  })
  assert.equal(best(5), 0)
  assert.equal(best(10), 299)
  assert.equal(saveBest(5, 50001), false)
  assert.equal(saveBest(10, 300), true)
  assert.equal(saveBest(10, 300), false)
  assert.equal(saveBest(10, 280), false)
  assert.equal(saved.get('fortemate.triple.best.10'), '300')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('Access denied')
    },
  })
  assert.equal(saveBest(15, 150000), true)
  assert.equal(best(15), 150000)
  assert.equal(best(10), 300)
  assert.equal(best(5), 0)
})
