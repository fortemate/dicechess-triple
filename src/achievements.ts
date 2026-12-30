import { rankedLimit, rounds } from './draw.ts'
import type { Split } from './run.ts'
import { minPuzzleMs, publicName, type PuzzleBest, type PuzzleBests } from './standings.ts'

// A missing or malformed snapshot must never prevent an otherwise valid game.
export function readBests(input: unknown): PuzzleBests {
  if (!Array.isArray(input) || input.length !== rounds) return []
  return input.map((best) => {
    const name = publicName(best?.name)
    if (
      !name ||
      !Number.isInteger(best.ms) ||
      best.ms < minPuzzleMs ||
      best.ms >= rankedLimit * 1000
    )
      return null
    return { name, ms: best.ms }
  })
}

export function updateHolder(bests: PuzzleBests, previous: string, next?: string): PuzzleBests {
  return bests.map((best) => {
    if (best?.name === previous) return next ? { ...best, name: next } : null
    // A nickname that has since been released may be reclaimed by another player.
    return best?.name === next ? null : best
  })
}

export function achievement(splits: readonly Split[], target?: PuzzleBest | null) {
  const last = splits.at(-1)
  if (last?.outcome !== 'capture') return 'miss'
  if (target && last.elapsed >= minPuzzleMs && last.elapsed < target.ms) return 'record'
  if (splits.length === rounds && splits.every((s) => s.outcome === 'capture')) return 'perfect'
  // Celebrate once on the fifth consecutive capture, even after an earlier miss.
  if (
    splits.length >= 5 &&
    splits.at(-6)?.outcome !== 'capture' &&
    splits.slice(-5).every((s) => s.outcome === 'capture')
  )
    return 'streak'
  return last.elapsed < 3000 ? 'lightning' : 'capture'
}

// The post response wins over the deal snapshot. Someone else can beat us while we play.
export function holdsRecord(split: Split, best: PuzzleBest | null | undefined, player?: string) {
  return split.outcome === 'capture' && best?.ms === split.elapsed && best.name === player
}

export function tickSecond(ms: number) {
  return ms > 0 && ms <= 3000 ? Math.ceil(ms / 1000) : 0
}
