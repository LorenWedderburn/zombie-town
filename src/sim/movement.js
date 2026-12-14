// Collision, spatial hash, line of sight, BFS pathfinding and steering.
import { breachHide } from "./hiding.js";
import { G } from "../state.js";
import {
  fb,
  CROP,
  DOOR,
  DT,
  FENCE,
  FLOOR,
  GRASS,
  H,
  PAVE,
  ROAD,
  TREE,
  W,
  WALL,
  WATER,
  WINDOW,
  HEDGE,
  bid,
  clamp,
  dist,
  map,
  zone,
  rnd,
  ti,
} from "../core.js";
import { KNOW } from "./awareness.js";
import { alive, rel } from "./people.js";
import { log, say } from "./time.js";
import { smash, winOpaque, winOpen } from "./windows.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";

const solid = (x, y) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return true;
  const i = Math.floor(y) * W + Math.floor(x),
    t = map[i];
  if (t === WINDOW) {
    const w = G.WIN.get(i);
    return !(w && winOpen(w));
  }
  return (
    t === WALL ||
    t === TREE ||
    t === FENCE ||
    t === HEDGE ||
    t === WATER ||
    fb[i] === 1
  );
};
// Climbing (Ren): survivors fit enough scramble over furniture (beds, cabinets, counters) and vault
// fences and hedges, slowly, but never for everyday trips or shortcuts. Only two reasons: escaping
// (something is after them: fences and furniture alike), or reaching something in the room they're in
// that furniture is in front of (the curtains): furniture only, at home (a house, flat or farmhouse:
// in a shop or warehouse some windows can stay out of reach), and only when there's no ordinary way.
// The dead and ordinary townsfolk can't.
const climby = (i) => map[i] === FENCE || map[i] === HEDGE || fb[i] === 1;
const fitness = (a) => (a.body ? (a.body.strength + a.body.speed) / 2 : 5);
const canClimb = (a) =>
  !!a &&
  a.type === "s" &&
  fitness(a) >= RULES.climbing.minFitness &&
  !(a.ageGroup === "child" && (a.age ?? 10) < RULES.climbing.minAge);
const climbSpeed = (a) =>
  Math.max(
    0.15,
    RULES.climbing.speed * (1 + (fitness(a) - 5.5) * RULES.climbing.perFitness),
  );
let CLIMB = 0; // while a search may climb: 1 furniture only, 2 furniture and fences
const opaque = (x, y) => {
  const i = Math.floor(y) * W + Math.floor(x),
    t = map[i];
  if (t === WINDOW) {
    const w = G.WIN.get(i);
    return !w || winOpaque(w);
  }
  return t === WALL || t === TREE || t === HEDGE;
};
const isIn = (c, id) =>
  bid[c] === id && !fb[c] && (map[c] === FLOOR || map[c] === CROP);
