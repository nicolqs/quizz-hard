/* eslint-disable no-console */
// Engine tests for the escape room: rules, answers, clue dealing, concurrency.
// Run: pnpm tsx --conditions=react-server scripts/escape-logic.mts
import { adventures } from '../lib/escape/adventures'
import { adventureServers } from '../lib/escape/adventures/server'
import { dealClues, join, newGame, reduce } from '../lib/escape/engine/reducer'
import { getStore, mutate } from '../lib/escape/engine/store'
import { toPublic } from '../lib/escape/engine/view'
import type { Action, GameState, Player } from '../lib/escape/engine/types'

const adv = adventures['lost-chamber']
const server = adventureServers['lost-chamber']
let passed = 0
const ok = (cond: unknown, msg: string) => {
  if (!cond) throw new Error(`FAIL: ${msg}`)
  passed++
}
const P = (n: number): Player => ({ id: `player-${n}-abcdef`, name: `P${n}`, joinedAt: 1 })

let now = 1_000_000
let s: GameState = newGame('TEST1', adv, P(0), now)
const j = join(s, server, P(1))
ok('state' in j, 'second player joins')
s = (j as { state: GameState }).state
const seen = () => ({ [P(0).id]: now, [P(1).id]: now })
const act = (a: Action, who = 0) => reduce(s, a, P(who).id, adv, server, now, seen())
const must = (a: Action, who = 0) => {
  const r = act(a, who)
  if ('error' in r) throw new Error(`FAIL: ${JSON.stringify(a)} -> ${r.error}`)
  s = r.state
  passed++
}
const err = (a: Action, e: string, who = 0) => {
  const r = act(a, who)
  ok('error' in r && r.error === e, `${JSON.stringify(a)} should be ${e}, got ${'error' in r ? r.error : 'ok'}`)
}

err({ type: 'collect', hotspot: 'urn' }, 'not_playing')
err({ type: 'start' }, 'not_host', 1)
must({ type: 'start' })
ok(s.endsAt === now + 3600_000, '60 minute clock')
ok(Object.values(s.deal).flat().length === server.clues.length, 'every clue dealt')
ok(s.deal[P(0).id].length > 0 && s.deal[P(1).id].length > 0, 'both players hold clues')

// Chamber 1
err({ type: 'attempt', puzzle: 'scarabs', answer: null }, 'locked')
err({ type: 'attempt', puzzle: 'scales', answer: [5, 7, 11] }, 'locked')
for (const h of ['urn', 'basket', 'flagstone', 'niche']) must({ type: 'collect', hotspot: h }, 1)
err({ type: 'collect', hotspot: 'urn' }, 'already')
err({ type: 'collect', hotspot: 'altar' }, 'bad_request')
must({ type: 'attempt', puzzle: 'scarabs', answer: null })
ok(s.inventory.includes('starchart') && s.inventory.includes('rubbing') && !s.inventory.includes('scarab1'), 'scarabs swapped for chart and rubbing')
err({ type: 'attempt', puzzle: 'cartouche', answer: ['water', 'reed', 'hand', 'jar', 'falcon'] }, 'locked')
err({ type: 'attempt', puzzle: 'sunlock', answer: [3, 5, 2, 4] }, 'wrong')
err({ type: 'attempt', puzzle: 'sunlock', answer: 'x' }, 'wrong')
must({ type: 'attempt', puzzle: 'sunlock', answer: [4, 3, 5, 2] })
err({ type: 'attempt', puzzle: 'sunlock', answer: [4, 3, 5, 2] }, 'already')
err({ type: 'attempt', puzzle: 'cartouche', answer: ['water', 'reed', 'hand', 'jar', 'moon'] }, 'wrong')
must({ type: 'attempt', puzzle: 'cartouche', answer: ['water', 'reed', 'hand', 'jar', 'falcon'] }, 1)
ok(s.unlocked.includes('gods'), 'chamber of gods unlocked')

// Hints
must({ type: 'hint', puzzle: 'scales' })
err({ type: 'hint', puzzle: 'scales' }, 'cooldown')
now += 46_000
must({ type: 'hint', puzzle: 'scales' })
now += 46_000
must({ type: 'hint', puzzle: 'scales' })
now += 46_000
err({ type: 'hint', puzzle: 'scales' }, 'already')

// Chamber 2
err({ type: 'attempt', puzzle: 'scales', answer: [2, 3, 5, 13] }, 'wrong')
err({ type: 'attempt', puzzle: 'scales', answer: [11, 11, 1] }, 'wrong')
must({ type: 'attempt', puzzle: 'scales', answer: [3, 7, 13] })
err({ type: 'attempt', puzzle: 'gods', answer: null }, 'wrong')
err({ type: 'progress', puzzle: 'gods', op: { i: 9 } }, 'bad_request')
for (const [i, n] of [[0, 1], [1, 3], [3, 2]] as const) for (let k = 0; k < n; k++) must({ type: 'progress', puzzle: 'gods', op: { i } }, k % 2)
must({ type: 'attempt', puzzle: 'gods', answer: null })
ok(s.inventory.includes('tablet'), 'tablet gained')
for (const i of [0, 1, 2, 3]) must({ type: 'progress', puzzle: 'mirrors', op: { i } })
ok(!s.solved.includes('mirrors'), 'mirrors not solved until the last one turns')
must({ type: 'progress', puzzle: 'mirrors', op: { i: 4 } })
ok(s.solved.includes('mirrors') && s.unlocked.includes('tomb') && s.inventory.includes('sunseal') && !s.inventory.includes('mirror'), 'path of Ra opens the tomb')

