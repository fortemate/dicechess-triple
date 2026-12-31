import { draw } from './draw.ts'
import { continuation } from './review.ts'
import { captured, position, step, type Position } from './rules.ts'
import type { Split } from './run.ts'

export function missedPuzzles(splits: readonly Split[]) {
  return splits.flatMap(({ outcome, dfen }, index) =>
    outcome === 'capture' ? [] : [{ round: index + 1, dfen }],
  )
}

type PracticeSource = readonly string[] | { missed: readonly { round: number; dfen: string }[] }

export type PracticeResult = {
  dfen: string
  round?: number
  moves: string[]
  elapsed: number
  solved: boolean
  hinted: boolean
  viewed: boolean
}

// Replaying a demonstrated line never counts as a fresh solve.
export function practiceOutcome(result: PracticeResult) {
  if (result.viewed) return 'viewed'
  if (!result.solved) return 'skipped'
  return result.hinted ? 'assisted' : 'independent'
}

export function practiceStats(results: readonly PracticeResult[]) {
  const counts = { independent: 0, assisted: 0, viewed: 0, skipped: 0 }
  let total = 0
  let fastest: number | undefined
  for (const result of results) {
    const outcome = practiceOutcome(result)
    counts[outcome]++
    if (outcome === 'independent' || outcome === 'assisted') {
      total += result.elapsed
      fastest = Math.min(fastest ?? Infinity, result.elapsed)
    }
  }
  const timed = counts.independent + counts.assisted
  return {
    attempted: results.length,
    ...counts,
    average: timed ? total / timed : undefined,
    fastest,
  }
}

export class Practice {
  readonly history: PracticeResult[] = []
  readonly moves: string[] = []
  hinted = false
  viewed = false
  hintMove?: string
  private readonly source: PracticeSource
  private recent: readonly string[]
  private queue: string[] = []
  private frames: Position[]
  private hidden = false
  private showing = false
  private since: number
  private spent = 0

  constructor(source: PracticeSource, now: number, recent: readonly string[] = []) {
    this.source = source
    this.recent = recent
    this.frames = [this.deal()]
    this.since = now
  }

  get missed() {
    return 'missed' in this.source ? this.source.missed : undefined
  }

  get lastPuzzle() {
    return this.missed?.length === this.history.length + 1
  }

  private deal() {
    if ('missed' in this.source) {
      const puzzle = this.source.missed[this.history.length]
      if (!puzzle) throw new RangeError('No missed puzzles to practice')
      return position(puzzle.dfen)
    }
    // Refill in difficulty waves, building only the active puzzle's legal tree.
    if (!this.queue.length) {
      this.queue = draw(this.source, this.recent)
      this.recent = [...this.recent, ...this.queue].slice(-150)
    }
    return position(this.queue.shift()!)
  }

  get turn() {
    return this.frames.at(-1)!
  }

  get dfen() {
    return this.frames[0].dfen
  }

  get solved() {
    return captured(this.turn)
  }

  get demonstrating() {
    return this.showing
  }

  private get active() {
    return !this.hidden && !this.showing && !this.solved
  }

  get canMove() {
    return this.active && Object.keys(this.turn.moves).length > 0
  }

  elapsed(now: number) {
    const interval = this.active && !this.hintMove ? Math.max(0, now - this.since) : 0
    return this.spent + interval
  }

  // Settle the previous interval before changing any overlapping pause reasons.
  private checkpoint(now: number) {
    this.spent = this.elapsed(now)
    this.since = now
  }

  setHidden(hidden: boolean, now: number) {
    this.checkpoint(now)
    this.hidden = hidden
  }

  hint(now: number) {
    if (!this.active) return
    this.checkpoint(now)
    this.hintMove = continuation(this.turn)?.[0]
    if (this.hintMove) this.hinted = true
    return this.hintMove
  }

  clearHint(now: number) {
    this.checkpoint(now)
    this.hintMove = undefined
  }

  play(uci: string, now: number) {
    if (!this.active) return
    const next = step(this.turn, uci)
    this.clearHint(now)
    this.frames.push(next)
    this.moves.push(uci)
  }

  undo(now: number) {
    if (!this.active || !this.moves.length) return
    this.clearHint(now)
    this.frames.pop()
    this.moves.pop()
  }

  showSolution(now: number) {
    if (this.solved) return
    this.clearHint(now)
    this.showing = true
    this.viewed = true
  }

  retry(now: number) {
    if (this.solved) return
    this.clearHint(now)
    this.showing = false
    this.frames.length = 1
    this.moves.length = 0
  }

  private result(now: number): PracticeResult {
    return {
      dfen: this.dfen,
      ...(this.missed && { round: this.missed[this.history.length].round }),
      moves: [...this.moves],
      elapsed: Math.floor(this.elapsed(now)),
      solved: this.solved,
      hinted: this.hinted,
      viewed: this.viewed,
    }
  }

  results(now: number) {
    return [...this.history, this.result(now)]
  }

  next(now: number) {
    if (this.lastPuzzle) return false
    this.history.push(this.result(now))
    this.frames = [this.deal()]
    this.moves.length = 0
    this.showing = false
    this.hinted = false
    this.viewed = false
    this.hintMove = undefined
    this.since = now
    this.spent = 0
    return true
  }
}