function blocked(a, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return true;
  {
    const i = Math.floor(y) * W + Math.floor(x);
    if (map[i] === WINDOW) {
      const w = G.WIN.get(i);
      if (!w) return true;
      if (winOpen(w)) {
        if (
          a.name &&
          a.type === "s" &&
          w.shards &&
          random() < RULES.zombies.glassCutChance
        ) {
          a.hp -= RULES.zombies.glassCut;
          if (a.thT <= 0) say(a, "Ow! Glass!");
        }
        return false;
      }
      if (a.type === "z") {
        if (w.planks > 0) {
          w.hp -= DT * RULES.zombies.plankDamage;
          if (w.hp <= 0) {
            w.planks = 0;
            w.hp = 0;
            log(
              null,
              `Zombies tore the boards off a window at ${w.l.name}.`,
              0,
              "breach",
            );
          }
        } else {
          w.hit += DT * (a.chase ? 1 : RULES.zombies.windowIdleBattering);
          if (w.hit > RULES.zombies.windowBreakIn) smash(w, null);
        }
      }
      return true;
    }
  }
  const i = Math.floor(y) * W + Math.floor(x);
  const onIt = fb[i] === 1 && i === Math.floor(a.y) * W + Math.floor(a.x); // already up on it: free to get down
  // the dead can't climb, but push at a low garden fence or hedge long enough and they flop over it
  // (only garden fences: the tall fences round yards and depots keep them out)
  if (a.type === "z" && G.lowFence && G.lowFence[i]) {
    const h = Math.floor(a.y) * W + Math.floor(a.x);
    if (G.lowFence[h]) {
      a.flop = 0;
      return false; // already on top of it: tumble off
    }
    a.flop = (a.flop || 0) + DT;
    return (
      a.flop <
      (a.chase || a.chaseMv || a.heardAt
        ? RULES.zombies.fenceFlop
        : RULES.zombies.fenceFlopIdle)
    );
  }
  if (
    solid(x, y) &&
    !onIt &&
    !(
      climby(i) &&
      canClimb(a) &&
      (chased(a) || (fb[i] === 1 && !!a.path && a.path.includes(i)))
    )
  )
    return true;
  if (a.jail && bid[i] !== a.jail.id) return true;
  if (map[i] === DOOR && a.type === "z") {
    const l = G.L[bid[i]];
    if (l.bar > 0) {
      l.bar -= DT * RULES.zombies.doorDamage;
      if (l.bar <= 0) {
        l.bar = 0;
        log(
          null,
          `Zombies broke through the barricade at ${l.name}.`,
          0,
          "breach",
        );
        breachHide(l, a);
      }
      return true;
    }
  }
  return false;
}
// where the outbreak starts: open ground well away from roads, so patient zero isn't run over in the first hour
const quietSpot = () => {
  for (let k = 0; k < 400; k++) {
    const [x, y] = outside();
    let ok =
      map[Math.floor(y) * W + Math.floor(x)] === GRASS &&
      zone[Math.floor(y) * W + Math.floor(x)];
    for (let dy = -5; ok && dy <= 5; dy++)
      for (let dx = -5; ok && dx <= 5; dx++) {
        const t =
          map[
            clamp(Math.floor(y) + dy, 0, H - 1) * W +
              clamp(Math.floor(x) + dx, 0, W - 1)
          ];
        if (t === ROAD || t === PAVE) ok = false;
      }
    if (ok) return [x, y];
  }
  return outside();
};
const outside = (mx = W) => {
  for (;;) {
    const x = rnd(0.5, mx - 0.5),
      y = rnd(0.5, H - 0.5),
      t = map[Math.floor(y) * W + Math.floor(x)];
    if (t === GRASS || t === ROAD || t === PAVE) return [x, y];
  }
};
const inside = (l) => {
  for (let k = 0; k < 200; k++) {
    const x = rnd(l.x0 + 1, l.x0 + l.w - 1),
      y = rnd(l.y0 + 1, l.y0 + l.h - 1);
    if (isIn(Math.floor(y) * W + Math.floor(x), l.id)) return [x, y];
  }
  return [l.cx, l.cy];
};
const mk = (type, x, y) => ({
  x,
  y,
  a: rnd(0, 6.283),
  type,
  t: 0,
  cd: 0,
  dead: false,
});
const CS = 4,
  GW = Math.ceil(W / CS),
  GH = Math.ceil(H / CS);
// only the cells filled last tick are emptied, so a big map with few people costs little
let used = [],
  zused = [];
// a second, much emptier grid of only those who are or could become one of the dead this tick (the
// dead, the bitten, named survivors): looking for zombies searches this one, not the whole crowd
let ZG = [];
// how many of those are in each row of the grid: searches skip empty rows (most of them, early on)
const ZROW = new Int32Array(GH),
  ROW = new Int32Array(GH);
// how many people each cell holds this tick: the cells' lists are never shrunk (that cost a fresh
// allocation per cell per tick), only refilled from the front, so anything past the count is stale
const GN = new Int32Array(GW * GH),
  ZN = new Int32Array(GW * GH);
