// Full and light detail (Session 7). Most townsfolk, most of the time, are nowhere near a named survivor
// or one of the dead, and nothing they do there can change a story. They switch to light detail: no
// walking, looking around or furniture, just a timetable. When their routine (civWhere) says they
// should be somewhere else, they vanish from where they are and reappear inside the new place after
// about as long as the walk would take. The moment a survivor or one of the dead comes within range
// of them, they switch back to full detail and carry on from wherever they are.
//
// Every few seconds the map is coarsely marked "hot" around every named survivor and every zombie;
// a townsperson standing on an unmarked patch is light. Only the simulation's own state decides it
// (never the camera), so seeded runs replay exactly.
import { G } from "../state.js";
import { DT, GRASS, H, PAVE, ROAD, W, bid, map } from "../core.js";
import { inside, inL } from "./movement.js";
import { civWhere } from "./civilians.js";
import { RULES } from "../rules.js";

const R = RULES.detail;
const HC = 8, // tiles per patch of the hot map
  HW = Math.ceil(W / HC),
  HH = Math.ceil(H / HC);
let hot = new Uint8Array(HW * HH);

function reset() {
  hot = new Uint8Array(HW * HH);
}

// which townsfolk can be light: healthy, unhurried, on foot, not shut in by a survivor
const canBeLight = (a) =>
  a.type === "c" && !a.inCar && !a.toCar && !a.held && !a.jail && a.home;

// Once every few seconds: mark the map around survivors and the dead, then sort the townsfolk.
function detailTick() {
  if (!R.on) return;
  if (Math.round(G.clock / DT) % Math.round(R.checkEvery / DT)) return;
  hot.fill(0);
  const r = Math.ceil(R.near / HC);
  for (const a of G.ag) {
    if (a.dead) continue;
    const src =
      (a.type === "s" && !a.gone) ||
      (a.type === "z" && !a.jail) ||
      a.type === "i" ||
      a.type === "p";
    if (!src) continue;
    const cx = (a.x / HC) | 0,
      cy = (a.y / HC) | 0;
    for (let y = Math.max(0, cy - r); y <= Math.min(HH - 1, cy + r); y++)
      for (let x = Math.max(0, cx - r); x <= Math.min(HW - 1, cx + r); x++)
        hot[y * HW + x] = 1;
  }
  // moving cars are loud and fast: whoever's near one is full detail too
  for (const v of G.movers) {
    const cx = (v.x / HC) | 0,
      cy = (v.y / HC) | 0;
    if (cx >= 0 && cy >= 0 && cx < HW && cy < HH) hot[cy * HW + cx] = 1;
  }
  let n = 0;
  for (const a of G.ag) {
    if (a.light && a.trip) onTheWay(a);
    if (a.dead || !canBeLight(a)) {
      if (a.light) wakeUp(a);
      continue;
    }
    const k =
      Math.min(HH - 1, (a.y / HC) | 0) * HW + Math.min(HW - 1, (a.x / HC) | 0);
    if (hot[k]) {
      if (a.light) wakeUp(a);
    } else if (!a.light) {
      a.light = true;
      a.path = null;
      a.goL = null;
      a.wait = 0;
      a.trip = null;
    }
    if (a.light) n++;
  }
  G.lightCount = n;
}

// Someone on a light-detail trip is out on the streets for as long as the walk takes, so as far as
// anyone could tell they're somewhere on the way: a street or path tile near the straight line
// between where they set off and where they're going. If the dead come near, they meet them there.
function onTheWay(a) {
  const p = wayPoint(a);
  if (p) {
    a.x = p[0];
    a.y = p[1];
  }
}
// where that is, without moving them (the screen uses this too, every frame, to draw walkers)
function wayPoint(a) {
  const t = a.trip,
    f = Math.min(1, 1 - t.left / t.total),
    px = t.x0 + (t.l.cx - t.x0) * f,
    py = t.y0 + (t.l.cy - t.y0) * f;
  for (let r = 0; r <= R.streetSearch; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = Math.floor(px) + dx,
          y = Math.floor(py) + dy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = y * W + x,
          tt = map[i];
        if (bid[i] < 0 && (tt === ROAD || tt === PAVE || tt === GRASS))
          return [x + 0.5, y + 0.5];
      }
  return null;
}

// back to full detail: they carry on from where they are (out on the street, if mid-trip)
function wakeUp(a) {
  a.light = false;
  a.trip = null;
  a.away = false;
  a.path = null;
  a.goL = null;
  a.wait = 0;
}

// Each tick for a light-detail townsperson, instead of looking around and walking.
function lightTick(a) {
  const l = civWhere(a);
  if (a.trip) {
    if (a.trip.l !== l) a.trip = null;
    else {
      a.trip.left -= DT;
      if (a.trip.left > 0) return;
      const [x, y] = inside(l);
      a.x = x;
      a.y = y;
      a.away = false;
      a.trip = null;
      return;
    }
  }
  if (inL(a, l)) {
    a.away = false;
    return;
  }
  const d = Math.hypot(l.cx - a.x, l.cy - a.y);
  const total = d / (a.sp || 1);
  a.trip = { l, left: total, total, x0: a.x, y0: a.y };
  a.away = true; // on their way: not drawn (see onTheWay for where they are)
}

export { detailTick, lightTick, wayPoint, reset as resetDetail };
