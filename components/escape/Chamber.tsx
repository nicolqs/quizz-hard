'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import type { ChamberDef } from '@/lib/escape/engine/types'
import { loadScans } from './materials'
import type { View } from './props'

const Scene = dynamic(() => import('./Scene'), { ssr: false })
const Backdrop = dynamic(() => import('./Backdrop'), { ssr: false })

interface Props {
  chamber: ChamberDef
  view: View
  initialYaw: number
  onHotspot: (id: string) => void
  label: (id: string) => string
  paused: boolean
}

const EXT = ['webp', 'jpg', 'png']
const load = (base: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const next = (i: number) => {
      if (i >= EXT.length) return done(null)
      const img = new Image()
      img.onload = () => done(img)
      img.onerror = () => next(i + 1)
      img.src = `${base}.${EXT[i]}`
    }
    next(0)
  })

type Art = { id: string; image: HTMLImageElement | null; depth: HTMLImageElement | null }

/**
 * Shows a chamber from its pre-rendered image when one has been added under
 * public/escape/pano/, and as live 3D when not (or with ?live in the address).
 */
export default function Chamber(props: Props) {
  const { chamber } = props
  const [art, setArt] = useState<Art | null>(null)

  useEffect(() => {
    let alive = true
    const b = chamber.backdrop
    if (!b || new URLSearchParams(location.search).has('live')) {
      loadScans().then(() => alive && setArt({ id: chamber.id, image: null, depth: null }))
      return () => { alive = false }
    }
    Promise.all([load(b.src), load(`${b.src}-depth`)]).then(async ([image, depth]) => {
      if (!image) await loadScans()
      if (alive) setArt({ id: chamber.id, image, depth })
    })
    return () => { alive = false }
    // Once per chamber: the definition object is rebuilt on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chamber.id])

  if (!art || art.id !== chamber.id) return <div className="absolute inset-0 bg-[#050302]" />
  if (art.image && chamber.backdrop) return <Backdrop {...props} backdrop={chamber.backdrop} image={art.image} depth={art.depth} />
  return <Scene {...props} />
}
