import * as THREE from 'three'
import { DECOR, canvas, drawGlyph, rng } from './textures'

// Physically based surfaces, still drawn at load with no image files. Each one
// is painted twice: once in colour and once as a grey height field (white is
// proud of the surface, black is cut into it). The height field is turned into
// a normal map plus a combined occlusion/roughness map, so carvings, joints and
// worn stone catch torchlight the way relief does.

export interface Surface {
  map: THREE.Texture
  normalMap: THREE.Texture
  /** R = ambient occlusion, G = roughness, B = metalness. */
  orm: THREE.Texture
}

type Ctx = CanvasRenderingContext2D

function tex(c: HTMLCanvasElement, srgb: boolean, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rx, ry)
  t.anisotropy = 8
  return t
}

/**
 * Height field to normal map and occlusion/roughness map.
 * `rough(h, cavity)` maps a texel's height (0..1) and how sunk it is to roughness.
 */
function derive(height: HTMLCanvasElement, strength: number, rough: (h: number, cavity: number, x: number, y: number) => number, wrap = true) {
  const w = height.width, h = height.height
  const src = height.getContext('2d')!.getImageData(0, 0, w, h).data
  const [nc, nctx] = canvas(w, h)
  const [oc, octx] = canvas(w, h)
  const nd = nctx.createImageData(w, h), od = octx.createImageData(w, h)
  const at = (x: number, y: number) => {
    if (wrap) { x = (x + w) % w; y = (y + h) % h } else { x = Math.max(0, Math.min(w - 1, x)); y = Math.max(0, Math.min(h - 1, y)) }
    return src[(y * w + x) * 4]
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = at(x, y)
      const dx = ((at(x + 1, y) - at(x - 1, y)) / 255) * strength
      const dy = ((at(x, y + 1) - at(x, y - 1)) / 255) * strength
      const inv = 1 / Math.hypot(dx, dy, 1)
      const i = (y * w + x) * 4
      nd.data[i] = (-dx * inv * 0.5 + 0.5) * 255
      nd.data[i + 1] = (dy * inv * 0.5 + 0.5) * 255
      nd.data[i + 2] = (inv * 0.5 + 0.5) * 255
      nd.data[i + 3] = 255
      // How far this texel sits below its surroundings: a cheap cavity term.
      const around = (at(x + 5, y) + at(x - 5, y) + at(x, y + 5) + at(x, y - 5) + at(x + 11, y + 11) + at(x - 11, y - 11) + at(x + 11, y - 11) + at(x - 11, y + 11)) / 8
      const cavity = Math.max(0, (around - c) / 255)
      od.data[i] = Math.max(0, 1 - cavity * 3.2) * 255
      od.data[i + 1] = Math.max(0.04, Math.min(1, rough(c / 255, cavity, x / w, y / h))) * 255
      od.data[i + 2] = 0
      od.data[i + 3] = 255
    }
  }
  nctx.putImageData(nd, 0, 0)
  octx.putImageData(od, 0, 0)
  return { normal: nc, orm: oc }
}

