import 'server-only'
import { NextResponse } from 'next/server'
import { adventures } from './adventures'
import { adventureServers } from './adventures/server'
import { announce, getRealtime } from './engine/realtime'
import { getStore, StoreUnavailable, type RoomStore } from './engine/store'
import { toPublic } from './engine/view'
import type { EngineError, GameState } from './engine/types'

const STATUS: Record<EngineError, number> = {
  not_found: 404, not_player: 403, not_host: 403, not_playing: 409, time_up: 409, locked: 409,
  already: 409, wrong: 200, cooldown: 429, full: 409, bad_request: 400, busy: 503,
}

export const fail = (error: EngineError) => NextResponse.json({ error }, { status: STATUS[error] })

export const cleanCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
export const cleanId = (raw: unknown) => (typeof raw === 'string' && /^[\w-]{6,64}$/.test(raw) ? raw : null)
export const cleanName = (raw: unknown) =>
  typeof raw === 'string' ? raw.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20) : ''

export function pack(state: GameState) {
  let adv = adventures[state.adventureId]
  // Lets the browser test watch the clock run out without waiting an hour.
  // Ignored on Vercel, so a stray variable cannot shorten a real game.
  const test = Number(process.env.ESCAPE_TEST_DURATION_MS)
  if (test > 0 && !process.env.VERCEL) adv = { ...adv, durationMs: test }
  return { adv, server: adventureServers[state.adventureId] }
}

export async function respond(store: RoomStore, state: GameState, me: string, now: number, extra: object = {}) {
  const seen = await store.seen(state.code)
  seen[me] = now
  return NextResponse.json({ state: toPublic(state, pack(state).server, me, seen, now, Boolean(getRealtime())), ...extra })
}

/** Runs a handler with the store, turning "Redis is not connected" into a clear 503. */
export async function withStore(fn: (store: RoomStore) => Promise<Response>): Promise<Response> {
  try {
    return await fn(getStore())
  } catch (err) {
    if (err instanceof StoreUnavailable) return NextResponse.json({ error: 'no_store', message: err.message }, { status: 503 })
    console.error('escape api error', err)
    return NextResponse.json({ error: 'server' }, { status: 500 })
  }
}

export { announce }
