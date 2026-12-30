import type { D1Database } from '@cloudflare/workers-types'
import { publicName, type Standing, type Standings } from '../src/standings.ts'
import { bestsQuery, puzzleBests } from './puzzles.ts'

type Code = 'invalid_name' | 'name_taken' | 'invalid_run' | 'not_posted'

export class RankingError extends Error {
  readonly code: Code

  constructor(code: Code) {
    super(code)
    this.code = code
  }
}

function nickname(input: string) {
  const name = publicName(input)
  if (!name) throw new RankingError('invalid_name')
  return name
}

export async function publish(
  db: D1Database,
  player: string,
  runId: string,
  input: string,
  cutoff: number,
  puzzleRecords = false,
): Promise<void> {
  const name = nickname(input)
  const source = `FROM sessions WHERE player=?1 AND id=?2 AND started>=?3
    AND score>0 AND kings IS NOT NULL`
  // Check eligibility and claim the name in one transaction. A failed claim must
  // leave the previous name and best untouched, even on a higher-scoring run.
  const writes = [
    db.prepare(`SELECT 1 ${source}`).bind(player, runId, cutoff),
    db
      .prepare(
        `INSERT INTO leaderboard (player,name,name_key,score,kings,posted)
        SELECT player,?4,?5,score,kings,?6 ${source}
        AND NOT EXISTS (SELECT 1 FROM leaderboard WHERE name_key=?5 AND player<>?1)
        ON CONFLICT(player) DO UPDATE SET
          name=excluded.name, name_key=excluded.name_key,
          score=max(score,excluded.score),
          kings=CASE WHEN excluded.score>score THEN excluded.kings ELSE kings END,
          posted=CASE WHEN excluded.score>score THEN excluded.posted ELSE posted END`,
      )
      .bind(player, runId, cutoff, name, name.toLowerCase(), Date.now()),
  ]
  if (puzzleRecords) {
    // The unique name must belong to this player after the preceding upsert.
    // A failed claim must never publish splits under an older nickname.
    writes.push(
      db
        .prepare(
          `INSERT INTO puzzle_records (dfen, player, ms)
           SELECT json_extract(p.value, '$.dfen'), s.player, json_extract(p.value, '$.ms')
           FROM (SELECT player,puzzles ${source}) AS s
           JOIN leaderboard AS l ON l.player=s.player AND l.name_key=?4
           CROSS JOIN json_each(s.puzzles) AS p
           WHERE json_extract(p.value, '$.ms') IS NOT NULL
           ON CONFLICT(dfen) DO UPDATE SET player=excluded.player, ms=excluded.ms
           WHERE excluded.ms < puzzle_records.ms`,
        )
        .bind(player, runId, cutoff, name.toLowerCase()),
    )
  }
  const [eligible, saved] = await db.batch(writes)
  if (!eligible.results.length) throw new RankingError('invalid_run')
  if (!saved.meta.changes) throw new RankingError('name_taken')
}

export async function rename(db: D1Database, player: string, input: string): Promise<void> {
  const name = nickname(input)
  const [profile, saved] = await db.batch([
    db.prepare('SELECT 1 FROM leaderboard WHERE player=?').bind(player),
    db
      .prepare(
        `UPDATE leaderboard SET name=?2, name_key=?3 WHERE player=?1
        AND NOT EXISTS (SELECT 1 FROM leaderboard WHERE name_key=?3 AND player<>?1)`,
      )
      .bind(player, name, name.toLowerCase()),
  ])
  if (!profile.results.length) throw new RankingError('not_posted')
  if (!saved.meta.changes) throw new RankingError('name_taken')
}

export async function withdraw(db: D1Database, player: string): Promise<void> {
  // A delayed publish from any of this player's sessions cannot restore the entry.
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE player=?').bind(player),
    db.prepare('DELETE FROM leaderboard WHERE player=?').bind(player),
  ])
}

export async function standings(
  db: D1Database,
  player: string,
  postedRun?: string,
): Promise<Standings> {
  // Rank the visible rows only. A tie can span the cutoff, so always use the
  // whole board for the player's place and next strictly higher score.
  const [leaders, personal, counts, records] = await db.batch([
    db.prepare(
      'SELECT name,score,kings FROM leaderboard ORDER BY score DESC,posted,player LIMIT 20',
    ),
    db
      .prepare(
        `SELECT name,score,kings,
          (SELECT count(*) FROM leaderboard WHERE score>me.score) + 1 AS rank,
          (SELECT min(score) FROM leaderboard WHERE score>me.score) - me.score + 1 AS gap
        FROM leaderboard me WHERE player=?`,
      )
      .bind(player),
    db.prepare('SELECT count(*) AS total FROM leaderboard'),
    ...(postedRun ? [bestsQuery(db, 'posted').bind(player, postedRun)] : []),
  ])

  const top: Standing[] = []
  for (const row of leaders.results as Omit<Standing, 'rank'>[]) {
    const previous = top.at(-1)
    const rank = previous?.score === row.score ? previous.rank : top.length + 1
    top.push({ ...row, rank })
  }

  const { total } = counts.results[0] as { total: number }
  const viewer = personal.results[0] as (Standing & { gap: number | null }) | undefined
  if (!viewer) return { top, me: null, total, gap: null }
  const { gap, ...me } = viewer
  const board: Standings = { top, me, total, gap }
  if (records?.results.length) board.bests = puzzleBests(records)
  return board
}
