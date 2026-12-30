import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// A cosmetic deployment need not interrupt a run, but replay rules and puzzle IDs must match.
const hash = createHash('sha256')
for (const path of [
  'src/catalog.json',
  'src/draw.ts',
  'src/rules.ts',
  'src/run.ts',
  'worker/replay.ts',
  'scripts/pack-replay.ts',
  'node_modules/@fortemate/dicechess-engine/package.json',
])
  hash.update(readFileSync(path))
export const replayVersion = hash.digest('hex')

export const catalogVersion = createHash('sha256')
  .update(readFileSync('src/catalog.json'))
  .digest('hex')
