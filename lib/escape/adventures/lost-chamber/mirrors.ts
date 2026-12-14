// The Path of Ra board. The rules are public (players see the beam bend), so
// this file is shared: the client draws the beam with the same function the
// server uses to decide the puzzle is solved.
export const GRID = 5
export const SOURCE = { x: -1, y: 2 }
export const TARGET = { x: 1, y: 5 }
/** Index 0 is the bracket that stays empty until the team finds the mirror. */
export const MIRRORS = [
  { x: 2, y: 2 }, { x: 2, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 1, y: 3 }, { x: 0, y: 0 }, { x: 3, y: 4 },
]
/** true = "/", false = "\". */
export const INITIAL = [false, false, true, false, false, true, true]

export function trace(orient: boolean[], hasFirst: boolean): { path: { x: number; y: number }[]; hit: boolean } {
  let x = SOURCE.x, y = SOURCE.y, dx = 1, dy = 0
  const path = [{ x, y }]
  for (let step = 0; step < 100; step++) {
    x += dx; y += dy
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) {
      path.push({ x, y })
      return { path, hit: x === TARGET.x && y === TARGET.y }
    }
    const i = MIRRORS.findIndex((m) => m.x === x && m.y === y)
    if (i >= 0 && (i > 0 || hasFirst)) {
      path.push({ x, y })
      ;[dx, dy] = orient[i] ? [-dy, -dx] : [dy, dx]
    }
  }
  return { path, hit: false }
}
