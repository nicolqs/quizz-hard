'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ActResult } from '@/hooks/useEscapeRoom'
import { useWakeLock } from '@/hooks/useWakeLock'
import { adventures } from '@/lib/escape/adventures'
import { isMuted, loadMuted, setMuted, sfx, startAmbient, stopAmbient } from '@/lib/escape/audio'
import { HINT_COOLDOWN_MS, meets, type Action, type PublicState, type PuzzleDef } from '@/lib/escape/engine/types'
import { Glyph, LangToggle, Rich, useLang } from '@/lib/escape/i18n'
import { btn, btnGhost, PUZZLE_UI, StarChart } from './Puzzles'
import { Caption, ChapterCard, journalPages, roleOf, Tension } from './Story'

const Scene = dynamic(() => import('./Chamber'), { ssr: false })

type Modal =
  | { kind: 'puzzle'; id: string }
  | { kind: 'text'; title: string; text: string; glyph?: string }
  | { kind: 'item'; id: string }
  | { kind: 'notebook' }
  | null

export function Panel({ title, onClose, children, wide = false }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  const { t } = useLang()
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose} data-testid="panel">
      <div className={`escape-panel max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-2xl ${wide ? 'sm:max-w-xl' : 'sm:max-w-lg'}`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="escape-title text-xl sm:text-2xl" data-testid="panel-title">{title}</h2>
          {onClose && <button type="button" onClick={onClose} aria-label={t('ui.close')} className="-mr-1 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-2xl text-amber-200/80 hover:bg-white/10" data-testid="panel-close">×</button>}
        </div>
        {children}
      </div>
    </div>
  )
}

function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function Hints({ puzzle, state, skew, act }: { puzzle: string; state: PublicState; skew: number; act: (a: Action) => Promise<ActResult> }) {
  const { t } = useLang()
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [])
  const level = state.hints[puzzle] ?? 0
  const wait = Math.ceil((state.lastHintAt + HINT_COOLDOWN_MS - (Date.now() + skew)) / 1000)
  return (
    <div className="mt-5 border-t border-amber-800/50 pt-3">
      {Array.from({ length: level }, (_, i) => (
        <p key={i} className="mb-2 rounded bg-amber-950/60 px-3 py-2 text-sm text-amber-100" data-testid="hint-text">
          <span className="mr-1.5 font-bold text-amber-400">{t('ui.hint')} {i + 1}.</span><Rich text={t(`hint.${puzzle}.${i + 1}`)} glyphSize={20} />
        </p>
      ))}
      {level < 3 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" className={btnGhost} disabled={wait > 0} data-testid="hint-btn" onClick={async () => { const r = await act({ type: 'hint', puzzle }); if (r.ok) sfx.hint() }}>
            {wait > 0 ? t('ui.hintWait', { s: wait }) : t(level ? 'ui.hintNext' : 'ui.hintAsk')}
          </button>
          <span className="text-xs text-amber-200/50">{t('ui.hintShared')}</span>
        </div>
      )}
    </div>
  )
}

