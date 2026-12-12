// Windows: placement, line of sight through glass, curtains, smashing, noise and boarding.
import { G } from "../state.js";
import {
  DOOR,
  FLOOR,
  W,
  WALL,
  WATER,
  WINDOW,
  map,
  bid,
  fb,
  pick,
  rnd,
} from "../core.js";
import { learn } from "./awareness.js";
import { each, inL } from "./movement.js";
import { alive } from "./people.js";
import { log } from "./time.js";
import { FURN_COL } from "../world/furnish.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { sound } from "./sounds.js";

// Windows sit in outside walls. Glass can be seen through both ways; a closed curtain or three planks
// blocks the view. Zombies smash glass to get at people they've seen (the noise draws others), broken
// windows become ways in and out, broken glass can cut, and survivors close curtains and board windows up.
function placeWindows() {
  G.WIN = new Map();
  for (const l of G.L) {
    l.win = [];
    if (["park", "place", "field", "barn"].includes(l.kind)) continue;
    const curtains = [
      "house",
      "farmhouse",
      "flats",
      "carehome",
      "hospital",
      "pub",
      "surgery",
      "police",
      "library",
      "school",
    ].includes(l.kind);
    const every = l.area === "industrial" ? 6 : l.area === "mall" ? 2 : 3;
    const edge = [];
    for (let x = l.x0 + 1; x < l.x0 + l.w - 1; x++) {
      edge.push([x, l.y0, 0, -1]);
      edge.push([x, l.y0 + l.h - 1, 0, 1]);
    }
    for (let y = l.y0 + 1; y < l.y0 + l.h - 1; y++) {
      edge.push([l.x0, y, -1, 0]);
      edge.push([l.x0 + l.w - 1, y, 1, 0]);
    }
    let k = 0;
    for (const [x, y, dx, dy] of edge) {
      const i = y * W + x;
      k++;
      if (map[i] !== WALL || k % every) continue;
      const out = map[i + dy * W + dx],
        inn = map[i - dy * W - dx];
      if (inn !== FLOOR || out === WALL || out === WATER || out === FLOOR)
        continue;
      let nearDoor = false;
      for (const d of [-1, 1, -W, W])
        if (map[i + d] === DOOR || map[i + d] === WINDOW) nearDoor = true;
      if (nearDoor) continue;
      map[i] = WINDOW;
      G.WIN.set(i, {
        i,
        l,
        broken: false,
        shards: false,
        curtain: curtains && random() < 0.85,
        closed: false,
        planks: 0,
        hp: 0,
        hit: 0,
        col: pick(FURN_COL),
      });
      l.win.push(i);
    }
  }
}
const winOpen = (w) => w.broken && w.planks === 0;
const winOpaque = (w) => (w.curtain && w.closed) || w.planks >= 3;
// zombies within r turn towards a noise
// a loud noise: see sounds.js
const noise = (x, y, kind, by) => sound(x, y, kind, by);
function smash(w, who) {
  w.broken = true;
  w.shards = true;
  w.closed = false;
  noise((w.i % W) + 0.5, Math.floor(w.i / W) + 0.5, "smash", who);
  const l = w.l;
  if (G.clock - (l.smashLog || -99) > 30) {
    l.smashLog = G.clock;
    log(
      who && who.name ? who : null,
      who && who.name
        ? `${who.first} smashed a window at ${l.name}.`
        : `Zombies smashed a window at ${l.name}.`,
      0,
      "window",
    );
  }
  for (const s of G.S)
    if (alive(s) && inL(s, l) && !s.inCar)
      learn(s, RULES.awareness.windowSmash);
}
function setCurtains(l, closed) {
  if (l.win)
    for (const i of l.win) {
      const w = G.WIN.get(i);
      if (w && w.curtain && !w.broken) w.closed = closed;
    }
}

// the windows in l whose curtain isn't yet open or shut as wanted (curtains are drawn by hand: mind.js)
function curtainsToDo(l, closed) {
  const out = [];
  for (const i of l.win || []) {
    const w = G.WIN.get(i);
    if (
      w &&
      w.curtain &&
      !w.broken &&
      !!w.closed !== closed &&
      !(G.clock < (w.noReach ?? -1)) // nobody can get to it just now (furniture in the way)
    )
      out.push(i);
  }
  return out;
}
// where to stand to reach window i of building l: the floor just inside it
function besideWindow(l, i) {
  for (const d of [-1, 1, -W, W]) {
    const n = i + d;
    if (bid[n] === l.id && map[n] === FLOOR && !fb[n]) return n;
  }
  // furniture in front of it: whoever can climb stands on that
  for (const d of [-1, 1, -W, W]) {
    const n = i + d;
    if (bid[n] === l.id && map[n] === FLOOR) return n;
  }
  return -1;
}

export {
  placeWindows,
  winOpen,
  winOpaque,
  noise,
  smash,
  setCurtains,
  curtainsToDo,
  besideWindow,
};
