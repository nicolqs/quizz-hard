import * as THREE from 'three'
import { GLYPHS } from '@/lib/escape/glyphs'

// Procedural surfaces drawn on canvas at load: no image files, nothing to
// download, and each chamber gets its own palette from the same code.

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

/** Deterministic noise so the walls look the same on every player's screen. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, rand: () => number, amount: number) {
  for (let i = 0; i < amount; i++) {
    const v = rand()
    ctx.fillStyle = v > 0.5 ? `rgba(255,235,200,${0.02 + rand() * 0.05})` : `rgba(40,20,5,${0.03 + rand() * 0.07})`
    const r = 1 + rand() * 3
    ctx.fillRect(rand() * w, rand() * h, r, r)
  }
  for (let i = 0; i < 40; i++) {
    const x = rand() * w, y = rand() * h, r = 60 + rand() * 200
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, rand() > 0.5 ? 'rgba(255,230,190,0.07)' : 'rgba(30,15,5,0.10)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
}

export function drawGlyph(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, stroke: string, lineWidth = 1.8, fill?: string) {
  const d = GLYPHS[name]
  if (!d) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 24, size / 24)
  const p = new Path2D(d)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill(p)
  }
  ctx.lineWidth = lineWidth
  ctx.strokeStyle = stroke
  ctx.stroke(p)
  ctx.restore()
}

function finish(c: HTMLCanvasElement, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeatX, repeatY)
  t.anisotropy = 4
  return t
}

const DECOR = ['water', 'reed', 'hand', 'lotus', 'feather', 'jar', 'scarab', 'falcon', 'jackal', 'moon']

/**
 * A wall, top to bottom: painted frieze, a band of smooth plaster (where the
 * chamber's painted signs go), carved columns of glyphs, and a dark dado.
 * The carved glyphs never use the signs a puzzle asks players to count.
 */
export function wallTexture(base: string, accent: string, seed: number) {
  const W = 2048, H = 1024
  const [c, ctx] = canvas(W, H)
  const rand = rng(seed)
  ctx.fillStyle = base
  ctx.fillRect(0, 0, W, H)
  grain(ctx, W, H, rand, 26000)

  // Stone courses with staggered joints.
  for (let row = 0; row < 8; row++) {
    const y = row * 128
    ctx.fillStyle = 'rgba(35,18,6,0.45)'
    ctx.fillRect(0, y, W, 3)
    ctx.fillStyle = 'rgba(255,235,200,0.12)'
    ctx.fillRect(0, y + 3, W, 2)
    for (let x = (row % 2) * 128 + rand() * 20; x < W; x += 256) {
      ctx.fillStyle = 'rgba(35,18,6,0.4)'
      ctx.fillRect(x, y, 3, 128)
      ctx.fillStyle = 'rgba(255,235,200,0.1)'
      ctx.fillRect(x + 3, y, 2, 128)
    }
  }

  // Plaster band.
  const plaster = ctx.createLinearGradient(0, 150, 0, 400)
  plaster.addColorStop(0, 'rgba(236,214,170,0.78)')
  plaster.addColorStop(1, 'rgba(222,196,150,0.72)')
  ctx.fillStyle = plaster
  ctx.fillRect(0, 150, W, 250)
  grain(ctx, W, 400, rand, 3000)

  // Painted frieze.
  const stripes: [number, number, string][] = [[0, 26, '#7a2a1c'], [26, 10, '#d8b24a'], [36, 78, accent], [114, 10, '#d8b24a'], [124, 26, '#7a2a1c']]
  for (const [y, h, col] of stripes) {
    ctx.fillStyle = col
    ctx.globalAlpha = 0.82
    ctx.fillRect(0, y, W, h)
  }
  ctx.globalAlpha = 0.85
  for (let x = 0; x < W; x += 64) {
    ctx.fillStyle = '#d8b24a'
    ctx.beginPath()
    ctx.moveTo(x + 6, 108)
    ctx.lineTo(x + 32, 44)
    ctx.lineTo(x + 58, 108)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#7a2a1c'
    ctx.beginPath()
    ctx.arc(x + 32, 92, 9, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(40,20,8,0.5)'
  ctx.fillRect(0, 150, W, 4)
  ctx.fillRect(0, 398, W, 5)

  // Carved columns.
  for (let x = 20; x < W; x += 92) {
    ctx.fillStyle = 'rgba(40,20,8,0.35)'
    ctx.fillRect(x - 12, 420, 2, 440)
    for (let y = 430; y < 840; y += 68) {
      const g = DECOR[Math.floor(rand() * DECOR.length)]
      // Gaps, so the wall reads as text and not as wallpaper.
      if (rand() < 0.22) continue
      drawGlyph(ctx, g, x + 2, y + 2, 56, 'rgba(255,238,205,0.35)', 1.6)
      drawGlyph(ctx, g, x, y, 56, 'rgba(48,26,10,0.7)', 1.8)
    }
  }

  // Dado, darkened by centuries of sand and shoulders.
  const dado = ctx.createLinearGradient(0, 860, 0, H)
  dado.addColorStop(0, 'rgba(30,15,6,0.25)')
  dado.addColorStop(1, 'rgba(20,10,4,0.75)')
  ctx.fillStyle = dado
  ctx.fillRect(0, 860, W, H - 860)
  ctx.fillStyle = 'rgba(30,15,6,0.6)'
  ctx.fillRect(0, 858, W, 5)
  // Soot above, where torch smoke has climbed.
  const top = ctx.createLinearGradient(0, 0, 0, 200)
  top.addColorStop(0, 'rgba(10,5,2,0.45)')
  top.addColorStop(1, 'rgba(10,5,2,0)')
  ctx.fillStyle = top
  ctx.fillRect(0, 0, W, 200)
  return finish(c, 3, 1)
}

export function floorTexture(seed: number) {
  const S = 1024
  const [c, ctx] = canvas(S, S)
  const rand = rng(seed)
  ctx.fillStyle = '#6f5a3c'
  ctx.fillRect(0, 0, S, S)
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const v = 0.85 + rand() * 0.3
      ctx.fillStyle = `rgba(${Math.floor(125 * v)},${Math.floor(100 * v)},${Math.floor(66 * v)},1)`
      ctx.fillRect(x * 256 + 3, y * 256 + 3, 250, 250)
    }
  }
  grain(ctx, S, S, rand, 14000)
  ctx.fillStyle = 'rgba(20,10,4,0.7)'
  for (let i = 0; i <= 4; i++) {
    ctx.fillRect(i * 256 - 3, 0, 6, S)
    ctx.fillRect(0, i * 256 - 3, S, 6)
  }
  return finish(c, 5, 5)
}