function PuzzleModal({ def, state, skew, act, onClose }: { def: PuzzleDef; state: PublicState; skew: number; act: (a: Action) => Promise<ActResult>; onClose: () => void }) {
  const { t } = useLang()
  const [busy, setBusy] = useState(false)
  const boardRef = useRef<HTMLDivElement>(null)
  const [msg, setMsg] = useState('')
  const solved = state.solved.includes(def.id)
  const ready = meets(state, def.requires)
  const UI = PUZZLE_UI[def.ui]

  const submit = useCallback(async (answer: unknown) => {
    setBusy(true)
    setMsg('')
    const r = await act({ type: 'attempt', puzzle: def.id, answer })
    setBusy(false)
    if (r.ok) return true
    sfx.wrong()
    // Shaken in place: remounting the board to restart a CSS animation threw
    // away the digits or pieces the player had just set.
    boardRef.current?.animate(
      [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 400 },
    )
    setMsg(t(r.error === 'wrong' ? 'ui.wrong' : r.error === 'locked' ? 'ui.locked' : 'ui.error'))
    return false
  }, [act, def.id, t])

  // Progress puzzles keep their board on show once solved; the rest just say so.
  const showBoard = !solved ? ready || def.ui === 'sockets' : def.ui === 'mirrors' || def.ui === 'statues'
  const needKey = `pzdesc.${def.id}.need`
  return (
    <Panel title={t(`pz.${def.id}`)} onClose={onClose} wide>
      <div data-puzzle={def.id} data-solved={solved}>
        {solved && <p className="mb-3 text-center font-serif text-lg text-emerald-300" data-testid="pz-solved">✦ {t('ui.solved')} ✦</p>}
        {!solved && def.ui !== 'sockets' && <p className="mb-4 text-center text-amber-100/80">{t(ready ? `pzdesc.${def.id}` : t(needKey) === needKey ? 'ui.locked' : needKey)}</p>}
        {!solved && ready && (adventures[state.adventureId].guide?.[def.id]?.length ?? 0) > 0 && (
          <div className="mb-4 rounded-md border border-amber-900/60 bg-[#e6d5a8] px-3 py-2 text-[#3a2410]" data-testid="pz-guide">
            <div className="mb-1 text-[0.65rem] font-bold uppercase tracking-[0.2em] text-[#7a2a1c]">{t('ui.clues')}</div>
            <ul className="space-y-1">
              {adventures[state.adventureId].guide![def.id].map((k) => <li key={k}><Rich text={t(k)} glyphClass="text-[#7a2a1c]" glyphSize={22} /></li>)}
            </ul>
          </div>
        )}
        {showBoard && (
          <div ref={boardRef}>
            <UI def={def} state={state} skew={skew} act={act} submit={submit} busy={busy || solved} />
          </div>
        )}
        {msg && !solved && <p className="mt-3 text-center text-sm text-red-300" data-testid="pz-msg">{msg}</p>}
        {!solved && <Hints puzzle={def.id} state={state} skew={skew} act={act} />}
      </div>
    </Panel>
  )
}

function ItemModal({ id, state, onClose }: { id: string; state: PublicState; onClose: () => void }) {
  const { t } = useLang()
  const adv = adventures[state.adventureId]
  const desc = id.startsWith('scarab') ? 'itemdesc.scarab' : id.endsWith('seal') ? 'itemdesc.seal' : `itemdesc.${id}`
  const rubbing = state.itemData.rubbing as { name: string } | undefined
  const chart = state.itemData.starchart as { edges: [string, string][] } | undefined
  const stars = adv.puzzles.find((p) => p.id === 'stars')?.config?.stars as { id: string; x: number; y: number }[] | undefined
  const tiles = adv.puzzles.find((p) => p.id === 'cartouche')?.config?.tiles as string[] | undefined
  return (
    <Panel title={t(`item.${id}`)} onClose={onClose}>
      <div className="flex flex-col items-center gap-4 text-center" data-item={id}>
        <div className="grid h-24 w-24 place-items-center rounded-full border-2 border-amber-500/60 bg-black/50 text-amber-300"><Glyph name={adv.items[id]?.glyph ?? 'scroll'} size={56} filled /></div>
        <p className="text-amber-100/90">{t(desc)}</p>
        {id === 'rubbing' && rubbing && <p className="font-serif text-4xl tracking-[0.4em] text-amber-300" data-testid="rubbing-name">{rubbing.name}</p>}
        {id === 'starchart' && chart && stars && <StarChart stars={stars} edges={chart.edges} />}
        {id === 'tiles' && tiles && <div className="flex flex-wrap justify-center gap-2 text-amber-200">{tiles.map((g) => <Glyph key={g} name={g} size={30} />)}</div>}
      </div>
    </Panel>
  )
}

interface Toast { id: number; text: string }

