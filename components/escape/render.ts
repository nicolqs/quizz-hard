import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'

// How much the device is asked to draw. `low` is the plain forward render the
// game shipped with; the tiers above add shadows and the film look.
export type Tier = 'high' | 'medium' | 'low'

export interface Quality {
  tier: Tier
  /** Longest texture edge, as a fraction of the authored size. */
  texScale: number
  maxRatio: number
  shadows: 0 | 1 | 2
  shadowSize: number
  bloom: boolean
  grade: boolean
  /** Least time between frames; software rendering gets a slow, steady pace. */
  frameMs?: number
}

const TIERS: Record<Tier, Quality> = {
  high: { tier: 'high', texScale: 1, maxRatio: 2, shadows: 2, shadowSize: 1024, bloom: true, grade: true },
  medium: { tier: 'medium', texScale: 0.5, maxRatio: 1.5, shadows: 1, shadowSize: 512, bloom: true, grade: true },
  low: { tier: 'low', texScale: 0.5, maxRatio: 1, shadows: 0, shadowSize: 0, bloom: false, grade: false },
}

/**
 * `?q=high|medium|low` (remembered for the tab) wins. Otherwise: automated
 * browsers and software renderers get `low`, phones `medium`, the rest `high`.
 */
export function pickQuality(renderer: THREE.WebGLRenderer): Quality {
  let forced: string | null = null
  try {
    forced = new URLSearchParams(window.location.search).get('q') ?? window.sessionStorage.getItem('escape.q') ?? window.localStorage.getItem('escape.q')
    if (forced) window.sessionStorage.setItem('escape.q', forced)
  } catch { /* storage can be blocked */ }
  if (forced === 'high' || forced === 'medium' || forced === 'low') return TIERS[forced]
  // No graphics card (tests, remote desktops): every pixel costs, so draw fewer.
  const soft: Quality = { ...TIERS.low, texScale: 0.25, maxRatio: 0.5, frameMs: 90 }
  if (navigator.webdriver) return soft
  const gl = renderer.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  if (/swiftshader|llvmpipe|software/i.test(name)) return soft
  const phone = Math.min(window.innerWidth, window.innerHeight) < 600 || /Mobi|Android|iPhone/i.test(navigator.userAgent)
  return phone ? TIERS.medium : TIERS.high
}

export const stepDown = (q: Quality): Quality => (q.tier === 'high' ? TIERS.medium : TIERS.low)

/** Vignette, a breath of film grain and a warm-shadow, gold-highlight grade. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, amount: { value: 1 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float time; uniform float amount; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      // Split tone: shadows lean to cool umber, highlights to gold.
      vec3 shadow = vec3(0.92, 0.97, 1.08), high = vec3(1.08, 1.0, 0.86);
      vec3 graded = c.rgb * mix(shadow, high, smoothstep(0.05, 0.75, l));
      // Gentle S-curve for contrast, then a little extra saturation.
      graded = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.22);
      float g = dot(graded, vec3(0.299, 0.587, 0.114));
      graded = mix(vec3(g), graded, 0.94);
      vec2 d = vUv - 0.5;
      float vig = smoothstep(0.95, 0.25, length(d * vec2(1.0, 1.15)));
      graded *= mix(0.55, 1.0, vig);
      graded += (hash(vUv * 900.0) - 0.5) * 0.035;
      gl_FragColor = vec4(mix(c.rgb, graded, amount), c.a);
    }`,
}

export interface Pipeline {
  render: (t: number) => void
  setSize: (w: number, h: number, ratio: number) => void
  dispose: () => void
}

/** The frame, start to finish. On `low` this is a plain render. */
export function createPipeline(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, q: Quality): Pipeline {
  if (!q.bloom && !q.grade) {
    return { render: () => renderer.render(scene, camera), setSize: () => {}, dispose: () => {} }
  }
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.tier === 'high' ? 4 : 0 })
  const composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))
  let bloom: UnrealBloomPass | null = null
  if (q.bloom) {
    bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.7, 1.15)
    composer.addPass(bloom)
  }
  composer.addPass(new OutputPass())
  const grade = q.grade ? new ShaderPass(GradeShader) : null
  if (grade) composer.addPass(grade)
  return {
    render: (t) => {
      if (grade) grade.uniforms.time.value = t % 10
      composer.render()
    },
    setSize: (w, h, ratio) => {
      composer.setPixelRatio(ratio)
      composer.setSize(w, h)
    },
    dispose: () => {
      composer.dispose()
      target.dispose()
    },
  }
}

/**
 * The room photographed from the player's eye and blurred into an environment
 * map, so metal has something real to reflect and stone picks up the bounce of
 * the torches instead of a flat ambient colour.
 */
export function bakeEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Vector3, size: number) {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const rt = pmrem.fromScene(scene, 0.035, 0.1, 40, { size, position: eye })
  pmrem.dispose()
  return rt
}

/** Shadow settings for a torch that is allowed to cast. */
export function enableShadow(light: THREE.PointLight, size: number) {
  light.castShadow = true
  light.shadow.mapSize.set(size, size)
  light.shadow.camera.near = 0.15
  light.shadow.camera.far = 12
  light.shadow.bias = -0.004
  light.shadow.normalBias = 0.03
  light.shadow.radius = 5
}