function hash() {
  if (G.grid.length !== GW * GH) {
    G.grid = Array.from({ length: GW * GH }, () => []);
    ZG = Array.from({ length: GW * GH }, () => []);
    GN.fill(0);
    ZN.fill(0);
    used = [];
    zused = [];
  } else {
    for (let i = 0; i < used.length; i++) GN[used[i]] = 0;
    for (let i = 0; i < zused.length; i++) ZN[zused[i]] = 0;
  }
  used.length = 0;
  zused.length = 0;
  ZROW.fill(0);
  ROW.fill(0);
  const grid = G.grid,
    ag = G.ag;
  for (let i = 0; i < ag.length; i++) {
    const a = ag[i];
    // light-detail townsfolk are out of everyone's reach by definition (detail.js), so leave them out
    if (a.light) continue;
    let gy = (a.y / CS) | 0,
      gx = (a.x / CS) | 0;
    if (gy > GH - 1) gy = GH - 1;
    if (gx > GW - 1) gx = GW - 1;
    const k = gy * GW + gx,
      n = GN[k];
    if (!n) used.push(k);
    grid[k][n] = a;
    GN[k] = n + 1;
    ROW[gy]++;
    const ty = a.type;
    if (ty === "z" || ty === "i" || ty === "s") {
      const zn = ZN[k];
      if (!zn) zused.push(k);
      ZG[k][zn] = a;
      ZN[k] = zn + 1;
      ZROW[gy]++;
    }
  }
}
// each() over only the dead and those who might turn (see ZG)
function eachZ(x, y, r, fn) {
  if (ZG.length !== GW * GH) return each(x, y, r, fn);
  const cx = (x / CS) | 0,
    cy = (y / CS) | 0,
    R2 = Math.ceil(r / CS);
  const x0 = Math.max(0, cx - R2),
    x1 = Math.min(GW - 1, cx + R2);
  for (let gy = Math.max(0, cy - R2); gy <= Math.min(GH - 1, cy + R2); gy++) {
    if (!ZROW[gy]) continue;
    for (let gx = x0; gx <= x1; gx++) {
      const k = gy * GW + gx,
        n = ZN[k];
      if (!n) continue;
      const c = ZG[k];
      for (let i = 0; i < n; i++) fn(c[i]);
    }
  }
}
function los(a, b) {
  const d = Math.hypot(b.x - a.x, b.y - a.y),
    n = Math.ceil(d * 2);
  for (let k = 1; k < n; k++)
    if (opaque(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n))
      return false;
  return true;
}
function each(x, y, r, fn) {
  const cx = (x / CS) | 0,
    cy = (y / CS) | 0,
    R2 = Math.ceil(r / CS);
  const x0 = Math.max(0, cx - R2),
    x1 = Math.min(GW - 1, cx + R2),
    grid = G.grid;
  for (let gy = Math.max(0, cy - R2); gy <= Math.min(GH - 1, cy + R2); gy++) {
    if (!ROW[gy]) continue;
    for (let gx = x0; gx <= x1; gx++) {
      const k = gy * GW + gx,
        n = GN[k];
      if (!n) continue;
      const c = grid[k];
      for (let i = 0; i < n; i++) fn(c[i]);
    }
  }
}
// look around every third tick (each agent on its own beat); in between, keep tracking what they last saw
// zOnly: pred only ever matches the dead, so search the zombie grid
function sense(a, r, pred, zOnly = false) {
  if (a.ph === undefined) a.ph = (random() * 3) | 0;
  if ((Math.round(G.clock / DT) + a.ph) % 3 === 0) {
    const n = nearest(a, r, pred, zOnly);
    a.sn = n ? n[0] : null;
    return n;
  }
  const b = a.sn;
  if (!b) return null;
  if (b.dead || !pred(b)) {
    a.sn = null;
    return null;
  }
  const d = dist(a, b);
  if (d > r + 1) {
    a.sn = null;
    return null;
  }
  return [b, d];
}
function nearest(a, r, pred, zOnly = false) {
  let best = null,
    bd = r * r;
  (zOnly ? eachZ : each)(a.x, a.y, r, (b) => {
    if (b === a || b.dead || !pred(b)) return;
    const d = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    if (d < bd) {
      bd = d;
      best = b;
    }
  });
  return best && los(a, best) ? [best, Math.sqrt(bd)] : null;
}
function zNear(x, y, r) {
  let n = 0;
  eachZ(x, y, r, (b) => {
    if (b.type === "z" && !b.dead && (b.x - x) ** 2 + (b.y - y) ** 2 < r * r)
      n++;
  });
  return n;
}
function zInside(l) {
  let n = 0;
  eachZ(l.cx, l.cy, Math.max(l.w, l.h) / 2 + 1, (b) => {
    if (b.type === "z" && !b.dead && bid[ti(b)] === l.id) n++;
  });
  return n;
}
const prev = new Int32Array(W * H),
  Q = new Int32Array(W * H),
  seen = new Uint32Array(W * H);
