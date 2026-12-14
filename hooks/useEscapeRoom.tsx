'use client'

import { createRealtime, RealtimeProvider } from '@upstash/realtime/client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeEvents } from '@/lib/escape/engine/realtime'
import type { Action, PublicState } from '@/lib/escape/engine/types'
import { generatePlayerId } from '@/lib/utils'

const { useRealtime } = createRealtime<RealtimeEvents>()

export type RoomInfo = { code: string; status: string; players: string[] }
export type Phase = 'loading' | 'join' | 'ready' | 'not_found' | 'no_store' | 'error'
export type ActResult = { ok: boolean; error?: string; state?: PublicState }

/** One id per device, kept across refreshes: it is the player's seat. */
export function getPlayerId(): string {
  const KEY = 'escape.playerId'
  let id = window.localStorage.getItem(KEY)
  if (!id) {
    id = generatePlayerId('explorer')
    window.localStorage.setItem(KEY, id)
  }
  return id
}
export const getSavedName = () => (typeof window === 'undefined' ? '' : window.localStorage.getItem('escape.name') ?? '')
export const saveName = (name: string) => window.localStorage.setItem('escape.name', name)

function Listener({ code, onChange }: { code: string; onChange: () => void }) {
  useRealtime({ channels: [`escape-${code}`], events: ['room.changed'], onData: onChange })
  return null
}

/** Mounted only when the server says Upstash Realtime is configured. */
export function RealtimeBridge({ code, onChange }: { code: string; onChange: () => void }) {
  return (
    <RealtimeProvider api={{ url: '/api/escape/realtime', withCredentials: false }} maxReconnectAttempts={10}>
      <Listener code={code} onChange={onChange} />
    </RealtimeProvider>
  )
}

/**
 * The room as this player sees it. Changes arrive three ways: the response to
 * our own action, a realtime "room changed" nudge, and a slow poll that doubles
 * as the heartbeat and catches anything the first two missed (a phone waking
 * up, a dropped stream). A view is only applied if it is not older than the
 * one on screen.
 */
export function useEscapeRoom(code: string) {
  const [state, setState] = useState<PublicState | null>(null)
  const [info, setInfo] = useState<RoomInfo | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [offline, setOffline] = useState(false)
  // Server clock minus ours, so every device counts down to the same instant.
  const [skew, setSkew] = useState(0)
  const versionRef = useRef(0)
  const playerRef = useRef<string>('')

  const apply = useCallback((next: PublicState) => {
    if (next.version < versionRef.current) return
    versionRef.current = next.version
    setSkew(next.now - Date.now())
    setState(next)
    setPhase('ready')
  }, [])

  const refresh = useCallback(async () => {
    if (!playerRef.current) playerRef.current = getPlayerId()
    try {
      const res = await fetch(`/api/escape/${code}?player=${encodeURIComponent(playerRef.current)}`, { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (res.status === 404) return setPhase('not_found')
      if (data.error === 'no_store') return setPhase('no_store')
      if (!res.ok) throw new Error(String(res.status))
      setOffline(false)
      if (data.state) apply(data.state)
      else if (data.room) {
        setInfo(data.room)
        setPhase((p) => (p === 'ready' ? p : 'join'))
      }
    } catch {
      setOffline(true)
      setPhase((p) => (p === 'loading' ? 'error' : p))
    }
  }, [code, apply])

  const realtime = state?.realtime ?? false
  useEffect(() => {
    refresh()
    const id = window.setInterval(refresh, realtime ? 8000 : 2500)
    const wake = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
  }, [refresh, realtime])

  const post = useCallback(async (path: string, body: object): Promise<ActResult> => {
    try {
      const res = await fetch(`/api/escape/${code}/${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: playerRef.current || getPlayerId(), ...body }),
      })
      const data = await res.json().catch(() => ({}))
      if (data.state) apply(data.state)
      if (!res.ok) return { ok: false, error: data.error ?? 'server' }
      return { ok: data.result !== 'wrong', error: data.result === 'wrong' ? 'wrong' : undefined, state: data.state }
    } catch {
      setOffline(true)
      return { ok: false, error: 'network' }
    }
  }, [code, apply])

  const act = useCallback((action: Action) => post('action', { action }), [post])
  const join = useCallback((name: string) => {
    saveName(name)
    return post('join', { name })
  }, [post])

  return { state, info, phase, offline, skew, act, join, refresh }
}
