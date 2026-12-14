import { handle } from '@upstash/realtime'
import { getRealtime } from '@/lib/escape/engine/realtime'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Upstash Realtime's SSE endpoint. Without Redis (local dev) there is nothing
// to stream and clients fall back to polling, which they do anyway as a net.
export async function GET(request: Request) {
  const realtime = getRealtime()
  if (!realtime) return new Response('realtime not configured', { status: 503 })
  return handle({ realtime })(request) as Promise<Response>
}
