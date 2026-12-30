import { rounds } from './draw.ts'
import type { Run } from './run.ts'
import { readBests } from './achievements.ts'
import type { Standings } from './standings.ts'

declare const REPLAY_VERSION: string
export const standalone =
  location.protocol === 'file:' || document.body.dataset.standalone !== undefined
const key = 'fortemate.triple.player'
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

function profile() {
  const saved = localStorage.getItem(key)
  if (saved && uuid.test(saved)) return saved
  const token = crypto.randomUUID()
  // Stay local if this browser can't retain the key needed to manage a public score.
  localStorage.setItem(key, token)
  return token
}

async function request(path: string, body: object, timeout = 5000) {
  if (standalone || !navigator.onLine) throw new Error('unavailable')
  const response = await fetch('/api/' + path, {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + profile() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data?.error ?? 'unavailable')
  return data
}

export async function deal(catalog: readonly string[]) {
  try {
    const { runId, deck, bests } = await request('start', { version: REPLAY_VERSION }, 1500)
    const size = catalog.length / rounds
    if (
      typeof runId !== 'string' ||
      !uuid.test(runId) ||
      !Array.isArray(deck) ||
      deck.length !== rounds ||
      !deck.every((i, n) => Number.isInteger(i) && Math.floor(i / size) === n)
    )
      return
    return { runId, deck: deck.map((i: number) => catalog[i]), bests: readBests(bests) }
  } catch {
    // Network failures, stale builds and unavailable storage all allow local play.
    return
  }
}

export async function verify(runId: string, run: Run) {
  const splits = run.splits.map(({ moves, elapsed }) => ({ moves, elapsed }))
  try {
    const verified = await request('finish', { runId, splits })
    return verified.score === run.score
  } catch {
    return false
  }
}

export async function leaderboard(
  action?: 'post' | 'rename' | 'withdraw',
  name?: string,
  runId?: string,
): Promise<Standings> {
  const board = await request('leaderboard', {
    action,
    name,
    runId,
    puzzleRecords: action === 'post' ? true : undefined,
  })
  if (!Array.isArray(board?.top)) throw new Error('unavailable')
  if (action === 'post') board.bests = readBests(board.bests)
  return board
}
