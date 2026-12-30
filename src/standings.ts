export type Standing = { rank: number; name: string; score: number; kings: number }
export type Standings = { top: Standing[]; me: Standing | null; total: number; gap: number | null }

export function publicName(input: unknown) {
  if (typeof input !== 'string') return ''
  const value = input.normalize('NFKC').trim().replaceAll(/ +/g, ' ')
  return /^[\p{L}\p{N}][\p{L}\p{N}\p{M} _-]{0,15}$/u.test(value) ? value : ''
}
