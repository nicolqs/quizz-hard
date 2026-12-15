'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { JOURNAL, ROLES } from '@/lib/escape/adventures/lost-chamber/story'
import { sfx } from '@/lib/escape/audio'
import type { PublicState } from '@/lib/escape/engine/types'
import { useLang } from '@/lib/escape/i18n'
import { btn, btnGhost } from './Puzzles'

// The storytelling layer: prologue, chapter cards, narrator captions, the
// professor's journal and the epilogues. None of it touches game state.

/** Each seat on the expedition has a role; purely for the story. */
export function roleOf(state: PublicState, id = state.me) {
  const i = Math.max(0, state.players.findIndex((p) => p.id === id))
  return ROLES[i % ROLES.length]
}

/** Journal pages the team has uncovered, from what they have found and solved. */
export function journalPages(state: Pick<PublicState, 'found' | 'solved'>) {
  return JOURNAL.filter((j) => (j.when === 'found' ? state.found.length > 0 : state.solved.includes(j.when))).map((j) => j.page)
}

/** Text that writes itself out; a tap finishes it at once. */
function Typed({ text, speed = 28, onDone, className = '' }: { text: string; speed?: number; onDone?: () => void; className?: string }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    const id = window.setInterval(() => setN((k) => {
      if (k >= text.length) { window.clearInterval(id); onDone?.(); return k }
      return k + 1
    }), speed)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  return (
    <span className={className}>
      {text.slice(0, n)}
      <span className="opacity-0">{text.slice(n)}</span>
    </span>
  )
}

function Scene({ img, tone = 'dim', children, shake = false }: { img?: string; tone?: 'dim' | 'dark' | 'black' | 'dawn'; children: ReactNode; shake?: boolean }) {
  const veil = { dim: 'bg-black/55', dark: 'bg-black/75', black: 'bg-black', dawn: 'bg-gradient-to-t from-amber-200/30 via-orange-300/20 to-sky-200/40' }[tone]
  return (
    <div className={`absolute inset-0 overflow-hidden ${shake ? 'escape-shake' : ''}`}>
      {img && <div className="escape-kenburns absolute -inset-[6%] bg-cover bg-center" style={{ backgroundImage: `url(/escape/pano/${img}.webp)` }} />}
      <div className={`absolute inset-0 ${veil} transition-colors duration-700`} />
      <div className="escape-vignette absolute inset-0" />
      <div className="relative grid h-full place-items-center p-6">{children}</div>
    </div>
  )
}

