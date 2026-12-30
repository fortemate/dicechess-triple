import type { D1Database, D1Result } from '@cloudflare/workers-types'
import type { PuzzleBest, PuzzleBests } from '../src/standings.ts'

// Read the ten benchmarks in the same batch as the deal or the posted standings.
// The array index belongs to this run. The DFEN survives a catalog reorder.
export function bestsQuery(db: D1Database, source: 'deal' | 'posted') {
  const json = source === 'deal' ? '?' : '(SELECT puzzles FROM sessions WHERE player=? AND id=?)'
  return db.prepare(`SELECT l.name, r.ms FROM json_each(${json}) AS puzzle
    LEFT JOIN puzzle_records AS r ON r.dfen = json_extract(puzzle.value, '$.dfen')
    LEFT JOIN leaderboard AS l ON l.player = r.player
    ORDER BY puzzle.key`)
}

export function puzzleBests(rows: D1Result): PuzzleBests {
  const entries = rows.results as (PuzzleBest | { name: null; ms: null })[]
  return entries.map((row) => (row.name === null ? null : row))
}
