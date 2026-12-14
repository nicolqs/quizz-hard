import { ONLINE_MS, type AdventureServer, type GameState, type PublicState } from './types'

/** Everything one player may see: no other notebook, no unowned item content. */
export function toPublic(
  state: GameState, server: AdventureServer, me: string, seen: Record<string, number>, now: number, realtime: boolean,
): PublicState {
  const { deal, ...rest } = state
  const itemData: Record<string, unknown> = {}
  for (const item of state.inventory) if (item in server.itemData) itemData[item] = server.itemData[item]
  // The clock runs out even if nobody acts, so the view reports it.
  const expired = state.status === 'playing' && now >= (state.endsAt ?? Infinity)
  return {
    ...rest,
    status: expired ? 'lost' : state.status,
    finishedAt: expired ? state.endsAt : state.finishedAt,
    me,
    myClues: deal[me] ?? [],
    online: state.players.filter((p) => now - (seen[p.id] ?? 0) < ONLINE_MS).map((p) => p.id),
    itemData,
    now,
    realtime,
  }
}
