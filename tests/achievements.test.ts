import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  achievement,
  holdsRecord,
  readBests,
  tickSecond,
  updateHolder,
} from '../src/achievements.ts'
import type { Split } from '../src/run.ts'
import { minPuzzleMs } from '../src/standings.ts'

const win: Split = { outcome: 'capture', elapsed: 3183, points: 6817, moves: [], dfen: '' }
const miss: Split = { ...win, outcome: 'miss', points: 0 }
const leader = { name: 'Ace', ms: 3530 }

test('a puzzle celebration requires a strictly faster eligible capture against an existing time', () => {
  assert.equal(achievement([win], leader), 'record')
  assert.equal(achievement([win], null), 'capture')
  assert.equal(achievement([win], { ...leader, ms: win.elapsed }), 'capture')
  assert.equal(achievement([miss], leader), 'miss')
  assert.equal(achievement([{ ...miss, outcome: 'timeout' }], leader), 'miss')
  assert.equal(achievement([{ ...win, elapsed: minPuzzleMs - 1 }], leader), 'lightning')
  assert.equal(achievement([{ ...win, elapsed: minPuzzleMs }], leader), 'record')
})

test('only a matching time and holder in the published snapshot can crown the round', () => {
  const best = { name: 'Me', ms: win.elapsed }
  assert.equal(holdsRecord(win, best, 'Me'), true)
  assert.equal(holdsRecord(win, best), false)
  assert.equal(holdsRecord(win, best, 'Other'), false)
  assert.equal(holdsRecord(win, { ...best, ms: win.elapsed - 1 }, 'Me'), false)
  assert.equal(holdsRecord(miss, best, 'Me'), false)
  assert.deepEqual(updateHolder([best, leader, null], 'Me', 'Ace'), [
    { ...best, name: 'Ace' },
    null,
    null,
  ])
  assert.deepEqual(updateHolder([best, leader, null], 'Me'), [null, leader, null])
})

test('lightning, exactly five in a row, and perfect runs yield a single cue', () => {
  assert.equal(achievement([{ ...win, elapsed: 3000 }]), 'capture')
  assert.equal(achievement([{ ...win, elapsed: 2999 }]), 'lightning')
  const five = Array<Split>(5).fill(win)
  assert.equal(achievement(five), 'streak')
  assert.equal(achievement([...five, win]), 'capture')
  assert.equal(achievement([...five, miss, win]), 'capture')
  assert.equal(achievement([miss, ...five]), 'streak')
  assert.equal(achievement([...five, ...five]), 'perfect')
  assert.equal(achievement([...five, ...five], leader), 'record')
})

test('missing and malformed puzzle times leave valid benchmarks aligned', () => {
  assert.deepEqual(readBests(undefined), [])
  assert.deepEqual(readBests([leader]), [])
  const values = [
    leader,
    { name: 'Anon', ms: 0 },
    { name: '<b>', ms: 350 },
    { name: 'X', ms: 10000 },
    { name: 'Y', ms: 504.3 },
    {},
    undefined,
    null,
    [],
    leader,
  ]
  assert.deepEqual(readBests(values), [leader, ...Array(8).fill(null), leader])
})

test('the countdown has just three audible boundaries', () => {
  assert.deepEqual(
    [10000, 3001, 3000, 2450, 2000, 1100, 1000, 1, 0].map(tickSecond),
    [0, 0, 3, 3, 2, 2, 1, 1, 0],
  )
})