let stamp = 0;
const D4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
// reach (optional): give up beyond this many tiles across or down from the start, so a search for
// somewhere close by that can't be got to doesn't trawl the whole map
// one neighbour n of tile c in a search: queue it if it can be walked onto; returns the new queue end
function bfsVisit(c, n, t, pass, b0) {
  if (seen[n] === stamp) return t;
  if (pass) {
    if (!pass(n)) return t;
  } else {
    const tt = map[n];
    if (tt === WALL || tt === TREE || tt === WATER) return t;
    if (fb[n] ? !CLIMB : (tt === FENCE || tt === HEDGE) && CLIMB < 2) return t;
    if (tt === WINDOW && !winOpen(G.WIN.get(n))) return t;
    if (!resOK(n, b0)) return t;
  }
  prev[n] = c;
  seen[n] = stamp;
  Q[t++] = n;
  return t;
}
function bfs(sx, sy, goal, pass, reach = 1e9) {
  // someone nudged off the edge of the map has no route from where they stand
  if (!(sx >= 0 && sy >= 0 && sx < W && sy < H)) return null;
  const s = Math.floor(sy) * W + Math.floor(sx),
    b0 = bid[s];
  // a fresh stamp marks this search's visited tiles, so the big arrays never need clearing
  if (++stamp > 4e9) {
    seen.fill(0);
    stamp = 1;
  }
  let h = 0,
    t = 0;
  const sx0 = s % W,
    sy0 = (s / W) | 0;
  Q[t++] = s;
  prev[s] = -1;
  seen[s] = stamp;
  while (h < t) {
    const c = Q[h++];
    if (c !== s && goal(c)) {
      const p = [];
      let k = c;
      while (k !== s && k >= 0) {
        p.push(k);
        k = prev[k];
      }
      return p.reverse();
    }
    const cx = c % W,
      cy = (c / W) | 0;
    // the four neighbours, in the same order as D4 (so routes come out the same)
    if (cx + 1 < W && cx + 1 - sx0 <= reach)
      t = bfsVisit(c, c + 1, t, pass, b0);
    if (cx > 0 && sx0 - (cx - 1) <= reach) t = bfsVisit(c, c - 1, t, pass, b0);
    if (cy + 1 < H && cy + 1 - sy0 <= reach)
      t = bfsVisit(c, c + W, t, pass, b0);
    if (cy > 0 && sy0 - (cy - 1) <= reach) t = bfsVisit(c, c - W, t, pass, b0);
  }
  // no ordinary way: someone fit enough tries again, climbing: anything when escaping (being chased,
  // or shut in a small pocket they can't walk out of, like a walled back yard), otherwise only
  // furniture, and only to reach something in the building they're already in
  if (!pass && !CLIMB && canClimb(BQ.who)) {
    const mode =
      BQ.chased || t < RULES.climbing.pocket
        ? 2
        : b0 >= 0 && BQ.dest === b0 && RESK.has(G.L[b0].kind)
          ? 1
          : 0;
    if (mode) {
      CLIMB = mode;
      try {
        return bfs(sx, sy, goal, pass, reach);
      } finally {
        CLIMB = 0;
      }
    }
  }
  return null;
}
// homes are private: you get in with your own key, by being let in by people who trust you, or, once things fall apart, by breaking in
const RESK = new Set(["house", "flats", "farmhouse"]);
// how many living townsfolk still call each home theirs (an empty home is easier to justify breaking into)
function countHomes() {
  for (const l of G.L) l.occ = 0;
  for (const a of G.ag)
    if (!a.dead && (a.type === "c" || a.type === "i") && a.home) a.home.occ++;
}
function access(a, l) {
  if (!RESK.has(l.kind) || a.home === l || a.type === "p") return "key";
  if (a.type !== "s") return null;
  if (a.keys && a.keys.includes(l.id)) return "key"; // a spare, or one taken from a body (keys.js)
  if (a.guestAt === l) return "letin"; // they knocked and were let in (see grudges.js)
  const res = G.S.filter((o) => o !== a && alive(o) && o.home === l);
  if (res.length)
    return res.some((o) => rel(o, a).t >= RULES.trust.letIn) ? "letin" : null;
  // for now only empty homes (no living townsfolk left); occupied homes wait for the character model
  return KNOW(a) >= 1 && !(l.occ > 0) ? "break" : null;
}
const BQ = { who: null, dest: -1, chased: false };
// places anyone walks through on the way somewhere: the shopping centre's walkway
const THROUGH = new Set(["concourse"]);
// someone with the dead close behind them will cut through any building that gets them away
const chased = (a) =>
  zNear(a.x, a.y, RULES.walking.chasedWithin) > 0 || a.fleeT > 0;
