import * as THREE from 'three'
import { columnSurface, stoneMaterial, surfaceMaterial } from '../materials'
import { glowTexture } from '../textures'
import type { Quality } from '../render'

// The fixed stonework of a chamber: engaged papyrus columns, the ring beam
// they carry, the cavetto cornice, the skirting course, and one shaft of
// daylight from an air well. None of it is interactive.

const rad = THREE.MathUtils.degToRad
const at = (yaw: number, r: number, y = 0) => new THREE.Vector3(Math.sin(rad(yaw)) * r, y, -Math.cos(rad(yaw)) * r)
const lathe = (pts: [number, number][], m: THREE.Material, seg = 40) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m)

/** The `count` directions furthest from everything in `taken` and from each other. */
export function freeYaws(taken: number[], count: number, crowd = 3.2, minGap = 0) {
  const gap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)
  const picked: number[] = []
  for (let n = 0; n < count; n++) {
    let best = 0, bestScore = -1
    for (let yaw = 0; yaw < 360; yaw += 2.5) {
      const score = Math.min(...taken.map((t) => gap(yaw, t)), ...picked.map((p) => gap(yaw, p) / crowd), 999)
      if (score > bestScore) { bestScore = score; best = yaw }
    }
    if (bestScore < minGap) break
    picked.push(best)
  }
  return picked
}

function column(H: number, mat: THREE.Material, plain: THREE.Material) {
  const g = new THREE.Group()
  const top = H - 0.32
  // Profile from the floor up; the texture's v follows it.
  const shaft = lathe([
    [0.0, 0], [0.4, 0], [0.4, 0.1], [0.34, 0.16], [0.29, 0.2],
    [0.27, 1.2], [0.255, top - 1.15], [0.26, top - 1.0],
    [0.27, top - 0.92], [0.31, top - 0.7], [0.4, top - 0.42], [0.52, top - 0.2], [0.55, top - 0.12], [0.5, top - 0.1],
  ], mat, 36)
  const abacus = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.62), plain)
  abacus.position.y = top - 0.03
  g.add(shaft, abacus)
  return g
}

export interface Architecture {
  group: THREE.Group
  tick: (t: number) => void
}

export function buildArchitecture(theme: { accent: string; light: string }, seed: number, R: number, H: number, quality: Quality, blocked: number[]): Architecture {
  const g = new THREE.Group()
  const plain = stoneMaterial('#b9965f', 0.92, 2)
  const dark = stoneMaterial('#8a6c44', 0.95, 3)

  // Columns stand just off the wall, only where they hide nothing.
  const colMat = surfaceMaterial(columnSurface(theme.accent, seed + 40, quality.texScale), { normalScale: new THREE.Vector2(1.3, 1.3) })
  const yaws = freeYaws(blocked, 4, 2.2, 15)
  for (const yaw of yaws) {
    const c = column(H, colMat, plain)
    c.position.copy(at(yaw, R - 0.62))
    c.rotation.y = -rad(yaw)
    g.add(c)
  }

  // Ring beam on the columns, cavetto cornice above the frieze, skirting below.
  const beam = lathe([[R - 1.0, H - 0.32], [R - 1.0, H - 0.02], [R - 0.2, H - 0.02], [R - 0.2, H - 0.32], [R - 1.0, H - 0.32]], dark, 72)
  const cornice = lathe([[R + 0.02, H - 0.95], [R - 0.05, H - 0.9], [R - 0.07, H - 0.72], [R - 0.14, H - 0.5], [R - 0.3, H - 0.36], [R - 0.32, H - 0.3]], plain, 96)
  const skirt = lathe([[R - 0.2, 0], [R - 0.2, 0.1], [R - 0.11, 0.14], [R - 0.07, 0.32], [R + 0.02, 0.34]], dark, 96)
  g.add(beam, cornice, skirt)

  // An air well in the ceiling lets one blade of daylight into the room.
  const [wy] = freeYaws([...blocked, ...yaws], 1, 3)
  const wellAt = at(wy ?? 200, R * 0.56, H)
  const well = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.62), new THREE.MeshBasicMaterial({ color: '#06080c' }))
  well.position.copy(wellAt).setY(H + 0.2)
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ color: '#dfeaff', toneMapped: false }))
  sky.rotation.x = Math.PI / 2
  sky.position.copy(wellAt).setY(H - 0.005)
  const rim = lathe([[0.36, 0], [0.36, 0.08], [0.48, 0.08], [0.48, 0]], dark, 4)
  rim.rotation.y = Math.PI / 4
  rim.position.copy(wellAt).setY(H - 0.08)
  g.add(well, sky, rim)

  // The shaft itself: nested translucent cones, brightest along the core.
  const target = at(wy ?? 200, R * 0.3, 0)
  const dir = target.clone().sub(wellAt)
  const len = dir.length()
  const shafts: THREE.Mesh[] = []
  const fade = shaftTexture()
  for (const [r0, r1, o] of [[0.18, 0.5, 0.022], [0.12, 0.34, 0.03], [0.07, 0.18, 0.04]] as const) {
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(r0, r1, len, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: '#cfe0ff', map: fade, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    )
    cone.position.copy(wellAt).add(dir.clone().multiplyScalar(0.5))
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize())
    cone.userData.base = o
    shafts.push(cone)
    g.add(cone)
  }
  const pool = new THREE.SpotLight('#ffe6bf', 16, len + 2, 0.24, 0.7, 1.2)
  pool.position.copy(wellAt)
  pool.target.position.copy(target)
  g.add(pool, pool.target)
  const spot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(210,225,255,0.5)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.2 }))
  spot.scale.set(2.2, 0.7, 1)
  spot.position.copy(target).setY(0.05)
  g.add(spot)

  g.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && !(m.material as THREE.Material).transparent && !(m.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) m.castShadow = m.receiveShadow = true
  })
  return {
    group: g,
    // Dust drifting through the beam makes it breathe.
    tick: (t) => shafts.forEach((s, i) => ((s.material as THREE.MeshBasicMaterial).opacity = s.userData.base * (0.85 + Math.sin(t * 0.5 + i * 1.7) * 0.15))),
  }
}

/** Bright at the well, gone by the floor, soft at the edges of the cone. */
function shaftTexture() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.6, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
