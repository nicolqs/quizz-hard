import { NextRequest } from 'next/server'
import { cleanCode, cleanId, fail, respond, withStore } from '@/lib/escape/server'

export const dynamic = 'force-dynamic'

// A player's view of the room. Fetching it is also the heartbeat.
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await params).code)
  const playerId = cleanId(request.nextUrl.searchParams.get('player'))
  return withStore(async (store) => {
    const state = await store.get(code)
    if (!state) return fail('not_found')
    // Somebody who has the link but has not joined yet learns only that the room exists.
    if (!playerId || !state.players.some((p) => p.id === playerId)) {
      return Response.json({ room: { code, status: state.status, players: state.players.map((p) => p.name) } })
    }
    const now = Date.now()
    await store.touch(code, playerId, now)
    return respond(store, state, playerId, now)
  })
}