// Could a route pass through tile n of another building? Homes: only with access (see above). Other
// buildings (shops, pubs, the leisure centre...): not as a shortcut, only when they're being chased.
function cutThrough(n, l) {
  if (THROUGH.has(l.kind)) return true;
  const tt = map[n];
  if (tt !== FLOOR && tt !== DOOR && tt !== WINDOW) return true; // parks, fields, yards
  return !BQ.who || BQ.chased;
}
function resOK(n, b0) {
  const b = bid[n];
  if (b < 0 || b === b0 || b === BQ.dest) return true;
  const l = G.L[b];
  if (!RESK.has(l.kind)) return cutThrough(n, l);
  return BQ.who ? !!access(BQ.who, l) : false;
}
const asWho = (who, dest, fn) => {
  BQ.who = who;
  BQ.dest = dest;
  BQ.chased = chased(who); // worked out once per search, not per tile
  try {
    return fn();
  } finally {
    BQ.who = null;
    BQ.dest = -1;
  }
};
// a full search to somewhere. It reaches a little beyond the place, and if there's no way there it
// isn't searched for again for a while (an unreachable place would otherwise trawl the whole map
// every few seconds)
// A long way off: walk the shared route map downhill instead of searching tile by tile (a search
// across half the map is far too slow to do every time someone sets off). The last stretch to a
// home is searched for as usual. Null if the route map doesn't reach them: then they search.
function flowPath(a, l) {
  const f = flowTo(l);
  let c = ti(a),
    v = fv(f, c);
  const home = RESK.has(l.kind),
    p = [];
  // still indoors: first the way out to where the route map starts
  if (v === FNONE) {
    const b = bid[c];
    if (b < 0) return null;
    const out = bfs(
      a.x,
      a.y,
      (n) => fv(f, n) !== FNONE,
      (n) => passNow(n) && (bid[n] === b || fv(f, n) !== FNONE),
      60,
    );
    if (!out || !out.length) return null;
    p.push(...out);
    c = out[out.length - 1];
    v = fv(f, c);
  }
  while (v > 0 && p.length < 4000) {
    if (home && v <= NEARHOME) break;
    let best = -1,
      bv = v;
    for (const d of [1, -1, W, -W]) {
      const n = c + d;
      if (
        n < 0 ||
        n >= W * H ||
        (d === 1 && n % W === 0) ||
        (d === -1 && c % W === 0)
      )
        continue;
      const nv = fv(f, n);
      if (nv < bv && passNow(n)) {
        bv = nv;
        best = n;
      }
    }
    if (best < 0) return null;
    p.push(best);
    c = best;
    v = bv;
    if (!home && isIn(c, l.id)) return p;
  }
  // the last stretch: into the building itself
  const tail = asWho(a, l.id, () =>
    bfs(
      (c % W) + 0.5,
      ((c / W) | 0) + 0.5,
      (n) => isIn(n, l.id),
      undefined,
      NEARHOME * 3,
    ),
  );
  if (!tail) return isIn(c, l.id) ? p : null;
  return p.concat(tail);
}
// a path that ends at a particular tile of the building (a bed, a chair): the long way by route map,
// then a short search for the spot itself
function farSpotPath(a, l, t) {
  const p = flowPath(a, l);
  if (!p) return null;
  if (t < 0) return p;
  const e = p.length ? p[p.length - 1] : ti(a);
  const tail = asWho(a, bid[t], () =>
    bfs(
      (e % W) + 0.5,
      ((e / W) | 0) + 0.5,
      (n) => n === t,
      undefined,
      Math.max(l.w, l.h) + 10,
    ),
  );
  return tail ? p.concat(tail) : p;
}
const farFrom = (a, l) =>
  Math.hypot(l.x0 + l.w / 2 - a.x, l.y0 + l.h / 2 - a.y) >
  RULES.walking.flowOver;
