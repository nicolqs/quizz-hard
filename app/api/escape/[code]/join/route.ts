import { NextRequest } from 'next/server'
import { join } from '@/lib/escape/engine/reducer'
import { mutate } from '@/lib/escape/engine/store'
import { announce, cleanCode, cleanId, cleanName, fail, pack, respond, withStore } from '@/lib/escape/server'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await params).code)
  const body = await request.json().catch(() => ({}))
  const playerId = cleanId(body.playerId)
  const name = cleanName(body.name)
  if (!playerId || !name) return fail('bad_request')
  return withStore(async (store) => {
    const now = Date.now()
    const result = await mutate(store, code, (state) => join(state, pack(state).server, { id: playerId, name, joinedAt: now }))
    if ('error' in result) return fail(result.error)
    await store.touch(code, playerId, now)
    if (result.changed) await announce(code, result.state.version)
    return respond(store, result.state, playerId, now)
  })
}
