import { limits, type Limit, type Split } from './run.ts'

// Only compare thresholds covered by this run. A 5-second timeout tells us
// nothing about whether the same player could solve it within 10 seconds.
export function stats(splits: Split[], limit: Limit) {
  const wins = splits.filter((s) => s.outcome === 'capture')
  const fastest = wins.length ? Math.min(...wins.map((s) => s.elapsed)) : undefined
  const totalTime = splits.reduce((total, s) => total + s.elapsed, 0)
  const thresholds = limits
    .filter((t) => t <= limit)
    .map((t) => ({
      seconds: t,
      count: wins.filter((w) => w.elapsed < t * 1000).length,
    }))
  return { solved: wins.length, fastest, totalTime, thresholds }
}

// One row per round. Puzzle numbers refer only to this anonymized catalog.
export function resultsCsv(
  splits: Split[],
  limit: Limit,
  practice: boolean,
  catalog: readonly string[],
) {
  const rows = splits.map((s, i) =>
    [
      practice ? 'practice' : 'fresh',
      limit * 1000,
      i + 1,
      catalog.indexOf(s.dfen) + 1,
      s.dfen.slice(-3),
      s.moves.length,
      s.outcome,
      s.elapsed,
      s.points,
    ].join(','),
  )
  return ['mode,limit_ms,round,puzzle,dice,moves,outcome,elapsed_ms,points', ...rows, ''].join(
    '\r\n',
  )
}
