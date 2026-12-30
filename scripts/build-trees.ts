import { mkdir, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import catalog from '../src/catalog.json' with { type: 'json' }
import { packReplay } from './pack-replay.ts'

const graph = new Uint8Array(packReplay(catalog))
await mkdir('.cloudflare', { recursive: true })
await writeFile('.cloudflare/replay.bin', graph)
console.log('Replay graph:', graph.byteLength, 'bytes,', gzipSync(graph).byteLength, 'gzipped')
