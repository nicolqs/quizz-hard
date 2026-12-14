import { NextRequest } from 'next/server'
import { reduce } from '@/lib/escape/engine/reducer'
import { mutate } from '@/lib/escape/engine/store'
import type { Action } from '@/lib/escape/engine/types'
import { announce, cleanCode, cleanId, fail, pack, respond, withStore } from '@/lib/escape/server'

export const dynamic = 'force-dynamic'

const TYPES = ['start', 'restart', 'collect', 'attempt', 'progress', 'hold', 'hint']

// Every player action. The reducer validates it against the server-only
// answers and the write is a compare-and-set, so the client is never trusted
// with a solution or with the shape of the shared state.
export async function POST(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await params).code)
  const raw = await request.text()
  if (raw.length > 2000) return fail('bad_request')
  let body: { playerId?: unknown; action?: Action }
  try { body = JSON.parse(raw) } catch { return fail('bad_request') }
  const playerId = cleanId(body.playerId)
  const action = body.action
  if (!playerId || !action || !TYPES.includes(action.type)) return fail('bad_request')

  return withStore(async (store) => {
    const now = Date.now()
    await store.touch(code, playerId, now)
    const seen = await store.seen(code)
    const result = await mutate(store, code, (state) => {
      const { adv, server } = pack(state)
      return reduce(state, action, playerId, adv, server, now, seen)
    })
    if ('error' in result) {
      if (result.error !== 'wrong') return fail(result.error)
      // A wrong answer is a normal outcome: return the room as it stands.
      const state = await store.get(code)
      if (!state) return fail('not_found')
      return respond(store, state, playerId, now, { result: 'wrong' })
    }
    if (result.changed) await announce(code, result.state.version)
    return respond(store, result.state, playerId, now, { result: 'ok' })
  })
}
