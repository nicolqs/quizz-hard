'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ActResult } from '@/hooks/useEscapeRoom'
import { GRID, MIRRORS, SOURCE, TARGET, trace } from '@/lib/escape/adventures/lost-chamber/mirrors'
import { sfx } from '@/lib/escape/audio'
import { HOLD_MS, type Action, type PublicState, type PuzzleDef } from '@/lib/escape/engine/types'
import { Glyph, useLang } from '@/lib/escape/i18n'

// One small component per kind of puzzle. They hold only what the player is
// fiddling with; every answer goes to the server, which is the only place
// that knows whether it is right.

export interface PuzzleProps {
  def: PuzzleDef
  state: PublicState
  skew: number
  act: (a: Action) => Promise<ActResult>
  /** Sends an answer; resolves true when the puzzle is solved. */
  submit: (answer: unknown) => Promise<boolean>
  busy: boolean
}

export const btn = 'rounded-md border border-amber-500/60 bg-gradient-to-b from-amber-500 to-amber-700 px-5 py-2.5 font-serif text-base font-bold tracking-wide text-black shadow-lg shadow-black/50 transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 disabled:grayscale'
export const btnGhost = 'rounded-md border border-amber-500/40 bg-black/40 px-4 py-2 font-serif text-sm text-amber-100 transition hover:border-amber-400 active:translate-y-px disabled:opacity-40'
const tile = 'grid place-items-center rounded-md border-2 transition active:scale-95'
const stoneTile = `${tile} border-amber-900/70 bg-gradient-to-b from-[#cdb07a] to-[#a5865a] text-[#3a2410] shadow-md shadow-black/50`
const slot = `${tile} border-dashed border-amber-500/40 bg-black/50 text-amber-200`

/** Egyptian numerals: an arch for ten, a stroke for one. */
const numeral = (n: number) => '∩'.repeat(Math.floor(n / 10)) + '|'.repeat(n % 10)

function Actions({ children }: { children: ReactNode }) {
  return <div className="mt-5 flex flex-wrap items-center justify-center gap-3">{children}</div>
}

function Sockets({ state, submit, busy }: PuzzleProps) {
  const { t } = useLang()
  const have = ['scarab1', 'scarab2', 'scarab3', 'scarab4'].filter((s) => state.inventory.includes(s)).length
  return (
    <div>
      <p className="mb-4 text-center text-amber-100/80">{t(have === 4 ? 'pzdesc.scarabs.ready' : 'pzdesc.scarabs')}</p>
      <div className="flex justify-center gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} data-filled={i < have} className={`${i < have ? `${tile} border-teal-300/70 bg-teal-900/50 text-teal-200` : slot} h-16 w-16`}>
            <Glyph name="scarab" size={40} className={i < have ? '' : 'opacity-25'} filled={i < have} />
          </div>
        ))}
      </div>
      <Actions>
        <button type="button" className={btn} disabled={have < 4 || busy} onClick={() => submit(null)} data-testid="pz-submit">{t('ui.place')}</button>
      </Actions>
    </div>
  )
}

function Dial({ def, submit, busy }: PuzzleProps) {
  const { t } = useLang()
  const [digits, setDigits] = useState([0, 0, 0, 0])
  const turn = (i: number, d: number) => {
    sfx.click()
    setDigits((cur) => cur.map((v, k) => (k === i ? (v + d + 10) % 10 : v)))
  }
  return (
    <div>
      <div className="flex justify-center gap-2 sm:gap-3">
        {digits.map((d, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            {/* Each ring is the count of this sign on the walls. */}
            <div className="grid h-9 place-items-center text-amber-300" data-ring-sign={(def.config!.symbols as string[])[i]}><Glyph name={(def.config!.symbols as string[])[i]} size={30} /></div>
            <button type="button" aria-label="+" className={`${btnGhost} h-10 w-14 !p-0 text-lg`} onClick={() => turn(i, 1)} data-testid={`dial-up-${i}`}>▲</button>
            <div className={`${stoneTile} h-16 w-14 font-serif text-4xl font-bold`} data-testid={`dial-${i}`}>{d}</div>
            <button type="button" aria-label="-" className={`${btnGhost} h-10 w-14 !p-0 text-lg`} onClick={() => turn(i, -1)}>▼</button>
          </div>
        ))}
      </div>
      <Actions><button type="button" className={btn} disabled={busy} onClick={() => submit(digits)} data-testid="pz-submit">{t('ui.try')}</button></Actions>
    </div>
  )
}

