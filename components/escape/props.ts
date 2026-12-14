import * as THREE from 'three'
import type { Hotspot, PublicState } from '@/lib/escape/engine/types'
import { glowTexture, starDiscTexture, steleTexture } from './textures'

// Every object in the chambers, built from primitives. A prop sits with its
// feet on the floor and its face towards +Z (the scene turns it to the centre
// of the room). `sync` snaps it to the shared game state; `tick` animates.

export type View = Pick<PublicState, 'found' | 'solved' | 'unlocked' | 'progress' | 'inventory' | 'status'>
export interface Prop {
  group: THREE.Group
  sync?: (view: View, hs: Hotspot) => void
  tick?: (dt: number, t: number) => void
}

const stone = (color = '#b89868', roughness = 0.92) => new THREE.MeshStandardMaterial({ color, roughness })
// No environment map in a tomb, so a true metal would render black: gold is
// faked with a bright, slightly glowing dielectric.
const gold = () => new THREE.MeshStandardMaterial({ color: '#f0bc48', roughness: 0.38, metalness: 0.25, emissive: '#7a4a00', emissiveIntensity: 0.55 })
const dark = () => new THREE.MeshBasicMaterial({ color: '#050302' })

function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
  mesh.position.set(x, y, z)
  return mesh
}
function cyl(rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 20) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m)
  mesh.position.set(x, y, z)
  return mesh
}
function ball(r: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m)
  mesh.position.set(x, y, z)
  return mesh
}
function lathe(points: [number, number][], m: THREE.Material) {
  return new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 24), m)
}
function glow(color: string, size: number) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(color), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
  s.scale.setScalar(size)
  return s
}
/** Moves a number towards a target a little each frame. */
const ease = (cur: number, target: number, dt: number, rate = 3) => cur + (target - cur) * Math.min(1, dt * rate)

function scarab() {
  const g = new THREE.Group()
  const m = new THREE.MeshStandardMaterial({ color: '#2fb5a8', roughness: 0.3, metalness: 0.3, emissive: '#0a4a44', emissiveIntensity: 0.6 })
  const body = ball(0.07, m)
  body.scale.set(1, 0.5, 1.35)
  g.add(body, ball(0.035, m, 0, 0, 0.09))
  return g
}

function doorway(open: boolean): Prop {
  const g = new THREE.Group()
  const frame = stone('#c9a873')
  g.add(box(0.5, 3.1, 0.6, frame, -1.15, 1.55, 0), box(0.5, 3.1, 0.6, frame, 1.15, 1.55, 0), box(3.2, 0.55, 0.7, frame, 0, 3.3, 0))
  g.add(box(1.8, 2.9, 0.1, dark(), 0, 1.45, -0.6))
  const light = glow('rgba(255,190,110,0.9)', 2.4)
  light.position.set(0, 1.25, -0.4)
  g.add(light)
  const disc = cyl(0.3, 0.3, 0.06, gold(), 0, 3.32, 0.37)
  disc.rotation.x = Math.PI / 2
  g.add(disc)
  const slab = new THREE.Group()
  slab.add(box(1.8, 2.95, 0.28, stone('#a5865a'), 0, 1.48, 0))
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 10, 32), gold())
  ring.scale.set(0.62, 1.25, 1)
  ring.position.set(0, 1.75, 0.15)
  slab.add(ring)
  for (let i = 0; i < 5; i++) slab.add(box(0.2, 0.14, 0.03, stone('#7a6142'), 0, 2.07 - i * 0.16, 0.15))
  g.add(slab)
  let target = open ? -3.1 : 0
  slab.position.y = target
  light.material.opacity = open ? 1 : 0
  return {
    group: g,
    sync: (view, hs) => {
      const isOpen = hs.action.type === 'door' && view.unlocked.includes(hs.action.to)
      target = isOpen ? -3.1 : 0
      ;(disc.material as THREE.MeshStandardMaterial).emissiveIntensity = isOpen ? 2.2 : 0.3
    },
    tick: (dt, t) => {
      // A grinding crawl, with a shudder while the stone is moving.
      const moving = Math.abs(slab.position.y - target) > 0.01
      slab.position.y = ease(slab.position.y, target, dt, 1.3)
      slab.position.x = moving ? Math.sin(t * 60) * 0.008 : 0
      light.material.opacity = ease(light.material.opacity, target < 0 ? 0.9 + Math.sin(t * 7) * 0.1 : 0, dt, 1.5)
    },
  }
}