const pathTo = (s, l) => {
  if (s.lFail && s.lFail.id === l.id && G.clock < s.lFail.until) return null;
  if (farFrom(s, l)) {
    const fp = flowPath(s, l);
    if (fp) return fp;
  }
  const reach =
    Math.max(Math.abs(l.cx - s.x) + l.w / 2, Math.abs(l.cy - s.y) + l.h / 2) +
    60;
  const p = asWho(
    s,
    l.id,
    () =>
      bfs(s.x, s.y, (c) => isIn(c, l.id) && random() < 0.3, undefined, reach) ||
      bfs(s.x, s.y, (c) => isIn(c, l.id), undefined, reach),
  );
  if (!p) s.lFail = { id: l.id, until: G.clock + RULES.decisions.noPathRetry };
  return p;
};
// flow fields: one shared route map per destination, built on first use; anyone anywhere just walks downhill
const FLOW = new Map(),
  FNONE = 65535;
// Homes are too many for one map each (Session 6), so they share a map per district: every home in a
// DIST x DIST block of the town. People walk downhill on the district map until they're close, then
// do a short search for the house itself (flowStep below).
const FLOW_KEEP = 300, // walking maps kept at once (memory)
  FLOW_R = 220, // tiles: each map reaches this far round its destination
  DIST = 32,
  NEARHOME = 10; // tiles: from here they search for the house itself
const district = (l) =>
  "d" +
  Math.floor((l.x0 + l.w / 2) / DIST) +
  "," +
  Math.floor((l.y0 + l.h / 2) / DIST);
// What each tile is, for the route maps: 0 open ground, 1 never passable (walls, trees, fences,
// hedges, water), 2 a window (passable only when open), 3 part of a building (rules depend on
// which). Tiles never change type once the town is made, so this is worked out once per town.
let KIND_OF = null,
  KIND_FOR = null;
