import type { D1Database } from '@cloudflare/workers-types'
import catalog from '../src/catalog.json'
import { draw, feedbackMs, readyMs, rounds } from '../src/draw.ts'
import { RankingError } from './leaderboard.ts'
import { replay } from './replay.ts'
import graph from './replay.bin'

declare const REPLAY_VERSION: string
export const lifetime = 60 * 60 * 1000

type Deal = { version: string; deck: number[] }
function invalid(): never {
  throw new RankingError('invalid_run')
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
  await db.batch([
    db
      .prepare(
        'DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE started<? LIMIT 50)',
      )
      .bind(started - lifetime),
    db
      .prepare('INSERT INTO sessions(id,player,started,deck) VALUES(?,?,?,?)')
      .bind(runId, player, started, JSON.stringify({ version, deck })),
  ])
  return { runId, deck }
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
  const saved = await db
    .prepare('UPDATE sessions SET score=?,kings=? WHERE player=? AND id=? AND score IS NULL')
    .bind(result.score, result.kings, player, id)
    .run()
  if (!saved.meta.changes) invalid()
  return result
}