function urn(): Prop {
  const g = new THREE.Group()
  const body = lathe([[0, 0], [0.22, 0], [0.42, 0.35], [0.46, 0.7], [0.3, 1.05], [0.2, 1.15], [0.27, 1.28], [0.22, 1.3]], new THREE.MeshStandardMaterial({ color: '#a4552f', roughness: 0.85, side: THREE.DoubleSide }))
  const band = cyl(0.47, 0.47, 0.08, new THREE.MeshStandardMaterial({ color: '#2a2018', roughness: 0.8 }), 0, 0.68, 0)
  const pivot = new THREE.Group()
  pivot.add(body, band)
  g.add(pivot)
  let tipped = 0
  return {
    group: g,
    sync: (v, hs) => { tipped = v.found.includes(hs.id) ? 1 : 0 },
    tick: (dt) => { pivot.rotation.z = ease(pivot.rotation.z, tipped * -1.35, dt); pivot.position.y = ease(pivot.position.y, tipped * 0.4, dt) },
  }
}

function basket(): Prop {
  const g = new THREE.Group()
  const straw = new THREE.MeshStandardMaterial({ color: '#b48a3e', roughness: 1 })
  g.add(cyl(0.48, 0.36, 0.6, straw, 0, 0.3, 0))
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.39 + i * 0.03, 0.02, 6, 24), new THREE.MeshStandardMaterial({ color: '#7a5a24', roughness: 1 }))
    r.rotation.x = Math.PI / 2
    r.position.y = 0.1 + i * 0.16
    g.add(r)
  }
  const cloth = cyl(0.44, 0.47, 0.1, new THREE.MeshStandardMaterial({ color: '#c9bfa4', roughness: 1 }), 0, 0.62, 0)
  g.add(cloth)
  let off = 0
  return {
    group: g,
    sync: (v, hs) => { off = v.found.includes(hs.id) ? 1 : 0 },
    tick: (dt) => { cloth.position.x = ease(cloth.position.x, off * 0.6, dt); cloth.position.y = ease(cloth.position.y, 0.62 - off * 0.57, dt); cloth.rotation.z = ease(cloth.rotation.z, off * -0.3, dt) },
  }
}

function flagstone(): Prop {
  const g = new THREE.Group()
  const slab = box(0.95, 0.07, 0.95, stone('#9a8058'), 0, 0.045, 0)
  slab.rotation.y = 0.2
  g.add(box(0.8, 0.02, 0.8, dark(), 0, 0.012, 0), slab)
  let lifted = 0
  return {
    group: g,
    sync: (v, hs) => { lifted = v.found.includes(hs.id) ? 1 : 0 },
    tick: (dt) => { slab.position.x = ease(slab.position.x, lifted * 0.75, dt); slab.rotation.z = ease(slab.rotation.z, lifted * 0.12, dt) },
  }
}

function niche(): Prop {
  const g = new THREE.Group()
  const frame = stone('#c9a873')
  g.add(box(0.9, 0.12, 0.3, frame, 0, 0.72, -0.1), box(0.9, 0.12, 0.3, frame, 0, 0, -0.1), box(0.12, 0.72, 0.3, frame, -0.42, 0.36, -0.1), box(0.12, 0.72, 0.3, frame, 0.42, 0.36, -0.1))
  g.add(box(0.75, 0.62, 0.05, dark(), 0, 0.36, -0.2))
  // A cracked oil lamp: something to look at that is not the answer.
  g.add(cyl(0.12, 0.08, 0.1, new THREE.MeshStandardMaterial({ color: '#7a4a2a', roughness: 0.9 }), -0.12, 0.11, -0.05))
  return { group: g }
}

function chest(): Prop {
  const g = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: '#5a3a1e', roughness: 0.8 })
  g.add(box(1.3, 0.7, 0.8, wood, 0, 0.35, 0))
  for (const x of [-0.6, 0.6]) g.add(box(0.08, 0.72, 0.82, gold(), x, 0.36, 0))
  const lid = new THREE.Group()
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.3, 20, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#5a3a1e', roughness: 0.8, side: THREE.DoubleSide }))
  top.rotation.z = Math.PI / 2
  lid.add(top)
  lid.position.set(0, 0.7, -0.4)
  top.position.set(0, 0, 0.4)
  g.add(lid)
  for (let i = 0; i < 4; i++) {
    const ring = cyl(0.11, 0.11, 0.06, gold(), -0.39 + i * 0.26, 0.38, 0.42)
    ring.rotation.x = Math.PI / 2
    g.add(ring)
  }
  const shine = glow('rgba(255,200,90,0.9)', 1.6)
  shine.position.set(0, 0.9, 0)
  shine.material.opacity = 0
  g.add(shine)
  let open = 0
  return {
    group: g,
    sync: (v) => { open = v.solved.includes('sunlock') ? 1 : 0 },
    tick: (dt) => { lid.rotation.x = ease(lid.rotation.x, open * -1.2, dt, 2); shine.material.opacity = ease(shine.material.opacity, open * 0.7, dt) },
  }
}

