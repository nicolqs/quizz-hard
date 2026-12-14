import 'server-only'
import type { AdventureServer } from '../../engine/types'
import { INITIAL, MIRRORS, trace } from './mirrors'

// The answers. This module is only ever imported by route handlers.

const same = (a: unknown, b: unknown[]) => Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i])

const WEIGHTS = [2, 3, 5, 7, 11, 13]
const GOD_FACING = [1, 3, 0, 2] // ra, anubis, horus, thoth -> index into walls [star, sun, water, moon]
const JAR_FOR_NICHE: Record<string, string> = { star: 'falcon', sun: 'sun', water: 'ibis', moon: 'jackal' }

export const lostChamberServer: AdventureServer = {
  check: {
    // All four scarabs are in the shared inventory (the engine checks `requires`).
    scarabs: () => true,
    // cobras, ankhs, eyes, ibises painted in the entrance, in the order the notebooks give.
    sunlock: (a) => same(a, [4, 3, 5, 2]),
    // N-E-B-K-A in the legend the team holds between them.
    cartouche: (a) => same(a, ['water', 'reed', 'hand', 'jar', 'falcon']),
    // Any three different stones that weigh what the heart weighs.
    scales: (a) =>
      Array.isArray(a) && a.length === 3 && new Set(a).size === 3 &&
      a.every((w) => WEIGHTS.includes(w as number)) && (a as number[]).reduce((s, w) => s + w, 0) === 23,
    // The lever tests the statues as the team has left them.
    gods: (_a, state) => same(state.progress.gods, GOD_FACING),
    jars: (a) => {
      if (!a || typeof a !== 'object') return false
      return Object.entries(JAR_FOR_NICHE).every(([niche, jar]) => (a as Record<string, unknown>)[niche] === jar)
    },
    stars: (a) => same(a, ['k', 'p', 'm', 't', 'r', 'w', 'n']),
    seals: (a) => same(a, ['starseal', 'sunseal', 'jarseal']),
  },
  progress: {
    gods: {
      initial: [0, 0, 0, 0],
      apply: (cur: number[], op) => {
        const i = (op as { i?: unknown })?.i
        if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i > 3) return null
        return cur.map((v, k) => (k === i ? (v + 1) % 4 : v))
      },
    },
    mirrors: {
      initial: INITIAL,
      apply: (cur: boolean[], op, state) => {
        const i = (op as { i?: unknown })?.i
        if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= MIRRORS.length) return null
        if (i === 0 && !state.inventory.includes('mirror')) return null
        return cur.map((v, k) => (k === i ? !v : v))
      },
      auto: (cur: boolean[], state) => trace(cur, state.inventory.includes('mirror')).hit,
    },
  },
  // Grouped by puzzle on purpose: fragment i goes to player i mod n, so
  // neighbours in this list always land in different notebooks and no puzzle
  // can end up whole in one player's hands (interleaving them broke that for
  // teams of three).
  clues: [
    ...[1, 2, 3, 4].map((n) => ({ puzzle: 'sunlock', key: `clue.sun.${n}` })),
    ...[1, 2, 3, 4, 5].map((n) => ({ puzzle: 'cartouche', key: `clue.cart.${n}` })),
    ...[1, 2, 3, 4].map((n) => ({ puzzle: 'gods', key: `clue.gods.${n}` })),
    ...[1, 2].map((n) => ({ puzzle: 'stars', key: `clue.stars.${n}` })),
    ...[1, 2, 3].map((n) => ({ puzzle: 'seals', key: `clue.seals.${n}` })),
  ],
  itemData: {
    // The chart shows which stars are joined, not where to begin.
    starchart: { edges: [['m', 'p'], ['w', 'r'], ['k', 'p'], ['t', 'r'], ['n', 'w'], ['t', 'm']] },
    rubbing: { name: 'NEBKA' },
  },
}
