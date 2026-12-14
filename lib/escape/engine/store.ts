import 'server-only'
import { Redis } from '@upstash/redis'
import type { EngineError, GameState } from './types'

// One JSON document per room. Every change is read -> pure reducer -> write
// only if nobody else wrote in between, retried a few times. Two players
// solving different puzzles in the same instant both land.
//
// Presence lives in its own hash: heartbeats arrive every few seconds from
// every player and must not churn the game document's version.

export interface RoomStore {
  kind: 'redis' | 'memory'
  create(state: GameState): Promise<boolean>
  get(code: string): Promise<GameState | null>
  /** Writes `next` only if the stored version is still `expected`. */
  cas(code: string, expected: number, next: GameState): Promise<boolean>
  touch(code: string, playerId: string, now: number): Promise<void>
  seen(code: string): Promise<Record<string, number>>
}

const TTL_SECONDS = 60 * 60 * 24
const key = (code: string) => `escape:room:${code}`
const seenKey = (code: string) => `escape:seen:${code}`

const CAS_SCRIPT = `
local cur = redis.call('GET', KEYS[1])
if not cur then return -1 end
if cjson.decode(cur).version ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', tonumber(ARGV[3]))
return 1`

export function redisEnv(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
  return url && token ? { url, token } : null
}

let redisClient: Redis | null = null
export function getRedis(): Redis | null {
  const env = redisEnv()
  if (!env) return null
  redisClient ??= new Redis(env)
  return redisClient
}

function redisStore(redis: Redis): RoomStore {
  return {
    kind: 'redis',
    async create(state) {
      return (await redis.set(key(state.code), JSON.stringify(state), { nx: true, ex: TTL_SECONDS })) === 'OK'
    },
    async get(code) {
      // The client parses stored JSON on the way out.
      return (await redis.get<GameState>(key(code))) ?? null
    },
    async cas(code, expected, next) {
      const r = await redis.eval(CAS_SCRIPT, [key(code)], [String(expected), JSON.stringify(next), String(TTL_SECONDS)])
      return Number(r) === 1
    },
    async touch(code, playerId, now) {
      const p = redis.pipeline()
      p.hset(seenKey(code), { [playerId]: now })
      p.expire(seenKey(code), TTL_SECONDS)
      await p.exec()
    },
    async seen(code) {
      const raw = (await redis.hgetall<Record<string, number | string>>(seenKey(code))) ?? {}
      return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Number(v)]))
    },
  }
}

// Local development and the test scripts run without Redis. The map hangs off
// globalThis because `next dev` reloads modules, and each route is its own
// bundle. It is one process's memory, which is exactly wrong on a serverless
// host, so it refuses to be used there.
type Mem = { rooms: Map<string, string>; seen: Map<string, Record<string, number>> }
function memoryStore(): RoomStore {
  const g = globalThis as unknown as { __escapeMem?: Mem }
  const mem = (g.__escapeMem ??= { rooms: new Map(), seen: new Map() })
  return {
    kind: 'memory',
    async create(state) {
      if (mem.rooms.has(state.code)) return false
      mem.rooms.set(state.code, JSON.stringify(state))
      return true
    },
    async get(code) {
      const raw = mem.rooms.get(code)
      return raw ? (JSON.parse(raw) as GameState) : null
    },
    async cas(code, expected, next) {
      const raw = mem.rooms.get(code)
      if (!raw || (JSON.parse(raw) as GameState).version !== expected) return false
      mem.rooms.set(code, JSON.stringify(next))
      return true
    },
    async touch(code, playerId, now) {
      mem.seen.set(code, { ...(mem.seen.get(code) ?? {}), [playerId]: now })
    },
    async seen(code) {
      return mem.seen.get(code) ?? {}
    },
  }
}

export class StoreUnavailable extends Error {}

export function getStore(): RoomStore {
  const redis = getRedis()
  if (redis) return redisStore(redis)
  if (process.env.VERCEL) {
    throw new StoreUnavailable('Upstash Redis is not connected: set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN')
  }
  return memoryStore()
}

export type MutateResult = { state: GameState; changed: boolean } | { error: EngineError }

/** Read, apply, compare-and-set, retry. `fn` must be pure: it may run again. */
export async function mutate(
  store: RoomStore, code: string, fn: (state: GameState) => { state: GameState } | { error: EngineError },
): Promise<MutateResult> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const current = await store.get(code)
    if (!current) return { error: 'not_found' }
    const result = fn(current)
    if ('error' in result) return result
    if (result.state === current) return { state: current, changed: false }
    const next = { ...result.state, version: current.version + 1 }
    if (await store.cas(code, current.version, next)) return { state: next, changed: true }
    await new Promise((r) => setTimeout(r, 5 + Math.random() * 20 * (attempt + 1)))
  }
  return { error: 'busy' }
}
