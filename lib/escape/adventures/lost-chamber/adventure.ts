import type { Adventure, Painting } from '../../engine/types'

// Client-safe definition of The Lost Chamber: what exists and where. Answers
// live in solutions.server.ts and are never bundled for the browser.

// The Sun Lock asks how many of each symbol the entrance walls carry. Listed
// in wall order; the counts are simply what is painted.
const frieze = ['eye', 'cobra', 'ankh', 'eye', 'ibis', 'cobra', 'eye', 'ankh', 'cobra', 'eye', 'ibis', 'cobra', 'ankh', 'eye']
const friezeColor: Record<string, string> = { eye: '#2f6f8f', cobra: '#3f7a4a', ankh: '#b8862b', ibis: '#9c3b2a' }
const entrancePaintings: Painting[] = frieze.map((glyph, i) => ({
  glyph, yaw: 13 + i * (360 / frieze.length), y: 3.15 + (i % 2) * 0.35, size: 0.62, color: friezeColor[glyph],
}))

const compass: Painting[] = [
  { glyph: 'star', yaw: 0, y: 3.7, size: 0.9, color: '#d9c06a' },
  { glyph: 'sun', yaw: 90, y: 3.7, size: 0.9, color: '#d98a2b' },
  { glyph: 'water', yaw: 180, y: 3.7, size: 0.9, color: '#3f86a8' },
  { glyph: 'moon', yaw: 270, y: 3.7, size: 0.9, color: '#c9d2dc' },
]

