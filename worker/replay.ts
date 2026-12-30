import { rankedLimit, rounds } from '../src/draw.ts'

// Little-endian words: "DTR1", puzzle count, node count, roots in catalog
// order, absolute edge offsets (plus an end sentinel), then the edges.
// Each edge holds a child ID and a 12-bit move. IDs 0 and 1 are miss and win.
export const graphMagic = 0x31525444
export const headerWords = 3
export const moveBits = 12
const moveMask = (1 << moveBits) - 1
const deadline = rankedLimit * 1000
const movePattern = /^[a-h][1-8][a-h][1-8]$/

function square(uci: string, start: number) {
  return (uci.codePointAt(start)! - 97) * 8 + (uci.codePointAt(start + 1)! - 49)
}

export function moveCode(uci: unknown) {
  // Promotions are excluded from the catalog. Never silently drop a suffix.
  if (typeof uci !== 'string' || !movePattern.test(uci)) throw new Error('Invalid move')
  return square(uci, 0) * 64 + square(uci, 2)
}

// Look up only the submitted moves. No trees or move lists are unpacked.
function readGraph(data: ArrayBuffer) {
  const view = new DataView(data)
  const word = (i: number) => view.getUint32(i * 4, true)
  const words = data.byteLength / 4
  if (words < headerWords || word(0) !== graphMagic) throw new Error('Invalid replay format')
  const puzzles = word(1)
  const nodes = word(2)
  const offsets = headerWords + puzzles
  const edges = offsets + nodes + 1
  if (edges > words || word(offsets) !== edges || word(offsets + nodes) !== words)
    throw new Error('Invalid replay size')

  function next(node: number, move: number) {
    if (node < 2) throw new Error('Move after end of round')
    const start = word(offsets + node - 2)
    const end = word(offsets + node - 1)
    if (start < edges || start >= end || end > words) throw new Error('Invalid replay offsets')
    for (let i = start; i < end; i++) {
      const edge = word(i)
      if ((edge & moveMask) !== move) continue
      const child = edge >>> moveBits
      if (child >= node) throw new Error('Invalid replay continuation')
      return child
    }
    throw new Error('Illegal move')
  }

  return (slot: number, moves: unknown[]) => {
    if (!Number.isInteger(slot) || slot < 0 || slot >= puzzles) throw new Error('Invalid puzzle')
    let node = word(headerWords + slot)
    if (node < 2 || node >= nodes + 2) throw new Error('Invalid replay root')
    for (const move of moves) node = next(node, moveCode(move))
    return node
  }
}

export function replay(data: ArrayBuffer, deck: readonly number[], splits: unknown) {
  if (deck.length !== rounds || !Array.isArray(splits) || splits.length !== rounds)
    throw new Error('Invalid run length')
  const play = readGraph(data)
  const captures = new Array<number | null>(rounds).fill(null)
  let score = 0
  let kings = 0
  let elapsed = 0
  for (let i = 0; i < rounds; i++) {
    const split = splits[i]
    if (!Array.isArray(split?.moves) || split.moves.length > 3) throw new Error('Invalid moves')
    const ms = split.elapsed
    if (!Number.isInteger(ms) || ms < 0 || ms > deadline) throw new Error('Invalid elapsed time')

    const end = play(deck[i], split.moves)
    // The browser expires before applying a move at the deadline. Only a
    // still-playable prefix (possibly empty) can therefore be a timeout.
    const unfinished = end >= 2
    if (unfinished !== (ms === deadline)) throw new Error('Invalid round ending')
    if (end === 1) {
      captures[i] = ms
      score += deadline - ms
      kings++
    }
    elapsed += ms
  }
  return { score, kings, elapsed, captures }
}