function altar(): Prop {
  const g = new THREE.Group()
  g.add(box(1.5, 0.9, 0.8, stone('#b3915f'), 0, 0.45, 0), box(1.7, 0.12, 0.95, stone('#cdb07a'), 0, 0.96, 0))
  const beetles: THREE.Group[] = []
  for (let i = 0; i < 4; i++) {
    const x = -0.51 + i * 0.34
    const socket = cyl(0.1, 0.1, 0.02, dark(), x, 1.025, 0.1)
    const b = scarab()
    b.position.set(x, 1.06, 0.1)
    b.visible = false
    beetles.push(b)
    g.add(socket, b)
  }
  const drawer = box(0.9, 0.3, 0.5, stone('#8f7248'), 0, 0.45, 0.2)
  g.add(drawer)
  let open = 0
  return {
    group: g,
    sync: (v) => { open = v.solved.includes('scarabs') ? 1 : 0; beetles.forEach((b) => (b.visible = open === 1)) },
    tick: (dt) => { drawer.position.z = ease(drawer.position.z, 0.2 + open * 0.45, dt, 1.5) },
  }
}

function stele(seed: number): Prop {
  const g = new THREE.Group()
  const face = new THREE.MeshStandardMaterial({ map: steleTexture(seed), roughness: 0.9 })
  const side = stone('#b3915f')
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1, 1.7, 0.22), [side, side, side, side, face, side])
  slab.position.y = 0.95
  // Slightly thinner than the slab, so the two faces never fight for the same depth.
  const cap = cyl(0.5, 0.5, 0.2, side, 0, 1.8, 0, 24)
  cap.rotation.x = Math.PI / 2
  g.add(slab, cap, box(1.3, 0.14, 0.5, side, 0, 0.07, 0))
  return { group: g }
}

function scales(): Prop {
  const g = new THREE.Group()
  const m = gold()
  g.add(cyl(0.3, 0.42, 0.15, stone('#8f7248'), 0, 0.075, 0), cyl(0.05, 0.06, 1.9, m, 0, 1.05, 0), ball(0.1, m, 0, 2.05, 0))
  const beam = new THREE.Group()
  beam.position.y = 1.9
  beam.add(box(1.8, 0.06, 0.06, m))
  for (const x of [-0.85, 0.85]) {
    beam.add(cyl(0.008, 0.008, 0.7, m, x, -0.35, 0, 6))
    beam.add(cyl(0.3, 0.2, 0.06, m, x, -0.72, 0))
  }
  const heart = ball(0.13, new THREE.MeshStandardMaterial({ color: '#8f2a22', roughness: 0.5 }), -0.85, -0.6, 0)
  const feather = box(0.05, 0.4, 0.14, new THREE.MeshStandardMaterial({ color: '#f1e8d0', roughness: 0.7 }), 0.85, -0.5, 0)
  beam.add(heart, feather)
  g.add(beam)
  let level = 0
  return {
    group: g,
    sync: (v) => { level = v.solved.includes('scales') ? 1 : 0 },
    tick: (dt, t) => { beam.rotation.z = ease(beam.rotation.z, level ? 0 : 0.22 + Math.sin(t * 0.8) * 0.015, dt, 2) },
  }
}

const GOD_INDEX: Record<string, number> = { ra: 0, anubis: 1, horus: 2, thoth: 3 }

