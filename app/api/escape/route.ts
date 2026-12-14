import { NextRequest } from 'next/server'
import { adventures, DEFAULT_ADVENTURE } from '@/lib/escape/adventures'
import { newGame } from '@/lib/escape/engine/reducer'
import { cleanId, cleanName, fail, respond, withStore } from '@/lib/escape/server'

export const dynamic = 'force-dynamic'

// No I, O, 0 or 1: the code gets read aloud over a video call.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function roomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(5))
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}))
  const playerId = cleanId(body.playerId)
  const name = cleanName(body.name)
  if (!playerId || !name) return fail('bad_request')
  return withStore(async (store) => {
    const now = Date.now()
    for (let i = 0; i < 5; i++) {
      const state = newGame(roomCode(), adventures[DEFAULT_ADVENTURE], { id: playerId, name, joinedAt: now }, now)
      if (await store.create(state)) {
        await store.touch(state.code, playerId, now)
        return respond(store, state, playerId, now)
      }
    }
    return fail('busy')
  })
}
