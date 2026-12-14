import * as THREE from 'three'
import { GLYPHS } from '@/lib/escape/glyphs'

// Procedural surfaces drawn on canvas at load: no image files, nothing to
// download, and each chamber gets its own palette from the same code.

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

/** Deterministic noise so the walls look the same on every player's screen. */
export function rng(seed: number) {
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

export const DECOR = ['water', 'reed', 'hand', 'lotus', 'feather', 'jar', 'scarab', 'falcon', 'jackal', 'moon']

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