function statue(god: string, hs: Hotspot): Prop {
  const g = new THREE.Group()
  g.add(box(1, 0.4, 1, stone('#8f7248'), 0, 0.2, 0))
  const turn = new THREE.Group()
  turn.position.y = 0.4
  const skin = god === 'anubis' ? new THREE.MeshStandardMaterial({ color: '#26232b', roughness: 0.45 }) : stone('#b08a52', 0.7)
  const au = gold()
  turn.add(cyl(0.26, 0.36, 1.25, skin, 0, 0.62, 0, 8), box(0.82, 0.22, 0.4, skin, 0, 1.3, 0), box(0.84, 0.1, 0.42, au, 0, 1.2, 0))
  turn.add(box(0.5, 0.7, 0.3, new THREE.MeshStandardMaterial({ color: '#e8dcc0', roughness: 0.8 }), 0, 0.4, 0.08))
  const head = new THREE.Group()
  head.position.y = 1.62
  head.add(ball(0.2, skin))
  if (god === 'ra' || god === 'horus') {
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 8), au)
    beak.rotation.x = Math.PI / 2 + 0.5
    beak.position.set(0, -0.04, 0.24)
    head.add(beak)
  }
  if (god === 'ra') {
    const disc = cyl(0.26, 0.26, 0.05, new THREE.MeshStandardMaterial({ color: '#ff8a2a', emissive: '#c24a00', emissiveIntensity: 1.2, roughness: 0.4 }), 0, 0.42, 0)
    disc.rotation.x = Math.PI / 2
    head.add(disc)
  }
  if (god === 'horus') head.add(cyl(0.12, 0.2, 0.34, new THREE.MeshStandardMaterial({ color: '#e8e0d0', roughness: 0.6 }), 0, 0.3, 0), cyl(0.21, 0.21, 0.1, new THREE.MeshStandardMaterial({ color: '#9a2a1e', roughness: 0.6 }), 0, 0.16, 0))
  if (god === 'anubis') {
    for (const x of [-0.1, 0.1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 6), skin)
      ear.position.set(x, 0.3, -0.03)
      head.add(ear)
    }
    head.add(box(0.13, 0.12, 0.32, skin, 0, -0.03, 0.24), box(0.44, 0.06, 0.2, au, 0, -0.2, 0))
  }
  if (god === 'thoth') {
    const beak = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 8, 16, Math.PI * 0.6), skin)
    beak.rotation.set(0, -Math.PI / 2, -0.25)
    beak.position.set(0, -0.22, 0.2)
    const moon = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 20, Math.PI), new THREE.MeshStandardMaterial({ color: '#e6ecf5', emissive: '#8fa0c0', emissiveIntensity: 0.8, roughness: 0.3 }))
    moon.rotation.z = Math.PI
    moon.position.y = 0.42
    head.add(beak, moon)
  }
  turn.add(head)
  // Arms forward, so which way a statue faces reads from across the room.
  for (const x of [-0.34, 0.34]) turn.add(box(0.12, 0.12, 0.5, skin, x, 1.05, 0.25))
  g.add(turn)
  const i = GOD_INDEX[god]
  // Wall w sits at yaw w*90deg; the group already turns by -yaw to face the centre.
  const angleFor = (w: number) => Math.PI - (w * Math.PI) / 2 + THREE.MathUtils.degToRad(hs.yaw)
  let target = angleFor(0)
  turn.rotation.y = target
  return {
    group: g,
    sync: (v) => {
      const facing = (v.progress.gods as number[] | undefined)?.[i] ?? 0
      const want = angleFor(facing)
      // Always turn the short way round.
      target = turn.rotation.y + Math.atan2(Math.sin(want - turn.rotation.y), Math.cos(want - turn.rotation.y))
    },
    tick: (dt) => { turn.rotation.y = ease(turn.rotation.y, target, dt, 4) },
  }
}

function mirrors(): Prop {
  const g = new THREE.Group()
  g.add(box(2.2, 0.3, 0.7, stone('#8f7248'), 0, 0.15, 0))
  const au = new THREE.MeshStandardMaterial({ color: '#f0b060', roughness: 0.25, metalness: 0.3, emissive: '#8a4a00', emissiveIntensity: 0.7 })
  for (const [x, r] of [[-0.75, 0.5], [0, -0.4], [0.75, 0.7]] as const) {
    g.add(cyl(0.03, 0.03, 1.1, stone('#5a4630'), x, 0.85, 0, 8))
    const disc = cyl(0.3, 0.3, 0.03, au, x, 1.5, 0)
    disc.rotation.set(Math.PI / 2, 0, r)
    g.add(disc)
  }
  // A shaft of daylight from a slit high in the wall.
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.5, 3.6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  )
  shaft.position.set(-0.75, 3.1, 0.1)
  shaft.rotation.z = -0.12
  g.add(shaft)
  const spot = glow('rgba(255,220,150,0.9)', 1.2)
  spot.position.set(-0.75, 1.5, 0.2)
  g.add(spot)
  let done = 0
  return {
    group: g,
    sync: (v) => { done = v.solved.includes('mirrors') ? 1 : 0 },
    tick: (dt, t) => {
      ;(shaft.material as THREE.MeshBasicMaterial).opacity = 0.13 + Math.sin(t * 1.3) * 0.03 + done * 0.15
      spot.scale.setScalar(ease(spot.scale.x, 1.2 + done * 1.6, dt))
    },
  }
}

