import { readFileSync, writeFileSync } from 'node:fs'
import { layoutKey, rank } from './rank.ts'

type Candidate = { p: string; id: string; i: number; n: number; t: string }
type Audit = {
  uuid: string
  sec: number
  turns: number
  total: number
  errors: number
  misses: { n: number; depth: number; side: string }[]
  refs: [number, number][]
}

// Run from the private snapshot directory. Input names are fixed and output
// stays relative to this script, independent of the working directory.
if (process.argv.length > 2)
  throw new Error('Run catalog.ts from the audit directory without arguments')
const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8'))
const pool = json<Candidate[]>('valid48.json')
const rejected = new Set(json<string[]>('ep-reject.json'))
const source = readFileSync('source48.tsv', 'utf8')
  .trim()
  .split('\n')
  .map((row) => row.split('\t'))
const audits = new Map(
  Array.from({ length: 6 }, (_, i) => json<Audit[]>('audit48-' + i + '.json'))
    .flat()
    .map((game) => [game.uuid, game]),
)

// Cross-check the candidate against the full-game audit and the original
// normalized position. Only DFEN strings leave this selection step.
const games = new Set<string>()
const layouts = new Set<string>()
const groups = new Map<string, string[]>()
for (const { p, id, n, i, t } of pool) {
  if (t !== 'triple' || rejected.has(id)) continue
  const game = audits.get(id)
  if (!game || game.errors || game.turns !== game.total || game.misses.length !== 1) continue
  if (!(game.sec > 0 && game.sec <= 300 && game.turns >= 8 && n >= 5 && n < game.turns)) continue
  const [miss] = game.misses
  const row = source[i]
  const dice = row[1]
  if (
    miss.depth !== 3 ||
    miss.n !== n ||
    miss.side !== row[9] ||
    !game.refs.some(([idx, turn]) => idx === i && turn === n) ||
    row[2] !== 'triple' ||
    p !== row[10] + ' w - - 0 1 ' + dice
  )
    throw new Error('Mismatched audit')

  const key = layoutKey(p)
  if (games.has(id) || layouts.has(key)) continue
  games.add(id)
  layouts.add(key)
  if (!groups.has(dice)) groups.set(dice, [])
  groups.get(dice)!.push(p)
}

// Give each roll an equal turn while it has candidates. Without this step
// two bishops and a pawn alone would fill over 40% of the eligible pool.
const selected: string[] = []
let offset = 0
while (selected.length < 4000) {
  const before = selected.length
  for (const group of groups.values()) {
    if (group[offset]) selected.push(group[offset])
    if (selected.length === 4000) break
  }
  if (selected.length === before) throw new Error('Not enough distinct games')
  offset++
}

const ranked = selected.map((p) => ({ p, ...rank(p) })).sort((a, b) => a.score - b.score)
console.log('Distinct eligible boards:', layouts.size, 'Rolls:', groups.size)
console.table(
  Array.from({ length: 10 }, (_, i) => {
    const band = ranked.slice(i * 400, (i + 1) * 400)
    return {
      round: i + 1,
      low: band[0].score.toFixed(2),
      high: band.at(-1)!.score.toFixed(2),
      slider: band.filter((r) => r.slider).length,
      one: band.filter((r) => r.faces === 1).length,
      two: band.filter((r) => r.faces === 2).length,
      three: band.filter((r) => r.faces === 3).length,
      uniqueLine: band.filter((r) => r.wins === 1).length,
      openings: (band.reduce((s, r) => s + r.firstMoves, 0) / 400).toFixed(1),
    }
  }),
)
writeFileSync(
  new URL('../src/catalog.json', import.meta.url),
  JSON.stringify(
    ranked.map((r) => r.p),
    null,
    2,
  ) + '\n',
)
