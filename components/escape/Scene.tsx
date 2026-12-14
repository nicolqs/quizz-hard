'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { ChamberDef } from '@/lib/escape/engine/types'
import { buildArchitecture, freeYaws } from './models/architecture'
import { buildProp, torch, type Prop, type View } from './props'
import { ceilingSurface, floorSurface, surfaceMaterial, wallSurface } from './materials'
import { bakeEnvironment, createPipeline, enableShadow, pickQuality, stepDown, type Pipeline } from './render'
import { glowTexture, paintedGlyph } from './textures'

const R = 4.7
const H = 4.6
const EYE = 1.65
const rad = THREE.MathUtils.degToRad

/** Where yaw degrees (clockwise from north) lands at a given radius. */
const at = (yaw: number, r: number, y = 0) => new THREE.Vector3(Math.sin(rad(yaw)) * r, y, -Math.cos(rad(yaw)) * r)

const DIST: Record<string, number> = { door: R - 0.42, passage: R - 0.42, niche: R - 0.18, starmap: R - 0.38, stele: R - 0.55, mirrors: R - 0.7 }

interface Props {
  chamber: ChamberDef
  view: View
  initialYaw: number
  onHotspot: (id: string) => void
  label: (id: string) => string
  paused: boolean
}

/**
 * One chamber, seen from its centre. The camera never walks: it turns, tilts
 * and zooms, which is what makes a round room read as a 360 degree panorama
 * and keeps every object reachable with one thumb on a phone.
 */
