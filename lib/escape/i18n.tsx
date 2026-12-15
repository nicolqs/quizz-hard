'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as lostChamber from './adventures/lost-chamber/i18n'
import { GLYPHS } from './glyphs'

export type Lang = 'en' | 'es'
type Dict = Record<string, string>

const ui: Record<Lang, Dict> = {
  en: {
    'ui.create': 'Start a new expedition', 'ui.join': 'Join an expedition', 'ui.name': 'Your name', 'ui.code': 'Room code',
    'ui.enter': 'Enter the pyramid', 'ui.joinBtn': 'Join', 'ui.or': 'or', 'ui.players28': '2–8 players · 60 minutes · ages 10+',
    'ui.coop': 'Cooperative. No accounts. Talk on your video call.',
    'ui.lobby': 'Expedition camp', 'ui.invite': 'Invite your team', 'ui.copy': 'Copy link', 'ui.copied': 'Copied',
    'ui.codeIs': 'Room code', 'ui.team': 'Team', 'ui.you': 'you', 'ui.host': 'leader',
    'ui.begin': 'Seal the door and begin', 'ui.waitHost': 'Waiting for {name} to begin…',
    'ui.meet': 'This game has no chat or voice. Open your Google Meet call now: you will need to read your notebooks to each other.',
    'ui.solo': 'You can start alone, but the pyramid is kinder to a team.',
    'ui.continue': 'Continue', 'ui.skip': 'Enter', 'ui.close': 'Close', 'ui.back': 'Back',
    'ui.inventory': 'Shared satchel', 'ui.notebook': 'My notebook', 'ui.notebookNote': 'Only you can see these. Read them to your team.',
    'ui.noClues': 'Your pages are blank. Your companions hold the inscriptions.',
    'ui.hint': 'Hint', 'ui.hints': 'Hints', 'ui.hintAsk': 'Ask the spirits for a hint', 'ui.hintNext': 'Another hint',
    'ui.hintWait': 'The spirits rest ({s}s)', 'ui.hintShared': 'Hints are shared with the whole team.',
    'ui.sound': 'Sound', 'ui.look': 'Drag to look around · tap things to examine them',
    'ui.wrong': 'Nothing happens.', 'ui.locked': 'It will not move yet.', 'ui.try': 'Try it', 'ui.reset': 'Clear',
    'ui.lever': 'Pull the lever', 'ui.place': 'Set the scarabs', 'ui.hold': 'Press and hold', 'ui.holding': 'Holding…',
    'ui.pressing': '{n} of {m} pressing', 'ui.solved': 'Solved', 'ui.offline': 'away',
    'ui.toast.solved': '{name} solved {what}', 'ui.toast.item': '{name} found: {what}', 'ui.toast.hint': '{name} asked for a hint',
    'ui.toast.joined': '{name} joined the expedition', 'ui.toast.unlocked': 'A door grinds open: {what}',
    'ui.win': 'You escaped!', 'ui.winSub': 'The last slab slides away and desert dawn floods the tomb.',
    'ui.lose': 'The torches die', 'ui.loseSub': 'The air runs out and the pyramid keeps its secret. This time.',
    'ui.timeLeft': 'Time left', 'ui.timeUsed': 'Time taken', 'ui.hintsUsed': 'Hints used', 'ui.puzzles': 'Puzzles solved',
    'ui.again': 'Play again', 'ui.againWait': 'Waiting for the leader to restart…', 'ui.home': 'Leave',
    'ui.notFound': 'No expedition with that code.', 'ui.full': 'That expedition is full (8 players).',
    'ui.error': 'The pyramid did not answer. Try again.', 'ui.noStore': 'The game server is not connected to its database yet.',
    'ui.joinTitle': 'Join expedition {code}', 'ui.inProgress': 'Already inside the pyramid. You can still join them.',
    'ui.reconnecting': 'Reconnecting…', 'ui.rank.s': 'Hart’s true heirs', 'ui.rank.a': 'Masters of the tomb', 'ui.rank.b': 'Desert survivors', 'ui.rank.c': 'Lucky to see the sun',
    'ui.need': 'Missing something', 'ui.goto': 'Go through', 'ui.examine': 'Examine',
  },
  es: {
    'ui.create': 'Iniciar una expedición', 'ui.join': 'Unirse a una expedición', 'ui.name': 'Tu nombre', 'ui.code': 'Código de sala',
    'ui.enter': 'Entrar en la pirámide', 'ui.joinBtn': 'Unirse', 'ui.or': 'o', 'ui.players28': '2–8 jugadores · 60 minutos · a partir de 10 años',
    'ui.coop': 'Cooperativo. Sin cuentas. Hablad por vuestra videollamada.',
    'ui.lobby': 'Campamento de la expedición', 'ui.invite': 'Invita a tu equipo', 'ui.copy': 'Copiar enlace', 'ui.copied': 'Copiado',
    'ui.codeIs': 'Código de sala', 'ui.team': 'Equipo', 'ui.you': 'tú', 'ui.host': 'líder',
    'ui.begin': 'Sellar la puerta y empezar', 'ui.waitHost': 'Esperando a que {name} empiece…',
    'ui.meet': 'Este juego no tiene chat ni voz. Abrid ahora vuestra llamada de Google Meet: tendréis que leeros los cuadernos unos a otros.',
    'ui.solo': 'Puedes empezar en solitario, pero la pirámide es más amable con un equipo.',
    'ui.continue': 'Continuar', 'ui.skip': 'Entrar', 'ui.close': 'Cerrar', 'ui.back': 'Volver',
    'ui.inventory': 'Zurrón compartido', 'ui.notebook': 'Mi cuaderno', 'ui.notebookNote': 'Solo tú ves esto. Léeselo a tu equipo.',
    'ui.noClues': 'Tus páginas están en blanco. Tus compañeros tienen las inscripciones.',
    'ui.hint': 'Pista', 'ui.hints': 'Pistas', 'ui.hintAsk': 'Pedir una pista a los espíritus', 'ui.hintNext': 'Otra pista',
    'ui.hintWait': 'Los espíritus descansan ({s}s)', 'ui.hintShared': 'Las pistas se comparten con todo el equipo.',
    'ui.sound': 'Sonido', 'ui.look': 'Arrastra para mirar alrededor · toca las cosas para examinarlas',
    'ui.wrong': 'No ocurre nada.', 'ui.locked': 'Todavía no se mueve.', 'ui.try': 'Probar', 'ui.reset': 'Vaciar',
    'ui.lever': 'Tirar de la palanca', 'ui.place': 'Colocar los escarabajos', 'ui.hold': 'Mantén presionado', 'ui.holding': 'Presionando…',
    'ui.pressing': '{n} de {m} presionando', 'ui.solved': 'Resuelto', 'ui.offline': 'ausente',
    'ui.toast.solved': '{name} resolvió {what}', 'ui.toast.item': '{name} encontró: {what}', 'ui.toast.hint': '{name} pidió una pista',
    'ui.toast.joined': '{name} se unió a la expedición', 'ui.toast.unlocked': 'Una puerta se abre: {what}',
    'ui.win': '¡Habéis escapado!', 'ui.winSub': 'La última losa se desliza y el amanecer del desierto inunda la tumba.',
    'ui.lose': 'Las antorchas se apagan', 'ui.loseSub': 'El aire se acaba y la pirámide guarda su secreto. Por esta vez.',
    'ui.timeLeft': 'Tiempo restante', 'ui.timeUsed': 'Tiempo empleado', 'ui.hintsUsed': 'Pistas usadas', 'ui.puzzles': 'Enigmas resueltos',
    'ui.again': 'Jugar otra vez', 'ui.againWait': 'Esperando a que el líder reinicie…', 'ui.home': 'Salir',
    'ui.notFound': 'No hay ninguna expedición con ese código.', 'ui.full': 'Esa expedición está completa (8 jugadores).',
    'ui.error': 'La pirámide no respondió. Inténtalo de nuevo.', 'ui.noStore': 'El servidor del juego aún no está conectado a su base de datos.',
    'ui.joinTitle': 'Unirse a la expedición {code}', 'ui.inProgress': 'Ya están dentro de la pirámide. Aún puedes unirte.',
    'ui.reconnecting': 'Reconectando…', 'ui.rank.s': 'Verdaderos herederos de Hart', 'ui.rank.a': 'Maestros de la tumba', 'ui.rank.b': 'Supervivientes del desierto', 'ui.rank.c': 'Con suerte de ver el sol',
    'ui.need': 'Falta algo', 'ui.goto': 'Atravesar', 'ui.examine': 'Examinar',
  },
}

