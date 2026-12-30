import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resultsCsv, stats } from '../src/report.ts'
import type { Split } from '../src/run.ts'

const splits: Split[] = [
  {
    dfen: 'a RRR',
    moves: ['b1b3', 'b3h3', 'h3h5'],
    outcome: 'capture',
    elapsed: 4250,
    points: 10750,
  },
  { dfen: 'b BBB', moves: [], outcome: 'timeout', elapsed: 15000, points: 0 },
  { dfen: 'c QQQ', moves: ['f1e1', 'e1d1', 'd1c1'], outcome: 'miss', elapsed: 1050, points: 0 },
  {
    dfen: 'd NNN',
    moves: ['b1c3', 'c3d5', 'd5e7'],
    outcome: 'capture',
    elapsed: 10000,
    points: 5000,
  },
]
test('time includes attempts, threshold counts include only captures before the deadline', () => {
  assert.deepEqual(stats(splits, 15), {
    solved: 2,
    fastest: 4250,
    totalTime: 30300,
    thresholds: [
      { seconds: 5, count: 1 },
      { seconds: 10, count: 1 },
      { seconds: 15, count: 2 },
    ],
  })
  assert.deepEqual(stats([], 5).thresholds, [{ seconds: 5, count: 0 }])
})
test('CSV keeps milliseconds and separates practice from fresh runs', () => {
  const rows = resultsCsv(
    splits,
    15,
    true,
    splits.map((s) => s.dfen),
  )
    .trim()
    .split('\r\n')
  assert.equal(rows.length, 5)
  assert.equal(rows[1], 'practice,15000,1,1,RRR,3,capture,4250,10750')
  assert.equal(rows[2], 'practice,15000,2,2,BBB,0,timeout,15000,0')
  assert.equal(rows[3], 'practice,15000,3,3,QQQ,3,miss,1050,0')
})
