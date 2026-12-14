// The escape-room engine knows nothing about Egypt. An adventure is data:
// chambers, hotspots and puzzle definitions (client-safe) plus a server-only
// module holding the answers. Adding an adventure means adding a folder under
// lib/escape/adventures and registering it.

export type Req = { solved?: string[]; found?: string[]; items?: string[] }

export type HotspotAction =
  | { type: 'collect'; item: string }
  /** `next` is the puzzle the same object offers once the first is solved. */
  | { type: 'puzzle'; puzzle: string; next?: string }
  | { type: 'inspect' }
  /** `puzzle` is what opens the door; without one it opens when `to` unlocks. */
  | { type: 'door'; to: string; puzzle?: string }

export interface Hotspot {
  id: string
  /** Which 3D prop the scene builds for it. */
  prop: string
  /** Degrees clockwise from north, as seen from the middle of the room. */
  yaw: number
  /** Distance from the centre; props default to just inside the wall. */
  dist?: number
  y?: number
  scale?: number
  action: HotspotAction
  /** The hotspot only exists once this holds. */
  requires?: Req
}

export interface Painting {
  glyph: string
  yaw: number
  y: number
  size?: number
  color?: string
}

/** A chamber shown as one pre-rendered image. Positions are 0..1 of the image, from its top left. */
export interface BackdropDef {
  /** Path under /public without the extension; .webp, .jpg and .png are tried, and `-depth` for a depth map. */
  src: string
  /** Where each hotspot sits in the image; `r` is its tap radius as a share of the image height. */
  spots: Record<string, { x: number; y: number; r?: number }>
  /** The band where the chamber's clue paintings are laid out, left to right. */
  frieze?: { x0: number; x1: number; y: number; size: number; stagger?: number }
  /** Flames in the image: the picture around them flickers. */
  flames?: { x: number; y: number; r?: number }[]
}

export interface ChamberDef {
  id: string
  /** Wall / light palette. */
  theme: { wall: string; accent: string; light: string; ceiling: 'stone' | 'stars' }
  hotspots: Hotspot[]
  paintings: Painting[]
  /** Optional pre-rendered image; without the file the chamber is drawn live. */
  backdrop?: BackdropDef
}

export interface PuzzleDef {
  id: string
  chamber: string
  /** Which puzzle UI renders it. */
  ui: string
  requires?: Req
  /** Items removed from the shared inventory when solved. */
  consumes?: string[]
  rewards?: { items?: string[]; unlock?: string }
  /** Solving this one ends the game. */
  win?: boolean
  /** UI configuration, never the answer. */
  config?: Record<string, unknown>
}

export interface Adventure {
  id: string
  durationMs: number
  start: string
  chambers: ChamberDef[]
  puzzles: PuzzleDef[]
  items: Record<string, { glyph: string }>
  /** Clue texts shown inside each puzzle panel (i18n keys), so no puzzle needs the whole team's notebooks. */
  guide?: Record<string, string[]>
  /** Steps listed for each chamber in the HUD: a puzzle id, or `found:<id,id,...>` for things to collect. */
  goals?: Record<string, string[]>
}

/** Server half of an adventure. Never imported by client code. */
export interface AdventureServer {
  /** Answer checks for `attempt`. */
  check: Record<string, (answer: unknown, state: GameState) => boolean>
  /** Shared, incremental puzzle state (mirrors, statues). */
  progress: Record<
    string,
    {
      initial: unknown
      apply: (current: any, op: unknown, state: GameState) => unknown | null
      /** Solved as soon as this holds, without a separate attempt. */
      auto?: (current: any, state: GameState) => boolean
    }
  >
  /** Clue fragments dealt across the team; `key` is an i18n key. */
  clues: { puzzle: string; key: string }[]
  /** Content of an item, sent only once the team owns it. */
  itemData: Record<string, unknown>
}

export interface Player {
  id: string
  name: string
  joinedAt: number
}

export interface LogEntry {
  t: number
  kind: 'solved' | 'item' | 'hint' | 'joined'
  ref: string
  by: string
}

export interface GameState {
  code: string
  adventureId: string
  version: number
  createdAt: number
  status: 'lobby' | 'playing' | 'won' | 'lost'
  hostId: string
  players: Player[]
  startedAt?: number
  endsAt?: number
  finishedAt?: number
  found: string[]
  inventory: string[]
  solved: string[]
  unlocked: string[]
  progress: Record<string, unknown>
  hints: Record<string, number>
  lastHintAt: number
  /** playerId -> last time they reported pressing a hold plate. */
  holds: Record<string, number>
  /** playerId -> clue keys. */
  deal: Record<string, string[]>
  log: LogEntry[]
}

export type Action =
  | { type: 'start' }
  | { type: 'restart' }
  | { type: 'collect'; hotspot: string }
  | { type: 'attempt'; puzzle: string; answer: unknown }
  | { type: 'progress'; puzzle: string; op: unknown }
  | { type: 'hold'; puzzle: string; down: boolean }
  | { type: 'hint'; puzzle: string }

/** What one player is allowed to see. */
export interface PublicState extends Omit<GameState, 'deal'> {
  me: string
  myClues: string[]
  online: string[]
  itemData: Record<string, unknown>
  now: number
  realtime: boolean
}

export type EngineError =
  | 'not_found' | 'not_player' | 'not_host' | 'not_playing' | 'time_up' | 'locked'
  | 'already' | 'wrong' | 'cooldown' | 'full' | 'bad_request' | 'busy'

export const HINT_COOLDOWN_MS = 45_000
export const MAX_PLAYERS = 8
export const ONLINE_MS = 20_000
export const HOLD_MS = 3_000

export function meets(state: Pick<GameState, 'solved' | 'found' | 'inventory'>, req?: Req): boolean {
  if (!req) return true
  return (
    (req.solved ?? []).every((p) => state.solved.includes(p)) &&
    (req.found ?? []).every((h) => state.found.includes(h)) &&
    (req.items ?? []).every((i) => state.inventory.includes(i))
  )
}
