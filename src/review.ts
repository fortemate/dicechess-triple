import { blackKingSquare, position, step, type Position } from './rules.ts'

// Walk only the remaining legal branches. The king stays put throughout White's turn.
export function continuation(pos: Position) {
  const target = blackKingSquare(pos.dfen)
  function find(moves: Position['moves']): string[] | undefined {
    for (const [move, next] of Object.entries(moves)) {
      if (move.slice(2, 4) === target) return [move]
      const rest = find(next)
      if (rest) return [move, ...rest]
    }
  }
  return find(pos.moves)
}

export function solution(pos: Position) {
  const path = continuation(pos)
  if (path?.length !== 3) throw new Error('Missing three-move capture')
  return path
}

export const sample = '2b5/pr4rp/3p4/2b2n1k/2P5/8/P2PP2P/1R2K3 w - - 0 1 RRR'
export function replay(dfen: string, moves?: string[]) {
  const frames = [position(dfen)]
  const path = moves ?? solution(frames[0])
  for (const move of path) frames.push(step(frames.at(-1)!, move))
  return { frames, path }
}