const dicts: Record<Lang, Dict> = { en: { ...ui.en, ...lostChamber.en }, es: { ...ui.es, ...lostChamber.es } }
const KEY = 'escape.lang'

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: string, vars?: Record<string, string | number>) => string }
const LangContext = createContext<Ctx | null>(null)

export function LangProvider({ children }: { children: ReactNode }) {
  // English on the server and first paint, then the saved or browser language:
  // reading localStorage during render would mismatch the server HTML.
  const [lang, setLangState] = useState<Lang>('en')
  useEffect(() => {
    const saved = window.localStorage.getItem(KEY)
    if (saved === 'en' || saved === 'es') setLangState(saved)
    else if (navigator.language?.toLowerCase().startsWith('es')) setLangState('es')
  }, [])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try { window.localStorage.setItem(KEY, l) } catch { /* private mode */ }
  }, [])
  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let s = dicts[lang][key] ?? dicts.en[key] ?? key
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
      return s
    },
    [lang],
  )
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export function useLang(): Ctx {
  const ctx = useContext(LangContext)
  if (!ctx) throw new Error('useLang outside LangProvider')
  return ctx
}

/** One tap, always in the same corner, on every screen. */
export function LangToggle({ className = '' }: { className?: string }) {
  const { lang, setLang } = useLang()
  return (
    <div className={`inline-flex overflow-hidden rounded-full border border-amber-500/50 bg-black/60 text-xs font-bold tracking-widest backdrop-blur ${className}`} role="group" aria-label="Language / Idioma">
      {(['en', 'es'] as const).map((l) => (
        <button
          key={l} type="button" data-lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}
          className={`min-h-[36px] px-3 py-1.5 transition-colors ${lang === l ? 'bg-amber-500 text-black' : 'text-amber-200/80 hover:text-amber-100'}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  )
}

export function Glyph({ name, size = 24, className = '', filled = false }: { name: string; size?: number; className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-label={name} role="img">
      <path d={GLYPHS[name] ?? ''} fillOpacity={filled ? 0.25 : 0} />
    </svg>
  )
}

/** Text in which `[name]` is drawn as that symbol. */
export function Rich({ text, glyphSize = 22, glyphClass = 'text-amber-300' }: { text: string; glyphSize?: number; glyphClass?: string }) {
  const parts = text.split(/(\[[a-z]+\])/g)
  return (
    <>
      {parts.map((part, i) => {
        const m = /^\[([a-z]+)\]$/.exec(part)
        return m && GLYPHS[m[1]] ? (
          <Glyph key={i} name={m[1]} size={glyphSize} className={`mx-0.5 inline-block align-[-0.3em] ${glyphClass}`} />
        ) : (
          <span key={i}>{part}</span>
        )
      })}
    </>
  )
}