function tileKinds() {
  if (KIND_OF && KIND_FOR === G.L) return KIND_OF;
  KIND_OF = KIND_OF || new Uint8Array(W * H);
  KIND_FOR = G.L;
  for (let n = 0; n < W * H; n++) {
    const tt = map[n];
    KIND_OF[n] =
      tt === WALL || tt === TREE || tt === FENCE || tt === HEDGE || tt === WATER
        ? 1
        : tt === WINDOW
          ? 2
          : bid[n] >= 0
            ? 3
            : 0;
  }
  return KIND_OF;
}
function flowTo(l) {
  const home = RESK.has(l.kind),
    key = home ? district(l) : l.id;
  let f = FLOW.get(key);
  if (f) {
    FLOW.delete(key); // most recently used goes to the back of the queue
    FLOW.set(key, f);
    return f;
  }
  // each map only covers a window round its destination (the whole map is too big to keep many of)
  const mx = home
      ? (Math.floor((l.x0 + l.w / 2) / DIST) + 0.5) * DIST
      : l.x0 + l.w / 2,
    my = home
      ? (Math.floor((l.y0 + l.h / 2) / DIST) + 0.5) * DIST
      : l.y0 + l.h / 2,
    X0 = Math.max(0, Math.floor(mx - FLOW_R)),
    Y0 = Math.max(0, Math.floor(my - FLOW_R)),
    X1 = Math.min(W, Math.ceil(mx + FLOW_R)),
    Y1 = Math.min(H, Math.ceil(my + FLOW_R)),
    fw = X1 - X0,
    a = new Uint16Array(fw * (Y1 - Y0)).fill(FNONE);
  f = { a, X0, Y0, X1, Y1, fw };
  const at = (i) => {
    const x = i % W,
      y = (i / W) | 0;
    return x < X0 || x >= X1 || y < Y0 || y >= Y1 ? -1 : (y - Y0) * fw + x - X0;
  };
  let h = 0,
    t = 0;
  if (home) {
    // the front and back doors of every home in the district
    for (const o of G.L)
      if (RESK.has(o.kind) && district(o) === key)
        for (const [x, y] of o.doors) {
          const i = y * W + x,
            j = at(i);
          if (j >= 0 && a[j] === FNONE) {
            a[j] = 0;
            Q[t++] = i;
          }
        }
  } else {
    for (
      let y = Math.max(0, l.y0 | 0);
      y < Math.min(H, (l.y0 + l.h + 1) | 0);
      y++
    )
      for (
        let x = Math.max(0, l.x0 | 0);
        x < Math.min(W, (l.x0 + l.w + 1) | 0);
        x++
      ) {
        const i = y * W + x;
        if (isIn(i, l.id) && at(i) >= 0) {
          a[at(i)] = 0;
          Q[t++] = i;
        }
      }
  }
  // (the hot loop of route-map building: neighbours written out by hand, and the tiles that never
  // change looked up from tileKinds(); the same distances as before)
  const K = tileKinds();
  let cv = 0;
  const visit = (n, nx, ny) => {
    const j = (ny - Y0) * fw + nx - X0;
    if (a[j] !== FNONE) return;
    const k = K[n];
    if (k === 1 || fb[n]) return;
    if (k === 2 && !winOpen(G.WIN.get(n))) return;
    if (k === 3) {
      const b = bid[n];
      if (home || b !== l.id) {
        const o = G.L[b];
        if (RESK.has(o.kind)) return;
        // no shortcuts through other buildings on the shared route maps (the shopping centre's walkway excepted)
        const tt = map[n];
        if (!THROUGH.has(o.kind) && (tt === FLOOR || tt === DOOR)) return;
      }
    }
    a[j] = cv;
    Q[t++] = n;
  };
  while (h < t) {
    const c = Q[h++],
      cx = c % W,
      cy = (c / W) | 0;
    cv = a[(cy - Y0) * fw + cx - X0] + 1;
    if (cx > X0) visit(c - 1, cx - 1, cy);
    if (cx + 1 < X1) visit(c + 1, cx + 1, cy);
    if (cy > Y0) visit(c - W, cx, cy - 1);
    if (cy + 1 < Y1) visit(c + W, cx, cy + 1);
  }
  FLOW.set(key, f);
  // each map is the size of the whole town, so only the most recently made ones are kept
  if (FLOW.size > FLOW_KEEP) FLOW.delete(FLOW.keys().next().value);
  return f;
}
const passNow = (n) => {
  const tt = map[n];
  if (
    tt === WALL ||
    tt === TREE ||
    tt === FENCE ||
    tt === HEDGE ||
    tt === WATER ||
    fb[n]
  )
    return false;
  return tt !== WINDOW || winOpen(G.WIN.get(n));
};
// a route map's value at tile n (FNONE outside its window)
const fv = (f, n) => {
  const x = n % W,
    y = (n / W) | 0;
  return x < f.X0 || x >= f.X1 || y < f.Y0 || y >= f.Y1
    ? FNONE
    : f.a[(y - f.Y0) * f.fw + x - f.X0];
};
// one step towards l; false when the map can't get them there (they fall back to a full search)
function flowStep(a, l, sp) {
  if (a.fl !== l) {
    a.fl = l;
    a.ft = -1;
    a.fs = 0;
  }
  if (a.ft >= 0) {
    const tx = (a.ft % W) + 0.5,
      ty = ((a.ft / W) | 0) + 0.5;
    if (Math.hypot(tx - a.x, ty - a.y) < 0.3) a.ft = -1;
  }
  if (a.ft < 0) {
    const f = flowTo(l),
      c = ti(a);
    let best = -1,
      bv = fv(f, c);
    // nearly at a home's district doors, or close to the house: search the last stretch
    if (
      RESK.has(l.kind) &&
      ((bv !== FNONE && bv <= NEARHOME) ||
        Math.hypot(l.x0 + l.w / 2 - a.x, l.y0 + l.h / 2 - a.y) < NEARHOME)
    ) {
      const p = pathTo(a, l);
      if (!p || !p.length) return false;
      a.path = p;
      a.fl = null;
      follow(a, sp);
      return true;
    }
    // still inside a home (theirs, or one they were let into): find the way out to where the route map starts
    if (bv === FNONE) {
      const b = bid[c];
      if (b < 0) return false;
      const p = bfs(
        a.x,
        a.y,
        (n) => fv(f, n) !== FNONE,
        (n) => passNow(n) && (bid[n] === b || fv(f, n) !== FNONE),
      );
      if (!p || !p.length) return false;
      a.path = p;
      a.fl = null;
      follow(a, sp);
      return true;
    }
    for (const d of [1, -1, W, -W]) {
      const n = c + d;
      if (
        n < 0 ||
        n >= W * H ||
        (d === 1 && n % W === 0) ||
        (d === -1 && c % W === 0)
      )
        continue;
      if (fv(f, n) < bv && passNow(n)) {
        bv = fv(f, n);
        best = n;
      }
    }
    if (best < 0) return false;
    a.ft = best;
    a.fs = 0;
  }
  if (++a.fs > 120) {
    a.ft = -1;
    a.fl = null;
    return false;
  }
  a.a = Math.atan2(((a.ft / W) | 0) + 0.5 - a.y, (a.ft % W) + 0.5 - a.x);
  slide(a, sp);
  return true;
}
// a path that stays inside one building (cheap: only searches that building)
const spotIn = (a, t, l) =>
  t >= 0
    ? bfs(
        a.x,
        a.y,
        (c) => c === t,
        (n) => bid[n] === l.id && passNow(n),
      )
    : null;