export default function Game({ state, skew, act, offline, ready = true }: { state: PublicState; skew: number; act: (a: Action) => Promise<ActResult>; offline: boolean; ready?: boolean }) {
  const { t } = useLang()
  const adv = adventures[state.adventureId]
  const [chamberId, setChamberId] = useState(adv.start)
  const [initialYaw, setInitialYaw] = useState(-25)
  const [modal, setModal] = useState<Modal>(null)
  const [fade, setFade] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [muted, setMutedState] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [seenClues, setSeenClues] = useState(false)
  const toastId = useRef(0)
  useWakeLock(true)

  const chamber = adv.chambers.find((c) => c.id === chamberId)!
  const playing = state.status === 'playing'
  const remaining = (state.endsAt ?? 0) - (now + skew)

  useEffect(() => {
    setMutedState(loadMuted())
    const begin = () => startAmbient()
    window.addEventListener('pointerdown', begin, { once: true })
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => { window.clearInterval(id); window.removeEventListener('pointerdown', begin); stopAmbient() }
  }, [])

  const toast = useCallback((text: string) => {
    const id = ++toastId.current
    setToasts((ts) => [...ts.slice(-3), { id, text }])
    window.setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 4500)
  }, [])

  // The narrator: story lines one after another, each held long enough to read.
  const [caption, setCaption] = useState<string | null>(null)
  const queue = useRef<string[]>([])
  const speaking = useRef(false)
  const say = useCallback((text: string) => {
    queue.current.push(text)
    if (speaking.current) return
    const next = () => {
      const line = queue.current.shift()
      if (!line) { speaking.current = false; setCaption(null); return }
      speaking.current = true
      setCaption(line)
      window.setTimeout(next, Math.max(4500, line.length * 55))
    }
    next()
  }, [])

  // First time in each chamber: its chapter card, then how to play it.
  const [chapter, setChapter] = useState<string | null>(null)
  const tipped = useRef(new Set<string>())
  useEffect(() => {
    if (!playing || !ready || tipped.current.has(chamberId)) return
    tipped.current.add(chamberId)
    setChapter(chamberId)
  }, [chamberId, playing, ready])
  const endChapter = useCallback(() => {
    if (chapter === adv.start) toast(t('ui.tip'))
    setChapter(null)
  }, [chapter, adv.start, toast, t])

  // Hart's journal: a new page is a story moment for everyone.
  const pages = journalPages(state)
  const seenPages = useRef<number[] | null>(null)
  useEffect(() => {
    if (seenPages.current === null) { seenPages.current = pages; return }
    const fresh = pages.filter((p) => !seenPages.current!.includes(p))
    seenPages.current = pages
    for (const p of fresh) { sfx.page(); say(t(p === 1 ? 'story.first' : 'story.page')); setSeenClues(false) }
  }, [pages.join(','), say, t])

  // The torches burn down: a line of story at each mark, the last minute beats.
  const marks = useRef<Set<number> | null>(null)
  useEffect(() => {
    if (!playing || !state.endsAt) return
    const m = remaining / 60000
    if (marks.current === null) { marks.current = new Set([30, 15, 5, 1].filter((k) => m <= k)); return }
    for (const k of [30, 15, 5, 1]) {
      if (m <= k && !marks.current.has(k)) { marks.current.add(k); (k === 1 ? sfx.heartbeat : sfx.gutter)(); say(t(`tension.${k}`)) }
    }
  }, [remaining, playing, state.endsAt, say, t])

  // Turn what teammates did into toasts and sound. The log is shared state, so
  // a refresh must not replay it: start from wherever it already is.
  const lastLog = useRef<number | null>(null)
  useEffect(() => {
    const latest = state.log.at(-1)?.t ?? 0
    if (lastLog.current === null) { lastLog.current = latest; return }
    const fresh = state.log.filter((e) => e.t > lastLog.current!)
    lastLog.current = Math.max(lastLog.current, latest)
    for (const e of fresh) {
      const name = state.players.find((p) => p.id === e.by)?.name ?? '?'
      const mine = e.by === state.me
      if (e.kind === 'solved') {
        sfx.solved()
        const def = adv.puzzles.find((p) => p.id === e.ref)
        if (!mine) toast(t('ui.toast.solved', { name, what: t(`pz.${e.ref}`) }))
        if (t(`story.${e.ref}`) !== `story.${e.ref}`) say(t(`story.${e.ref}`))
        if (def?.rewards?.unlock) { window.setTimeout(() => sfx.stone(), 700); toast(t('ui.toast.unlocked', { what: t(`chamber.${def.rewards.unlock}`) })) }
        for (const item of def?.rewards?.items ?? []) toast(`+ ${t(`item.${item}`)}`)
      } else if (e.kind === 'item' && !mine) { sfx.pickup(); toast(t('ui.toast.item', { name, what: t(`item.${e.ref}`) })) }
      else if (e.kind === 'hint' && !mine) { sfx.hint(); toast(t('ui.toast.hint', { name })) }
      else if (e.kind === 'joined' && !mine) toast(t('ui.toast.joined', { name }))
    }
  }, [state.log, state.players, state.me, adv, t, toast, say])

  // The last minute ticks.
  const lastTick = useRef(0)
  useEffect(() => {
    const s = Math.ceil(remaining / 1000)
    if (playing && s <= 60 && s > 0 && s !== lastTick.current) { lastTick.current = s; sfx.tick(); if (s % 2 === 0) sfx.heartbeat() }
  }, [remaining, playing])

  const travel = useCallback((to: string) => {
    const fromIndex = adv.chambers.findIndex((c) => c.id === chamberId)
    const toIndex = adv.chambers.findIndex((c) => c.id === to)
    sfx.stone()
    setFade(true)
    window.setTimeout(() => {
      // Walking on, you face ahead; walking back, you face the room you left behind you.
      setInitialYaw(toIndex > fromIndex ? 0 : 180)
      setChamberId(to)
      window.setTimeout(() => setFade(false), 120)
    }, 380)
  }, [adv, chamberId])

  const onHotspot = useCallback(async (id: string) => {
    const hs = chamber.hotspots.find((h) => h.id === id)
    if (!hs || !playing) return
    sfx.tap()
    const a = hs.action
    if (a.type === 'inspect') return setModal({ kind: 'text', title: t(`hs.${id}`), text: t(`inspect.${id}`) })
    if (a.type === 'collect') {
      if (state.found.includes(id)) return toast(t('collect.empty'))
      const r = await act({ type: 'collect', hotspot: id })
      if (r.ok) { sfx.pickup(); setModal({ kind: 'text', title: t(`item.${a.item}`), text: t(`collect.${id}`), glyph: adv.items[a.item]?.glyph }) }
      else toast(t(r.error === 'already' ? 'collect.empty' : 'ui.error'))
      return
    }
    if (a.type === 'door') {
      if (state.unlocked.includes(a.to)) return travel(a.to)
      if (a.puzzle) return setModal({ kind: 'puzzle', id: a.puzzle })
      sfx.wrong()
      return toast(t('door.sealed'))
    }
    setModal({ kind: 'puzzle', id: a.next && state.solved.includes(a.puzzle) ? a.next : a.puzzle })
  }, [chamber, playing, state.found, state.unlocked, state.solved, act, adv, t, toast, travel])

  // A puzzle solved while it is on screen (by anyone) shows "Solved" for a
  // moment and then gets out of the way. The timer is not tied to the effect:
  // every poll hands over a new `solved` array, and cleaning up on each one
  // would cancel the close before it fired.
  const puzzleDef = modal?.kind === 'puzzle' ? adv.puzzles.find((p) => p.id === modal.id) : undefined
  const wasSolved = useRef<string[]>(state.solved)
  const openPuzzleId = modal?.kind === 'puzzle' ? modal.id : null
  useEffect(() => {
    const newly = state.solved.filter((p) => !wasSolved.current.includes(p))
    wasSolved.current = state.solved
    if (openPuzzleId && newly.includes(openPuzzleId)) {
      window.setTimeout(() => setModal((m) => (m?.kind === 'puzzle' && m.id === openPuzzleId ? null : m)), 1600)
    }
  }, [state.solved, openPuzzleId])

  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__escape = { hotspot: onHotspot, chamber: chamberId, travel }
  }, [onHotspot, chamberId, travel])

  const view = useMemo(
    () => ({ found: state.found, solved: state.solved, unlocked: state.unlocked, progress: state.progress, inventory: state.inventory, status: state.status }),
    [state.found, state.solved, state.unlocked, state.progress, state.inventory, state.status],
  )
  const label = useCallback((id: string) => t(`hs.${id}`), [t])
  const low = remaining < 5 * 60 * 1000

  return (
    <div className="fixed inset-0 overflow-hidden bg-black font-serif text-amber-50" data-testid="game" data-unlocked={state.unlocked.join(' ')} data-solved={state.solved.join(' ')}>
      {/* Walking through a door: the room pushes in as it goes dark, and settles back as the next one appears. */}
      <div className={`absolute inset-0 transition-transform ease-in ${fade ? 'scale-[1.12] duration-[380ms]' : 'scale-100 duration-700 ease-out'}`}>
        <Scene chamber={chamber} view={view} initialYaw={initialYaw} onHotspot={onHotspot} label={label} paused={modal !== null || !playing} />
      </div>
      <div className="pointer-events-none absolute inset-0 escape-vignette" />
      <div className={`pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(0,0,0,0.75),#000_70%)] transition-opacity duration-300 ${fade ? 'opacity-100' : 'opacity-0'}`} />

      <Tension remaining={remaining} playing={playing} />
      <Caption text={caption} />
      {chapter && !modal && <ChapterCard chamber={chapter} onDone={endChapter} />}
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="escape-plate pointer-events-auto rounded-md px-3 py-1.5">
          <div className="text-[0.65rem] uppercase tracking-[0.2em] text-amber-400/80">{t('adv.title')}</div>
          <div className="text-sm sm:text-base" data-testid="chamber-name">{t(`chamber.${chamberId}`)}</div>
          {/* What to do here, ticked off as the team gets it done. */}
          <ul className="mt-1 space-y-0.5 text-[0.7rem] leading-snug sm:text-xs" data-testid="goals">
            {(adv.goals?.[chamberId] ?? []).map((g) => {
              const ids = g.startsWith('found:') ? g.slice(6).split(',') : null
              const n = ids ? ids.filter((id) => state.found.includes(id)).length : 0
              const done = ids ? n === ids.length : state.solved.includes(g)
              return (
                <li key={g} data-goal={g} data-done={done} className={done ? 'text-emerald-300/70 line-through' : 'text-amber-100/90'}>
                  {done ? '✓' : '○'} {ids ? t('goal.found', { n }) : t(`pz.${g}`)}
                </li>
              )
            })}
          </ul>
        </div>
        <div className={`pointer-events-auto rounded-lg border px-4 py-1.5 text-center backdrop-blur ${low ? 'border-red-500/70 bg-red-950/70 text-red-200' : 'escape-plate'}`}>
          <div className={`text-2xl font-bold sm:text-3xl ${low ? 'font-mono tabular-nums' : 'escape-engraved'} ${low && playing ? 'animate-pulse' : ''}`} data-testid="timer">{clock(remaining)}</div>
        </div>
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <LangToggle />
          <button type="button" aria-label={t('ui.sound')} aria-pressed={!muted} className="escape-plate grid h-9 w-9 place-items-center rounded-full text-base" onClick={() => { setMuted(!isMuted()); setMutedState(isMuted()) }}>{muted ? '🔇' : '🔊'}</button>
        </div>
      </header>

      <div className="pointer-events-none absolute left-3 top-[9.5rem] flex flex-col gap-1 sm:top-[10rem]" data-testid="roster">
        {state.players.map((p) => {
          const on = p.id === state.me || state.online.includes(p.id)
          return (
            <div key={p.id} className={`escape-plate flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs ${on ? 'text-amber-100' : 'text-amber-100/40'}`}>
              <span className={`h-2 w-2 rounded-full ${on ? 'bg-emerald-400' : 'bg-zinc-600'}`} />{p.name}{!on && <span className="italic"> · {t('ui.offline')}</span>}
            </div>
          )
        })}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-1/4 flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((x) => <div key={x.id} className="escape-toast rounded-full border border-amber-500/50 bg-black/80 px-4 py-1.5 text-center text-sm text-amber-100 shadow-lg" data-testid="toast">{x.text}</div>)}
        {offline && <div className="rounded-full bg-red-900/90 px-4 py-1.5 text-sm">{t('ui.reconnecting')}</div>}
      </div>

      <footer className="pointer-events-none absolute inset-x-0 bottom-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <p className="mb-2 text-center text-xs text-amber-100/50 [text-shadow:0_1px_3px_#000]">{t('ui.look')}</p>
        <div className="flex items-end justify-between gap-2">
          <div className="escape-satchel pointer-events-auto min-w-0 flex-1 rounded-xl p-2" data-empty={state.inventory.length === 0} data-testid="inventory">
            <div className="mb-1 px-1 text-[0.65rem] uppercase tracking-[0.2em] text-amber-400/80">{t('ui.inventory')}</div>
            <div className="flex min-h-[3rem] gap-1.5 overflow-x-auto">
              {state.inventory.map((item) => (
                <button key={item} type="button" data-item={item} title={t(`item.${item}`)} onClick={() => { sfx.page(); setModal({ kind: 'item', id: item }) }} className="escape-slot grid h-12 w-12 shrink-0 place-items-center rounded-full text-amber-200 active:scale-95">
                  <Glyph name={adv.items[item]?.glyph ?? 'scroll'} size={30} filled />
                </button>
              ))}
            </div>
          </div>
          <button type="button" data-testid="notebook-btn" onClick={() => { sfx.page(); setSeenClues(true); setModal({ kind: 'notebook' }) }} className="escape-satchel pointer-events-auto relative flex h-[4.6rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-3 text-amber-100 active:scale-95">
            <Glyph name="scroll" size={28} />
            <span className="text-[0.7rem] leading-none">{t('ui.notebook')}</span>
            {!seenClues && state.myClues.length > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-red-600 text-xs font-bold text-white">{state.myClues.length}</span>}
          </button>
        </div>
      </footer>

      {puzzleDef && <PuzzleModal key={puzzleDef.id} def={puzzleDef} state={state} skew={skew} act={act} onClose={() => setModal(null)} />}
      {modal?.kind === 'text' && (
        <Panel title={modal.title} onClose={() => setModal(null)}>
          <div className="flex flex-col items-center gap-4 text-center">
            {modal.glyph && <div className="grid h-24 w-24 place-items-center rounded-full border-2 border-teal-300/60 bg-teal-950/60 text-teal-200"><Glyph name={modal.glyph} size={56} filled /></div>}
            <p className="text-lg leading-relaxed text-amber-100/90" data-testid="panel-text">{modal.text}</p>
            <button type="button" className={btn} onClick={() => setModal(null)}>{t('ui.continue')}</button>
          </div>
        </Panel>
      )}
      {modal?.kind === 'item' && <ItemModal id={modal.id} state={state} onClose={() => setModal(null)} />}
      {modal?.kind === 'notebook' && (
        <Panel title={t('ui.notebook')} onClose={() => setModal(null)}>
          <p className="mb-1 font-serif text-amber-300">{t('notes.role', { role: t(`role.${roleOf(state)}`) })}</p>
          <p className="mb-3 text-sm italic text-amber-200/60">{t('ui.notebookNote')}</p>
          {state.myClues.length === 0 && <p className="text-amber-100/80">{t('ui.noClues')}</p>}
          <ul className="space-y-2" data-testid="clues">
            {state.myClues.map((key) => {
              const pz = adv.puzzles.find((p) => key.startsWith(`clue.${{ sunlock: 'sun', cartouche: 'cart' }[p.id] ?? p.id}.`))
              const done = pz ? state.solved.includes(pz.id) : false
              return (
                <li key={key} data-clue={key} className={`rounded-md border border-amber-900/60 bg-[#e6d5a8] px-3 py-2 text-[#3a2410] ${done ? 'opacity-40 line-through' : ''}`}>
                  <Rich text={t(key)} glyphClass="text-[#7a2a1c]" glyphSize={26} />
                </li>
              )
            })}
          </ul>
          {/* The professor's journal, page by page as the team finds it. */}
          <h3 className="mb-2 mt-6 font-serif text-lg text-amber-300">{t('journal.title')}</h3>
          <ol className="space-y-2" data-testid="journal">
            {[1, 2, 3, 4, 5, 6].map((n) => pages.includes(n) ? (
              <li key={n} data-page={n} className="escape-hand rounded-md border border-amber-900/60 bg-[#efe3c6] px-3 py-2 text-[1.05rem] leading-snug text-[#2a2015] shadow-inner">{t(`journal.${n}`)}</li>
            ) : (
              <li key={n} className="rounded-md border border-dashed border-amber-800/50 px-3 py-2 text-sm italic text-amber-200/40">{t('journal.locked')}</li>
            ))}
          </ol>
        </Panel>
      )}
    </div>
  )
}
