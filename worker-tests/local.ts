import { readdir, readFile } from 'node:fs/promises'
import { Miniflare } from 'miniflare'

export async function localWorker() {
  const dir = '.cloudflare/output/v1/workers/default'
  const config = JSON.parse(await readFile(dir + '/worker.config.json', 'utf8'))
  const { mainModule, modules } = config.manifest
  for (const file of Object.keys(modules)) {
    const module = modules[file]
    const data = await readFile(dir + '/bundle/' + file)
    module.contents = module.type === 'data' ? data : data.toString('utf8')
  }
  config.manifest = { mainModule, modules }
  const mf = new Miniflare({ workers: [{ config }], telemetry: { enabled: false } })
  const db = await mf.getD1Database('RANKINGS')
  for (const migration of (await readdir('migrations')).sort()) {
    if (!migration.endsWith('.sql')) continue
    const schema = await readFile('migrations/' + migration, 'utf8')
    await db.batch(
      schema
        .trim()
        .split(/\n\s*\n/)
        .map((sql) => db.prepare(sql)),
    )
  }

  return { mf, db, rate: config.env.REQUESTS.simple }
}
