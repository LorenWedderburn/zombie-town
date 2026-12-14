// Full and light detail (Session 7). Most townsfolk, most of the time, are nowhere near a named survivor
// or one of the dead, and nothing they do there can change a story. They switch to light detail: no
// looking around or furniture while they're settled at home, work or the pub. When their routine
// (civWhere) says it's time to be somewhere else, they switch back to full detail and walk there
// like anyone else, so nobody ever hops across the map. The moment a survivor or one of the dead
// comes within range of them, they switch back to full detail too.
//
// Every few seconds the map is coarsely marked "hot" around every named survivor and every zombie;
// a townsperson standing on an unmarked patch is light. Only the simulation's own state decides it
// (never the camera), so seeded runs replay exactly.
import { G } from "../state.js";
import { DT, H, W } from "../core.js";
import { inL } from "./movement.js";
import { civWhere } from "./civilians.js";
import { RULES } from "../rules.js";
import { dayNo, hour } from "./time.js";

const R = RULES.detail;
const HC = 8, // tiles per patch of the hot map
  HW = Math.ceil(W / HC),
  HH = Math.ceil(H / HC);
let hot = new Uint8Array(HW * HH);

function reset() {
  hot = new Uint8Array(HW * HH);
}

// which townsfolk can be light: healthy, unhurried, on foot, not shut in by a survivor
// and settled where they are: anyone on their way somewhere walks it in full detail
const canBeLight = (a) =>
  a.type === "c" &&
  !a.inCar &&
  !a.toCar &&
  !a.held &&
  !a.jail &&
  a.home &&
  !a.goL &&
  !(a.path && a.path.length);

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
    }
    if (a.light) n++;
  }
  G.lightCount = n;
}

// back to full detail: they carry on from where they are
function wakeUp(a) {
  a.light = false;
  a.path = null;
  a.goL = null;
  a.wait = 0;
}

// Each tick for a light-detail townsperson, instead of looking around: they stay put until their
// timetable says it's time to be somewhere else, then switch back to full detail and walk there.
// The common case (an ordinary townsperson with no errand, shift, plan to leave or reason to hide) is
// worked out here exactly as civWhere would, without its other checks; anything else, and the first
// look at a new evening (which picks where they'll go), goes to civWhere itself.
const C = RULES.civilians;
function lightTick(a) {
  let l;
  if (a.type === "c" && !a.leaving && !a.hide && !a.errand && !a.shift) {
    const h = (hour() + a.off + 24) % 24;
    if (h >= C.homeFrom || h < C.homeUntil) l = a.home;
    else if (h < C.workUntil)
      l =
        h >= C.lunchFrom && h < C.lunchUntil && a.lunch && a.lunchAt
          ? a.lunchAt
          : a.job;
    else if (a.eveD === dayNo()) l = a.eve;
    else l = civWhere(a);
  } else l = civWhere(a);
  if (!inL(a, l)) wakeUp(a);
}

export { detailTick, lightTick, reset as resetDetail };
