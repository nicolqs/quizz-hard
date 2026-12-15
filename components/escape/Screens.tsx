'use client'

import { useEffect, useState } from 'react'
import type { ActResult, RoomInfo } from '@/hooks/useEscapeRoom'
import { getSavedName } from '@/hooks/useEscapeRoom'
import { adventures } from '@/lib/escape/adventures'
import { sfx } from '@/lib/escape/audio'
import type { Action, PublicState } from '@/lib/escape/engine/types'
import { Glyph, LangToggle, useLang } from '@/lib/escape/i18n'
import { btn, btnGhost } from './Puzzles'
import { Epilogue, roleOf } from './Story'

/** Torchlit backdrop for every screen that is not the 3D room. */
export function Backdrop({ children }: { children: React.ReactNode }) {
  return (
    <main className="escape-backdrop relative min-h-[100dvh] overflow-hidden font-serif text-amber-50">
      <div className="escape-pyramid" aria-hidden />
      <div className="escape-ember" aria-hidden />
      <div className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10"><LangToggle /></div>
      <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-xl flex-col items-center justify-center px-5 py-16">{children}</div>
    </main>
  )
}

export function Title({ small = false }: { small?: boolean }) {
  const { t } = useLang()
  return (
    <div className="mb-8 text-center">
      <div className="mb-3 flex items-center justify-center gap-3 text-amber-400/80">
        <Glyph name="eye" size={small ? 26 : 34} /><Glyph name="ankh" size={small ? 30 : 40} /><Glyph name="scarab" size={small ? 26 : 34} />
      </div>
      <h1 className={`escape-title ${small ? 'text-3xl' : 'text-4xl sm:text-6xl'}`}>{t('adv.title')}</h1>
      <p className="mt-2 text-sm uppercase tracking-[0.3em] text-amber-200/70">{t('adv.tagline')}</p>
    </div>
  )
}

export const inputClass = 'w-full rounded-md border border-amber-600/50 bg-black/50 px-4 py-3 text-center font-serif text-lg text-amber-50 placeholder:text-amber-200/30 focus:border-amber-400 focus:outline-none'

export function JoinForm({ code, info, onJoin }: { code: string; info: RoomInfo | null; onJoin: (name: string) => Promise<ActResult> }) {
  const { t } = useLang()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => setName(getSavedName()), [])
  return (
    <Backdrop>
      <Title small />
      <form className="escape-panel w-full rounded-2xl p-6" onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim() || busy) return
        setBusy(true)
        const r = await onJoin(name.trim())
        setBusy(false)
        if (!r.ok) setError(t(r.error === 'full' ? 'ui.full' : r.error === 'not_found' ? 'ui.notFound' : 'ui.error'))
      }}>
        <h2 className="mb-1 text-center text-xl text-amber-200">{t('ui.joinTitle', { code })}</h2>
        {info && <p className="mb-4 text-center text-sm text-amber-100/60">{info.players.join(' · ')}{info.status !== 'lobby' && <><br />{t('ui.inProgress')}</>}</p>}
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder={t('ui.name')} autoComplete="nickname" data-testid="name-input" />
        {error && <p className="mt-3 text-center text-sm text-red-300">{error}</p>}
        <button type="submit" className={`${btn} mt-4 w-full`} disabled={!name.trim() || busy} data-testid="join-btn">{t('ui.joinBtn')}</button>
      </form>
    </Backdrop>
  )
}

export function Lobby({ state, act }: { state: PublicState; act: (a: Action) => Promise<ActResult> }) {
  const { t } = useLang()
  const [copied, setCopied] = useState(false)
  const [link, setLink] = useState('')
  useEffect(() => setLink(`${window.location.origin}/escape/${state.code}`), [state.code])
  const host = state.players.find((p) => p.id === state.hostId)
  const isHost = state.me === state.hostId
  return (
    <Backdrop>
      <Title small />
      <div className="escape-panel w-full rounded-2xl p-6" data-testid="lobby">
        <h2 className="mb-4 text-center text-sm uppercase tracking-[0.3em] text-amber-400/80">{t('ui.lobby')}</h2>
        <div className="mb-5 text-center">
          <div className="text-xs uppercase tracking-widest text-amber-200/60">{t('ui.codeIs')}</div>
          <div className="font-mono text-5xl font-bold tracking-[0.25em] text-amber-300" data-testid="room-code">{state.code}</div>
        </div>
        <div className="mb-5 flex gap-2">
          <input readOnly value={link} className={`${inputClass} !py-2 !text-sm`} onFocus={(e) => e.currentTarget.select()} data-testid="invite-link" aria-label={t('ui.invite')} />
          <button type="button" className={`${btnGhost} shrink-0`} onClick={() => {
            navigator.clipboard?.writeText(link).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000) }).catch(() => {})
          }}>{copied ? `✓ ${t('ui.copied')}` : t('ui.copy')}</button>
        </div>
        <div className="mb-1 text-xs uppercase tracking-widest text-amber-200/60">{t('ui.team')} · {state.players.length}/8</div>
        <ul className="mb-5 grid grid-cols-2 gap-2" data-testid="lobby-players">
          {state.players.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-md border border-amber-800/50 bg-black/40 px-3 py-2">
              <Glyph name="ankh" size={18} className="shrink-0 text-amber-400" />
              <span className="min-w-0"><span className="block truncate">{p.name}</span><span className="block truncate text-[0.7rem] italic text-amber-300/70">{t(`role.${roleOf(state, p.id)}`)}</span></span>
              <span className="ml-auto shrink-0 text-xs text-amber-200/50">{p.id === state.me ? t('ui.you') : p.id === state.hostId ? t('ui.host') : ''}</span>
            </li>
          ))}
        </ul>
        <p className="mb-5 rounded-md border border-amber-700/40 bg-amber-950/40 px-3 py-2 text-sm text-amber-100/80">{t('ui.meet')}</p>
        {isHost ? (
          <>
            <button type="button" className={`${btn} w-full`} data-testid="start-btn" onClick={() => { sfx.stone(); act({ type: 'start' }) }}>{t('ui.begin')}</button>
            {state.players.length < 2 && <p className="mt-2 text-center text-xs text-amber-200/50">{t('ui.solo')}</p>}
          </>
        ) : (
          <p className="text-center italic text-amber-200/70">{t('ui.waitHost', { name: host?.name ?? '?' })}</p>
        )}
      </div>
    </Backdrop>
  )
}