function sarcophagus(): Prop {
  const g = new THREE.Group()
  const blue = new THREE.MeshStandardMaterial({ color: '#2a56b0', roughness: 0.45, emissive: '#10285e', emissiveIntensity: 0.7 })
  // Large gold surfaces: less glow than the small trinkets, so the form reads.
  const au = new THREE.MeshStandardMaterial({ color: '#d9a13a', roughness: 0.45, metalness: 0.2, emissive: '#5a3300', emissiveIntensity: 0.3 })
  const trim = gold()
  // Stone plinth, then the painted coffin trough with a blue band.
  g.add(box(3, 0.3, 1.3, stone('#8f7248'), 0, 0.15, 0), box(2.7, 0.6, 1.05, stone('#c4a26a', 0.8), 0, 0.6, 0))
  g.add(box(2.72, 0.1, 1.07, blue, 0, 0.78, 0), box(2.72, 0.05, 1.07, trim, 0, 0.47, 0))
  const lid = new THREE.Group()
  lid.position.y = 0.9
  lid.add(box(2.74, 0.1, 1.09, au, 0, 0.05, 0))
  // The body: a rounded lid banded in blue, narrowing towards the feet.
  // A cylinder lying along the coffin, flattened; its lower half is hidden inside.
  const half = (r: number, len: number, m: THREE.Material, x: number, squash = 0.55) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 28), m)
    c.rotation.z = Math.PI / 2
    c.scale.x = squash
    c.position.set(x, 0.1, 0)
    return c
  }
  lid.add(half(0.5, 1.9, au, 0.35))
  for (let i = 0; i < 6; i++) lid.add(half(0.505, 0.07, blue, -0.45 + i * 0.32))
  // Feet turned up at one end, the striped headdress and mask at the other.
  lid.add(box(0.16, 0.42, 0.7, au, 1.28, 0.26, 0))
  const hood = half(0.52, 0.62, blue, -0.98, 0.75)
  lid.add(hood)
  for (let i = 0; i < 3; i++) lid.add(half(0.527, 0.06, trim, -1.18 + i * 0.2, 0.75))
  const mask = ball(0.24, trim, -1.0, 0.42, 0)
  mask.scale.set(0.85, 0.6, 0.95)
  lid.add(mask, box(0.06, 0.22, 0.08, blue, -0.78, 0.36, 0))
  // Three seal sockets along the near side, each ringed in gold.
  const seals: THREE.Mesh[] = []
  for (let i = 0; i < 3; i++) {
    const x = -0.55 + i * 0.55
    const s = cyl(0.085, 0.085, 0.03, new THREE.MeshStandardMaterial({ color: '#2a1c0c', emissive: '#ffb040', emissiveIntensity: 0, roughness: 0.4 }), x, 0.05, 0.55)
    s.rotation.x = Math.PI / 2
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 8, 24), trim)
    rim.position.set(x, 0.05, 0.56)
    seals.push(s)
    lid.add(s, rim)
  }
  g.add(lid)
  // The way out, behind the coffin: dark until the lid moves.
  const exit = glow('rgba(255,236,190,1)', 0.1)
  exit.position.set(0, 2.1, -1.6)
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 1.6, 6, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: '#fff0c8', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  )
  beam.position.set(0, 3, -1.2)
  g.add(exit, beam)
  let sealed = 0, won = 0
  return {
    group: g,
    sync: (v) => { sealed = v.solved.includes('seals') ? 1 : 0; won = v.status === 'won' ? 1 : 0 },
    tick: (dt, t) => {
      seals.forEach((s, i) => ((s.material as THREE.MeshStandardMaterial).emissiveIntensity = sealed * (1.6 + Math.sin(t * 3 + i) * 0.5)))
      // The lid slides off the far side, away from the players.
      lid.position.z = ease(lid.position.z, won * -0.95, dt, 0.8)
      lid.position.y = ease(lid.position.y, 0.9 - won * 0.25, dt, 0.8)
      lid.rotation.x = ease(lid.rotation.x, won * -0.5, dt, 0.8)
      exit.scale.setScalar(ease(exit.scale.x, 0.1 + won * 9, dt, 0.7))
      ;(beam.material as THREE.MeshBasicMaterial).opacity = ease((beam.material as THREE.MeshBasicMaterial).opacity, won * 0.35, dt, 0.7)
    },
  }
}

