'use client'

import Link from 'next/link'
import { use, useEffect, useState } from 'react'
import Game from '@/components/escape/Game'
import { Backdrop, Ending, JoinForm, Lobby, Title } from '@/components/escape/Screens'
import { Prologue } from '@/components/escape/Story'
import { btnGhost } from '@/components/escape/Puzzles'
import { RealtimeBridge, useEscapeRoom } from '@/hooks/useEscapeRoom'
import { useLang } from '@/lib/escape/i18n'

export default function EscapeRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const code = use(params).code.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const { t } = useLang()
  const { state, info, phase, offline, skew, act, join, refresh } = useEscapeRoom(code)

  // The story plays once per game per device; a refresh drops you back in the room.
  const introKey = state?.startedAt ? `escape.intro.${code}.${state.startedAt}` : ''
  const [introDone, setIntroDone] = useState(true)
  useEffect(() => {
    if (introKey) setIntroDone(window.localStorage.getItem(introKey) === '1')
  }, [introKey])

  if (phase === 'join') return <JoinForm code={code} info={info} onJoin={join} />
  if (phase !== 'ready' || !state) {
    const msg = phase === 'not_found' ? 'ui.notFound' : phase === 'no_store' ? 'ui.noStore' : phase === 'error' ? 'ui.error' : ''
    return (
      <Backdrop>
        <Title small />
        {msg ? <p className="mb-4 text-center text-lg text-amber-100" data-testid="room-error">{t(msg)}</p> : <p className="animate-pulse text-amber-200/70">…</p>}
        {msg && <Link href="/escape" className={btnGhost}>{t('ui.back')}</Link>}
      </Backdrop>
    )
  }

  return (
    <>
      {state.realtime && <RealtimeBridge code={code} onChange={refresh} />}
      {state.status === 'lobby' ? (
        <Lobby state={state} act={act} />
      ) : (
        <>
          <Game state={state} skew={skew} act={act} offline={offline} ready={introDone} />
          {state.status === 'playing' && !introDone && <Prologue state={state} onDone={() => { window.localStorage.setItem(introKey, '1'); setIntroDone(true) }} />}
          {(state.status === 'won' || state.status === 'lost') && <Ending state={state} act={act} />}
        </>
      )}
    </>
  )
}