function Order({ def, state, submit, busy }: PuzzleProps) {
  const { t } = useLang()
  const tiles = def.config!.tiles as string[]
  const slots = def.config!.slots as number
  const sounds = (def.config!.sounds ?? {}) as Record<string, string>
  const name = (state.itemData.rubbing as { name: string } | undefined)?.name
  const [picked, setPicked] = useState<string[]>([])
  return (
    <div>
      {name && <p className="mb-3 text-center text-sm text-amber-200/80">{t('ui.spell')} <span className="ml-1 font-serif text-2xl tracking-[0.35em] text-amber-300">{name}</span></p>}
      <div className="mx-auto flex w-fit gap-1.5 rounded-[2rem] border-2 border-amber-500/60 bg-black/40 px-4 py-3 sm:gap-2">
        {Array.from({ length: slots }, (_, i) => (
          <button key={i} type="button" className={`${picked[i] ? stoneTile : slot} h-12 w-12 sm:h-14 sm:w-14`} onClick={() => { sfx.click(); setPicked((p) => p.filter((_, k) => k !== i)) }}>
            {picked[i] && <Glyph name={picked[i]} size={34} />}
          </button>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-4 justify-center gap-2 sm:flex">
        {tiles.map((g) => (
          <button key={g} type="button" data-tile={g} disabled={picked.includes(g) || picked.length >= slots} className={`${stoneTile} mx-auto h-14 w-14 disabled:opacity-25`} onClick={() => { sfx.click(); setPicked((p) => [...p, g]) }}>
            <span className="flex flex-col items-center leading-none"><Glyph name={g} size={30} /><span className="mt-0.5 font-serif text-xs font-bold">{sounds[g] ?? '·'}</span></span>
          </button>
        ))}
      </div>
      <Actions>
        <button type="button" className={btnGhost} onClick={() => setPicked([])}>{t('ui.reset')}</button>
        <button type="button" className={btn} disabled={picked.length < slots || busy} onClick={() => submit(picked)} data-testid="pz-submit">{t('ui.try')}</button>
      </Actions>
    </div>
  )
}

function Scales({ def, submit, busy }: PuzzleProps) {
  const { t } = useLang()
  const weights = def.config!.weights as number[]
  const count = def.config!.count as number
  const target = def.config!.target as number
  const [picked, setPicked] = useState<number[]>([])
  const sum = picked.reduce((a, b) => a + b, 0)
  // The beam leans the way a real one would, so wrong sums teach something.
  const tilt = Math.max(-14, Math.min(14, (sum - target) * 1.4))
  return (
    <div>
      <div className="relative mx-auto h-36 w-72">
        <div className="absolute left-1/2 top-3 h-32 w-1.5 -translate-x-1/2 rounded bg-amber-600" />
        <div className="absolute left-1/2 top-4 h-1.5 w-64 origin-center -translate-x-1/2 rounded bg-amber-500 transition-transform duration-700" style={{ transform: `translateX(-50%) rotate(${tilt}deg)` }}>
          <div className="absolute -left-2 top-1 flex w-16 -translate-x-1/3 flex-col items-center">
            <div className="h-10 w-px bg-amber-500" />
            <div className="grid h-12 w-16 place-items-center rounded-b-full border-2 border-amber-500 bg-black/50 font-serif text-lg text-red-300">♥ {numeral(target)}</div>
          </div>
          <div className="absolute -right-2 top-1 flex w-20 translate-x-1/3 flex-col items-center">
            <div className="h-10 w-px bg-amber-500" />
            <div className="grid h-12 w-20 place-items-center rounded-b-full border-2 border-amber-500 bg-black/50 text-xs text-amber-100">{picked.map(numeral).join(' + ') || <Glyph name="feather" size={22} />}</div>
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {weights.map((w) => {
          const on = picked.includes(w)
          return (
            <button key={w} type="button" data-weight={w} disabled={!on && picked.length >= count} className={`${on ? `${tile} border-amber-300 bg-amber-500 text-black` : stoneTile} h-14 min-w-[3.5rem] px-2 font-serif text-xl font-bold tracking-tighter disabled:opacity-30`} onClick={() => { sfx.click(); setPicked((p) => (on ? p.filter((x) => x !== w) : [...p, w])) }}>
              <span className="flex flex-col items-center leading-none">{numeral(w)}<span className="mt-0.5 text-xs">{w}</span></span>
            </button>
          )
        })}
      </div>
      <Actions><button type="button" className={btn} disabled={picked.length !== count || busy} onClick={() => submit(picked)} data-testid="pz-submit">{t('ui.try')}</button></Actions>
    </div>
  )
}

function Statues({ def, state, act, submit, busy }: PuzzleProps) {
  const { t } = useLang()
  const gods = def.config!.gods as string[]
  const walls = def.config!.walls as string[]
  const facing = (state.progress.gods as number[] | undefined) ?? [0, 0, 0, 0]
  const glyph: Record<string, string> = { ra: 'sun', anubis: 'jackal', horus: 'falcon', thoth: 'ibis' }
  // Statues stand where they stand in the chamber: NE, SE, SW, NW.
  const spots = ['right-[14%] top-[14%]', 'right-[14%] bottom-[14%]', 'left-[14%] bottom-[14%]', 'left-[14%] top-[14%]']
  const edge = ['left-1/2 top-1 -translate-x-1/2', 'right-1 top-1/2 -translate-y-1/2', 'left-1/2 bottom-1 -translate-x-1/2', 'left-1 top-1/2 -translate-y-1/2']
  return (
    <div>
      <div className="relative mx-auto aspect-square w-full max-w-[19rem] rounded-full border-2 border-amber-700/60 bg-[radial-gradient(circle,#4a3620,#1c1208)]">
        {walls.map((w, i) => <div key={w} className={`absolute ${edge[i]} text-amber-300`}><Glyph name={w} size={30} filled /></div>)}
        {gods.map((g, i) => (
          <button key={g} type="button" data-god={g} data-facing={walls[facing[i]]} className={`absolute ${spots[i]} flex h-[4.5rem] w-[4.5rem] flex-col items-center justify-center rounded-full border-2 border-amber-500/70 bg-black/60 text-amber-100 active:scale-95`}
            onClick={() => { sfx.stone(); act({ type: 'progress', puzzle: def.id, op: { i } }) }}>
            <Glyph name={glyph[g]} size={26} />
            <span className="text-[0.65rem] leading-none">{t(`god.${g}`)}</span>
            <span className="absolute inset-0 transition-transform duration-500" style={{ transform: `rotate(${facing[i] * 90}deg)` }}>
              <span className="absolute left-1/2 top-[-0.9rem] -translate-x-1/2 text-lg leading-none text-amber-400">▲</span>
            </span>
          </button>
        ))}
      </div>
      <Actions><button type="button" className={btn} disabled={busy} onClick={() => submit(null)} data-testid="pz-submit">{t('ui.lever')}</button></Actions>
    </div>
  )
}

function Mirrors({ def, state, act }: PuzzleProps) {
  const { t } = useLang()
  const orient = (state.progress.mirrors as boolean[] | undefined) ?? []
  const solved = state.solved.includes(def.id)
  const hasFirst = solved || state.inventory.includes('mirror')
  const { path, hit } = trace(orient, hasFirst)
  const C = 56
  const px = (v: number) => (v + 1.5) * C
  return (
    <div>
      {!hasFirst && <p className="mb-2 text-center text-sm text-amber-300/80">{t('pzdesc.mirrors.missing')}</p>}
      <svg viewBox={`0 0 ${C * 7} ${C * 7}`} className="mx-auto w-full max-w-[21rem] touch-manipulation">
        <rect x={C} y={C} width={C * GRID} height={C * GRID} fill="#1c1208" stroke="#8a6a2a" strokeWidth={3} rx={6} />
        {Array.from({ length: GRID - 1 }, (_, i) => (
          <g key={i} stroke="#3a2a14" strokeWidth={1}>
            <line x1={C * (i + 2)} y1={C} x2={C * (i + 2)} y2={C * 6} />
            <line x1={C} y1={C * (i + 2)} x2={C * 6} y2={C * (i + 2)} />
          </g>
        ))}
        <circle cx={px(SOURCE.x)} cy={px(SOURCE.y)} r={13} fill="#ffe9a8" />
        <g transform={`translate(${px(TARGET.x) - 17} ${px(TARGET.y) - 17})`} className={hit || solved ? 'text-amber-300' : 'text-amber-800'}>
          <circle cx={17} cy={17} r={17} fill={hit || solved ? '#ffb030' : '#2a1c0a'} stroke="currentColor" strokeWidth={2.5} />
        </g>
        <polyline points={path.map((p) => `${px(p.x)},${px(p.y)}`).join(' ')} fill="none" stroke="#fff3c4" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} style={{ filter: 'drop-shadow(0 0 6px #ffc860)' }} />
        {MIRRORS.map((m, i) => {
          const missing = i === 0 && !hasFirst
          const s = C * 0.34
          const cx = px(m.x), cy = px(m.y)
          return (
            <g key={i} data-mirror={i} data-orient={missing ? 'none' : orient[i] ? '/' : '\\'} className="cursor-pointer" onClick={() => { if (missing || solved) return sfx.wrong(); sfx.click(); act({ type: 'progress', puzzle: def.id, op: { i } }) }}>
              <rect x={cx - C / 2} y={cy - C / 2} width={C} height={C} fill="transparent" />
              {missing ? (
                <circle cx={cx} cy={cy} r={8} fill="none" stroke="#8a6a2a" strokeWidth={2} strokeDasharray="3 3" />
              ) : (
                <line x1={cx - s} y1={orient[i] ? cy + s : cy - s} x2={cx + s} y2={orient[i] ? cy - s : cy + s} stroke="#e8a84a" strokeWidth={7} strokeLinecap="round" />
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** Tap a piece, then a place. Shared by the jars and the seals. */
function Assign({ pieces, places, placeLabel, onSubmit, busy, pieceGlyph }: {
  pieces: string[]; places: string[]; placeLabel: (p: string) => ReactNode; onSubmit: (m: Record<string, string>) => void; busy: boolean; pieceGlyph: (p: string) => string
}) {
  const { t } = useLang()
  const [held, setHeld] = useState<string | null>(null)
  const [map, setMap] = useState<Record<string, string>>({})
  const placed = Object.values(map)
  return (
    <div>
      <div className="flex justify-center gap-2 sm:gap-3">
        {places.map((p) => (
          <button key={p} type="button" data-place={p} className="flex flex-col items-center gap-1.5" onClick={() => {
            sfx.click()
            setMap((m) => {
              const next = { ...m }
              if (held) { next[p] = held; setHeld(null) } else delete next[p]
              return next
            })
          }}>
            <span className="text-sm text-amber-300">{placeLabel(p)}</span>
            <span className={`${map[p] ? stoneTile : slot} h-16 w-16 ${held ? 'border-amber-300' : ''}`}>{map[p] && <Glyph name={pieceGlyph(map[p])} size={38} />}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 flex min-h-[4rem] justify-center gap-2 sm:gap-3">
        {pieces.filter((p) => !placed.includes(p)).map((p) => (
          <button key={p} type="button" data-piece={p} className={`${stoneTile} h-14 w-14 ${held === p ? '!border-amber-300 ring-2 ring-amber-300' : ''}`} onClick={() => { sfx.click(); setHeld(held === p ? null : p) }}>
            <Glyph name={pieceGlyph(p)} size={34} />
          </button>
        ))}
      </div>
      <Actions>
        <button type="button" className={btnGhost} onClick={() => { setMap({}); setHeld(null) }}>{t('ui.reset')}</button>
        <button type="button" className={btn} disabled={placed.length < places.length || busy} onClick={() => onSubmit(map)} data-testid="pz-submit">{t('ui.try')}</button>
      </Actions>
    </div>
  )
}

function Jars({ def, state, submit, busy }: PuzzleProps) {
  const { t } = useLang()
  const lid: Record<string, string> = { falcon: 'falcon', jackal: 'jackal', ibis: 'ibis', sun: 'sun' }
  // The statues' final directions, as the team left them in the Chamber of Gods.
  const facing = state.progress.gods as number[] | undefined
  const walls = ['star', 'sun', 'water', 'moon']
  const godGlyph = ['sun', 'jackal', 'falcon', 'ibis']
  return (
    <>
    {facing && state.solved.includes('gods') && (
      <div className="mb-4 flex flex-wrap justify-center gap-3 text-sm text-amber-100/90" data-testid="jars-guide">
        <span className="w-full text-center text-amber-200/70">{t('ui.godsFaced')}</span>
        {godGlyph.map((g, i) => <span key={g} className="flex items-center gap-1 rounded border border-amber-700/50 bg-black/40 px-2 py-1 text-amber-300"><Glyph name={g} size={22} /> → <Glyph name={walls[facing[i]]} size={22} filled /></span>)}
      </div>
    )}
    <Assign pieces={def.config!.jars as string[]} places={def.config!.niches as string[]} busy={busy} pieceGlyph={(p) => lid[p]}
      placeLabel={(p) => <Glyph name={p} size={28} filled />} onSubmit={(m) => submit(m)} />
    </>
  )
}

function Seals({ def, submit, busy }: PuzzleProps) {
  const { t } = useLang()
  const sockets = def.config!.sockets as string[]
  const glyph: Record<string, string> = { sunseal: 'sun', starseal: 'star', jarseal: 'jar' }
  return (
    <Assign pieces={def.config!.seals as string[]} places={sockets} busy={busy} pieceGlyph={(p) => glyph[p]}
      placeLabel={(p) => t(`socket.${p}`)} onSubmit={(m) => submit(sockets.map((s) => m[s]))} />
  )
}

type Star = { id: string; x: number; y: number; bright?: boolean }

export function StarChart({ stars, edges }: { stars: Star[]; edges: [string, string][] }) {
  const pos = Object.fromEntries(stars.map((s) => [s.id, s]))
  return (
    <svg viewBox="0 0 100 100" className="mx-auto w-full max-w-[13rem] rounded border border-amber-900/60 bg-[#d9c79a]">
      {edges.map(([a, b], i) => <line key={i} x1={pos[a].x} y1={pos[a].y} x2={pos[b].x} y2={pos[b].y} stroke="#5a3a1a" strokeWidth={1.2} strokeDasharray="2.5 1.5" />)}
      {stars.map((s) => <circle key={s.id} cx={s.x} cy={s.y} r={2.4} fill="#3a2410" />)}
    </svg>
  )
}

function Stars({ def, state, submit, busy }: PuzzleProps) {
  const { t } = useLang()
  const stars = def.config!.stars as Star[]
  const [seq, setSeq] = useState<string[]>([])
  const pos = Object.fromEntries(stars.map((s) => [s.id, s]))
  const chart = state.itemData.starchart as { edges: [string, string][] } | undefined
  return (
    <div>
      <svg viewBox="0 0 100 100" className="mx-auto w-full max-w-[20rem] rounded-lg border-2 border-amber-600/60 bg-[radial-gradient(circle,#16264f,#070d22)]">
        {chart?.edges.map(([a, b], i) => <line key={i} x1={pos[a].x} y1={pos[a].y} x2={pos[b].x} y2={pos[b].y} stroke="#8fa6d8" strokeWidth={0.6} strokeDasharray="1.5 1.5" opacity={0.7} />)}
        <polyline points={seq.map((id) => `${pos[id].x},${pos[id].y}`).join(' ')} fill="none" stroke="#ffe08a" strokeWidth={1.2} strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 2px #ffd060)' }} />
        {stars.map((s) => {
          const n = seq.indexOf(s.id)
          return (
            <g key={s.id} data-star={s.id} className="cursor-pointer" onClick={() => { if (n >= 0) return; sfx.tap(); setSeq((q) => [...q, s.id]) }}>
              <circle cx={s.x} cy={s.y} r={8} fill="transparent" />
              <path d="M0 -5 L1.3 -1.6 L5 -1.5 L2 0.8 L3 4.4 L0 2.3 L-3 4.4 L-2 0.8 L-5 -1.5 L-1.3 -1.6 Z" transform={`translate(${s.x} ${s.y}) scale(${s.bright ? 1.55 : 0.9})`} fill={n >= 0 ? '#ffe08a' : '#cfd8f0'} style={s.bright || n >= 0 ? { filter: 'drop-shadow(0 0 2px #fff)' } : undefined} />
            </g>
          )
        })}
      </svg>
      {chart && <div className="mt-3"><StarChart stars={stars} edges={chart.edges} /></div>}
      <Actions>
        <button type="button" className={btnGhost} onClick={() => setSeq([])}>{t('ui.reset')}</button>
        <button type="button" className={btn} disabled={seq.length < 2 || busy} onClick={async () => { if (!(await submit(seq))) setSeq([]) }} data-testid="pz-submit">{t('ui.try')}</button>
      </Actions>
    </div>
  )
}

function Hold({ def, state, skew, act }: PuzzleProps) {
  const { t } = useLang()
  const [down, setDown] = useState(false)
  const [, setTick] = useState(0)
  const timer = useRef<number | null>(null)
  const actRef = useRef(act)
  actRef.current = act

  const release = () => {
    if (timer.current === null) return
    window.clearInterval(timer.current)
    timer.current = null
    setDown(false)
    actRef.current({ type: 'hold', puzzle: def.id, down: false })
  }
  const press = () => {
    if (timer.current !== null) return
    sfx.stone()
    setDown(true)
    const send = () => actRef.current({ type: 'hold', puzzle: def.id, down: true })
    send()
    // Re-sent while held: the server only counts presses from the last few seconds.
    timer.current = window.setInterval(send, 900)
  }
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 400)
    return () => {
      window.clearInterval(id)
      if (timer.current !== null) {
        window.clearInterval(timer.current)
        actRef.current({ type: 'hold', puzzle: def.id, down: false })
      }
    }
  }, [def.id])

  const now = Date.now() + skew
  const online = state.players.filter((p) => state.online.includes(p.id) || p.id === state.me)
  const pressing = (id: string) => now - (state.holds[id] ?? 0) < HOLD_MS
  return (
    <div className="text-center">
      <div className="mb-4 flex flex-wrap justify-center gap-2">
        {online.map((p) => (
          <span key={p.id} data-pressing={pressing(p.id)} className={`rounded-full border px-3 py-1 text-sm transition ${pressing(p.id) ? 'border-amber-300 bg-amber-500 text-black' : 'border-amber-800 bg-black/50 text-amber-200/70'}`}>✋ {p.name}</span>
        ))}
      </div>
      <button
        type="button" data-testid="pz-hold"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); press() }}
        onPointerUp={release} onPointerCancel={release} onContextMenu={(e) => e.preventDefault()}
        className={`mx-auto grid h-40 w-40 select-none place-items-center rounded-full border-4 font-serif text-lg font-bold transition-all duration-200 ${down ? 'scale-95 border-amber-200 bg-amber-400 text-black shadow-[0_0_60px_#ffb030]' : 'border-amber-600 bg-gradient-to-b from-[#5a3f1c] to-[#2a1c0a] text-amber-100 shadow-xl shadow-black'}`}
        style={{ touchAction: 'none' }}
      >
        <span><span className="block text-5xl">✋</span>{t(down ? 'ui.holding' : 'ui.hold')}</span>
      </button>
      <p className="mt-4 text-sm text-amber-200/80">{t('ui.pressing', { n: online.filter((p) => pressing(p.id)).length, m: online.length })}</p>
    </div>
  )
}

export const PUZZLE_UI: Record<string, (p: PuzzleProps) => ReactNode> = {
  sockets: Sockets, dial: Dial, order: Order, scales: Scales, statues: Statues, mirrors: Mirrors, jars: Jars, stars: Stars, seals: Seals, hold: Hold,
}