function jars(): Prop {
  const g = new THREE.Group()
  g.add(box(2.4, 0.14, 0.6, stone('#cdb07a'), 0, 1.0, 0), box(0.2, 1, 0.5, stone('#8f7248'), -1, 0.5, 0), box(0.2, 1, 0.5, stone('#8f7248'), 1, 0.5, 0))
  const lids = ['#e8e0d0', '#1c1a1f', '#b8862b', '#9c3b2a']
  const shines: THREE.Sprite[] = []
  for (let i = 0; i < 4; i++) {
    const jar = lathe([[0, 0], [0.12, 0], [0.19, 0.2], [0.2, 0.42], [0.13, 0.55], [0.13, 0.6]], new THREE.MeshStandardMaterial({ color: '#e3d6b8', roughness: 0.5 }))
    jar.position.set(-0.78 + i * 0.52, 1.07, 0)
    const lid = ball(0.13, new THREE.MeshStandardMaterial({ color: lids[i], roughness: 0.5 }), -0.78 + i * 0.52, 1.74, 0)
    const s = glow('rgba(255,200,110,0.8)', 0.7)
    s.position.set(-0.78 + i * 0.52, 1.5, 0.1)
    s.material.opacity = 0
    shines.push(s)
    g.add(jar, lid, s)
  }
  let done = 0
  return {
    group: g,
    sync: (v) => { done = v.solved.includes('jars') ? 1 : 0 },
    tick: (dt) => shines.forEach((s) => (s.material.opacity = ease(s.material.opacity, done * 0.6, dt))),
  }
}

function starmap(): Prop {
  const g = new THREE.Group()
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.15, 48), new THREE.MeshStandardMaterial({ map: starDiscTexture(), roughness: 0.6, emissive: '#22335a', emissiveIntensity: 0.5, transparent: true }))
  disc.position.z = 0.02
  g.add(disc)
  const halo = glow('rgba(140,170,255,0.8)', 3.2)
  halo.material.opacity = 0
  g.add(halo)
  let done = 0
  return {
    group: g,
    sync: (v) => { done = v.solved.includes('stars') ? 1 : 0 },
    tick: (dt, t) => { halo.material.opacity = ease(halo.material.opacity, done * (0.45 + Math.sin(t * 2) * 0.1), dt) },
  }
}

export function buildProp(hs: Hotspot, index: number): Prop {
  const [kind, variant] = hs.prop.split(':')
  switch (kind) {
    case 'door': return doorway(false)
    case 'passage': return doorway(true)
    case 'urn': return urn()
    case 'basket': return basket()
    case 'flagstone': return flagstone()
    case 'niche': return niche()
    case 'chest': return chest()
    case 'altar': return altar()
    case 'stele': return stele(index * 31 + 7)
    case 'scales': return scales()
    case 'statue': return statue(variant, hs)
    case 'mirrors': return mirrors()
    case 'sarcophagus': return sarcophagus()
    case 'jars': return jars()
    case 'starmap': return starmap()
    default: return { group: new THREE.Group() }
  }
}

export function torch(color: string) {
  const g = new THREE.Group()
  g.add(cyl(0.05, 0.03, 0.7, new THREE.MeshStandardMaterial({ color: '#3a2a18', roughness: 0.9 }), 0, 0, 0.18, 8))
  g.add(cyl(0.11, 0.06, 0.16, new THREE.MeshStandardMaterial({ color: '#8a6a2e', roughness: 0.6 }), 0, 0.4, 0.18, 10))
  const flame = glow('rgba(255,190,90,1)', 0.9)
  flame.position.set(0, 0.62, 0.18)
  const core = glow('rgba(255,245,210,1)', 0.35)
  core.position.set(0, 0.55, 0.18)
  const light = new THREE.PointLight(color, 1, 11, 1.6)
  light.position.set(0, 0.7, 0.55)
  g.add(flame, core, light)
  return { group: g, flame, core, light, phase: Math.random() * 100 }
}
