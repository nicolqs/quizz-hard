'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { BackdropDef, ChamberDef } from '@/lib/escape/engine/types'
import type { View } from './props'
import { createPipeline, pickQuality } from './render'
import { glowTexture, paintedGlyph } from './textures'

interface Props {
  chamber: ChamberDef
  backdrop: BackdropDef
  image: HTMLImageElement
  depth: HTMLImageElement | null
  view: View
  onHotspot: (id: string) => void
  label: (id: string) => string
  paused: boolean
}

const FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D map;
uniform sampler2D depthMap;
uniform float hasDepth, time, aspect;
uniform vec2 pan;
uniform vec3 flames[8];
uniform int count;
void main() {
  vec2 uv = vUv;
  // Near things slide further than far ones as the view moves.
  if (hasDepth > 0.5) uv += (texture2D(depthMap, uv).r - 0.5) * pan;
  vec3 c = texture2D(map, uv).rgb;
  float gain = 1.0 + 0.015 * sin(time * 1.3);
  for (int i = 0; i < 8; i++) {
    if (i >= count) break;
    vec3 f = flames[i];
    vec2 d = (vUv - f.xy) * vec2(aspect, 1.0);
    float w = exp(-dot(d, d) / (f.z * f.z));
    float fi = float(i);
    float fl = sin(time * 11.0 + fi * 2.1) * 0.5 + sin(time * 23.7 + fi * 4.3) * 0.3 + sin(time * 5.1 + fi) * 0.2;
    gain += w * 0.2 * fl;
  }
  gl_FragColor = vec4(c * gain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/**
 * A chamber shown as one pre-rendered image instead of live 3D. The picture is
 * the room; on top of it run the things a still cannot do: firelight that
 * flickers, drifting dust, parallax as you look around, and the objects you
 * can tap. Game state and puzzles are exactly those of the live scene.
 */
export default function Backdrop({ chamber, backdrop, image, depth, view, onHotspot, label, paused }: Props) {
  const mount = useRef<HTMLDivElement>(null)
  const viewRef = useRef(view)
  const syncRef = useRef<() => void>(() => {})
  const cbRef = useRef({ onHotspot, label, paused })
  cbRef.current = { onHotspot, label, paused }
  const [hover, setHover] = useState<{ text: string; x: number; y: number } | null>(null)

  useEffect(() => {
    viewRef.current = view
    syncRef.current()
  }, [view])

  useEffect(() => {
    const el = mount.current!
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    } catch {
      return
    }
    const quality = pickQuality(renderer)
    const ratio = Math.min(window.devicePixelRatio, quality.maxRatio)
    renderer.setPixelRatio(ratio)
    // The picture is already graded: no second tone curve on top of it.
    renderer.toneMapping = THREE.NoToneMapping
    el.dataset.quality = quality.tier
    el.dataset.mode = 'image'
    const dom = renderer.domElement
    el.appendChild(dom)
    dom.style.touchAction = 'none'
    dom.style.display = 'block'
    dom.style.cursor = 'grab'

    const A = image.naturalWidth / image.naturalHeight
    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10)
    camera.position.z = 5

    const tex = new THREE.Texture(image)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
    tex.needsUpdate = true
    const dtex = depth ? new THREE.Texture(depth) : null
    if (dtex) dtex.needsUpdate = true
    const flames = backdrop.flames ?? []
    const uniforms = {
      map: { value: tex },
      depthMap: { value: dtex ?? tex },
      hasDepth: { value: dtex ? 1 : 0 },
      time: { value: 0 },
      aspect: { value: A },
      pan: { value: new THREE.Vector2() },
      flames: { value: Array.from({ length: 8 }, (_, i) => new THREE.Vector3(flames[i]?.x ?? 0, 1 - (flames[i]?.y ?? 0), flames[i]?.r ?? 0.18)) },
      count: { value: Math.min(flames.length, 8) },
    }
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(2 * A, 2),
      new THREE.ShaderMaterial({ uniforms, fragmentShader: FRAG, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }' }),
    )
    scene.add(plane)
    /** Image position (0..1, y down) to scene units. */
    const place = (x: number, y: number, z: number) => new THREE.Vector3((x * 2 - 1) * A, 1 - y * 2, z)

    // The clue paintings of this chamber, laid along the band the image leaves for them.
    const band = backdrop.frieze
    if (band) {
      chamber.paintings.forEach((p, i) => {
        const n = chamber.paintings.length
        const s = band.size * 2
        const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: paintedGlyph(p.glyph, p.color ?? '#2f6f8f'), transparent: true, opacity: 0.82, depthTest: false }))
        m.position.copy(place(band.x0 + ((i + 0.5) / n) * (band.x1 - band.x0), band.y + (i % 2) * (band.stagger ?? 0), 1))
        scene.add(m)
      })
    }

    // A glint on everything that can be examined.
    const glint = glowTexture('rgba(255,214,140,1)')
    const marks = chamber.hotspots.filter((h) => backdrop.spots[h.id]).map((h, i) => {
      const s = backdrop.spots[h.id]
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glint, blending: THREE.AdditiveBlending, transparent: true, depthTest: false }))
      sprite.position.copy(place(s.x, s.y, 2))
      scene.add(sprite)
      // Its name, always on show, so nobody has to guess what a glow is.
      const tag = document.createElement('div')
      tag.className = 'pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full border border-amber-500/40 bg-black/65 px-2 py-0.5 font-serif text-[0.7rem] text-amber-100 shadow sm:text-xs'
      tag.dataset.mark = h.id
      tag.textContent = cbRef.current.label(h.id)
      el.appendChild(tag)
      return { id: h.id, x: s.x, y: s.y, r: s.r ?? 0.07, sprite, phase: i * 1.3, done: false, tag }
    })
    syncRef.current = () => {
      const v = viewRef.current
      for (const m of marks) m.done = v.found.includes(m.id)
    }
    syncRef.current()

    const dustCount = 160
    const dustPos = new Float32Array(dustCount * 3)
    for (let i = 0; i < dustCount; i++) dustPos.set([(Math.random() * 2 - 1) * A, Math.random() * 2 - 1, 3], i * 3)
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: glowTexture('rgba(255,225,180,1)'), size: 7 * ratio, sizeAttenuation: false, transparent: true, opacity: 0.28, depthTest: false, blending: THREE.AdditiveBlending }))
    scene.add(dust)

    const pipeline = createPipeline(renderer, scene, camera, quality)

    // The view: a window onto the image that can slide and zoom a little.
    const look = { x: 0, y: 0, tx: 0, ty: 0, zoom: 1.12, mx: 0, my: 0 }
    let hw = 1, hh = 1
    const frameView = () => {
      const va = el.clientWidth / Math.max(el.clientHeight, 1)
      hh = Math.min(1, A / va) / look.zoom
      hw = hh * va
      const lx = Math.max(0, A - hw), ly = Math.max(0, 1 - hh)
      look.tx = THREE.MathUtils.clamp(look.tx, -lx, lx)
      look.ty = THREE.MathUtils.clamp(look.ty, -ly, ly)
      const cx = THREE.MathUtils.clamp(look.x + look.mx * 0.03, -lx, lx), cy = THREE.MathUtils.clamp(look.y + look.my * 0.02, -ly, ly)
      camera.left = cx - hw; camera.right = cx + hw; camera.top = cy + hh; camera.bottom = cy - hh
      camera.updateProjectionMatrix()
      uniforms.pan.value.set((cx / A) * 0.035, cy * 0.035)
    }
    const toImage = (clientX: number, clientY: number) => {
      const r = dom.getBoundingClientRect()
      const sx = camera.left + ((clientX - r.left) / r.width) * (camera.right - camera.left)
      const sy = camera.top - ((clientY - r.top) / r.height) * (camera.top - camera.bottom)
      return { x: (sx / A + 1) / 2, y: (1 - sy) / 2 }
    }
    const toScreen = (x: number, y: number) => {
      const r = dom.getBoundingClientRect()
      const p = place(x, y, 0)
      return { x: r.left + ((p.x - camera.left) / (camera.right - camera.left)) * r.width, y: r.top + ((camera.top - p.y) / (camera.top - camera.bottom)) * r.height }
    }
    const pick = (clientX: number, clientY: number) => {
      const p = toImage(clientX, clientY)
      let best: string | null = null, bestD = Infinity
      for (const m of marks) {
        const d = Math.hypot((p.x - m.x) * A, p.y - m.y)
        if (d < m.r && d < bestD) { bestD = d; best = m.id }
      }
      return best
    }

    const pointers = new Map<number, { x: number; y: number }>()
    let moved = 0, pinch = 0, lit: string | null = null
    const onDown = (e: PointerEvent) => {
      dom.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 1) moved = 0
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y) }
    }
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId)
      const r = dom.getBoundingClientRect()
      if (!prev) {
        if (e.pointerType !== 'mouse') return
        look.mx = ((e.clientX - r.left) / r.width) * 2 - 1
        look.my = -(((e.clientY - r.top) / r.height) * 2 - 1)
        if (cbRef.current.paused) return
        lit = pick(e.clientX, e.clientY)
        dom.style.cursor = lit ? 'pointer' : 'grab'
        setHover(lit ? { text: cbRef.current.label(lit), x: e.clientX, y: e.clientY } : null)
        return
      }
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        look.zoom = THREE.MathUtils.clamp(look.zoom * (d / Math.max(pinch, 1)), 1.05, 2.4)
        pinch = d
        moved += 10
        return
      }
      moved += Math.abs(dx) + Math.abs(dy)
      look.tx -= (dx / r.width) * 2 * hw
      look.ty += (dy / r.height) * 2 * hh
      dom.style.cursor = 'grabbing'
      setHover(null)
    }
    const onUp = (e: PointerEvent) => {
      const had = pointers.delete(e.pointerId)
      dom.style.cursor = 'grab'
      if (!had || pointers.size > 0 || moved >= 8 || cbRef.current.paused) return
      if (new URLSearchParams(location.search).has('spots')) { const p = toImage(e.clientX, e.clientY); console.log(`spot { x: ${p.x.toFixed(3)}, y: ${p.y.toFixed(3)} }`) }
      const id = pick(e.clientX, e.clientY)
      if (id) cbRef.current.onHotspot(id)
    }
    const onWheel = (e: WheelEvent) => { e.preventDefault(); look.zoom = THREE.MathUtils.clamp(look.zoom - e.deltaY * 0.0012, 1.05, 2.4) }
    const onKey = (e: KeyboardEvent) => {
      if (cbRef.current.paused) return
      if (e.key === 'ArrowLeft') look.tx -= 0.25
      if (e.key === 'ArrowRight') look.tx += 0.25
      if (e.key === 'ArrowUp') look.ty += 0.15
      if (e.key === 'ArrowDown') look.ty -= 0.15
    }
    const onLeave = () => { lit = null; setHover(null) }
    dom.addEventListener('pointerdown', onDown)
    dom.addEventListener('pointermove', onMove)
    dom.addEventListener('pointerup', onUp)
    dom.addEventListener('pointercancel', onUp)
    dom.addEventListener('pointerleave', onLeave)
    dom.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey)

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight
      renderer.setSize(w, h, false)
      pipeline.setSize(w, h, ratio)
      dom.style.width = '100%'
      dom.style.height = '100%'
      frameView()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()

    ;(window as unknown as Record<string, unknown>).__escapeScene = {
      ids: () => marks.map((m) => m.id),
      aim: (id: string) => {
        const m = marks.find((k) => k.id === id)
        if (!m) return null
        const p = place(m.x, m.y, 0)
        look.tx = look.x = p.x
        look.ty = look.y = p.y
        look.mx = look.my = 0
        frameView()
        look.x = look.tx
        look.y = look.ty
        frameView()
        return toScreen(m.x, m.y)
      },
    }

    let raf = 0, last = performance.now()
    const started = last
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const since = now - last
      if (since < (cbRef.current.paused ? 160 : quality.frameMs ?? 24)) return
      last = now
      const t = (now - started) / 1000, dt = Math.min(since / 1000, 0.1)
      // Ease towards where the hand left the view, with a slow breathing sway.
      look.x += (look.tx - look.x) * 0.14
      look.y += (look.ty - look.y) * 0.14
      const sx = Math.sin(t * 0.35) * 0.006, sy = Math.sin(t * 0.5) * 0.004
      look.x += sx; look.y += sy
      frameView()
      look.x -= sx; look.y -= sy
      uniforms.time.value = t
      const W = el.clientWidth, Hh = el.clientHeight
      for (const m of marks) {
        const p = place(m.x, m.y, 0)
        const sx = ((p.x - camera.left) / (camera.right - camera.left)) * W
        const sy = ((camera.top - p.y) / (camera.top - camera.bottom)) * Hh
        m.tag.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy + 14)}px) translateX(-50%)`
        m.tag.style.opacity = cbRef.current.paused ? '0' : m.done ? '0.35' : '1'
        m.tag.textContent = (m.done ? '✓ ' : '') + cbRef.current.label(m.id)
        const on = m.id === lit ? 1.7 : 1
        const pulse = 0.75 + Math.sin(t * 2.2 + m.phase) * 0.25
        m.sprite.scale.setScalar((m.done ? 0.05 : 0.085) * on * (0.9 + pulse * 0.2))
        m.sprite.material.opacity = (m.done ? 0.18 : 0.55) * pulse * on
      }
      const pos = dustGeo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < dustCount; i++) {
        let y = pos.getY(i) + dt * 0.012
        if (y > 1) y = -1
        pos.setY(i, y)
        pos.setX(i, pos.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.006)
      }
      pos.needsUpdate = true
      pipeline.render(t)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('keydown', onKey)
      syncRef.current = () => {}
      marks.forEach((m) => m.tag.remove())
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        mesh.geometry?.dispose?.()
        const m = mesh.material as THREE.Material | undefined
        if (m && !Array.isArray(m)) { for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose(); m.dispose() }
      })
      tex.dispose()
      dtex?.dispose()
      pipeline.dispose()
      renderer.dispose()
      dom.remove()
    }
    // Rebuilt per chamber; state changes go through syncRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chamber.id, image, depth])

  return (
    <div ref={mount} className="absolute inset-0 select-none" data-testid="escape-scene" data-chamber={chamber.id}>
      {hover && (
        <div className="pointer-events-none fixed z-20 -translate-x-1/2 -translate-y-[150%] whitespace-nowrap rounded border border-amber-500/40 bg-black/80 px-2.5 py-1 font-serif text-sm text-amber-100" style={{ left: hover.x, top: hover.y }}>
          {hover.text}
        </div>
      )}
    </div>
  )
}