export default function Scene({ chamber, view, initialYaw, onHotspot, label, paused }: Props) {
  const mount = useRef<HTMLDivElement>(null)
  const viewRef = useRef(view)
  const syncRef = useRef<() => void>(() => {})
  const cbRef = useRef({ onHotspot, label, paused })
  cbRef.current = { onHotspot, label, paused }
  const [hover, setHover] = useState<{ text: string; x: number; y: number } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    viewRef.current = view
    syncRef.current()
  }, [view])

  useEffect(() => {
    const el = mount.current!
    const t0 = performance.now()
    const lap = (k: string) => (el.dataset[k] = String(Math.round(performance.now() - t0)))
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    } catch {
      setFailed(true)
      return
    }
    let quality = pickQuality(renderer)
    let ratio = Math.min(window.devicePixelRatio, quality.maxRatio)
    let slow = 0
    renderer.setPixelRatio(ratio)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.82
    renderer.shadowMap.enabled = quality.shadows > 0
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    // Nothing that casts a shadow moves most of the time: redraw them now and then.
    renderer.shadowMap.autoUpdate = false
    el.dataset.quality = quality.tier
    el.appendChild(renderer.domElement)
    renderer.domElement.style.touchAction = 'none'
    renderer.domElement.style.display = 'block'

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#050302')
    scene.fog = new THREE.FogExp2('#0a0603', 0.035)
    const camera = new THREE.PerspectiveCamera(66, 1, 0.05, 60)
    camera.position.set(0, EYE, 0)
    camera.rotation.order = 'YXZ'

    const seed = chamber.id.length * 131 + chamber.id.charCodeAt(0)
    const ts = quality.texScale
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, H, 96, 1, true),
      surfaceMaterial(wallSurface(chamber.theme.wall, chamber.theme.accent, seed, ts), { side: THREE.BackSide, normalScale: new THREE.Vector2(1.4, 1.4) }),
    )
    wall.position.y = H / 2
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 64), surfaceMaterial(floorSurface(seed + 1, ts), { normalScale: new THREE.Vector2(1.5, 1.5) }))
    floor.rotation.x = -Math.PI / 2
    const stars = chamber.theme.ceiling === 'stars'
    const ceil = ceilingSurface(chamber.theme.ceiling, seed + 2, ts)
    const ceiling = new THREE.Mesh(
      new THREE.CircleGeometry(R, 64),
      surfaceMaterial(ceil, { emissive: stars ? '#ffffff' : '#000000', emissiveMap: stars ? ceil.map : null, emissiveIntensity: stars ? 0.22 : 0 }),
    )
    ceiling.rotation.x = Math.PI / 2
    ceiling.position.y = H
    wall.receiveShadow = floor.receiveShadow = true
    scene.add(wall, floor, ceiling)
    lap('msSurfaces')

    for (const p of chamber.paintings) {
      const size = p.size ?? 0.6
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(size, size),
        new THREE.MeshStandardMaterial({ map: paintedGlyph(p.glyph, p.color ?? '#2f6f8f'), transparent: true, roughness: 0.9, depthWrite: false }),
      )
      mesh.position.copy(at(p.yaw, R - 0.07, p.y))
      mesh.rotation.y = -rad(p.yaw)
      scene.add(mesh)
    }

    // Fill light until the environment bake takes over (see below).
    const ambient = new THREE.AmbientLight('#ffd9a8', 0.38)
    const hemi = new THREE.HemisphereLight('#ffcf90', '#2a1608', 0.45)
    scene.add(ambient, hemi)
    // Light bounced off the ceiling: soft, shadowless, keeps the floor readable.
    const bounce = new THREE.PointLight(chamber.theme.light, 5, 10, 1.2)
    bounce.position.set(0, H - 0.5, 0)
    scene.add(bounce)
    // Torches go wherever the wall is emptiest, so they never sit behind a prop.
    const torchAt = freeYaws(chamber.hotspots.filter((h) => (h.dist ?? 9) > 4).map((h) => h.yaw), 5)
    const arch = buildArchitecture(chamber.theme, seed, R, H, quality, [...chamber.hotspots.map((h) => h.yaw), ...torchAt])
    scene.add(arch.group)
    const torches = torchAt.map((yaw) => {
      const t = torch(chamber.theme.light)
      t.group.position.copy(at(yaw, R - 0.1, 2.05))
      t.group.rotation.y = -rad(yaw)
      scene.add(t.group)
      return t
    })

    // Dust hanging in the torchlight.
    const dustCount = 220
    const dustPos = new Float32Array(dustCount * 3)
    for (let i = 0; i < dustCount; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * (R - 1)
      dustPos.set([Math.cos(a) * r, Math.random() * H, Math.sin(a) * r], i * 3)
    }
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: glowTexture('rgba(255,220,170,1)'), size: 0.035, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }))
    scene.add(dust)

    const props: { prop: Prop; id: string; index: number }[] = chamber.hotspots.map((hs, index) => {
      const prop = buildProp(hs, index)
      const kind = hs.prop.split(':')[0]
      prop.group.position.copy(at(hs.yaw, hs.dist ?? DIST[kind] ?? R - 0.95, hs.y ?? 0))
      prop.group.rotation.y = -rad(hs.yaw)
      prop.group.scale.setScalar(hs.scale ?? 1.12)
      prop.group.traverse((o) => (o.userData.hotspot = hs.id))
      scene.add(prop.group)
      return { prop, id: hs.id, index }
    })
    let shadowsDirty = 2
    syncRef.current = () => {
      props.forEach(({ prop, index }) => prop.sync?.(viewRef.current, chamber.hotspots[index]))
      // Something opened, turned or lit: shadows follow for the next few seconds.
      shadowsDirty = 120
    }
    syncRef.current()

    // Solid things cast and catch shadows; glows, beams and glass do not.
    for (const { prop } of props) {
      prop.group.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        if (mats.some((m) => m.transparent || (m as THREE.MeshBasicMaterial).isMeshBasicMaterial)) return
        mesh.castShadow = mesh.receiveShadow = true
      })
    }
    // The torches nearest the middle of the props throw the shadows.
    torches.slice(0, quality.shadows).forEach((t) => enableShadow(t.light, quality.shadowSize))

    lap('msProps')
    // Bake the lit room into an environment map: real reflections for gold and
    // bounced torchlight for stone. The flat fill lights then step back.
    for (const tc of torches) tc.light.intensity = 7
    const envRT = bakeEnvironment(renderer, scene, new THREE.Vector3(0, EYE, 0), quality.tier === 'low' ? 64 : 256)
    scene.environment = envRT.texture
    scene.environmentIntensity = 0.7
    ambient.intensity = 0.1
    hemi.intensity = 0.12

    // The cheapest tier keeps two real torch lights; the bake carries the rest.
    if (quality.tier === 'low') {
      torches.slice(2).forEach((tc) => (tc.light.visible = false))
      bounce.visible = false
      arch.group.traverse((o) => { if ((o as THREE.Light).isLight) o.visible = false })
      scene.environmentIntensity = 1.5
    }
    lap('msBake')
    let pipeline: Pipeline = createPipeline(renderer, scene, camera, quality)

    // Looking around.
    const look = { yaw: rad(initialYaw), pitch: 0.06, vyaw: 0, vpitch: 0, fov: 66 }
    const pointers = new Map<number, { x: number; y: number }>()
    let moved = 0
    let pinch = 0
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const targets = props.map((p) => p.prop.group)

    const pick = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect()
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      const hit = ray.intersectObjects(targets, true).find((h) => !(h.object instanceof THREE.Sprite) && h.object.userData.hotspot)
      return hit ? (hit.object.userData.hotspot as string) : null
    }

    let lit: string | null = null
    const highlight = (id: string | null) => {
      if (id === lit) return
      for (const { prop, id: pid } of props) {
        const on = pid === id
        if (pid !== id && pid !== lit) continue
        prop.group.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
          if (!m || !('emissive' in m) || !m.emissive) return
          if (on) {
            m.userData.base ??= { color: m.emissive.getHex(), intensity: m.emissiveIntensity }
            if (m.userData.base.color === 0) { m.emissive.setHex(0x8a5a1a); m.emissiveIntensity = 0.55 }
          } else if (m.userData.base && m.userData.base.color === 0) {
            m.emissive.setHex(0)
            m.emissiveIntensity = m.userData.base.intensity
          }
        })
      }
      lit = id
    }

    const dom = renderer.domElement
    const onDown = (e: PointerEvent) => {
      dom.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 1) moved = 0
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        pinch = Math.hypot(a.x - b.x, a.y - b.y)
      }
    }
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) {
        if (e.pointerType === 'mouse' && !cbRef.current.paused) {
          const id = pick(e.clientX, e.clientY)
          highlight(id)
          dom.style.cursor = id ? 'pointer' : 'grab'
          setHover(id ? { text: cbRef.current.label(id), x: e.clientX, y: e.clientY } : null)
        }
        return
      }
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        look.fov = THREE.MathUtils.clamp(look.fov * (pinch / Math.max(d, 1)), 38, 82)
        pinch = d
        moved += 10
        return
      }
      moved += Math.abs(dx) + Math.abs(dy)
      // Grab the world and pull it: drag left to look right.
      const k = (look.fov / 66) * 0.0042
      look.yaw -= dx * k
      look.pitch = THREE.MathUtils.clamp(look.pitch + dy * k, -1.1, 1.25)
      look.vyaw = -dx * k
      look.vpitch = dy * k
      dom.style.cursor = 'grabbing'
      setHover(null)
    }
    const onUp = (e: PointerEvent) => {
      const had = pointers.delete(e.pointerId)
      dom.style.cursor = 'grab'
      if (!had || pointers.size > 0) return
      if (moved < 8 && !cbRef.current.paused) {
        const id = pick(e.clientX, e.clientY)
        if (id) cbRef.current.onHotspot(id)
      }
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      look.fov = THREE.MathUtils.clamp(look.fov + e.deltaY * 0.03, 38, 82)
    }
    const onKey = (e: KeyboardEvent) => {
      if (cbRef.current.paused) return
      if (e.key === 'ArrowLeft') look.vyaw = -0.04
      if (e.key === 'ArrowRight') look.vyaw = 0.04
      if (e.key === 'ArrowUp') look.vpitch = 0.03
      if (e.key === 'ArrowDown') look.vpitch = -0.03
    }
    dom.addEventListener('pointerdown', onDown)
    dom.addEventListener('pointermove', onMove)
    dom.addEventListener('pointerup', onUp)
    dom.addEventListener('pointercancel', onUp)
    dom.addEventListener('pointerleave', () => { highlight(null); setHover(null) })
    dom.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey)

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight
      renderer.setSize(w, h, false)
      pipeline.setSize(w, h, ratio)
      dom.style.width = '100%'
      dom.style.height = '100%'
      camera.aspect = w / Math.max(h, 1)
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()

    // For the end-to-end test: turn to an object and report where it is on screen.
    ;(window as unknown as Record<string, unknown>).__escapeScene = {
      ids: () => props.map((p) => p.id),
      aim: (id: string, pitch?: number) => {
        const hs = chamber.hotspots.find((h) => h.id === id)
        if (!hs) return null
        look.yaw = rad(hs.yaw)
        look.vyaw = look.vpitch = 0
        const box = new THREE.Box3().setFromObject(props.find((p) => p.id === id)!.prop.group)
        const c = box.getCenter(new THREE.Vector3())
        look.pitch = Math.atan2(c.y - EYE, Math.hypot(c.x, c.z))
        if (pitch !== undefined) look.pitch = rad(pitch)
        apply()
        const v = c.project(camera)
        const rect = dom.getBoundingClientRect()
        return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height }
      },
    }

    // A slow breath in the view, so the room never sits frozen.
    let sway = 0
    function apply() {
      camera.rotation.set(look.pitch + Math.sin(sway * 0.5) * 0.004, -look.yaw + Math.sin(sway * 0.35) * 0.006, Math.sin(sway * 0.27) * 0.0025)
      // Portrait phones get a wider vertical field so the room is not a slit.
      camera.fov = camera.aspect < 1 ? Math.min(look.fov * 1.25, 95) : look.fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }

    // Capped at ~40 frames a second, and a slow idle while a panel covers the
    // room: torchlight does not need 120Hz, and phones last the full hour.
    let raf = 0
    let last = performance.now()
    const started = last
    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame)
      const since = nowMs - last
      if (since < (cbRef.current.paused ? 160 : quality.frameMs ?? 24)) return
      last = nowMs
      const dt = Math.min(since / 1000, 0.1)
      const t = (nowMs - started) / 1000
      if (pointers.size === 0) {
        look.yaw += look.vyaw
        look.pitch = THREE.MathUtils.clamp(look.pitch + look.vpitch, -1.1, 1.25)
        look.vyaw *= 0.9
        look.vpitch *= 0.9
      }
      sway = t
      apply()
      for (const tc of torches) {
        const f = 0.82 + Math.sin(t * 11 + tc.phase) * 0.08 + Math.sin(t * 23.7 + tc.phase * 2) * 0.06 + (Math.random() - 0.5) * 0.08
        tc.light.intensity = 7 * f
        tc.flame.scale.set(0.8 * f, 1.15 * f, 1)
        tc.flame.position.y = 0.62 + (f - 0.8) * 0.2
        tc.core.scale.setScalar(0.34 * f)
      }
      const pos = dustGeo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < dustCount; i++) {
        let y = pos.getY(i) + dt * 0.035
        if (y > H) y = 0
        pos.setY(i, y)
        pos.setX(i, pos.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.02)
      }
      pos.needsUpdate = true
      for (const { prop } of props) prop.tick?.(dt, t)
      arch.tick(t)
      if (shadowsDirty > 0) {
        shadowsDirty--
        renderer.shadowMap.needsUpdate = true
      }
      const before = performance.now()
      pipeline.render(t)
      // A device that cannot keep up first loses the film effects and shadows,
      // then pixels, rather than turning into a slideshow.
      el.dataset.msFrame = String(Math.round(performance.now() - before))
      slow = performance.now() - before > 30 ? slow + 1 : 0
      if (slow > 20) {
        slow = 0
        if (quality.tier !== 'low') {
          quality = stepDown(quality)
          el.dataset.quality = quality.tier
          pipeline.dispose()
          pipeline = createPipeline(renderer, scene, camera, quality)
          torches.forEach((tc, i) => (tc.light.castShadow = i < quality.shadows))
          renderer.shadowMap.enabled = quality.shadows > 0
          scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m)) m.needsUpdate = true })
          ratio = Math.min(ratio, quality.maxRatio)
          renderer.setPixelRatio(ratio)
          resize()
        } else if (ratio > 0.5) {
          ratio = Math.max(0.5, ratio * 0.7)
          renderer.setPixelRatio(ratio)
          resize()
        }
      }
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('keydown', onKey)
      syncRef.current = () => {}
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        mesh.geometry?.dispose?.()
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
        for (const m of mats) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose()
          m.dispose()
        }
      })
      pipeline.dispose()
      envRT.dispose()
      renderer.dispose()
      dom.remove()
    }
    // The scene is rebuilt per chamber; state changes go through syncRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chamber.id])

  return (
    <div ref={mount} className="absolute inset-0 select-none" data-testid="escape-scene" data-chamber={chamber.id}>
      {failed && <div className="absolute inset-0 grid place-items-center p-8 text-center text-amber-200">WebGL is not available on this device.</div>}
      {hover && (
        <div className="pointer-events-none fixed z-20 -translate-x-1/2 -translate-y-[150%] whitespace-nowrap rounded border border-amber-500/40 bg-black/80 px-2.5 py-1 font-serif text-sm text-amber-100" style={{ left: hover.x, top: hover.y }}>
          {hover.text}
        </div>
      )}
    </div>
  )
}
