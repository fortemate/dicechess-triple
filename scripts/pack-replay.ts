import type { MoveTree } from '@fortemate/dicechess-engine'
import { blackKingSquare, position } from '../src/rules.ts'
import { graphMagic, headerWords, moveBits, moveCode } from '../worker/replay.ts'

export function packReplay(catalog: readonly string[]) {
  const ids = new Map<string, number>()
  const offsets: number[] = []
  const edges: number[] = []

  // Assign IDs bottom up so identical continuations can share storage.
  // White moves throughout the original turn tree. The black king stays put.
  function intern(moves: MoveTree, target: string): number {
    const row = Object.keys(moves).map((uci) => {
      const child = uci.slice(2) === target ? 1 : intern(moves[uci], target)
      return child * 2 ** moveBits + moveCode(uci)
    })
    if (!row.length) return 0
    row.sort((a, b) => a - b)
    const key = row.join(',')
    const existing = ids.get(key)
    if (existing !== undefined) return existing
    const id = offsets.length + 2
    if (id >= 2 ** (32 - moveBits)) throw new Error('Replay graph exceeds 20-bit node IDs')
    ids.set(key, id)
    offsets.push(edges.length)
    edges.push(...row)
    return id
  }

  const roots = catalog.map((dfen) => {
    const root = intern(position(dfen).moves, blackKingSquare(dfen))
    if (root < 2) throw new Error('Empty replay tree')
    return root
  })
  const edgeStart = headerWords + roots.length + offsets.length + 1
  const data = new ArrayBuffer((edgeStart + edges.length) * 4)
  const view = new DataView(data)
  let cursor = 0
  const write = (value: number) => view.setUint32(cursor++ * 4, value, true)
  write(graphMagic)
  write(roots.length)
  write(offsets.length)
  roots.forEach(write)
  for (const offset of offsets) write(edgeStart + offset)
  write(edgeStart + edges.length)
  edges.forEach(write)
  return data
}
