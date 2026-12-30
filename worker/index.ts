import type { D1Database, RateLimit } from '@cloudflare/workers-types'
import { publish, RankingError, rename, standings, withdraw } from './leaderboard.ts'
import { finish, lifetime, start } from './sessions.ts'

type Env = { RANKINGS: D1Database; REQUESTS: RateLimit }
const routes = new Set(['/api/start', '/api/finish', '/api/leaderboard'])
const headers = { 'Cache-Control': 'no-store' }
const error = (status: number, code = 'unavailable') =>
  Response.json({ error: code }, { status, headers })

async function dispatch(
  path: string,
  db: D1Database,
  player: string,
  body: Record<string, unknown>,
  now: number,
) {
  const runId = typeof body.runId === 'string' ? body.runId : ''
  const name = typeof body.name === 'string' ? body.name : ''
  if (path === '/api/start') return start(db, player, body.version)
  if (path === '/api/finish') return finish(db, player, runId, body.splits, now)
  switch (body.action) {
    case 'post':
      await publish(db, player, runId, name, now - lifetime, body.puzzleRecords === true)
      return standings(db, player, body.puzzleRecords === true ? runId : undefined)
    case 'rename':
      await rename(db, player, name)
      break
    case 'withdraw':
      await withdraw(db, player)
      break
    case undefined:
      break
    default:
      throw new RankingError('invalid_run')
  }
  return standings(db, player)
}

async function respond(request: Request, env: Env) {
  const now = Date.now()
  const url = new URL(request.url)
  const path = url.pathname
  const health = path === '/api/health' && request.method === 'GET'
  if (!health && !routes.has(path)) return error(404)
  const key = request.headers.get('CF-Connecting-IP') ?? 'local'
  if (!(await env.REQUESTS.limit({ key })).success) return error(429, 'rate_limit')
  if (health) {
    await env.RANKINGS.prepare(
      'SELECT puzzles IS NULL FROM sessions UNION ALL SELECT 1 FROM leaderboard UNION ALL SELECT 1 FROM puzzle_records LIMIT 1',
    ).first()
    return Response.json({ ok: true }, { headers })
  }
  if (request.method !== 'POST') return error(405)
  const origin = request.headers.get('Origin')
  if (origin && origin !== url.origin) return error(403)
  const token = request.headers
    .get('Authorization')
    ?.match(/^Bearer ([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/)?.[1]
  if (!token) return error(401)
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return error(415)
  const size = Number(request.headers.get('Content-Length'))
  if (!(size > 0 && size <= 4096) || request.headers.has('Content-Encoding')) return error(413)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return error(400)
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const player = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
  const result = await dispatch(path, env.RANKINGS, player, body, now)
  return Response.json(result, { headers })
}

export default {
  async fetch(request: Request, env: Env) {
    try {
      return await respond(request, env)
    } catch (e) {
      if (e instanceof RankingError) return error(400, e.code)
      console.error('Triple Rush request failed', e instanceof Error ? e.name : 'unknown')
      return error(503)
    }
  },
}
