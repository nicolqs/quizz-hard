import {
  HINT_COOLDOWN_MS, HOLD_MS, MAX_PLAYERS, ONLINE_MS, meets,
  type Action, type Adventure, type AdventureServer, type EngineError, type GameState, type Player,
} from './types'

// Pure game rules. No I/O, no clock: `now` and the presence map come in from
// the caller, so the same function runs under the Redis store, the in-memory
// store and the tests, and a retried compare-and-set just runs it again.

export type Result = { state: GameState } | { error: EngineError }

export function newGame(code: string, adv: Adventure, host: Player, now: number): GameState {
  return {
    code, adventureId: adv.id, version: 1, createdAt: now, status: 'lobby', hostId: host.id,
    players: [host], found: [], inventory: [], solved: [], unlocked: [adv.start], progress: {},
    hints: {}, lastHintAt: 0, holds: {}, deal: {}, log: [],
  }
}

/** Fragment i goes to player i mod n, so a full team holds every clue once. */
export function dealClues(server: AdventureServer, players: Player[]): Record<string, string[]> {
  const deal: Record<string, string[]> = {}
  for (const p of players) deal[p.id] = []
  server.clues.forEach((c, i) => deal[players[i % players.length].id].push(c.key))
  return deal
}

export function join(state: GameState, server: AdventureServer, player: Player): Result {
  const existing = state.players.find((p) => p.id === player.id)
  if (existing) {
    // Rejoining keeps the seat; only a changed name is taken.
    if (existing.name === player.name) return { state }
    return { state: { ...state, players: state.players.map((p) => (p.id === player.id ? { ...p, name: player.name } : p)) } }
  }
  if (state.players.length >= MAX_PLAYERS) return { error: 'full' }
  const players = [...state.players, player]
  const next: GameState = { ...state, players, log: pushLog(state, { t: player.joinedAt, kind: 'joined', ref: '', by: player.id }) }
  if (state.status !== 'lobby') {
    // A latecomer gets copies of the fragments their seat would have held, and
    // nobody else's notebook changes under them mid-game.
    const idx = players.length - 1
    next.deal = { ...state.deal, [player.id]: server.clues.filter((_, i) => i % players.length === idx).map((c) => c.key) }
  }
  return { state: next }
}

function pushLog(state: GameState, entry: GameState['log'][number]) {
  return [...state.log, entry].slice(-30)
}

function solve(state: GameState, adv: Adventure, puzzleId: string, by: string, now: number): GameState {
  const def = adv.puzzles.find((p) => p.id === puzzleId)!
  const consumed = def.consumes ?? []
  const gained = (def.rewards?.items ?? []).filter((i) => !state.inventory.includes(i))
  const next: GameState = {
    ...state,
    solved: [...state.solved, puzzleId],
    inventory: [...state.inventory.filter((i) => !consumed.includes(i)), ...gained],
    unlocked: def.rewards?.unlock && !state.unlocked.includes(def.rewards.unlock) ? [...state.unlocked, def.rewards.unlock] : state.unlocked,
    log: pushLog(state, { t: now, kind: 'solved', ref: puzzleId, by }),
  }
  if (def.win) {
    next.status = 'won'
    next.finishedAt = now
  }
  return next
}

export function reduce(
  state: GameState, action: Action, playerId: string, adv: Adventure, server: AdventureServer,
  now: number, seen: Record<string, number> = {},
): Result {
  if (!state.players.some((p) => p.id === playerId)) return { error: 'not_player' }

  if (action.type === 'start') {
    if (playerId !== state.hostId) return { error: 'not_host' }
    if (state.status !== 'lobby') return { error: 'already' }
    const progress: Record<string, unknown> = {}
    for (const [id, p] of Object.entries(server.progress)) progress[id] = p.initial
    return { state: { ...state, status: 'playing', startedAt: now, endsAt: now + adv.durationMs, progress, deal: dealClues(server, state.players) } }
  }

  if (action.type === 'restart') {
    if (playerId !== state.hostId) return { error: 'not_host' }
    if (state.status === 'lobby') return { error: 'already' }
    const fresh = newGame(state.code, adv, state.players[0], now)
    return { state: { ...fresh, hostId: state.hostId, players: state.players, version: state.version, createdAt: state.createdAt } }
  }

  if (state.status !== 'playing') return { error: 'not_playing' }
  if (now >= (state.endsAt ?? 0)) return { state: { ...state, status: 'lost', finishedAt: state.endsAt } }

  if (action.type === 'collect') {
    const hs = adv.chambers.flatMap((c) => c.hotspots.map((h) => ({ h, c }))).find((x) => x.h.id === action.hotspot)
    if (!hs || hs.h.action.type !== 'collect') return { error: 'bad_request' }
    if (!state.unlocked.includes(hs.c.id) || !meets(state, hs.h.requires)) return { error: 'locked' }
    if (state.found.includes(hs.h.id)) return { error: 'already' }
    const item = hs.h.action.item
    return {
      state: {
        ...state, found: [...state.found, hs.h.id], inventory: [...state.inventory, item],
        log: pushLog(state, { t: now, kind: 'item', ref: item, by: playerId }),
      },
    }
  }

  const def = adv.puzzles.find((p) => p.id === action.puzzle)
  if (!def) return { error: 'bad_request' }
  if (!state.unlocked.includes(def.chamber)) return { error: 'locked' }

  if (action.type === 'hint') {
    const level = state.hints[def.id] ?? 0
    if (level >= 3) return { error: 'already' }
    if (now - state.lastHintAt < HINT_COOLDOWN_MS) return { error: 'cooldown' }
    return { state: { ...state, hints: { ...state.hints, [def.id]: level + 1 }, lastHintAt: now, log: pushLog(state, { t: now, kind: 'hint', ref: def.id, by: playerId }) } }
  }

  if (state.solved.includes(def.id)) return { error: 'already' }
  if (!meets(state, def.requires)) return { error: 'locked' }

  if (action.type === 'attempt') {
    const check = server.check[def.id]
    if (!check) return { error: 'bad_request' }
    let ok = false
    try { ok = check(action.answer, state) } catch { ok = false }
    return ok ? { state: solve(state, adv, def.id, playerId, now) } : { error: 'wrong' }
  }

  if (action.type === 'progress') {
    const prog = server.progress[def.id]
    if (!prog) return { error: 'bad_request' }
    let value: unknown = null
    try { value = prog.apply(state.progress[def.id] ?? prog.initial, action.op, state) } catch { value = null }
    if (value === null || value === undefined) return { error: 'bad_request' }
    const next = { ...state, progress: { ...state.progress, [def.id]: value } }
    return { state: prog.auto?.(value, next) ? solve(next, adv, def.id, playerId, now) : next }
  }

  if (action.type === 'hold') {
    if (def.ui !== 'hold') return { error: 'bad_request' }
    const holds = { ...state.holds }
    if (action.down) holds[playerId] = now
    else delete holds[playerId]
    const next = { ...state, holds }
    // Everyone who is still connected has to be pressing at the same moment.
    // Somebody whose tab is closed does not get to trap the rest in the tomb.
    const online = state.players.filter((p) => p.id === playerId || now - (seen[p.id] ?? 0) < ONLINE_MS)
    const all = action.down && online.every((p) => now - (holds[p.id] ?? 0) < HOLD_MS)
    return { state: all ? solve(next, adv, def.id, playerId, now) : next }
  }

  return { error: 'bad_request' }
}
