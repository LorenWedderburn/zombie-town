// Lights after dark: lit windows and street lights, and the dead drawn to them.
//
// Once it's getting dark, a building's windows glow if anyone awake is inside it: survivors who
// aren't asleep, and townsfolk who are out somewhere or at home and not yet in bed. Drawn curtains
// and boards dim the glow (and how far it shows). Street lights stand along the town's roads and
// come on at dusk; later, when the power goes (Session 11c), G.powerOut puts them out.
//
// The dead out in the street, setting off on one of their shuffles at night, head for the nearest
// lit window they can see from where they are; failing that, sometimes for a street light, like
// moths. Once there they mill about, and if they see someone through the glass the window code
// (windows.js) takes over. People can learn to keep the house dark: a survivor who has seen what
// is going on may keep the lights off for the night (quicker on the uptake, more likely), and
// townsfolk households who have shut themselves in sometimes do too.
//
// Light-detail townsfolk (detail.js) count like everyone else: they stand in the building their
// timetable puts them in, so their home or workplace lights up the same.
import { G } from "../state.js";
import { DT, GRASS, H, PAVE, ROAD, W, bid, map, rnd, zone } from "../core.js";
import { RULES } from "../rules.js";
import { random } from "../rng.js";
import { KNOW } from "./awareness.js";
import { darkness, dayNo, hour } from "./time.js";

const R = RULES.lights;
const OUTSIDE = new Set(["field", "park", "place"]);

// Street lights: one at the edge of a town road in every patch of R.lampEvery tiles. No dice:
// the same town always gets the same lights.
function lampsSetup() {
  const lamps = [],
    E = R.lampEvery;
  for (let y0 = 0; y0 < H; y0 += E)
    for (let x0 = 0; x0 < W; x0 += E) {
      let best = -1,
        bd = Infinity;
      for (let y = y0; y < Math.min(H - 1, y0 + E); y++)
        for (let x = x0; x < Math.min(W - 1, x0 + E); x++) {
          const i = y * W + x;
          if (map[i] !== ROAD || !zone[i] || x < 1 || y < 1) continue;
          // at the kerb: a road tile with open ground beside it
          let edge = false;
          for (const d of [1, -1, W, -W]) {
            const t = map[i + d];
            if (t === GRASS || t === PAVE) edge = true;
          }
          if (!edge) continue;
          const d = (x - x0 - E / 2) ** 2 + (y - y0 - E / 2) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
      if (best >= 0) lamps.push(best);
    }
  G.lamps = lamps;
  G.litWin = [];
  G.litSpots = [];
  G.litVer = 0;
  G.lampsOn = false;
  G.litNight = -1;
  G.litT = 0;
}

const awakeAt = (a, h) => {
  if (a.type === "s") return !a.sleeping && !a.gone;
  // townsfolk at home go to bed at the usual time; anywhere else, they're up
  if (bid[Math.floor(a.y) * W + Math.floor(a.x)] !== (a.home && a.home.id))
    return true;
  return !(h >= RULES.civilians.bedFrom || h < RULES.civilians.bedUntil);
};

// Every few seconds: which buildings are lit, and whether the street lights are on.
function lightsTick() {
  if (!G.lamps) return;
  G.litT -= DT;
  if (G.litT > 0) return;
  G.litT = R.every;
  const d = darkness();
  G.lampsOn = d >= R.on && !G.powerOut;
  if (d < R.on) {
    if (G.litWin.length) {
      G.litWin = [];
      G.litSpots = [];
      G.litVer++;
    }
    return;
  }
  const h = hour(),
    night = dayNo() - (h < 12 ? 1 : 0);
  // once a night: who keeps the house dark
  if (night !== G.litNight) {
    G.litNight = night;
    for (const l of G.L) l.blackout = false;
    if ((G.stage || 0) >= 2 && G.houses)
      for (const hh of G.houses)
        if (
          hh.members.some((m) => m.hide) &&
          random() < R.folkBlackout * (0.5 + hh.careful)
        )
          hh.home.blackout = true;
    for (const s of G.S)
      s.lightsOff =
        (G.stage || 0) >= 2 &&
        KNOW(s) >= 1 &&
        random() < R.blackout + (s.wits || 5) * R.blackoutWits;
  }
  const lit = new Set(),
    dark = new Set();
  for (const a of G.ag) {
    if (a.dead || a.inCar || a.type === "z" || a.jail) continue;
    const b = bid[Math.floor(a.y) * W + Math.floor(a.x)];
    if (b < 0) continue;
    if (a.type === "s" && a.lightsOff && !a.sleeping) dark.add(b);
    else if (awakeAt(a, h)) lit.add(b);
  }
  const win = [],
    spots = [];
  for (const b of lit) {
    const l = G.L[b];
    if (!l || dark.has(b) || l.blackout || OUTSIDE.has(l.kind) || !l.win)
      continue;
    let first = -1,
      open = false;
    for (const i of l.win) {
      const w = G.WIN.get(i);
      if (!w || w.broken) continue;
      const dim = w.closed || w.planks > 0;
      win.push(i * 2 + (dim ? 1 : 0));
      if (first < 0) first = i;
      if (!dim && !open) {
        first = i; // the zombies make for an uncurtained one if there is one
        open = true;
      }
    }
    if (first < 0) continue;
    spots.push({
      x: (first % W) + 0.5,
      y: Math.floor(first / W) + 0.5,
      r: R.window * (open ? 1 : R.dimmed),
    });
  }
  // only tell the screen when it changed
  if (win.length !== G.litWin.length || win.some((v, k) => v !== G.litWin[k])) {
    G.litWin = win;
    G.litVer++;
  }
  G.litSpots = spots;
}

// A zombie out in the open setting off at night: towards a lit window it can see, or now and then a
// street light. Returns true if it turned them (sounds.js zombieDrift then walks them there).
function lightPull(a) {
  if (!G.lamps || darkness() < R.on) return false;
  const c = Math.floor(a.y) * W + Math.floor(a.x);
  if (bid[c] >= 0 && !OUTSIDE.has(G.L[bid[c]].kind)) return false; // the dead never leave a building by themselves
  let best = null,
    bd = Infinity;
  if (random() < R.pull)
    for (const s of G.litSpots) {
      const d = (s.x - a.x) ** 2 + (s.y - a.y) ** 2;
      if (d < s.r * s.r && d < bd && d > 4) {
        bd = d;
        best = s;
      }
    }
  if (!best && G.lampsOn && random() < R.lampPull)
    for (const i of G.lamps) {
      const x = (i % W) + 0.5,
        y = Math.floor(i / W) + 0.5,
        d = (x - a.x) ** 2 + (y - a.y) ** 2;
      if (d < R.lampReach ** 2 && d < bd && d > 9) {
        bd = d;
        best = { x, y };
      }
    }
  if (!best) return false;
  const far = Math.sqrt(bd);
  a.a = Math.atan2(best.y - a.y, best.x - a.x) + rnd(-0.2, 0.2);
  a.heardAt = { x: best.x, y: best.y, until: G.clock + far * R.walkFor };
  a.idle = false;
  return true;
}

export { lampsSetup, lightsTick, lightPull };
