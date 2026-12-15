'use client'

// Every sound is synthesized: no audio files to load, nothing to licence.
// The context starts on the first tap (browsers insist) and one master gain
// is the mute switch.

let ctx: AudioContext | null = null
let master: GainNode | null = null
let ambient: { stop: () => void } | null = null
let muted = false

function ensure(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 0.8
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function noiseBuffer(c: AudioContext, seconds: number) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buf
}

function tone(freq: number, start: number, dur: number, vol: number, type: OscillatorType = 'sine') {
  const c = ensure()
  if (!c || !master) return
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = freq
  const t = c.currentTime + start
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(vol, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + dur + 0.05)
}

function noise(start: number, dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass') {
  const c = ensure()
  if (!c || !master) return
  const src = c.createBufferSource()
  src.buffer = noiseBuffer(c, dur)
  const f = c.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  const g = c.createGain()
  const t = c.currentTime + start
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(vol, t + dur * 0.15)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(master)
  src.start(t)
}

export const sfx = {
  tap: () => tone(520, 0, 0.08, 0.08, 'triangle'),
  pickup: () => [660, 880, 1320].forEach((f, i) => tone(f, i * 0.07, 0.35, 0.12, 'triangle')),
  wrong: () => { tone(110, 0, 0.35, 0.25, 'sawtooth'); noise(0, 0.25, 0.2, 200, 0.7, 'lowpass') },
  stone: () => { noise(0, 1.8, 0.5, 160, 0.8, 'lowpass'); tone(48, 0, 1.8, 0.25, 'sawtooth') },
  click: () => noise(0, 0.06, 0.25, 1800, 3),
  solved: () => [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.11, 0.9, 0.13, 'triangle')),
  hint: () => [880, 698.46].forEach((f, i) => tone(f, i * 0.18, 0.6, 0.09)),
  page: () => noise(0, 0.25, 0.12, 3000, 0.6, 'highpass'),
  tick: () => tone(980, 0, 0.05, 0.06, 'square'),
  victory: () => {
    const notes = [392, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5, 1318.5]
    notes.forEach((f, i) => { tone(f, i * 0.2, 1.2, 0.14, 'triangle'); tone(f / 2, i * 0.2, 1.2, 0.08) })
    noise(0, 2.5, 0.3, 140, 0.8, 'lowpass')
  },
  // Story cues.
  wind: () => { noise(0, 4, 0.22, 420, 0.5, 'bandpass'); noise(1.2, 3.5, 0.16, 700, 0.6, 'bandpass') },
  steps: () => [0, 0.55, 1.1, 1.65, 2.2].forEach((s, i) => noise(s, 0.18, 0.28 - i * 0.03, 260, 1.2, 'lowpass')),
  crash: () => { noise(0, 2.6, 0.9, 120, 0.7, 'lowpass'); tone(38, 0, 2.2, 0.45, 'sawtooth'); tone(55, 0.05, 1.4, 0.3, 'square'); noise(0.4, 2.4, 0.25, 2400, 0.5, 'highpass') },
  ignite: () => { noise(0, 0.5, 0.35, 900, 0.8, 'bandpass'); noise(0.15, 1.2, 0.15, 300, 0.6, 'lowpass') },
  gutter: () => { noise(0, 0.9, 0.3, 500, 0.9, 'bandpass'); tone(90, 0.1, 0.8, 0.08, 'sawtooth') },
  heartbeat: () => { tone(58, 0, 0.18, 0.4); tone(52, 0.22, 0.22, 0.32) },
  sting: () => { [293.66, 440, 587.33].forEach((f, i) => tone(f, i * 0.05, 2.2, 0.08, 'triangle')); tone(146.83, 0, 2.6, 0.1) },
  dawn: () => { [261.63, 329.63, 392, 523.25, 659.25].forEach((f, i) => { tone(f, i * 0.35, 4, 0.07, 'triangle'); tone(f * 2, i * 0.35 + 0.1, 3, 0.03) }); noise(0, 5, 0.12, 900, 0.4, 'bandpass') },
  defeat: () => { [220, 196, 164.81, 110].forEach((f, i) => tone(f, i * 0.45, 1.4, 0.16, 'sawtooth')); noise(0.3, 3, 0.4, 100, 0.6, 'lowpass') },
}

/** Tomb air: a low drone, slow wind and the crackle of the torches. */
export function startAmbient() {
  const c = ensure()
  if (!c || !master || ambient) return
  const out = c.createGain()
  out.gain.value = 0
  out.gain.linearRampToValueAtTime(1, c.currentTime + 3)
  out.connect(master)

  const oscs = [55, 55.7, 82.4].map((f, i) => {
    const o = c.createOscillator()
    o.type = i === 2 ? 'sine' : 'triangle'
    o.frequency.value = f
    const g = c.createGain()
    g.gain.value = i === 2 ? 0.02 : 0.045
    o.connect(g).connect(out)
    o.start()
    return o
  })

  const wind = c.createBufferSource()
  wind.buffer = noiseBuffer(c, 4)
  wind.loop = true
  const wf = c.createBiquadFilter()
  wf.type = 'bandpass'
  wf.frequency.value = 320
  wf.Q.value = 0.6
  const wg = c.createGain()
  wg.gain.value = 0.05
  const lfo = c.createOscillator()
  lfo.frequency.value = 0.07
  const lg = c.createGain()
  lg.gain.value = 180
  lfo.connect(lg).connect(wf.frequency)
  lfo.start()
  wind.connect(wf).connect(wg).connect(out)
  wind.start()

  const crackle = window.setInterval(() => {
    if (Math.random() < 0.6) noise(Math.random() * 0.2, 0.03 + Math.random() * 0.05, 0.05 + Math.random() * 0.06, 2500 + Math.random() * 3000, 2)
  }, 220)

  ambient = {
    stop: () => {
      window.clearInterval(crackle)
      out.gain.linearRampToValueAtTime(0, c.currentTime + 0.5)
      window.setTimeout(() => { oscs.forEach((o) => o.stop()); wind.stop(); lfo.stop(); out.disconnect() }, 700)
    },
  }
}

export function stopAmbient() {
  ambient?.stop()
  ambient = null
}

export function setMuted(m: boolean) {
  muted = m
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05)
  try { window.localStorage.setItem('escape.muted', m ? '1' : '0') } catch { /* ignore */ }
}
export const isMuted = () => muted
export function loadMuted() {
  try { muted = window.localStorage.getItem('escape.muted') === '1' } catch { /* ignore */ }
  return muted
}
