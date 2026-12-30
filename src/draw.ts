export const rounds = 10
export const rankedLimit = 10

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

// These pauses sit outside the scoring clock, but inside the server's wall clock.
export const readyMs = 950
export const feedbackMs = 1150
