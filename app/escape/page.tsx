'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Backdrop, inputClass, Title } from '@/components/escape/Screens'
import { btn } from '@/components/escape/Puzzles'
import { getPlayerId, getSavedName, saveName } from '@/hooks/useEscapeRoom'
import { useLang } from '@/lib/escape/i18n'

export default function EscapeHome() {
  const { t } = useLang()
  const router = useRouter()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => setName(getSavedName()), [])

  const create = async () => {
    if (!name.trim() || busy) return
    setBusy(true)
    setError('')
    saveName(name.trim())
    try {
      const res = await fetch('/api/escape', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ playerId: getPlayerId(), name: name.trim() }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      router.push(`/escape/${data.state.code}`)
    } catch (e) {
      setError(t((e as Error).message === 'no_store' ? 'ui.noStore' : 'ui.error'))
      setBusy(false)
    }
  }

  const join = async () => {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (!clean || !name.trim() || busy) return
    setBusy(true)
    setError('')
    saveName(name.trim())
    const res = await fetch(`/api/escape/${clean}/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ playerId: getPlayerId(), name: name.trim() }) }).catch(() => null)
    if (res?.ok) return router.push(`/escape/${clean}`)
    const data = await res?.json().catch(() => ({}))
    setError(t(res?.status === 404 ? 'ui.notFound' : data?.error === 'full' ? 'ui.full' : data?.error === 'no_store' ? 'ui.noStore' : 'ui.error'))
    setBusy(false)
  }

  return (
    <Backdrop>
      <Title />
      <div className="escape-panel w-full rounded-2xl p-6">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder={t('ui.name')} autoComplete="nickname" data-testid="name-input" />
        <button type="button" className={`${btn} mt-4 w-full`} disabled={!name.trim() || busy} onClick={create} data-testid="create-btn">{t('ui.create')}</button>
        <div className="my-4 flex items-center gap-3 text-xs uppercase tracking-widest text-amber-200/40"><span className="h-px flex-1 bg-amber-700/40" />{t('ui.or')}<span className="h-px flex-1 bg-amber-700/40" /></div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); join() }}>
          <input className={`${inputClass} font-mono uppercase tracking-[0.3em]`} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} placeholder={t('ui.code')} autoCapitalize="characters" autoComplete="off" data-testid="code-input" />
          <button type="submit" className={`${btn} shrink-0`} disabled={!code.trim() || !name.trim() || busy} data-testid="join-code-btn">{t('ui.joinBtn')}</button>
        </form>
        {error && <p className="mt-3 text-center text-sm text-red-300" data-testid="home-error">{error}</p>}
      </div>
      <p className="mt-6 text-center text-sm text-amber-200/60">{t('ui.players28')}<br />{t('ui.coop')}</p>
    </Backdrop>
  )
}