/** The opening: who Hart was, why you came, the slab, her message, your role, the goal. */
export function Prologue({ state, onDone }: { state: PublicState; onDone: () => void }) {
  const { t } = useLang()
  const [step, setStep] = useState(0)
  const [ready, setReady] = useState(false)
  const role = roleOf(state)
  const beats: { img?: string; tone?: 'dim' | 'dark' | 'black'; cue?: () => void; body: ReactNode; shake?: boolean }[] = [
    { img: 'entrance', cue: sfx.wind, body: <><p className="mb-4 text-xs uppercase tracking-[0.35em] text-amber-300/80">{t('pro.place')}</p><Typed key="1" text={t('pro.1')} onDone={() => setReady(true)} /></> },
    { img: 'gods', tone: 'dark', cue: sfx.page, body: <Typed key="2" text={t('pro.2')} onDone={() => setReady(true)} /> },
    { img: 'entrance', cue: sfx.steps, body: <Typed key="3" text={t('pro.3')} onDone={() => setReady(true)} /> },
    { img: 'entrance', tone: 'dark', cue: () => { sfx.crash(); window.setTimeout(() => setReady(true), 1200) }, shake: true, body: <><p className="mb-5">{t('pro.4')}</p><p className="escape-slam font-bold text-amber-200">{t('pro.4b')}</p></> },
    { tone: 'black', cue: sfx.ignite, body: (
      <div className="escape-chalk max-w-md">
        <p className="mb-5 text-base text-amber-100/70">{t('pro.5')}</p>
        <p className="escape-hand -rotate-2 text-2xl leading-snug text-[#efe6d2] sm:text-3xl"><Typed key="5" text={t('pro.note')} speed={38} onDone={() => setReady(true)} /></p>
        <p className="escape-hand mt-3 text-right text-xl text-[#efe6d2]/80">{t('pro.sign')}</p>
      </div>
    ) },
    { img: 'tomb', tone: 'dark', cue: sfx.sting, body: (
      <div>
        <p className="mb-2 text-xs uppercase tracking-[0.35em] text-amber-300/80">{t('pro.6')}</p>
        <p className="escape-title mb-3 text-4xl sm:text-5xl" data-testid="intro-role">{t(`role.${role}`)}</p>
        <p className="text-amber-100/90">{t(`roledesc.${role}`)}</p>
      </div>
    ) },
    { img: 'tomb', tone: 'dark', body: (
      <div>
        <p className="escape-title mb-5 text-3xl sm:text-4xl">{t('pro.7')}</p>
        <ul className="mx-auto max-w-sm space-y-2 text-left text-base text-amber-100/90">
          <li>⏳ {t('pro.7a')}</li><li>✦ {t('pro.7b')}</li><li>🗣 {t('pro.7c')}</li>
        </ul>
      </div>
    ) },
  ]
  const last = step === beats.length - 1
  useEffect(() => {
    setReady(step === 5 || step === 6)
    beats[step].cue?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])
  const next = () => { sfx.page(); if (last) onDone(); else setStep(step + 1) }
  const b = beats[step]
  return (
    <div className="fixed inset-0 z-40 bg-black font-serif" data-testid="intro" data-step={step}>
      <div key={step} className="escape-fade absolute inset-0">
        <Scene img={b.img} tone={b.tone} shake={b.shake}>
          <div className="max-w-xl text-center text-xl leading-relaxed text-amber-50 sm:text-2xl">{b.body}</div>
        </Scene>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button type="button" className={`${btnGhost} opacity-70`} data-testid="intro-skip" onClick={() => { sfx.page(); onDone() }}>{t('pro.skip')}</button>
        <div className="flex gap-1.5">{beats.map((_, i) => <span key={i} className={`h-1.5 w-5 rounded-full ${i <= step ? 'bg-amber-400' : 'bg-amber-100/20'}`} />)}</div>
        <button type="button" className={`${btn} transition-opacity ${ready ? 'opacity-100' : 'opacity-60'}`} data-testid="intro-next" onClick={next}>{t(last ? 'pro.go' : 'pro.next')}</button>
      </div>
    </div>
  )
}

/** "Chapter II" over the room as you walk in. */
export function ChapterCard({ chamber, onDone }: { chamber: string; onDone: () => void }) {
  const { t } = useLang()
  useEffect(() => {
    sfx.sting()
    const id = window.setTimeout(onDone, 5200)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chamber])
  return (
    // Does not block the room: you can start looking around while it fades.
    <div className="escape-chapter pointer-events-none fixed inset-0 z-30 grid place-items-center bg-black/55 p-6 text-center font-serif" data-testid="chapter">
      <div className="max-w-xl">
        <p className="mb-2 text-xs uppercase tracking-[0.4em] text-amber-300/80">{t(`chapter.n.${chamber}`)}</p>
        <p className="escape-title mb-4 text-4xl sm:text-5xl">{t(`chamber.${chamber}`)}</p>
        <p className="text-lg italic leading-relaxed text-amber-50/90 sm:text-xl">{t(`chapter.${chamber}`)}</p>
      </div>
    </div>
  )
}

