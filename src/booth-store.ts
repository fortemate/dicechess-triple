import { draw, rankedLimit, rounds } from './draw.ts'
import type { Split } from './run.ts'
import { minPuzzleMs, publicName, type PuzzleBest, type PuzzleBests } from './standings.ts'

export type BoothEntry = { name: string; score: number; kings: number }
type StationStorage = Pick<Storage, 'getItem' | 'setItem'>
const key = 'fortemate.triple.booth.1'
const limit = rankedLimit * 1000
const places = 5

// Only a change in puzzle IDs or order invalidates the rotation. Node tests
// have no build constants and can provide arbitrary fixture catalogs.
declare const CATALOG_VERSION: string

function eligible(ms: number) {
  return Number.isInteger(ms) && ms >= minPuzzleMs && ms < limit
}

function validSplit({ elapsed, outcome, points }: Split) {
  if (!Number.isInteger(elapsed) || elapsed < 0) return false
  if (outcome === 'timeout') return elapsed === limit && points === 0
  if (elapsed >= limit) return false
  return outcome === 'capture' ? points === limit - elapsed : outcome === 'miss' && points === 0
}

function addScore(top: BoothEntry[], entry: BoothEntry) {
  const identity = entry.name.toLowerCase()
  const old = top.find((row) => row.name.toLowerCase() === identity)
  if (old && old.score >= entry.score) return null
  if (old) top.splice(top.indexOf(old), 1)
  top.push(entry)
  top.sort((a, b) => b.score - a.score)
  if (top.length > places) top.pop()
  const place = top.indexOf(entry) + 1
  return place || null
}

function savedTop(rows: unknown): BoothEntry[] {
  const top: BoothEntry[] = []
  if (!Array.isArray(rows)) return top
  for (const row of rows.slice(0, places)) {
    const name = publicName(row?.name)
    if (!name) continue
    const { score, kings } = row
    if (!Number.isInteger(kings) || kings < 1 || kings > rounds) continue
    if (!Number.isInteger(score) || score < kings || score > kings * limit) continue
    addScore(top, { name, score, kings })
  }
  return top
}

function savedHistory(indices: unknown, size: number): number[] {
  if (!Array.isArray(indices) || indices.length > size || indices.length % rounds) return []
  if (new Set(indices).size !== indices.length) return []
  const width = size / rounds
  return indices.every((n, i) => Number.isInteger(n) && Math.floor(n / width) === i % rounds)
    ? indices
    : []
}

export class BoothStore {
  private readonly catalog: readonly string[]
  private readonly indices: Map<string, number>
  private readonly storage?: StationStorage
  private readonly version: string
  private readonly records = new Map<string, PuzzleBest>()
  private rows: BoothEntry[] = []
  private day = ''
  private used: number[] = []

  constructor(catalog: readonly string[], storage?: StationStorage) {
    this.indices = new Map(catalog.map((dfen, index) => [dfen, index]))
    if (!catalog.length || catalog.length % rounds || this.indices.size !== catalog.length)
      throw new RangeError('Expected ten equal bands of distinct puzzles')
    this.catalog = catalog
    this.storage = storage
    this.version = typeof CATALOG_VERSION === 'string' ? CATALOG_VERSION : catalog.join('\n')
    try {
      const data = JSON.parse(storage?.getItem(key) ?? 'null')
      if (data?.version === this.version) this.used = savedHistory(data.used, catalog.length)
      if (typeof data?.day === 'string') {
        this.day = data.day
        this.rows = savedTop(data.rows)
        this.restoreRecords(data.records)
      }
    } catch {
      // Private browsing or a damaged save. Keep running in memory.
    }
  }

  private restoreRecords(entries: unknown) {
    if (!Array.isArray(entries)) return
    for (const item of entries.slice(0, this.indices.size)) {
      const name = publicName(item?.name)
      if (name && eligible(item.ms) && this.indices.has(item.dfen))
        this.records.set(item.dfen, { name, ms: item.ms })
    }
  }

  private save() {
    try {
      this.storage?.setItem(
        key,
        JSON.stringify({
          version: this.version,
          used: this.used,
          day: this.day,
          rows: this.rows,
          records: Array.from(this.records, ([dfen, best]) => ({ dfen, ...best })),
        }),
      )
    } catch {
      // The in-memory scores, records and rotation remain authoritative for this station.
    }
  }

  private today(now: Date) {
    const day = now.toDateString()
    if (day === this.day) return
    this.day = day
    this.rows = []
    this.records.clear()
    this.save()
  }

  top(now = new Date()): BoothEntry[] {
    this.today(now)
    return this.rows.map((row) => ({ ...row }))
  }

  guest(now = new Date()) {
    const taken = new Set(this.top(now).map((row) => row.name.toLowerCase()))
    for (const best of this.records.values()) taken.add(best.name.toLowerCase())
    for (let n = 1; ; n++) {
      const name = 'Guest ' + String(n).padStart(2, '0')
      if (!taken.has(name.toLowerCase())) return name
    }
  }

  // At a cycle boundary exclude the last visitor's ten, wherever possible.
  // Reserve an easy slider for the new opening without consuming other puzzles.
  private exclusions() {
    if (this.used.length < this.catalog.length) return this.used.map((i) => this.catalog[i])
    const last = this.used.slice(-rounds).map((i) => this.catalog[i])
    this.used = []
    const first = this.catalog.slice(0, this.catalog.length / rounds)
    const slider = / (BBB|RRR|QQQ)$/
    if (first.some((p) => slider.test(p) && !last.includes(p)))
      last.push(...first.filter((p) => !slider.test(p)))
    return last
  }

  deal(random = Math.random) {
    const deck = draw(this.catalog, this.exclusions(), random)
    for (const dfen of deck) this.used.push(this.indices.get(dfen)!)
    this.save()
    return deck
  }

  bests(deck: readonly string[], now = new Date()): PuzzleBests {
    this.today(now)
    return deck.map((dfen) => {
      const best = this.records.get(dfen)
      return best ? { ...best } : null
    })
  }

  private valid(splits: readonly Split[]) {
    const size = this.catalog.length / rounds
    return (
      splits.length === rounds &&
      splits.every(
        (s, i) => Math.floor((this.indices.get(s.dfen) ?? -1) / size) === i && validSplit(s),
      )
    )
  }

  finish(input: string, splits: readonly Split[], now = new Date()) {
    this.today(now)
    const name = publicName(input)
    const deck = splits.map((s) => s.dfen)
    let rank: number | null = null
    if (name && this.valid(splits)) {
      const wins = splits.filter((s) => s.outcome === 'capture')
      const score = wins.reduce((sum, s) => sum + s.points, 0)
      if (score > 0) rank = addScore(this.rows, { name, score, kings: wins.length })
      for (const { dfen, elapsed } of wins) {
        const previous = this.records.get(dfen)
        if (eligible(elapsed) && elapsed < (previous?.ms ?? limit))
          this.records.set(dfen, { name, ms: elapsed })
      }
      this.save()
    }
    return { top: this.top(now), bests: this.bests(deck, now), rank }
  }
}
