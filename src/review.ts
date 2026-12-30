import { blackKingSquare, position, step, type Position } from './rules.ts'

// A short depth-first walk is enough. Never reveal a solution during a live run.
export function solution(pos: Position) {
  const target = blackKingSquare(pos.dfen)
  for (const [a, second] of Object.entries(pos.moves)) {
    for (const [b, third] of Object.entries(second)) {
      const c = Object.keys(third).find((move) => move.slice(2, 4) === target)
      if (c) return [a, b, c]
    }
  }
  throw new Error('Missing three-move capture')
}

export const sample = '2b5/pr4rp/3p4/2b2n1k/2P5/8/P2PP2P/1R2K3 w - - 0 1 RRR'
export function replay(dfen: string, moves?: string[]) {
  const frames = [position(dfen)]
  const path = moves ?? solution(frames[0])
  for (const move of path) frames.push(step(frames.at(-1)!, move))
  return { frames, path }
}