// a path to another person. The search reaches a little beyond where they are, and if they can't
// be reached (shut in somewhere, on the island) it isn't tried again for a while
const pathToP = (s, o) => {
  const g = ti(o),
    k = o.id ?? o.label;
  if (s.pFail && s.pFail.k === k && G.clock < s.pFail.until) return null;
  const p = asWho(s, bid[g], () =>
    bfs(
      s.x,
      s.y,
      (c) => c === g,
      undefined,
      Math.max(Math.abs(o.x - s.x), Math.abs(o.y - s.y)) + 40,
    ),
  );
  if (!p) s.pFail = { k, until: G.clock + RULES.decisions.noPathRetry };
  return p;
};
function slide(a, sp) {
  // clambering over something: much slower
  if (a.type === "s" && climby(Math.floor(a.y) * W + Math.floor(a.x)))
    sp *= climbSpeed(a);
  const dx = Math.cos(a.a) * sp * DT,
    dy = Math.sin(a.a) * sp * DT;
  if (!blocked(a, a.x + dx, a.y)) a.x += dx;
  if (!blocked(a, a.x, a.y + dy)) a.y += dy;
}
function bounce(a, sp) {
  const dx = Math.cos(a.a) * sp * DT,
    dy = Math.sin(a.a) * sp * DT;
  if (!blocked(a, a.x + dx, a.y)) a.x += dx;
  else a.a = Math.PI - a.a + rnd(-0.6, 0.6);
  if (!blocked(a, a.x, a.y + dy)) a.y += dy;
  else a.a = -a.a + rnd(-0.6, 0.6);
}
// Heading for something with a wall or fence in the way (the dead chasing someone, or making for a
// noise or a light): straight on if it can, otherwise feel round the obstacle, keeping to the same
// side for a moment so it works its way along the wall instead of bumping on the spot.
function steer(a, sp) {
  const go = (ang) => {
    const dx = Math.cos(ang) * sp * DT,
      dy = Math.sin(ang) * sp * DT;
    if (blocked(a, a.x + dx, a.y + dy)) return false;
    a.x += dx;
    a.y += dy;
    return true;
  };
  if (go(a.a)) return;
  if (a.stT > 0) {
    a.stT -= DT;
    if (go(a.a + a.stO)) return;
  }
  if (!a.side) a.side = random() < 0.5 ? 1 : -1;
  for (const o of [0.8, 1.6, 2.4])
    for (const sg of [a.side, -a.side])
      if (go(a.a + sg * o)) {
        a.stT = RULES.walking.wallFollow;
        a.stO = sg * o;
        a.side = sg;
        return;
      }
  bounce(a, sp);
}
function follow(s, sp) {
  if (!s.path || !s.path.length) return true;
  const i = s.path[0],
    tx = (i % W) + 0.5,
    ty = ((i / W) | 0) + 0.5,
    d = Math.hypot(tx - s.x, ty - s.y);
  if (d < 0.3) {
    s.path.shift();
    return !s.path.length;
  }
  s.a = Math.atan2(ty - s.y, tx - s.x);
  slide(s, sp);
  return false;
}
const inL = (s, l) => bid[ti(s)] === l.id;

export {
  steer,
  solid,
  farFrom,
  farSpotPath,
  canClimb,
  opaque,
  isIn,
  blocked,
  quietSpot,
  outside,
  inside,
  mk,
  CS,
  GW,
  GH,
  hash,
  los,
  each,
  sense,
  nearest,
  zNear,
  zInside,
  prev,
  Q,
  D4,
  bfs,
  RESK,
  countHomes,
  access,
  BQ,
  resOK,
  asWho,
  pathTo,
  FLOW,
  FNONE,
  flowTo,
  passNow,
  flowStep,
  spotIn,
  pathToP,
  slide,
  bounce,
  follow,
  inL,
};