// Chamber 3
err({ type: 'attempt', puzzle: 'seals', answer: ['starseal', 'sunseal', 'jarseal'] }, 'locked')
err({ type: 'attempt', puzzle: 'jars', answer: { star: 'falcon', sun: 'sun', water: 'jackal', moon: 'ibis' } }, 'wrong')
must({ type: 'attempt', puzzle: 'jars', answer: { star: 'falcon', sun: 'sun', water: 'ibis', moon: 'jackal' } })
err({ type: 'attempt', puzzle: 'stars', answer: ['n', 'w', 'r', 't', 'm', 'p', 'k'] }, 'wrong')
must({ type: 'attempt', puzzle: 'stars', answer: ['k', 'p', 'm', 't', 'r', 'w', 'n'] })
err({ type: 'hold', puzzle: 'final', down: true }, 'locked')
err({ type: 'attempt', puzzle: 'seals', answer: ['sunseal', 'starseal', 'jarseal'] }, 'wrong')
must({ type: 'attempt', puzzle: 'seals', answer: ['starseal', 'sunseal', 'jarseal'] })
must({ type: 'hold', puzzle: 'final', down: true }, 0)
ok(s.status === 'playing', 'one hand is not enough while two are online')
now += 5000
must({ type: 'hold', puzzle: 'final', down: true }, 1)
ok(s.status === 'playing', 'a stale press does not count')
must({ type: 'hold', puzzle: 'final', down: true }, 0)
ok(s.status === 'won' && s.finishedAt === now, 'both hands together open the tomb')
ok(s.solved.length === adv.puzzles.length, 'all ten puzzles solved')

// Views leak nothing
const pub = toPublic(s, server, P(0).id, seen(), now, false)
ok(!('deal' in pub), 'public view has no deal')
const fresh = toPublic({ ...newGame('X', adv, P(0), 1), status: 'playing', endsAt: 10, deal: dealClues(server, [P(0), P(1)]) }, server, P(0).id, {}, 20, false)
ok(fresh.status === 'lost', 'view reports time up')
ok(Object.keys(fresh.itemData).length === 0, 'no item content before the item is owned')
ok(fresh.myClues.length === 9, 'half the clues for one of two players')

// Dealing covers everything for every team size
for (let n = 1; n <= 8; n++) {
  const players = Array.from({ length: n }, (_, i) => P(i))
  const deal = dealClues(server, players)
  ok(new Set(Object.values(deal).flat()).size === server.clues.length, `all clues held with ${n} players`)
  ok(players.every((p) => deal[p.id].length > 0), `nobody empty-handed with ${n} players`)
  if (n > 1) for (const pz of ['sunlock', 'cartouche', 'gods', 'stars', 'seals']) {
    const keys = server.clues.filter((c) => c.puzzle === pz).map((c) => c.key)
    ok(!players.some((p) => keys.every((k) => deal[p.id].includes(k))), `${pz} is split with ${n} players`)
  }
}

// Late joiner and full room
let room = newGame('FULL', adv, P(0), 1)
for (let i = 1; i < 8; i++) room = (join(room, server, P(i)) as { state: GameState }).state
ok('error' in join(room, server, P(9)), 'ninth player refused')
ok(join(room, server, P(3)), 'rejoin is fine')

// Time up
const late = reduce({ ...s, status: 'playing', solved: [] }, { type: 'collect', hotspot: 'urn' }, P(0).id, adv, server, s.endsAt! + 1, {})
ok('state' in late && late.state.status === 'lost', 'acting after the clock ends the game')

// Concurrency: 60 simultaneous writers, nothing lost
const store = getStore()
ok(store.kind === 'memory', 'tests use the memory store')
const base = newGame('RACE1', adv, P(0), 1)
await store.create({ ...base, status: 'playing', endsAt: Date.now() + 1e6, progress: { gods: [0, 0, 0, 0] }, unlocked: ['entrance', 'gods'] })
const results = await Promise.all(
  Array.from({ length: 60 }, (_, i) =>
    mutate(store, 'RACE1', (st) => reduce(st, { type: 'progress', puzzle: 'gods', op: { i: i % 4 } }, P(0).id, adv, server, Date.now(), {})),
  ),
)
ok(results.every((r) => 'state' in r), 'every concurrent write landed')
const final = await store.get('RACE1')
ok(final!.version === 61, `version counted every write (${final!.version})`)
ok(JSON.stringify(final!.progress.gods) === '[3,3,3,3]', `no turn lost (${JSON.stringify(final!.progress.gods)})`)

console.log(`escape-logic: ${passed} checks passed`)
