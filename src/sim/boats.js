// Rowing boats (Ren). The island hut in the lake has no bridge: the only way there is one of the rowing
// boats tied up at the jetty by the boathouse. Anyone can take one, but rowing is a skill: below
// RULES.boats.clumsyBelow the boat barely goes where it's meant to (slow, and it slews about), and
// above it the better the rower, the faster the crossing. A boat stays wherever it was last rowed
// to, so whoever takes the last boat across strands everyone else on the bank, and whoever is on
// the island can only come back if a boat is moored there.
//
// The island is a refuge the dead can't reach: survivors who know about it may make for it once
// things are bad (mind.js weighs it like any other choice). Light-detail townsfolk never use boats.
import { G } from "../state.js";
import { DT, W, WATER, map, pick, zone } from "../core.js";
import { bfs } from "./movement.js";
import { practise } from "./character.js";
import { log, say } from "./time.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";

const R = () => RULES.boats;

// the boats, all tied up at the jetty to start with
function setupBoats() {
  G.boats = [];
  if (!G.LAKE) return;
  const [, w] = G.LAKE.jetty;
  for (let k = 0; k < R().count; k++)
    G.boats.push({
      id: k,
      at: "jetty",
      x: (w % W) + 0.5,
      y: ((w / W) | 0) + 0.5,
      user: null,
    });
}
const hut = () => (G.LAKE ? G.L[G.LAKE.hut] : null);
const boathouse = () => (G.LAKE ? G.L[G.LAKE.house] : null);
const boatAt = (where) =>
  (G.boats || []).find((b) => b.at === where && !b.user);
const onIsland = (s) => !!s.isle;

// tiles per second on the water for this rower
function rowSpeed(s) {
  const k = (s.skills && s.skills.rowing) || 0;
  return k < R().clumsyBelow
    ? R().clumsySpeed
    : R().speed + (k - R().clumsyBelow) * R().perSkill;
}

// push off from the jetty (toIsland) or the island landing, if a boat is there
function startRow(s, toIsland) {
  const L = G.LAKE,
    from = toIsland ? L.jetty : L.isle,
    to = toIsland ? L.isle : L.jetty,
    b = boatAt(toIsland ? "jetty" : "island");
  if (!b) return false;
  const p = bfs(
    (from[1] % W) + 0.5,
    ((from[1] / W) | 0) + 0.5,
    (c) => c === to[1],
    (c) => map[c] === WATER,
    R().reach,
  );
  if (!p) return false;
  b.user = s;
  b.at = null;
  s.row = { b, path: p, toIsland, wob: 0 };
  s.path = [];
  s.x = b.x;
  s.y = b.y;
  s.status = toIsland ? "Rowing out to the island" : "Rowing back to the jetty";
  const k = (s.skills && s.skills.rowing) || 0;
  if (k < R().clumsyBelow && s.thT <= 0)
    say(
      s,
      pick([
        "Which way do the oars go?",
        "Come on, come on…",
        "I've never done this.",
      ]),
    );
  return true;
}

// a tick on the water: true while they're still rowing
function rowTick(s) {
  const r = s.row;
  if (!r) return false;
  const k = (s.skills && s.skills.rowing) || 0;
  let sp = rowSpeed(s);
  // a poor rower slews about and loses way as often as not
  if (k < R().clumsyBelow && random() < R().clumsyStall) sp = 0;
  let step = sp * DT;
  while (step > 0 && r.path.length) {
    const c = r.path[0],
      tx = (c % W) + 0.5,
      ty = ((c / W) | 0) + 0.5,
      d = Math.hypot(tx - s.x, ty - s.y);
    if (d <= step) {
      s.x = tx;
      s.y = ty;
      step -= d;
      r.path.shift();
    } else {
      s.a = Math.atan2(ty - s.y, tx - s.x);
      s.x += ((tx - s.x) / d) * step;
      s.y += ((ty - s.y) / d) * step;
      step = 0;
    }
  }
  r.b.x = s.x;
  r.b.y = s.y;
  if (r.path.length) return true;
  // ashore: tie the boat up and step onto dry land
  const L = G.LAKE,
    land = r.toIsland ? L.isle[0] : L.jetty[0];
  r.b.at = r.toIsland ? "island" : "jetty";
  r.b.user = null;
  s.x = (land % W) + 0.5;
  s.y = ((land / W) | 0) + 0.5;
  s.isle = r.toIsland;
  s.row = null;
  s.goal = null;
  s.thinkT = 0;
  practise(s, "rowing");
  if (r.toIsland) {
    s.haven = hut();
    log(
      s,
      `${s.first} rowed out to the island in the lake. Nothing can follow them there.`,
      1,
      "island",
    );
  } else log(s, `${s.first} rowed back across the lake to the boathouse.`);
  return true;
}

// survivor.js calls this when someone heading for a boat has reached the end of their path: at the
// water's edge they push off, otherwise they take the last few steps to it
function boatGoal(s) {
  const g = s.goal;
  if (!g || (g.kind !== "island" && g.kind !== "ashore") || !G.LAKE)
    return false;
  const out = g.kind === "island",
    land = out ? G.LAKE.jetty[0] : G.LAKE.isle[0],
    lx = (land % W) + 0.5,
    ly = ((land / W) | 0) + 0.5;
  if (Math.hypot(s.x - lx, s.y - ly) < 1.2) {
    if (!startRow(s, out)) {
      // someone took the boat first
      s.goal = null;
      s.thinkT = 0;
      if (out)
        say(s, pick(["The boats are gone.", "Someone's taken the boat!"]));
    }
    return true;
  }
  if (g.tried) {
    s.goal = null;
    s.thinkT = 0;
    return true;
  }
  g.tried = true;
  s.path = bfs(s.x, s.y, (c) => c === land, undefined, R().walkReach) || [];
  return true;
}

// does s know there's an island hut and a boathouse? The island is a feature of its town, so
// everyone living in that town knows it; people from the other town or the countryside only
// sometimes do. Set once, the first time it matters.
const townOf = (x, y) => {
  if (!zone[Math.floor(y) * W + Math.floor(x)]) return 0;
  if (!G.MR3) return 1;
  return Math.hypot(x - G.MR.cx, y - G.MR.cy) <=
    Math.hypot(x - G.MR3.cx, y - G.MR3.cy) / RULES.townShape.second.size
    ? 1
    : 2;
};
function knowsIsland(s) {
  if (!G.LAKE) return false;
  if (s.knowsIsle == null) {
    const b = boathouse(),
      t = townOf(b.cx, b.cy);
    s.knowsIsle =
      (t && townOf(s.home.cx, s.home.cy) === t) || random() < R().knownChance;
  }
  return s.knowsIsle;
}
const islandCrowd = () =>
  (G.S || []).filter((o) => o.isle && o.hp > 0 && o.type === "s").length;

export {
  boatGoal,
  setupBoats,
  rowTick,
  startRow,
  rowSpeed,
  onIsland,
  knowsIsland,
  boatAt,
  hut,
  boathouse,
  islandCrowd,
};
