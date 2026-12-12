// Constants, tile types, the tile map and small helpers.
import { random } from "./rng.js";

// DAY: simulation seconds per in-game day. TS scales anything that is paced per day (needs, sleep,
// infection, crops) so a longer day gives people more time to act without changing the balance.
// The screen runs two simulation seconds per real second at 1x, so a day is 16 minutes at 1x and 8
// at 2x, the speed a run opens at. Walking
// speeds are in tiles per second, so a longer day means a walk across town eats less of the clock.
const W = 1400,
  H = 1200,
  T = 10,
  DAY = 1920,
  DT = 1 / 30,
  TS = DAY / 60;
const ROAD = 0,
  GRASS = 1,
  FLOOR = 2,
  WALL = 3,
  TREE = 4,
  DOOR = 5,
  CROP = 6,
  FENCE = 7,
  PAVE = 8,
  WATER = 9,
  RAIL = 10,
  WINDOW = 11,
  HEDGE = 12; // garden hedges and fences: like FENCE, but drawn as a hedge
const map = new Uint8Array(W * H),
  bid = new Int16Array(W * H),
  zone = new Uint8Array(W * H), // 1 inside the town (its sprawling edge is set by the map maker), 0 out in the countryside
  drive = new Uint8Array(W * H), // 1 where vehicles may go: roads, car parks, forecourts, squares (generate.js)
  fb = new Uint8Array(W * H); // 1 where furniture blocks the way (shelves, counters: see furnish.js)
const rnd = (a, b) => a + random() * (b - a),
  ri = (a, b) => Math.floor(rnd(a, b + 1)),
  pick = (a) => a[Math.floor(random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = ri(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const ti = (a) => Math.floor(a.y) * W + Math.floor(a.x);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export {
  W,
  H,
  T,
  DAY,
  DT,
  TS,
  ROAD,
  GRASS,
  FLOOR,
  WALL,
  TREE,
  DOOR,
  CROP,
  FENCE,
  PAVE,
  WATER,
  RAIL,
  WINDOW,
  HEDGE,
  map,
  zone,
  drive,
  fb,
  bid,
  rnd,
  ri,
  pick,
  clamp,
  shuffle,
  esc,
  ti,
  dist,
};