/** Weathered stone as height: broad swells, pitting, hairline cracks, grit. */
function stoneHeight(ctx: Ctx, w: number, h: number, rand: () => number, base = 150, cracks = 10) {
  ctx.fillStyle = `rgb(${base},${base},${base})`
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < (w * h) / 9000; i++) {
    const x = rand() * w, y = rand() * h, r = 30 + rand() * 160
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, rand() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.13)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < (w * h) / 420; i++) {
    const r = 0.6 + rand() * 2.2
    ctx.fillStyle = rand() > 0.35 ? `rgba(0,0,0,${0.08 + rand() * 0.22})` : `rgba(255,255,255,${0.05 + rand() * 0.1})`
    ctx.beginPath()
    ctx.arc(rand() * w, rand() * h, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.lineCap = 'round'
  for (let i = 0; i < cracks; i++) {
    let x = rand() * w, y = rand() * h
    let a = rand() * Math.PI * 2
    ctx.strokeStyle = `rgba(0,0,0,${0.35 + rand() * 0.35})`
    ctx.lineWidth = 0.8 + rand() * 1.4
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let n = 0; n < 14 + rand() * 20; n++) {
      a += (rand() - 0.5) * 0.9
      x += Math.cos(a) * (8 + rand() * 16)
      y += Math.sin(a) * (8 + rand() * 16)
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}

/** Colour variation for stone: mottling, mineral stains, dust. */
function stoneColour(ctx: Ctx, w: number, h: number, rand: () => number, density = 1) {
  for (let i = 0; i < ((w * h) / 5000) * density; i++) {
    const x = rand() * w, y = rand() * h, r = 40 + rand() * 220
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    const k = rand()
    g.addColorStop(0, k > 0.66 ? 'rgba(255,232,190,0.09)' : k > 0.33 ? 'rgba(60,30,10,0.11)' : 'rgba(120,70,30,0.08)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < ((w * h) / 90) * density; i++) {
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,238,205,${0.03 + rand() * 0.07})` : `rgba(40,20,6,${0.04 + rand() * 0.1})`
    const r = 0.6 + rand() * 2
    ctx.fillRect(rand() * w, rand() * h, r, r)
  }
}

const SKIN = ['#a4532d', '#c98a4e']
const LINEN = '#d9cba8'
const WIG = '#17110d'
const OUTLINE = 'rgba(58,24,12,0.9)'

/**
 * A standing figure in the Egyptian convention: head and legs in profile,
 * shoulders square on, one foot forward, a tall staff in the leading hand.
 * Drawn in a box `s` high with the feet on the bottom edge, facing right.
 */
function figure(ctx: Ctx, s: number, woman: boolean, accent: string, mode: 'colour' | 'height') {
  const P = (pts: [number, number][], fill: string | null, stroke = true) => {
    ctx.beginPath()
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)))
    ctx.closePath()
    if (fill) { ctx.fillStyle = fill; ctx.fill() }
    if (stroke) ctx.stroke()
  }
  const H = mode === 'height'
  const skin = H ? '#8c8c8c' : SKIN[woman ? 1 : 0]
  const linen = H ? '#8c8c8c' : LINEN
  ctx.lineJoin = 'round'
  ctx.lineWidth = H ? s * 0.012 : s * 0.006
  ctx.strokeStyle = H ? '#4a4a4a' : OUTLINE
  const cx = 0.3
  // Staff, behind the hand.
  ctx.save()
  ctx.strokeStyle = H ? '#555' : '#5a3418'
  ctx.lineWidth = s * 0.012
  ctx.beginPath()
  ctx.moveTo((cx + 0.2) * s, 0.13 * s)
  ctx.lineTo((cx + 0.2) * s, 0.995 * s)
  ctx.stroke()
  ctx.restore()
  // Back leg, then front leg, each ending in a long flat foot.
  P([[cx - 0.07, 0.56], [cx - 0.005, 0.56], [cx - 0.03, 0.965], [cx + 0.05, 0.985], [cx + 0.05, 1], [cx - 0.1, 1], [cx - 0.085, 0.95]], skin)
  P([[cx + 0.0, 0.56], [cx + 0.075, 0.56], [cx + 0.125, 0.965], [cx + 0.205, 0.985], [cx + 0.205, 1], [cx + 0.06, 1], [cx + 0.07, 0.95]], skin)
  if (woman) {
    // Sheath dress from below the chest to the ankle.
    P([[cx - 0.075, 0.33], [cx + 0.075, 0.33], [cx + 0.09, 0.6], [cx + 0.115, 0.93], [cx - 0.075, 0.93], [cx - 0.085, 0.6]], linen)
  } else {
    // Kilt with the stiffened front panel.
    P([[cx - 0.08, 0.455], [cx + 0.08, 0.455], [cx + 0.165, 0.66], [cx - 0.085, 0.66]], linen)
  }
  // Torso, shoulders square on.
  P([[cx - 0.155, 0.205], [cx + 0.155, 0.205], [cx + 0.08, 0.46], [cx - 0.08, 0.46]], skin)
  // Far arm hanging, near arm reaching to the staff.
  P([[cx - 0.155, 0.205], [cx - 0.12, 0.21], [cx - 0.125, 0.5], [cx - 0.165, 0.5]], skin)
  P([[cx + 0.155, 0.205], [cx + 0.12, 0.225], [cx + 0.17, 0.37], [cx + 0.215, 0.345], [cx + 0.215, 0.315], [cx + 0.185, 0.325]], skin)
  // Neck, head in profile, wig falling to the shoulder.
  P([[cx - 0.03, 0.15], [cx + 0.035, 0.15], [cx + 0.04, 0.21], [cx - 0.035, 0.21]], skin, false)
  P([[cx - 0.02, 0.05], [cx + 0.05, 0.045], [cx + 0.078, 0.085], [cx + 0.095, 0.112], [cx + 0.07, 0.125], [cx + 0.072, 0.15], [cx + 0.03, 0.165], [cx - 0.03, 0.16]], skin)
  P([[cx - 0.085, 0.06], [cx - 0.03, 0.025], [cx + 0.045, 0.03], [cx + 0.062, 0.062], [cx + 0.01, 0.07], [cx - 0.005, 0.2], [cx - 0.1, 0.215]], H ? '#7a7a7a' : WIG)
  if (!H) {
    // Broad collar, the eye, and a band on the wig.
    P([[cx - 0.12, 0.2], [cx + 0.12, 0.2], [cx + 0.075, 0.255], [cx - 0.075, 0.255]], accent, false)
    ctx.fillStyle = '#d9b24c'
    ctx.fillRect((cx - 0.105) * s, 0.218 * s, 0.21 * s, 0.008 * s)
    ctx.fillStyle = WIG
    ctx.beginPath()
    ctx.ellipse((cx + 0.047) * s, 0.092 * s, 0.014 * s, 0.006 * s, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#d9b24c'
    ctx.fillRect((cx - 0.075) * s, 0.064 * s, 0.085 * s, 0.009 * s)
  }
}

function figureStamp(s: number, woman: boolean, accent: string, mode: 'colour' | 'height', seed: number) {
  const [c, ctx] = canvas(Math.ceil(s * 0.62), s)
  figure(ctx, s, woman, accent, mode)
  if (mode === 'colour') {
    // Pigment lost to three thousand years: flakes, more of them low down.
    const rand = rng(seed)
    ctx.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 700; i++) {
      const y = Math.pow(rand(), 0.7) * s
      ctx.fillStyle = `rgba(0,0,0,${0.2 + rand() * 0.6})`
      const r = 1 + rand() * s * 0.012
      ctx.beginPath()
      ctx.ellipse(rand() * c.width, y, r, r * (0.5 + rand()), rand() * 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return c
}

/**
 * A chamber wall, top to bottom: painted kheker frieze, a band of smooth
 * plaster (the chamber's painted signs sit here), life-size painted figures
 * between carved columns of text, and a dark dado.
 * The carved text never uses the signs a puzzle asks players to count.
 */
export function wallSurface(base: string, accent: string, seed: number, scale: number): Surface {
  const W = 4096, H = 1024
  const [cc, c] = canvas(W * scale, H * scale)
  const [hc, h] = canvas(W * scale, H * scale)
  c.scale(scale, scale)
  h.scale(scale, scale)
  const rand = rng(seed)
  const hr = rng(seed + 99)

  c.fillStyle = base
  c.fillRect(0, 0, W, H)
  scanUnder(c, W, H, 512, 0.75)
  stoneColour(c, W, H, rand)
  stoneHeight(h, W, H, hr, 150, 26)

  // Stone courses with staggered, slightly uneven joints. Each block sits a
  // touch proud or shy of its neighbours.
  for (let row = 0; row < 8; row++) {
    const y = row * 128
    for (let x = (row % 2) * 128 - 256; x < W; x += 256) {
      const lift = Math.floor((hr() - 0.5) * 26)
      h.fillStyle = lift > 0 ? `rgba(255,255,255,${lift / 255})` : `rgba(0,0,0,${-lift / 255})`
      h.fillRect(x, y, 256, 128)
      const tone = (rand() - 0.5) * 0.12
      c.fillStyle = tone > 0 ? `rgba(255,236,200,${tone})` : `rgba(40,20,6,${-tone})`
      c.fillRect(x, y, 256, 128)
    }
  }
  for (let row = 0; row < 8; row++) {
    const y = row * 128
    c.fillStyle = 'rgba(30,15,5,0.5)'
    c.fillRect(0, y, W, 3)
    h.fillStyle = '#202020'
    h.fillRect(0, y - 1, W, 5)
    for (let x = (row % 2) * 128; x < W; x += 256) {
      const j = (hr() - 0.5) * 14
      c.fillStyle = 'rgba(30,15,5,0.45)'
      c.fillRect(x + j, y, 3, 128)
      h.fillStyle = '#202020'
      h.fillRect(x + j - 1, y, 5, 128)
    }
  }

  // Plaster band: a smooth skim over the stone, cracked and chipped at its edges.
  const plaster = c.createLinearGradient(0, 150, 0, 404)
  plaster.addColorStop(0, 'rgba(214,188,142,0.9)')
  plaster.addColorStop(1, 'rgba(198,170,124,0.88)')
  c.fillStyle = plaster
  c.fillRect(0, 150, W, 254)
  h.fillStyle = 'rgba(176,176,176,0.93)'
  h.fillRect(0, 150, W, 254)
  for (let i = 0; i < 34; i++) {
    // Chips where the plaster has fallen and the block shows through.
    const x = rand() * W, y = rand() > 0.5 ? 150 + rand() * 26 : 378 + rand() * 26, r = 5 + rand() * 16
    c.fillStyle = base
    c.beginPath(); c.ellipse(x, y, r * 1.6, r * 0.6, 0, 0, Math.PI * 2); c.fill()
    h.fillStyle = '#7e7e7e'
    h.beginPath(); h.ellipse(x, y, r * 1.6, r * 0.6, 0, 0, Math.PI * 2); h.fill()
  }
  stoneColour(c, W, 404, rand, 0.35)

  // Kheker frieze: red and gold bands with a row of pointed ornaments.
  const stripes: [number, number, string][] = [[0, 26, '#7a2a1c'], [26, 10, '#d8b24a'], [36, 78, accent], [114, 10, '#d8b24a'], [124, 26, '#7a2a1c']]
  c.globalAlpha = 0.86
  for (const [y, hh, col] of stripes) { c.fillStyle = col; c.fillRect(0, y, W, hh) }
  for (let x = 0; x < W; x += 64) {
    c.fillStyle = '#d8b24a'
    c.beginPath(); c.moveTo(x + 6, 108); c.quadraticCurveTo(x + 22, 70, x + 32, 42); c.quadraticCurveTo(x + 42, 70, x + 58, 108); c.closePath(); c.fill()
    c.fillStyle = '#7a2a1c'
    c.beginPath(); c.arc(x + 32, 92, 9, 0, Math.PI * 2); c.fill()
    h.fillStyle = 'rgba(255,255,255,0.10)'
    h.beginPath(); h.moveTo(x + 6, 108); h.lineTo(x + 32, 42); h.lineTo(x + 58, 108); h.closePath(); h.fill()
  }
  c.globalAlpha = 1
  for (const y of [150, 400]) {
    c.fillStyle = 'rgba(40,20,8,0.55)'
    c.fillRect(0, y, W, 5)
    h.fillStyle = '#3a3a3a'
    h.fillRect(0, y, W, 5)
  }

  // Figure panels alternate with carved columns of text.
  const figH = 418
  const stamps = [0, 1].map((k) => ({
    colour: figureStamp(Math.round(figH * scale), k === 1, accent, 'colour', seed + k),
    height: figureStamp(Math.round(figH * scale), k === 1, accent, 'height', seed + k),
  }))
  const column = (x: number) => {
    c.fillStyle = 'rgba(40,20,8,0.4)'
    c.fillRect(x - 14, 424, 2, 424)
    h.fillStyle = '#404040'
    h.fillRect(x - 15, 424, 4, 424)
    for (let y = 432; y < 830; y += 68) {
      const g = DECOR[Math.floor(rand() * DECOR.length)]
      // Gaps, so the wall reads as text and not as wallpaper.
      if (rand() < 0.2) continue
      drawGlyph(c, g, x + 2, y + 2, 56, 'rgba(255,238,205,0.3)', 1.6)
      drawGlyph(c, g, x, y, 56, 'rgba(44,22,8,0.78)', 2)
      drawGlyph(h, g, x, y, 56, '#141414', 3.4)
    }
  }
  let x = 30
  let n = 0
  while (x < W - 60) {
    if (n % 4 === 3 && x + 300 < W) {
      // A plastered panel with one figure, facing alternately left and right.
      const pw = 290
      c.fillStyle = 'rgba(190,160,112,0.38)'
      c.fillRect(x - 12, 416, pw, 440)
      h.fillStyle = 'rgba(172,172,172,0.9)'
      h.fillRect(x - 12, 416, pw, 440)
      const st = stamps[(n >> 2) % 2]
      const flip = (n >> 2) % 2 === 1
      for (const [ctx, img] of [[c, st.colour], [h, st.height]] as const) {
        ctx.save()
        ctx.translate(flip ? x + pw - 30 : x + 4, 432)
        ctx.scale((flip ? -1 : 1) / scale, 1 / scale)
        // Old pigment: thin, soaked into the stone, never a clean flat colour.
        if (ctx === c) { ctx.globalAlpha = 0.72; ctx.globalCompositeOperation = 'multiply' }
        ctx.drawImage(img, 0, 0)
        ctx.restore()
      }
      c.strokeStyle = 'rgba(122,42,28,0.75)'
      c.lineWidth = 4
      c.strokeRect(x - 10, 418, pw - 4, 436)
      x += pw + 26
    } else {
      column(x)
      x += 92
    }
    n++
  }

  // Dado, darkened by centuries of sand and shoulders.
  const dado = c.createLinearGradient(0, 860, 0, H)
  dado.addColorStop(0, 'rgba(30,15,6,0.22)')
  dado.addColorStop(1, 'rgba(18,9,4,0.5)')
  c.fillStyle = dado
  c.fillRect(0, 860, W, H - 860)
  c.fillStyle = 'rgba(30,15,6,0.65)'
  c.fillRect(0, 858, W, 5)
  h.fillStyle = '#383838'
  h.fillRect(0, 857, W, 6)
  // Soot above, where torch smoke has climbed.
  const top = c.createLinearGradient(0, 0, 0, 220)
  top.addColorStop(0, 'rgba(10,5,2,0.55)')
  top.addColorStop(1, 'rgba(10,5,2,0)')
  c.fillStyle = top
  c.fillRect(0, 0, W, 220)

  // Painted plaster is smoother than bare stone; sunk carving holds dust.
  const d = derive(hc, 3.2, (hv, cav, _x, y) => {
    const painted = (y > 0.146 && y < 0.395) || y < 0.14
    return (painted ? 0.72 : 0.9) + cav * 0.5 - (hv - 0.6) * 0.1
  })
  return { map: tex(cc, true, 2, 1), normalMap: tex(d.normal, false, 2, 1), orm: tex(d.orm, false, 2, 1) }
}

/** Worn flagstones: uneven slabs, sand packed into the joints. */
export function floorSurface(seed: number, scale: number): Surface {
  const S = 2048
  const [cc, c] = canvas(S * scale, S * scale)
  const [hc, h] = canvas(S * scale, S * scale)
  c.scale(scale, scale)
  h.scale(scale, scale)
  const rand = rng(seed), hr = rng(seed + 5)
  c.fillStyle = '#b79a6a'
  c.fillRect(0, 0, S, S)
  scanUnder(c, S, S, 683, 0.8)
  h.fillStyle = '#2c2c2c'
  h.fillRect(0, 0, S, S)
  // Slabs in courses of uneven depth and length.
  let y = 0
  const rows = [300, 380, 260, 420, 340, 348]
  for (const rh of rows) {
    let x = -rand() * 300
    while (x < S) {
      const w = 320 + rand() * 360
      const v = 0.8 + rand() * 0.32
      const g = 4 + rand() * 4
      c.fillStyle = `rgb(${Math.floor(132 * v)},${Math.floor(104 * v)},${Math.floor(68 * v)})`
      c.fillRect(x + g, y + g, w - g * 2, rh - g * 2)
      const lv = 140 + Math.floor(hr() * 60)
      // Edges rounded off by feet: the middle of each slab stands highest.
      const grad = h.createLinearGradient(x, y, x, y + rh)
      grad.addColorStop(0, `rgb(${lv - 50},${lv - 50},${lv - 50})`)
      grad.addColorStop(0.08, `rgb(${lv},${lv},${lv})`)
      grad.addColorStop(0.92, `rgb(${lv},${lv},${lv})`)
      grad.addColorStop(1, `rgb(${lv - 50},${lv - 50},${lv - 50})`)
      h.fillStyle = grad
      h.fillRect(x + g, y + g, w - g * 2, rh - g * 2)
      x += w
    }
    y += rh
  }
  stoneColour(c, S, S, rand, 1.2)
  // Grit and wear over the slabs, without filling the joints back in.
  h.globalCompositeOperation = 'multiply'
  const [wc, wctx] = canvas(S * scale, S * scale)
  wctx.scale(scale, scale)
  stoneHeight(wctx, S, S, hr, 222, 22)
  h.save()
  h.setTransform(1, 0, 0, 1, 0, 0)
  h.drawImage(wc, 0, 0)
  h.restore()
  h.globalCompositeOperation = 'source-over'
  const d = derive(hc, 4, (hv, cav) => 0.82 + cav * 0.6 - hv * 0.12)
  return { map: tex(cc, true, 2.5, 2.5), normalMap: tex(d.normal, false, 2.5, 2.5), orm: tex(d.orm, false, 2.5, 2.5) }
}

/** Ceiling: rough-hewn slabs, or night-blue plaster sown with gold stars. */
export function ceilingSurface(kind: 'stone' | 'stars', seed: number, scale: number): Surface {
  const S = 1024
  const [cc, c] = canvas(S * scale, S * scale)
  const [hc, h] = canvas(S * scale, S * scale)
  c.scale(scale, scale)
  h.scale(scale, scale)
  const rand = rng(seed), hr = rng(seed + 3)
  if (kind === 'stars') {
    c.fillStyle = '#0c1a3c'
    c.fillRect(0, 0, S, S)
    stoneColour(c, S, S, rand, 0.5)
    stoneHeight(h, S, S, hr, 170, 8)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      drawGlyph(c, 'star', x * 128 + 34 + (y % 2) * 40, y * 128 + 40, 44, '#e2c35a', 1.2, '#e2c35a')
    }
  } else {
    c.fillStyle = '#4a3a26'
    c.fillRect(0, 0, S, S)
    stoneColour(c, S, S, rand, 1.3)
    stoneHeight(h, S, S, hr, 140, 14)
    for (let i = 0; i <= 2; i++) {
      c.fillStyle = 'rgba(8,4,2,0.75)'
      c.fillRect(0, i * 512 - 6, S, 12)
      h.fillStyle = '#101010'
      h.fillRect(0, i * 512 - 7, S, 14)
    }
    // Chisel marks left by the masons.
    h.strokeStyle = 'rgba(0,0,0,0.25)'
    h.lineWidth = 2
    for (let i = 0; i < 500; i++) {
      const x = hr() * S, y = hr() * S
      h.beginPath(); h.moveTo(x, y); h.lineTo(x + 14 + hr() * 20, y + 6 + hr() * 8); h.stroke()
    }
  }
  const d = derive(hc, 3, (_h, cav) => 0.9 + cav * 0.3)
  return { map: tex(cc, true, 2, 2), normalMap: tex(d.normal, false, 2, 2), orm: tex(d.orm, false, 2, 2) }
}

export function surfaceMaterial(s: Surface, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({
    map: s.map,
    normalMap: s.normalMap,
    aoMap: s.orm,
    roughnessMap: s.orm,
    roughness: 1,
    metalness: 0,
    ...extra,
  })
}

// --- Shared detail maps for props -----------------------------------------

let stoneDetail: { normal: HTMLCanvasElement; orm: HTMLCanvasElement } | null = null
let goldDetail: { normal: HTMLCanvasElement; orm: HTMLCanvasElement } | null = null

function stoneMaps() {
  if (!stoneDetail) {
    const [hc, h] = canvas(512, 512)
    stoneHeight(h, 512, 512, rng(4242), 150, 9)
    stoneDetail = derive(hc, 2.6, (hv, cav) => 0.86 + cav * 0.5 - hv * 0.08)
  }
  return stoneDetail
}

function goldMaps() {
  if (!goldDetail) {
    const [hc, h] = canvas(512, 512)
    const rand = rng(909)
    h.fillStyle = '#a0a0a0'
    h.fillRect(0, 0, 512, 512)
    // Beaten metal: shallow hammer dimples and fine handling scratches.
    for (let i = 0; i < 420; i++) {
      const x = rand() * 512, y = rand() * 512, r = 6 + rand() * 22
      const g = h.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, rand() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      h.fillStyle = g
      h.fillRect(x - r, y - r, r * 2, r * 2)
    }
    h.lineWidth = 0.7
    for (let i = 0; i < 260; i++) {
      const x = rand() * 512, y = rand() * 512, a = rand() * Math.PI
      h.strokeStyle = `rgba(0,0,0,${0.1 + rand() * 0.2})`
      h.beginPath(); h.moveTo(x, y); h.lineTo(x + Math.cos(a) * (20 + rand() * 60), y + Math.sin(a) * (20 + rand() * 60)); h.stroke()
    }
    goldDetail = derive(hc, 1.1, (hv, cav) => 0.2 + cav * 2.2 + (0.63 - hv) * 0.5)
  }
  return goldDetail
}

/**
 * Scanned sandstone (Poly Haven, CC0), loaded before the scene is built. When
 * it is there, props wear the photograph and walls take their grain from it;
 * when it is not, everything falls back to the drawn stone.
 */
const scan: { diff?: HTMLImageElement; normal?: HTMLImageElement; arm?: HTMLImageElement } = {}
let scanLoad: Promise<void> | null = null
export function loadScans() {
  scanLoad ??= Promise.all(
    (['diff', 'normal', 'arm'] as const).map(
      (k) => new Promise<void>((done) => {
        const img = new Image()
        img.onload = () => { scan[k] = img; done() }
        img.onerror = () => done()
        img.src = `/escape/tex/rough-${k}.webp`
      }),
    ),
  ).then(() => undefined)
  return scanLoad
}
const scanTex = (img: HTMLImageElement, srgb: boolean, repeat: number) => {
  const t = new THREE.Texture(img)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}
/** Lays the scanned stone under whatever is painted next. */
function scanUnder(ctx: Ctx, w: number, h: number, tile: number, alpha: number) {
  if (!scan.diff) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.globalCompositeOperation = 'luminosity'
  for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) ctx.drawImage(scan.diff, x, y, tile, tile)
  ctx.restore()
}

/** Sandstone for props: the colour comes from the material, the grain from here. */
export function stoneMaterial(color = '#b89868', roughness = 0.92, repeat = 1.5) {
  if (scan.diff && scan.normal && scan.arm) {
    // The photograph is already sand coloured: tint it only halfway to `color`.
    const tint = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.45).multiplyScalar(1.25)
    const r = repeat * 0.6
    return new THREE.MeshStandardMaterial({ color: tint, map: scanTex(scan.diff, true, r), roughness: 1, normalMap: scanTex(scan.normal, false, r), aoMap: scanTex(scan.arm, false, r), roughnessMap: scanTex(scan.arm, false, r), normalScale: new THREE.Vector2(1.2, 1.2) })
  }
  const d = stoneMaps()
  return new THREE.MeshStandardMaterial({ color, roughness, normalMap: tex(d.normal, false, repeat, repeat), aoMap: tex(d.orm, false, repeat, repeat), roughnessMap: tex(d.orm, false, repeat, repeat), normalScale: new THREE.Vector2(0.9, 0.9) })
}

/**
 * Gold as real metal. It needs the baked environment to reflect; until that is
 * ready (or on `low`, where the bake is small) a faint glow keeps it from
 * reading as black.
 */
export function goldMaterial(color = '#f3c35a', roughness = 1) {
  const d = goldMaps()
  return new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, roughnessMap: tex(d.orm, false, 2, 2), normalMap: tex(d.normal, false, 2, 2), normalScale: new THREE.Vector2(0.35, 0.35), emissive: '#3a2200', emissiveIntensity: 0.25, envMapIntensity: 1.6 })
}

/** Polished inlay: lapis, carnelian, turquoise faience. */
export function inlayMaterial(color: string) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.05, envMapIntensity: 1.2 })
}

/**
 * A papyrus column, unrolled: plain base, a shaft of carved text between
 * painted bands, and the flaring capital painted as sepals and petals.
 * v runs from the floor (bottom of the image) to the abacus (top).
 */
export function columnSurface(accent: string, seed: number, scale: number): Surface {
  const W = 1024, H = 2048
  const [cc, c] = canvas(W * scale, H * scale)
  const [hc, h] = canvas(W * scale, H * scale)
  c.scale(scale, scale)
  h.scale(scale, scale)
  const rand = rng(seed), hr = rng(seed + 17)
  c.fillStyle = '#b9965f'
  c.fillRect(0, 0, W, H)
  stoneColour(c, W, H, rand)
  stoneHeight(h, W, H, hr, 150, 12)
  const band = (y: number, hh: number, col: string, lift = 14) => {
    c.globalAlpha = 0.85
    c.fillStyle = col
    c.fillRect(0, y, W, hh)
    c.globalAlpha = 1
    h.fillStyle = `rgba(255,255,255,${lift / 255})`
    h.fillRect(0, y, W, hh)
    h.fillStyle = '#383838'
    h.fillRect(0, y - 2, W, 3)
    h.fillRect(0, y + hh - 1, W, 3)
  }
  // Capital (top 22%): tall petals in alternating colours with gold ribs.
  const capH = 450
  const cols = ['#27508c', '#8c2f22', '#2f7a5e', '#8c2f22']
  for (let i = 0; i < 16; i++) {
    const x = i * 64
    c.globalAlpha = 0.88
    c.fillStyle = cols[i % 4]
    c.beginPath(); c.moveTo(x + 4, capH); c.quadraticCurveTo(x + 6, 120, x + 32, 20); c.quadraticCurveTo(x + 58, 120, x + 60, capH); c.closePath(); c.fill()
    c.globalAlpha = 1
    c.strokeStyle = '#d9b24c'
    c.lineWidth = 5
    c.beginPath(); c.moveTo(x + 32, 30); c.lineTo(x + 32, capH); c.stroke()
    h.fillStyle = 'rgba(255,255,255,0.12)'
    h.beginPath(); h.moveTo(x + 4, capH); h.quadraticCurveTo(x + 6, 120, x + 32, 20); h.quadraticCurveTo(x + 58, 120, x + 60, capH); h.closePath(); h.fill()
    h.fillStyle = '#404040'
    h.fillRect(x - 2, 60, 4, capH - 60)
  }
  // Five bindings under the capital, as on a bundle of stems.
  for (let i = 0; i < 5; i++) band(capH + 8 + i * 30, 22, i % 2 ? '#d9b24c' : '#27508c')
  // Shaft: columns of carved text.
  for (let x = 40; x < W; x += 123) {
    h.fillStyle = '#404040'
    h.fillRect(x - 22, 640, 4, 1090)
    c.fillStyle = 'rgba(40,20,8,0.4)'
    c.fillRect(x - 21, 640, 2, 1090)
    for (let y = 660; y < 1690; y += 84) {
      if (rand() < 0.15) continue
      const g = DECOR[Math.floor(rand() * DECOR.length)]
      drawGlyph(c, g, x, y, 70, 'rgba(44,22,8,0.75)', 2)
      drawGlyph(h, g, x, y, 70, '#161616', 3.2)
    }
  }
  band(612, 20, accent)
  band(1736, 20, accent)
  band(1764, 14, '#d9b24c')
  // Base: bare, scuffed and darker.
  const base = c.createLinearGradient(0, 1790, 0, H)
  base.addColorStop(0, 'rgba(30,15,6,0.1)')
  base.addColorStop(1, 'rgba(20,10,4,0.55)')
  c.fillStyle = base
  c.fillRect(0, 1790, W, H - 1790)
  const d = derive(hc, 3, (hv, cav, _x, y) => (y < 0.31 ? 0.7 : 0.9) + cav * 0.5 - (hv - 0.6) * 0.1)
  return { map: tex(cc, true, 2, 1), normalMap: tex(d.normal, false, 2, 1), orm: tex(d.orm, false, 2, 1) }
}
