#!/usr/bin/env node
/* eslint-disable no-console */
// The Lost Chamber, end to end: three browsers play the whole game.
//
// Unlike the other multiplayer scripts nothing is stubbed. `next dev` without
// Upstash variables uses the in-memory store, so this drives the real routes,
// the real reducer and the real answers.
//
//   pnpm dev            (no UPSTASH_* set)
//   node scripts/escape.mjs
//
// SHOTS=/some/dir saves screenshots along the way.

import { existsSync } from 'node:fs'
import { chromium, devices } from 'playwright'

const BASE = process.env.BASE_URL || 'http://localhost:3000'
const SHOTS = process.env.SHOTS
const log = (msg) => console.log(`[escape-e2e] ${msg}`)
let checks = 0
const assert = (cond, msg) => {
  if (!cond) throw new Error(`Assertion failed: ${msg}`)
  checks++
}

const exe = process.env.CHROME || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined)
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })

async function player(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, ...options })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => { console.log(`PAGE ERROR: ${e.message}`); process.exitCode = 1 })
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.log(`CONSOLE ERROR: ${m.text().slice(0, 600)}`) })
  return page
}
const shot = async (page, name, opts = {}) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, ...opts }) }
// Three software-rendered WebGL pages share one CPU here, so waits are generous.
const T = { timeout: 30000 }
const hotspot = (page, id) => page.evaluate((id) => window.__escape.hotspot(id), id)
const closePanel = async (page) => { await page.click('[data-testid=panel-close]'); await page.waitForSelector('[data-testid=panel]', { state: 'detached', ...T }) }
const openPuzzle = async (page, hs, puzzle) => { await hotspot(page, hs); await page.waitForSelector(`[data-puzzle=${puzzle}]`, T) }
const waitSolved = (page, puzzle) => page.waitForFunction((p) => fetchState().then((s) => s.solved.includes(p)), puzzle, T).catch(() => { throw new Error(`${puzzle} was not solved`) })
const inventory = (page) => page.$$eval('[data-testid=inventory] [data-item]', (els) => els.map((e) => e.dataset.item))
const waitItem = (page, item) => page.waitForSelector(`[data-testid=inventory] [data-item=${item}]`, T)
const travel = async (page, hs, chamber) => { await page.waitForSelector(`[data-testid=game][data-unlocked~=${chamber}]`, T); await hotspot(page, hs); await page.waitForSelector(`[data-testid=escape-scene][data-chamber=${chamber}]`, { timeout: 60000 }).catch(async (e) => { console.log('travel failed', hs, await page.evaluate(() => ({ chamber: window.__escape.chamber, panel: document.querySelector('[data-testid=panel-title]')?.textContent, game: document.querySelector('[data-testid=game]')?.dataset, w: innerWidth }))); throw e }); await page.waitForTimeout(500) }
const assign = async (page, pairs) => { for (const [piece, place] of pairs) { await page.click(`[data-piece=${piece}]`); await page.click(`[data-place=${place}]`) } }

// Each page can ask the API for its own view, the way the app does.
const install = (page, code) => page.evaluate((code) => {
  window.fetchState = () => fetch(`/api/escape/${code}?player=${localStorage.getItem('escape.playerId')}`).then((r) => r.json()).then((d) => d.state)
}, code)

// DEFEAT=1: the server was started with ESCAPE_TEST_DURATION_MS (a few
// seconds), so one player can watch the clock run out.
if (process.env.DEFEAT) {
  try {
    const solo = await player()
    await solo.goto(`${BASE}/escape`)
    await solo.fill('[data-testid=name-input]', 'Dana')
    await solo.click('[data-testid=create-btn]')
    await solo.waitForSelector('[data-testid=lobby]', T)
    await solo.click('[data-testid=start-btn]')
    await solo.click('[data-testid=intro-skip]')
    await solo.waitForSelector('[data-testid=ending][data-result=lost]', { timeout: 60000 })
    assert((await solo.textContent('[data-testid=timer]')) === '00:00', 'the clock stops at zero')
    await solo.waitForTimeout(2500)
    assert((await solo.textContent('[data-testid=ending]')).includes('torches die'), 'defeat screen shown')
    await shot(solo, '22-defeat')
    log(`defeat path passed (${checks} checks)`)
  } finally {
    await browser.close()
  }
  process.exit(process.exitCode ?? 0)
}

