import 'server-only'
import { Realtime, type InferRealtimeEvents } from '@upstash/realtime'
import z from 'zod/v4'
import { getRedis } from './store'

// Upstash Realtime carries one tiny event: "room X is now at version N".
// Clients answer it by fetching their own view over HTTP, so nothing private
// (another player's notebook) ever travels on a shared channel.
const schema = { room: { changed: z.object({ version: z.number() }) } }

type RT = Realtime<{ schema: typeof schema; redis: NonNullable<ReturnType<typeof getRedis>> }>
export type RealtimeEvents = InferRealtimeEvents<RT>

let instance: RT | null = null

export function getRealtime() {
  const redis = getRedis()
  if (!redis) return null
  instance ??= new Realtime({ schema, redis })
  return instance
}

export async function announce(code: string, version: number): Promise<void> {
  const rt = getRealtime()
  if (!rt) return
  try {
    await rt.channel(`escape-${code}`).emit('room.changed', { version })
  } catch (err) {
    // Clients also poll, so a dropped announcement costs a couple of seconds.
    console.error('escape realtime emit failed', err)
  }
}
