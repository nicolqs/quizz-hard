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
      theme: { wall: '#b08a56', accent: '#2f6f8f', light: '#ff9a45', ceiling: 'stone' },
      paintings: entrancePaintings,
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
      theme: { wall: '#a8804f', accent: '#b8862b', light: '#ffa450', ceiling: 'stone' },
      paintings: compass,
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
      theme: { wall: '#8f7350', accent: '#1f3f6f', light: '#ffb060', ceiling: 'stars' },
      paintings: [
        { glyph: 'falcon', yaw: 40, y: 3.3, size: 0.8, color: '#b8862b' },
        { glyph: 'jackal', yaw: 140, y: 3.3, size: 0.8, color: '#2b2b33' },
        { glyph: 'ibis', yaw: 220, y: 3.3, size: 0.8, color: '#9c3b2a' },
        { glyph: 'sun', yaw: 320, y: 3.3, size: 0.8, color: '#d98a2b' },
      ],
      hotspots: [
        { id: 'sarcophagus', prop: 'sarcophagus', yaw: 0, dist: 3.1, scale: 0.9, action: { type: 'puzzle', puzzle: 'seals', next: 'final' } },
        { id: 'jars', prop: 'jars', yaw: 90, action: { type: 'puzzle', puzzle: 'jars' } },
        { id: 'door_gods_back', prop: 'passage', yaw: 180, action: { type: 'door', to: 'gods' } },
        { id: 'starmap', prop: 'starmap', yaw: 270, y: 2.5, action: { type: 'puzzle', puzzle: 'stars' } },
        { id: 'mural', prop: 'stele', yaw: 318, action: { type: 'inspect' } },
      ],
    },
  ],
  puzzles: [
    { id: 'scarabs', chamber: 'entrance', ui: 'sockets', requires: { items: ['scarab1', 'scarab2', 'scarab3', 'scarab4'] }, consumes: ['scarab1', 'scarab2', 'scarab3', 'scarab4'], rewards: { items: ['starchart', 'rubbing'] } },
    { id: 'sunlock', chamber: 'entrance', ui: 'dial', rewards: { items: ['tiles'] }, config: { symbols: ['ankh', 'eye', 'ibis', 'cobra'] } },
    { id: 'cartouche', chamber: 'entrance', ui: 'order', requires: { items: ['tiles'] }, consumes: ['tiles'], rewards: { unlock: 'gods' }, config: { tiles: ['feather', 'water', 'jar', 'lotus', 'reed', 'falcon', 'moon', 'hand'], slots: 5 } },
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
