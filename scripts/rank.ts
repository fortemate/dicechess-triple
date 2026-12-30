import { analyze } from './analyze.ts'

// Ignore the roll and collapse left–right mirrors. DFEN ranks are canonical:
// reversing the symbols also reverses the lengths of any empty runs.
export function layoutKey(dfen: string) {
  const board = dfen.split(' ')[0]
  const mirror = board
    .split('/')
    .map((rank) => [...rank].reverse().join(''))
    .join('/')
  return board < mirror ? board : mirror
}

export function rank(dfen: string) {
  const dice = dfen.split(' ')[6]
  let singlePiece = false
  const metrics = analyze(dfen, ([a, b, c]) => {
    if (c && a.slice(2, 4) === b.slice(0, 2) && b.slice(2, 4) === c.slice(0, 2)) singlePiece = true
  })
  const { shortest, hasPromotion, wins, deadEnds, firstMoves, winningStarts, pieces } = metrics
  if (shortest !== 3 || hasPromotion || !deadEnds)
    throw new Error('Expected a nontrivial three-move capture without promotions')

  // Estimate the cost of finding an opening, then of finding an entire line.
  // The outcome share is based on leaves, not on independent random moves.
  const opening = Math.log2(firstMoves / winningStarts)
  const line = Math.log2((deadEnds + wins) / wins)
  const faces = new Set(dice).size
  const slider = singlePiece && ['QQQ', 'BBB', 'RRR'].includes(dice)
  const score =
    opening +
    0.55 * line +
    pieces / 20 +
    2.5 * (faces - 1) +
    (singlePiece ? 0 : 1) -
    (slider ? 3 : 0)

  return { score, faces, singlePiece, slider, ...metrics }
}