export const lostChamber: Adventure = {
  id: 'lost-chamber',
  durationMs: 60 * 60 * 1000,
  start: 'entrance',
  items: {
    scarab1: { glyph: 'scarab' }, scarab2: { glyph: 'scarab' }, scarab3: { glyph: 'scarab' }, scarab4: { glyph: 'scarab' },
    starchart: { glyph: 'star' }, rubbing: { glyph: 'scroll' }, tiles: { glyph: 'tiles' }, mirror: { glyph: 'disc' },
    tablet: { glyph: 'tablet' }, sunseal: { glyph: 'sun' }, starseal: { glyph: 'star' }, jarseal: { glyph: 'jar' },
  },
  chambers: [
    {
      id: 'entrance',
      theme: { wall: '#b08a56', accent: '#2f6f8f', light: '#ffb878', ceiling: 'stone' },
      paintings: entrancePaintings,
      // Painted corridor: a plain stone coffin, a dark passage beyond, carved pillars both sides.
      backdrop: {
        src: '/escape/pano/entrance',
        spots: {
          door_gods: { x: 0.45, y: 0.42, r: 0.1 }, urn: { x: 0.08, y: 0.66 }, stele: { x: 0.93, y: 0.5, r: 0.09 }, basket: { x: 0.78, y: 0.62 },
          chest: { x: 0.47, y: 0.68, r: 0.08 }, flagstone: { x: 0.86, y: 0.93 }, altar: { x: 0.46, y: 0.87, r: 0.09 }, niche: { x: 0.27, y: 0.4, r: 0.08 },
        },
        frieze: { x0: 0.12, x1: 0.88, y: 0.15, size: 0.045, stagger: 0.06 },
      },
      hotspots: [
        { id: 'door_gods', prop: 'door', yaw: 0, action: { type: 'door', to: 'gods', puzzle: 'cartouche' } },
        { id: 'urn', prop: 'urn', yaw: 42, action: { type: 'collect', item: 'scarab1' } },
        { id: 'stele', prop: 'stele', yaw: 78, action: { type: 'inspect' } },
        { id: 'basket', prop: 'basket', yaw: 115, action: { type: 'collect', item: 'scarab2' } },
        { id: 'chest', prop: 'chest', yaw: 152, action: { type: 'puzzle', puzzle: 'sunlock' } },
        { id: 'flagstone', prop: 'flagstone', yaw: 205, dist: 2.3, action: { type: 'collect', item: 'scarab3' } },
        { id: 'altar', prop: 'altar', yaw: 250, action: { type: 'puzzle', puzzle: 'scarabs' } },
        { id: 'niche', prop: 'niche', yaw: 302, y: 1.25, action: { type: 'collect', item: 'scarab4' } },
      ],
    },
    {
      id: 'gods',
      theme: { wall: '#a8804f', accent: '#b8862b', light: '#ffbe80', ceiling: 'stone' },
      paintings: compass,
      // Pillared hall: statues in wall niches, a carved coffin, daylight from a passage on the right.
      backdrop: {
        src: '/escape/pano/gods',
        spots: {
          door_tomb: { x: 0.82, y: 0.45, r: 0.09 }, numerals: { x: 0.05, y: 0.4, r: 0.07 }, statue_horus: { x: 0.125, y: 0.42, r: 0.05 }, statue_thoth: { x: 0.125, y: 0.55, r: 0.05 },
          statue_ra: { x: 0.285, y: 0.48, r: 0.05 }, scales: { x: 0.55, y: 0.7, r: 0.1 }, statue_anubis: { x: 0.285, y: 0.6, r: 0.05 }, mirrors: { x: 0.79, y: 0.95, r: 0.06 },
          door_entrance: { x: 0.3, y: 0.92, r: 0.07 },
        },
        frieze: { x0: 0.42, x1: 0.78, y: 0.31, size: 0.045 },
        flames: [{ x: 0.07, y: 0.79, r: 0.1 }, { x: 0.26, y: 0.76, r: 0.1 }, { x: 0.85, y: 0.77, r: 0.1 }, { x: 0.79, y: 0.92, r: 0.14 }],
      },
      hotspots: [
        { id: 'door_tomb', prop: 'door', yaw: 0, action: { type: 'door', to: 'tomb' } },
        { id: 'numerals', prop: 'stele', yaw: 70, action: { type: 'inspect' } },
        { id: 'statue_ra', prop: 'statue:ra', yaw: 38, dist: 3.85, scale: 0.85, action: { type: 'puzzle', puzzle: 'gods' } },
        { id: 'scales', prop: 'scales', yaw: 98, action: { type: 'puzzle', puzzle: 'scales' } },
        { id: 'statue_anubis', prop: 'statue:anubis', yaw: 135, dist: 3.85, scale: 0.85, action: { type: 'puzzle', puzzle: 'gods' } },
        { id: 'door_entrance', prop: 'passage', yaw: 180, action: { type: 'door', to: 'entrance' } },
        { id: 'statue_horus', prop: 'statue:horus', yaw: 225, dist: 3.85, scale: 0.85, action: { type: 'puzzle', puzzle: 'gods' } },
        { id: 'mirrors', prop: 'mirrors', yaw: 270, action: { type: 'puzzle', puzzle: 'mirrors' } },
        { id: 'statue_thoth', prop: 'statue:thoth', yaw: 322, dist: 3.85, scale: 0.85, action: { type: 'puzzle', puzzle: 'gods' } },
      ],
    },
    {
      id: 'tomb',
      theme: { wall: '#8f7350', accent: '#1f3f6f', light: '#ffc48a', ceiling: 'stars' },
      paintings: [
        { glyph: 'falcon', yaw: 40, y: 3.3, size: 0.8, color: '#b8862b' },
        { glyph: 'jackal', yaw: 140, y: 3.3, size: 0.8, color: '#2b2b33' },
        { glyph: 'ibis', yaw: 220, y: 3.3, size: 0.8, color: '#9c3b2a' },
        { glyph: 'sun', yaw: 320, y: 3.3, size: 0.8, color: '#d98a2b' },
      ],
      // The burial chamber: the gold coffin in its stone trough, candles and jars behind.
      backdrop: {
        src: '/escape/pano/tomb',
        spots: {
          sarcophagus: { x: 0.7, y: 0.32, r: 0.12 }, jars: { x: 0.03, y: 0.37, r: 0.06 }, mural: { x: 0.17, y: 0.15, r: 0.08 },
          starmap: { x: 0.8, y: 0.14, r: 0.06 }, door_gods_back: { x: 0.94, y: 0.75, r: 0.07 },
        },
        frieze: { x0: 0.28, x1: 0.55, y: 0.13, size: 0.045 },
        flames: [{ x: 0.055, y: 0.13, r: 0.1 }, { x: 0.6, y: 0.05, r: 0.1 }, { x: 0.89, y: 0.08, r: 0.1 }],
      },
      hotspots: [
        { id: 'sarcophagus', prop: 'sarcophagus', yaw: 0, dist: 3.1, scale: 0.9, action: { type: 'puzzle', puzzle: 'seals', next: 'final' } },
        { id: 'jars', prop: 'jars', yaw: 90, action: { type: 'puzzle', puzzle: 'jars' } },
        { id: 'door_gods_back', prop: 'passage', yaw: 180, action: { type: 'door', to: 'gods' } },
        { id: 'starmap', prop: 'starmap', yaw: 270, y: 2.5, action: { type: 'puzzle', puzzle: 'stars' } },
        { id: 'mural', prop: 'stele', yaw: 318, action: { type: 'inspect' } },
      ],
    },
  ],
  guide: {
    sunlock: [1, 2, 3, 4].map((n) => `clue.sun.${n}`),
    cartouche: [1, 2, 3, 4, 5].map((n) => `clue.cart.${n}`),
    gods: [1, 2, 3, 4].map((n) => `clue.gods.${n}`),
    stars: [1, 2].map((n) => `clue.stars.${n}`),
    seals: [1, 2, 3].map((n) => `clue.seals.${n}`),
  },
  goals: {
    entrance: ['found:urn,basket,flagstone,niche', 'scarabs', 'sunlock', 'cartouche'],
    gods: ['scales', 'gods', 'mirrors'],
    tomb: ['jars', 'stars', 'seals', 'final'],
  },
  puzzles: [
    { id: 'scarabs', chamber: 'entrance', ui: 'sockets', requires: { items: ['scarab1', 'scarab2', 'scarab3', 'scarab4'] }, consumes: ['scarab1', 'scarab2', 'scarab3', 'scarab4'], rewards: { items: ['starchart', 'rubbing'] } },
    { id: 'sunlock', chamber: 'entrance', ui: 'dial', rewards: { items: ['tiles'] }, config: { symbols: ['cobra', 'ankh', 'eye', 'ibis'] } },
    { id: 'cartouche', chamber: 'entrance', ui: 'order', requires: { items: ['tiles'] }, consumes: ['tiles'], rewards: { unlock: 'gods' }, config: { tiles: ['feather', 'water', 'jar', 'lotus', 'reed', 'falcon', 'moon', 'hand'], slots: 5, sounds: { water: 'N', reed: 'E', hand: 'B', jar: 'K', falcon: 'A' } } },
    { id: 'scales', chamber: 'gods', ui: 'scales', rewards: { items: ['mirror'] }, config: { weights: [2, 3, 5, 7, 11, 13], count: 3, target: 23 } },
    { id: 'gods', chamber: 'gods', ui: 'statues', rewards: { items: ['tablet'] }, config: { gods: ['ra', 'anubis', 'horus', 'thoth'], walls: ['star', 'sun', 'water', 'moon'] } },
    { id: 'mirrors', chamber: 'gods', ui: 'mirrors', consumes: ['mirror'], rewards: { items: ['sunseal'], unlock: 'tomb' } },
    { id: 'jars', chamber: 'tomb', ui: 'jars', rewards: { items: ['jarseal'] }, config: { jars: ['ibis', 'sun', 'jackal', 'falcon'], niches: ['moon', 'star', 'water', 'sun'] } },
    {
      id: 'stars', chamber: 'tomb', ui: 'stars', requires: { items: ['starchart'] }, rewards: { items: ['starseal'] },
      config: {
        stars: [
          { id: 'k', x: 18, y: 72, bright: true }, { id: 'p', x: 34, y: 44 }, { id: 'm', x: 54, y: 56 }, { id: 't', x: 68, y: 32 },
          { id: 'r', x: 86, y: 50 }, { id: 'w', x: 76, y: 76 }, { id: 'n', x: 50, y: 88 }, { id: 'q', x: 28, y: 16 }, { id: 'v', x: 58, y: 12 },
        ],
      },
    },
    { id: 'seals', chamber: 'tomb', ui: 'seals', requires: { items: ['sunseal', 'starseal', 'jarseal'] }, consumes: ['sunseal', 'starseal', 'jarseal'], config: { sockets: ['head', 'heart', 'feet'], seals: ['sunseal', 'jarseal', 'starseal'] } },
    { id: 'final', chamber: 'tomb', ui: 'hold', requires: { solved: ['seals'] }, win: true },
  ],
}
