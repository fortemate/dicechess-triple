// Three complete moves. This floor only guards puzzle records, never the run score.
export const minPuzzleMs = 300
export type PuzzleBest = { name: string; ms: number }
export type PuzzleBests = (PuzzleBest | null)[]
export type Standing = { rank: number; name: string; score: number; kings: number }
export type Standings = {
  top: Standing[]
  me: Standing | null
  total: number
  gap: number | null
  bests?: PuzzleBests
}

export function publicName(input: unknown) {
  if (typeof input !== 'string') return ''
  const value = input.normalize('NFKC').trim().replaceAll(/ +/g, ' ')
  return /^[\p{L}\p{N}][\p{L}\p{N}\p{M} _-]{0,15}$/u.test(value) ? value : ''
}