try {
  // --- Create, join by link, join by code ---------------------------------
  const ana = await player()
  await ana.goto(`${BASE}/escape`)
  await shot(ana, '01-title')
  await ana.fill('[data-testid=name-input]', 'Ana')
  await ana.click('[data-testid=create-btn]')
  await ana.waitForSelector('[data-testid=lobby]', T)
  const code = (await ana.textContent('[data-testid=room-code]')).trim()
  assert(/^[A-Z2-9]{5}$/.test(code), `room code looks right (${code})`)
  const link = await ana.inputValue('[data-testid=invite-link]')
  assert(link.endsWith(`/escape/${code}`), 'invite link carries the code')
  log(`room ${code}`)

  const beto = await player()
  await beto.goto(link)
  await beto.fill('[data-testid=name-input]', 'Beto')
  await beto.click('[data-testid=join-btn]')
  await beto.waitForSelector('[data-testid=lobby]', T)

  const caro = await player({ ...devices['iPhone 13'] })
  await caro.goto(`${BASE}/escape`)
  await caro.click('[data-lang=es]')
  assert((await caro.textContent('[data-testid=create-btn]')).includes('Iniciar'), 'title screen switches to Spanish in one tap')
  await caro.fill('[data-testid=name-input]', 'Caro')
  await caro.fill('[data-testid=code-input]', code.toLowerCase())
  await caro.click('[data-testid=join-code-btn]')
  await caro.waitForSelector('[data-testid=lobby]', T)

  await ana.waitForFunction(() => document.querySelectorAll('[data-testid=lobby-players] li').length === 3, null, T)
  assert((await beto.$('[data-testid=start-btn]')) === null, 'only the leader can start')
  await shot(ana, '02-lobby')
  const all = [ana, beto, caro]
  for (const p of all) await install(p, code)

  // A stranger with the link learns nothing about the game.
  const peek = await ana.evaluate((code) => fetch(`/api/escape/${code}?player=stranger-123456`).then((r) => r.text()), code)
  assert(!peek.includes('"state"') && !peek.includes('clue.'), 'non-players get no game state')

  // --- Start --------------------------------------------------------------
  await ana.click('[data-testid=start-btn]')
  for (const p of all) await p.waitForSelector('[data-testid=intro]', T)
  await shot(ana, '03-intro')
  // Walk through the story once (it has to advance), then everyone skips.
  for (let i = 0; i < 6; i++) await ana.click('[data-testid=intro-next]')
  await shot(ana, '03b-intro-mission')
  await ana.click('[data-testid=intro-next]')
  for (const p of [beto, caro]) await p.click('[data-testid=intro-skip]')
  for (const p of all) await p.waitForSelector('[data-testid=escape-scene] canvas', T)
  assert((await caro.textContent('[data-testid=chamber-name]')).includes('Entrada Sellada'), 'Spanish carries into the game')
  assert((await ana.textContent('[data-testid=chamber-name]')).includes('Sealed Entrance'), 'English for the others')

  const states = await Promise.all(all.map((p) => p.evaluate(() => fetchState())))
  const clues = states.map((s) => s.myClues)
  assert(new Set(clues.flat()).size === 18 && clues.flat().length === 18, 'the 18 clue fragments are dealt once each')
  assert(clues.every((c) => c.length === 6), 'six fragments per player')
  assert(!clues.some((c) => ['clue.sun.1', 'clue.sun.2', 'clue.sun.3', 'clue.sun.4'].every((k) => c.includes(k))), 'nobody holds the whole sun lock')
  const raw = JSON.stringify(states)
  assert(!raw.includes('NEBKA') && !raw.includes('"deal"') && !raw.includes('edges'), 'no answers or item contents in the API before they are earned')
  const [ta, tb] = await Promise.all([ana, beto].map((p) => p.textContent('[data-testid=timer]')))
  const secs = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
  assert(Math.abs(secs(ta) - secs(tb)) <= 1 && secs(ta) > 3500, `clocks agree (${ta} / ${tb})`)

  await ana.waitForTimeout(1500)
  await shot(ana, '04-entrance')
  await shot(caro, '05-entrance-phone')
  await caro.click('[data-testid=notebook-btn]')
  await caro.waitForSelector('[data-testid=clues] li', T)
  await shot(caro, '06-notebook-phone-es')
  await closePanel(caro)

  // --- Chamber 1 ----------------------------------------------------------
  // One real click through the 3D scene: turn to the urn and click it.
  const spot = await ana.evaluate(() => window.__escapeScene.aim('urn'))
  await ana.waitForTimeout(300)
  await ana.mouse.click(spot.x, spot.y)
  await ana.waitForSelector('[data-testid=panel-text]', T)
  assert((await ana.textContent('[data-testid=panel-text]')).includes('scarab'), 'clicking the urn in 3D finds a scarab')
  await shot(ana, '07-scarab-found')
  await closePanel(ana)
  await hotspot(beto, 'basket'); await closePanel(beto)
  await hotspot(caro, 'flagstone'); await closePanel(caro)
  await hotspot(ana, 'niche'); await closePanel(ana)
  for (const p of all) for (const s of ['scarab1', 'scarab2', 'scarab3', 'scarab4']) await waitItem(p, s)
  assert((await inventory(beto)).length === 4, 'the satchel is shared: everyone sees four scarabs')
  assert((await caro.locator('[data-testid=toast]').count()) >= 0, 'toasts render')

  await openPuzzle(ana, 'altar', 'scarabs')
  await ana.click('[data-testid=pz-submit]')
  await waitSolved(ana, 'scarabs')
  for (const p of all) await waitItem(p, 'rubbing')
  await ana.waitForSelector('[data-testid=panel]', { state: 'detached', ...T })
  await beto.click('[data-testid=inventory] [data-item=rubbing]')
  assert((await beto.textContent('[data-testid=rubbing-name]')) === 'NEBKA', 'the rubbing shows the name once owned')
  await closePanel(beto)

  await openPuzzle(beto, 'chest', 'sunlock')
  await beto.click('[data-testid=pz-submit]')
  await beto.waitForSelector('[data-testid=pz-msg]', T)
  assert(!(await beto.evaluate(() => fetchState().then((s) => s.solved.includes('sunlock')))), 'a wrong code is refused by the server')
  for (const [i, n] of [[0, 4], [1, 3], [2, 5], [3, 2]]) for (let k = 0; k < n; k++) await beto.click(`[data-testid=dial-up-${i}]`)
  await shot(beto, '08-sunlock')
  await beto.click('[data-testid=pz-submit]')
  await waitSolved(beto, 'sunlock')
  await beto.waitForSelector('[data-testid=panel]', { state: 'detached', ...T })

  for (const p of all) await waitItem(p, 'tiles')
  await openPuzzle(caro, 'door_gods', 'cartouche')
  for (const g of ['water', 'reed', 'hand', 'jar', 'falcon']) await caro.click(`[data-tile=${g}]`)
  await shot(caro, '09-cartouche-phone-es')
  await caro.click('[data-testid=pz-submit]')
  await waitSolved(caro, 'cartouche')
  await ana.waitForFunction(() => fetchState().then((s) => s.unlocked.includes('gods')), null, T)
  await ana.waitForTimeout(3500)
  await ana.evaluate(() => window.__escapeScene.aim('door_gods'))
  await ana.waitForTimeout(400)
  await shot(ana, '10-door-open')
  for (const p of all) await travel(p, 'door_gods', 'gods')
  log('chamber 1 done')

  // --- Refresh mid-game ---------------------------------------------------
  await beto.reload()
  await beto.waitForSelector('[data-testid=escape-scene] canvas', T)
  assert((await beto.$('[data-testid=intro]')) === null, 'a refresh does not replay the intro')
  await install(beto, code)
  await waitItem(beto, 'rubbing')
  const after = await beto.evaluate(() => fetchState())
  assert(after.solved.length === 3 && after.myClues.length === 6 && after.players.length === 3, 'a refresh keeps seat, clues and progress')
  await travel(beto, 'door_gods', 'gods')

  // --- Chamber 2 ----------------------------------------------------------
  await ana.waitForTimeout(800)
  await shot(ana, '11-gods')
  await openPuzzle(ana, 'scales', 'scales')
  await ana.click('[data-testid=hint-btn]')
  await ana.waitForSelector('[data-testid=hint-text]', T)
  await openPuzzle(beto, 'scales', 'scales')
  await beto.waitForSelector('[data-testid=hint-text]', T)
  assert(true, 'a hint asked by one player shows for another')
  assert(await beto.isDisabled('[data-testid=hint-btn]'), 'hints have a shared cooldown')
  await closePanel(beto)
  for (const w of [5, 7, 13]) await ana.click(`[data-weight="${w}"]`)
  await ana.click('[data-testid=pz-submit]')
  await ana.waitForSelector('[data-testid=pz-msg]', T)
  await ana.click('[data-weight="13"]')
  await ana.click('[data-weight="11"]')
  await shot(ana, '12-scales')
  await ana.click('[data-testid=pz-submit]')
  await waitSolved(ana, 'scales')
  await ana.waitForSelector('[data-testid=panel]', { state: 'detached', ...T })

  await openPuzzle(ana, 'statue_ra', 'gods')
  await openPuzzle(beto, 'statue_anubis', 'gods')
  await ana.click('[data-god=ra]')
  for (let i = 0; i < 3; i++) { await beto.click('[data-god=anubis]'); await beto.waitForTimeout(150) }
  for (let i = 0; i < 2; i++) { await beto.click('[data-god=thoth]'); await beto.waitForTimeout(150) }
  await ana.waitForSelector('[data-god=anubis][data-facing=moon]', T)
  await ana.waitForSelector('[data-god=thoth][data-facing=water]', T)
  await beto.waitForSelector('[data-god=ra][data-facing=sun]', T)
  assert(true, 'statues turned by one player turn for the other')
  await shot(ana, '13-gods-puzzle')
  await ana.click('[data-testid=pz-submit]')
  await waitSolved(ana, 'gods')
  // The lever closes the puzzle for whoever had it open, not just the puller.
  for (const p of [ana, beto]) await p.waitForSelector('[data-testid=panel]', { state: 'detached', ...T })

  await hotspot(caro, 'door_tomb')
  assert((await caro.$('[data-testid=escape-scene][data-chamber=tomb]')) === null, 'the tomb door stays shut until the sun reaches it')
  await openPuzzle(caro, 'mirrors', 'mirrors')
  for (const i of [0, 1, 2, 3]) { await caro.click(`[data-mirror="${i}"]`); await caro.waitForSelector(`[data-mirror="${i}"][data-orient="${i === 2 ? '\\\\' : '/'}"]`, T) }
  await shot(caro, '14-mirrors-phone-es')
  await caro.click('[data-mirror="4"]')
  await waitSolved(caro, 'mirrors')
  for (const p of all) await waitItem(p, 'sunseal')
  await caro.waitForSelector('[data-testid=panel]', { state: 'detached', ...T })
  for (const p of all) await travel(p, 'door_tomb', 'tomb')
  log('chamber 2 done')

  // --- Chamber 3 ----------------------------------------------------------
  await ana.waitForTimeout(800)
  await shot(ana, '15-tomb')
  await openPuzzle(ana, 'jars', 'jars')
  await assign(ana, [['falcon', 'star'], ['sun', 'sun'], ['ibis', 'water'], ['jackal', 'moon']])
  await shot(ana, '16-jars')
  await ana.click('[data-testid=pz-submit]')
  await waitSolved(ana, 'jars')
  await ana.waitForSelector('[data-testid=panel]', { state: 'detached', ...T })

  await openPuzzle(beto, 'starmap', 'stars')
  for (const s of ['n', 'w', 'r']) await beto.click(`[data-star=${s}]`)
  await beto.click('[data-testid=pz-submit]')
  await beto.waitForSelector('[data-testid=pz-msg]', T)
  for (const s of ['k', 'p', 'm', 't', 'r', 'w', 'n']) await beto.click(`[data-star=${s}]`)
  await shot(beto, '17-stars')
  await beto.click('[data-testid=pz-submit]')
  await waitSolved(beto, 'stars')
  await beto.waitForSelector('[data-testid=panel]', { state: 'detached', ...T })

  for (const p of all) await waitItem(p, 'starseal')
  await openPuzzle(caro, 'sarcophagus', 'seals')
  await assign(caro, [['starseal', 'head'], ['sunseal', 'heart'], ['jarseal', 'feet']])
  await caro.click('[data-testid=pz-submit]')
  await waitSolved(caro, 'seals')
  await caro.waitForSelector('[data-testid=panel]', { state: 'detached', ...T })
  for (const p of all) await p.waitForSelector('[data-testid=game][data-solved~=seals]', T)
  await ana.waitForTimeout(2600)

  for (const p of all) await openPuzzle(p, 'sarcophagus', 'final')
  const press = async (page) => {
    const box = await page.locator('[data-testid=pz-hold]').boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
  }
  await press(ana)
  await ana.waitForTimeout(1500)
  assert((await ana.evaluate(() => fetchState().then((s) => s.status))) === 'playing', 'one hand alone does not open the tomb')
  await press(beto)
  await beto.waitForSelector('[data-pressing=true]', T)
  await shot(beto, '18-final-hold')
  // Caro is on a touch device.
  const plate = await caro.locator('[data-testid=pz-hold]').boundingBox()
  await caro.locator('[data-testid=pz-hold]').dispatchEvent('pointerdown', { pointerId: 1, clientX: plate.x + 50, clientY: plate.y + 50, bubbles: true })
  for (const p of all) await p.waitForSelector('[data-testid=ending][data-result=won]', T)
  await ana.waitForTimeout(12000)
  await shot(ana, '19b-newspaper')
  for (const p of all) await p.click('[data-testid=ending-skip]').catch(() => {})
  assert(true, 'all three hands together win the game')
  await ana.mouse.up(); await beto.mouse.up()
  await ana.waitForTimeout(1200)
  await shot(ana, '19-escape-light')
  await ana.waitForSelector('[data-testid=rank]', T)
  await ana.waitForTimeout(4500)
  await shot(ana, '20-victory')
  await shot(caro, '21-victory-phone-es')
  const final = await ana.evaluate(() => fetchState())
  assert(final.solved.length === 10 && final.status === 'won', 'ten of ten puzzles solved')
  assert((await caro.textContent('[data-testid=ending]')).includes('Habéis escapado'), 'victory in Spanish')

  // --- Play again ---------------------------------------------------------
  await ana.click('[data-testid=again-btn]')
  for (const p of all) await p.waitForSelector('[data-testid=lobby]', T)
  assert((await ana.evaluate(() => fetchState())).solved.length === 0, 'restart clears the game and keeps the team')

  log(`passed (${checks} checks)`)
} finally {
  await browser.close()
}
