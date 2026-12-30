// Bundle the API separately so the offline game needs no server modules.
import { copyFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { replayVersion } from './version.ts'
import { build } from 'vite'
import { loadAndParseConfig } from '@cloudflare/config'
import {
  cleanBuildOutputDir,
  getWorkerBundleDir,
  writeAssets,
  writeRootConfig,
  writeWorkerConfig,
} from '@cloudflare/build-output-utils'

const root = process.cwd()
const buildContext = { isPreview: false, mode: 'production' }
const { config } = await loadAndParseConfig(resolve('cloudflare.config.ts'), buildContext)
if (!config.worker?.entrypoint) throw new Error('Missing Worker entrypoint')
await cleanBuildOutputDir(root)
const mainModule = 'worker.js'
const dataModule = 'replay.bin'
const outDir = getWorkerBundleDir(root)
await build({
  configFile: false,
  publicDir: false,
  define: {
    REPLAY_VERSION: JSON.stringify(replayVersion),
  },
  build: {
    outDir,
    rolldownOptions: { external: ['./' + dataModule] },
    lib: { entry: config.worker.entrypoint, formats: ['es'], fileName: () => mainModule },
  },
})
await copyFile('.cloudflare/replay.bin', resolve(outDir, dataModule))
await writeRootConfig({ root, buildContext })
await writeWorkerConfig({
  root,
  config: config.worker,
  manifest: {
    type: 'complete',
    mainModule,
    modules: { [mainModule]: { type: 'esm' }, [dataModule]: { type: 'data' } },
  },
})
await writeAssets({ root, sourceDirectory: resolve('dist') })