export function ceilingTexture(kind: 'stone' | 'stars', seed: number) {
  const S = 1024
  const [c, ctx] = canvas(S, S)
  const rand = rng(seed)
  if (kind === 'stars') {
    // Tomb ceilings were painted night-blue and sown with five-pointed stars.
    ctx.fillStyle = '#0d1b3d'
    ctx.fillRect(0, 0, S, S)
    grain(ctx, S, S, rand, 5000)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      drawGlyph(ctx, 'star', x * 128 + 34 + (y % 2) * 40, y * 128 + 40, 44, '#e0c25a', 1.2, '#e0c25a')
    }
    return finish(c, 2, 2)
  }
  ctx.fillStyle = '#3a2c1c'
  ctx.fillRect(0, 0, S, S)
  grain(ctx, S, S, rand, 12000)
  ctx.fillStyle = 'rgba(8,4,2,0.7)'
  for (let i = 0; i <= 2; i++) ctx.fillRect(0, i * 512 - 5, S, 10)
  return finish(c, 2, 2)
}

/** A sign painted on plaster: flat colour, dark outline, a little worn. */
export function paintedGlyph(name: string, color: string) {
  const S = 256
  const [c, ctx] = canvas(S, S)
  drawGlyph(ctx, name, 28, 28, 200, 'rgba(30,15,8,0.9)', 2.6, color)
  drawGlyph(ctx, name, 28, 28, 200, color, 1.3)
  const rand = rng(name.length * 977 + color.length)
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.15 + rand() * 0.3})`
    ctx.fillRect(rand() * S, rand() * S, 2 + rand() * 5, 2 + rand() * 5)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function glowTexture(inner: string, outer = 'rgba(0,0,0,0)') {
  const S = 128
  const [c, ctx] = canvas(S, S)
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0, inner)
  g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.45)'))
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** A slab face covered in carved signs, for steles and tablets. */
export function steleTexture(seed: number) {
  const [c, ctx] = canvas(256, 512)
  const rand = rng(seed)
  ctx.fillStyle = '#c4a26a'
  ctx.fillRect(0, 0, 256, 512)
  grain(ctx, 256, 512, rand, 3000)
  for (let x = 28; x < 240; x += 52) for (let y = 40; y < 480; y += 54) {
    drawGlyph(ctx, DECOR[Math.floor(rand() * DECOR.length)], x, y, 40, 'rgba(50,28,10,0.8)', 1.9)
  }
  return finish(c)
}

export function starDiscTexture() {
  const S = 512
  const [c, ctx] = canvas(S, S)
  ctx.fillStyle = '#0b1736'
  ctx.beginPath()
  ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2)
  ctx.fill()
  const rand = rng(77)
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 215, s = 14 + rand() * 20
    drawGlyph(ctx, 'star', S / 2 + Math.cos(a) * r - s / 2, S / 2 + Math.sin(a) * r - s / 2, s, '#f1dc8a', 1, '#f1dc8a')
  }
  ctx.lineWidth = 14
  ctx.strokeStyle = '#c9a23c'
  ctx.beginPath()
  ctx.arc(S / 2, S / 2, S / 2 - 8, 0, Math.PI * 2)
  ctx.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
