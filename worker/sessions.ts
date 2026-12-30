import type { D1Database } from '@cloudflare/workers-types'
import catalog from '../src/catalog.json'
import { draw, feedbackMs, readyMs, rounds } from '../src/draw.ts'
import { minPuzzleMs } from '../src/standings.ts'
import { RankingError } from './leaderboard.ts'
import { bestsQuery, puzzleBests } from './puzzles.ts'
import { replay } from './replay.ts'
import graph from './replay.bin'

declare const REPLAY_VERSION: string
export const lifetime = 60 * 60 * 1000

type Deal = { version: string; deck: number[] }
function invalid(): never {
  throw new RankingError('invalid_run')
}

function puzzles(deck: number[], captures: (number | null)[] = []) {
  return JSON.stringify(
    deck.map((slot, i) => {
      const ms = captures[i]
      return { dfen: catalog[slot], ms: ms != null && ms >= minPuzzleMs ? ms : null }
    }),
  )
}

export async function start(db: D1Database, player: string, version: unknown) {
  if (version !== REPLAY_VERSION) invalid()
  const previous = await db
    .prepare(
      'SELECT deck FROM sessions WHERE player=? AND started>=? ORDER BY started DESC LIMIT 15',
    )
    .bind(player, Date.now() - lifetime)
    .all<{ deck: string }>()
  const recent = previous.results.flatMap((row) => {
    const deal: Deal = JSON.parse(row.deck)
    return deal.version === version ? deal.deck.map((i) => catalog[i]) : []
  })
  const deck = draw(
    catalog,
    recent,
    () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32,
  ).map((p) => catalog.indexOf(p))
  const runId = crypto.randomUUID()
  const started = Date.now()
  const [, , records] = await db.batch([
    db
      .prepare(
        'DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE started<? LIMIT 50)',
      )
      .bind(started - lifetime),
    db
      .prepare('INSERT INTO sessions(id,player,started,deck) VALUES(?,?,?,?)')
      .bind(runId, player, started, JSON.stringify({ version, deck })),
    bestsQuery(db, 'deal').bind(puzzles(deck)),
  ])
  return { runId, deck, bests: puzzleBests(records) }
}

export async function finish(
  db: D1Database,
  player: string,
  id: string,
  splits: unknown,
  now: number,
) {
  const session = await db
    .prepare(
      'SELECT started, deck FROM sessions WHERE player=? AND id=? AND score IS NULL AND started>=?',
    )
    .bind(player, id, now - lifetime)
    .first<{ started: number; deck: string }>()
  if (!session) invalid()
  const { version, deck }: Deal = JSON.parse(session.deck)
  if (version !== REPLAY_VERSION) invalid()
  let result
  try {
    result = replay(graph, deck, splits)
  } catch {
    invalid()
  }
  // Allow for network latency, timers and frame scheduling. This is a plausibility
  // check on the whole run, not independent proof of each client timestamp.
  const overhead = now - session.started - readyMs - feedbackMs * rounds - result.elapsed
  if (overhead < -250 || overhead > 6000) invalid()
  const { captures, ...totals } = result
  const saved = await db
    .prepare(
      'UPDATE sessions SET score=?,kings=?,puzzles=? WHERE player=? AND id=? AND score IS NULL',
    )
    .bind(result.score, result.kings, puzzles(deck, captures), player, id)
    .run()
  if (!saved.meta.changes) invalid()
  return totals
}