export function Intro({ onDone }: { onDone: () => void }) {
  const { t } = useLang()
  const [step, setStep] = useState(1)
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/85 p-6 font-serif backdrop-blur-sm" data-testid="intro">
      <div className="max-w-lg text-center">
        <Glyph name="eye" size={54} className="mx-auto mb-5 text-amber-400" />
        <p key={step} className="escape-fade mb-8 text-xl leading-relaxed text-amber-50 sm:text-2xl">{t(`adv.intro.${step}`)}</p>
        <button type="button" className={btn} data-testid="intro-next" onClick={() => { sfx.page(); if (step < 3) setStep(step + 1); else onDone() }}>{t(step < 3 ? 'ui.continue' : 'ui.skip')}</button>
      </div>
    </div>
  )
}

function fmt(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function Ending({ state, act }: { state: PublicState; act: (a: Action) => Promise<ActResult> }) {
  const { t } = useLang()
  const won = state.status === 'won'
  const [show, setShow] = useState(false)
  // The epilogue plays first; the score card follows it.
  const [story, setStory] = useState(true)
  useEffect(() => {
    if (story) return
    const id = window.setTimeout(() => setShow(true), 300)
    return () => window.clearTimeout(id)
  }, [story])
  const adv = adventures[state.adventureId]
  const used = (state.finishedAt ?? 0) - (state.startedAt ?? 0)
  const left = (state.endsAt ?? 0) - (state.finishedAt ?? 0)
  const hints = Object.values(state.hints).reduce((a, b) => a + b, 0)
  const rank = left > 25 * 60000 && hints <= 2 ? 's' : left > 15 * 60000 && hints <= 6 ? 'a' : left > 5 * 60000 ? 'b' : 'c'
  return (
    <div className={`fixed inset-0 z-40 grid place-items-center overflow-y-auto p-4 font-serif transition-all duration-[1500ms] ${won ? (show ? 'bg-amber-100/25 backdrop-blur-sm' : 'bg-amber-50/0') : 'bg-black/90'}`} data-testid="ending" data-result={state.status}>
      {story && <Epilogue state={state} won={won} onDone={() => setStory(false)} />}
      {won && <div className="escape-dawn pointer-events-none absolute inset-0" />}
      <div className={`escape-panel relative w-full max-w-md rounded-2xl p-6 text-center transition-all duration-1000 ${show ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'}`}>
        <Glyph name={won ? 'sun' : 'moon'} size={64} className={`mx-auto mb-2 ${won ? 'text-amber-300' : 'text-slate-400'}`} filled />
        <h2 className="escape-title text-4xl">{t(won ? 'ui.win' : 'ui.lose')}</h2>
        <p className="mt-2 text-amber-100/80">{t(won ? 'ui.winSub' : 'ui.loseSub')}</p>
        {won && <p className="mt-4 text-lg uppercase tracking-[0.2em] text-amber-300" data-testid="rank">{t(`ui.rank.${rank}`)}</p>}
        <dl className="mt-5 grid grid-cols-3 gap-2 text-sm">
          <div className="rounded-md bg-black/40 p-2"><dt className="text-amber-200/60">{t(won ? 'ui.timeLeft' : 'ui.timeUsed')}</dt><dd className="font-mono text-2xl text-amber-200">{fmt(won ? left : used)}</dd></div>
          <div className="rounded-md bg-black/40 p-2"><dt className="text-amber-200/60">{t('ui.puzzles')}</dt><dd className="font-mono text-2xl text-amber-200">{state.solved.length}/{adv.puzzles.length}</dd></div>
          <div className="rounded-md bg-black/40 p-2"><dt className="text-amber-200/60">{t('ui.hintsUsed')}</dt><dd className="font-mono text-2xl text-amber-200">{hints}</dd></div>
        </dl>
        <p className="mt-4 text-amber-100/80">{state.players.map((p) => p.name).join(' · ')}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {state.me === state.hostId
            ? <button type="button" className={btn} data-testid="again-btn" onClick={() => act({ type: 'restart' })}>{t('ui.again')}</button>
            : <p className="w-full text-sm italic text-amber-200/60">{t('ui.againWait')}</p>}
          <a href="/escape" className={btnGhost}>{t('ui.home')}</a>
        </div>
      </div>
    </div>
  )
}