/** The narrator: one line at a time, like a film subtitle. */
export function Caption({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[7.5rem] z-20 flex justify-center px-4" aria-live="polite">
      <p key={text} className="escape-caption max-w-2xl rounded-lg bg-black/70 px-5 py-3 text-center font-serif text-base italic leading-relaxed text-amber-50 shadow-xl sm:text-lg" data-testid="caption">{text}</p>
    </div>
  )
}

/** The torches burn down: the edges of the screen close in as time runs out. */
export function Tension({ remaining, playing }: { remaining: number; playing: boolean }) {
  if (!playing) return null
  const m = remaining / 60000
  const level = m > 30 ? 0 : m > 15 ? 1 : m > 5 ? 2 : m > 1 ? 3 : 4
  if (level === 0) return null
  return <div className={`pointer-events-none fixed inset-0 z-[5] escape-tension-${level}`} data-testid="tension" data-level={level} />
}

/** After the last seal: the climb out and the newspaper; or the torches going out. */
export function Epilogue({ state, won, onDone }: { state: PublicState; won: boolean; onDone: () => void }) {
  const { t } = useLang()
  const [step, setStep] = useState(0)
  const used = (state.finishedAt ?? 0) - (state.startedAt ?? 0)
  const mins = Math.max(1, Math.round(used / 60000))
  const names = state.players.map((p) => `${p.name} (${t(`role.${roleOf(state, p.id)}`)})`).join(', ')
  const beats = won ? 3 : 3
  useEffect(() => {
    if (won) { if (step === 0) sfx.victory(); if (step === 1) sfx.dawn(); if (step === 2) sfx.page() }
    else { if (step === 0) sfx.defeat(); if (step === 2) sfx.sting() }
    const id = window.setTimeout(() => (step + 1 >= beats ? onDone() : setStep(step + 1)), 5500)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])
  const next = () => (step + 1 >= beats ? onDone() : setStep(step + 1))
  let body: ReactNode
  if (won && step === 2) {
    body = (
      <div className="escape-paper mx-auto max-w-md rotate-[-1.5deg] p-5 text-left text-[#2a2015] shadow-2xl" data-testid="newspaper">
        <p className="border-b-2 border-double border-[#2a2015] pb-1 text-center font-serif text-2xl font-black uppercase tracking-wide">{t('epi.paper')}</p>
        <p className="mt-1 text-center text-[0.7rem] uppercase tracking-widest">{t('epi.date')}</p>
        <h3 className="mt-3 font-serif text-2xl font-black leading-tight">{t('epi.headline')}</h3>
        <p className="mt-1 text-sm italic">{t('epi.sub')}</p>
        <p className="mt-3 text-sm leading-relaxed">{t('epi.body', { names, time: `${mins} min` })}</p>
      </div>
    )
  } else {
    const key = won ? `epi.win.${step + 1}` : `epi.lose.${step + 1}`
    body = (
      <div>
        {step === 0 && <p className="escape-title mb-4 text-4xl sm:text-5xl">{t(won ? 'ui.win' : 'ui.lose')}</p>}
        <p className="text-xl leading-relaxed text-amber-50 sm:text-2xl"><Typed key={key} text={t(key)} /></p>
      </div>
    )
  }
  const img = won ? 'tomb' : step < 2 ? 'tomb' : undefined
  const tone = won ? (step === 0 ? 'dim' : 'dawn') : step === 0 ? 'dark' : 'black'
  return (
    <div className="fixed inset-0 z-40 bg-black font-serif" data-epilogue={won ? 'won' : 'lost'}>
      <div key={step} className="escape-fade absolute inset-0">
        <Scene img={img} tone={tone}>
          {won && step === 0 && <div className="escape-dawn pointer-events-none absolute inset-0" />}
          <div className="relative max-w-xl text-center">{body}</div>
        </Scene>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex justify-between p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button type="button" className={`${btnGhost} opacity-70`} data-testid="ending-skip" onClick={onDone}>{t('epi.skip')}</button>
        <button type="button" className={btn} onClick={next}>{t('epi.next')}</button>
      </div>
    </div>
  )
}
