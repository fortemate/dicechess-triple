import { captured, position, step, type Position } from './rules.ts'

const rounds = 10
export const limits = [5, 10, 15] as const
export type Limit = (typeof limits)[number]
export type Split = {
  dfen: string
  moves: string[]
  elapsed: number
  points: number
  outcome: 'capture' | 'miss' | 'timeout'
}

export function draw(
  catalog: readonly string[],
  recent: readonly string[] = [],
  random = Math.random,
): string[] {
  const size = catalog.length / rounds
  if (!size || !Number.isInteger(size)) throw new RangeError('Expected ten equal puzzle bands')
  const seen = new Set(recent)
  const rolls = new Set<string>()
  return Array.from({ length: rounds }, (_, i) => {
    const band = catalog.slice(i * size, (i + 1) * size)
    const fresh = band.filter((p) => !seen.has(p))
    let pool = fresh.length ? fresh : band
    // Give the first visit a familiar long-range piece. Subsequent sets
    // sometimes use the whole opening band, including knights and kings.
    if (i === 0 && (recent.length === 0 || random() < 0.8)) {
      const warmups = pool.filter((p) => / (BBB|RRR|QQQ)$/.test(p))
      if (warmups.length) pool = warmups
    }
    const variety = pool.filter((p) => !rolls.has(p.slice(-3)))
    if (variety.length) pool = variety
    const puzzle = pool[Math.floor(random() * pool.length)]
    rolls.add(puzzle.slice(-3))
    return puzzle
  })
}

export class Run {
  readonly deck: readonly string[]
  readonly limit: Limit
  readonly splits: Split[] = []
  turn: Position
  moves: string[] = []
  private readonly openings: Position[]
  private startedAt?: number

  constructor(deck: readonly string[], limit: Limit) {
    if (deck.length !== rounds || !limits.includes(limit)) throw new RangeError('Invalid run')
    this.deck = [...deck]
    this.limit = limit
    // Build the legal trees before starting any clocks.
    this.openings = deck.map(position)
    this.turn = this.openings[0]
  }

  get score() {
    return this.splits.reduce((total, split) => total + split.points, 0)
  }

  get done() {
    return this.splits.length === rounds
  }

  get active() {
    return this.startedAt !== undefined
  }

  start(now: number) {
    if (this.active || this.done) return
    this.turn = this.openings[this.splits.length]
    this.moves = []
    this.startedAt = now
  }

  remaining(now: number) {
    const elapsed =
      this.startedAt === undefined
        ? (this.splits.at(-1)?.elapsed ?? 0)
        : Math.max(0, Math.floor(now - this.startedAt))
    return Math.max(0, this.limit * 1000 - elapsed)
  }

  expire(now: number) {
    if (!this.active || this.remaining(now) > 0) return false
    this.finish('timeout', now)
    return true
  }

  play(uci: string, now: number) {
    // An input can arrive after the deadline, before the next animation frame.
    if (!this.active || this.expire(now)) return
    this.turn = step(this.turn, uci)
    this.moves.push(uci)
    if (captured(this.turn)) this.finish('capture', now)
    else if (!Object.keys(this.turn.moves).length) this.finish('miss', now)
  }

  private finish(outcome: Split['outcome'], now: number) {
    const left = this.remaining(now)
    this.splits.push({
      dfen: this.deck[this.splits.length],
      moves: [...this.moves],
      elapsed: this.limit * 1000 - left,
      points: outcome === 'capture' ? left : 0,
      outcome,
    })
    this.startedAt = undefined
  }
}

const sessionBest = new Map<Limit, number>()
const key = (limit: Limit) => 'fortemate.triple.best.' + limit
const valid = (limit: Limit, score: number) =>
  Number.isSafeInteger(score) && score > 0 && score <= rounds * limit * 1000

export function best(limit: Limit) {
  const session = sessionBest.get(limit) ?? 0
  try {
    const saved = Number(localStorage.getItem(key(limit)))
    if (valid(limit, saved)) return Math.max(session, saved)
  } catch {
    // Storage may be disabled in a private window or an offline file.
  }
  return session
}

export function saveBest(limit: Limit, score: number) {
  if (!valid(limit, score) || score <= best(limit)) return false
  sessionBest.set(limit, score)
  try {
    localStorage.setItem(key(limit), String(score))
  } catch {
    // A session best is still useful when persistent storage is unavailable.
  }
  return true
}
