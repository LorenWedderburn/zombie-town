// Procedural town: road grid, mall, civic ring, residential blocks and farmland.
import { G } from "../state.js";
import {
  CROP,
  DOOR,
  FENCE,
  FLOOR,
  HEDGE,
  GRASS,
  H,
  PAVE,
  RAIL,
  ROAD,
  TREE,
  W,
  WALL,
  WATER,
  WINDOW,
  bid,
  clamp,
  drive,
  map,
  zone,
  pick,
  ri,
  rnd,
  shuffle,
} from "../core.js";
import { at } from "../sim/awareness.js";
import { D4, FLOW, Q, bfs, prev } from "../sim/movement.js";
import { step } from "../sim/step.js";
import { placeWindows } from "../sim/windows.js";
import { furnish } from "./furnish.js";
import { floorPlan } from "./floorplan.js";
import { loc, mall, outerDoor, rooms, set, shell } from "./locations.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { mulberry32 } from "../rng.js";
import { ENDING, FIRST, MAIN, TOWNS } from "./town-names.js";

// An English market town grown the way real ones are: a market square with main roads winding out of it,
// a partial ring road with roundabouts, a river with bridges and a railway with a station. Big landmarks
// claim land first, then side streets, closes and cul-de-sacs branch off, and houses are built facing
// the street (terraces near the centre, semis further out, detached on the edge). East of the town the high
// street becomes a country road past a hamlet, farmsteads down lanes and Hollow Farm at the far end.
const free = (x0, y0, w, h) => {
  if (x0 < 1 || y0 < 1 || x0 + w > W - 1 || y0 + h > H - 1) return false;
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++)
      if (map[y * W + x] !== GRASS) return false;
  return true;
};
const rectFree = free;
function wiggle(x1, y1, x2, y2, step = 6, j = 0.2) {
  const pts = [[x1, y1]];
  let x = x1,
    y = y1,
    a = Math.atan2(y2 - y1, x2 - x1);
  for (let n = 0; n < 400 && Math.hypot(x2 - x, y2 - y) > step; n++) {
    const want = Math.atan2(y2 - y, x2 - x);
    a +=
      clamp(Math.atan2(Math.sin(want - a), Math.cos(want - a)), -0.35, 0.35) +
      rnd(-j, j);
    x += Math.cos(a) * step;
    y += Math.sin(a) * step;
    pts.push([x, y]);
  }
  pts.push([x2, y2]);
  return pts;
}
function paint(pts, r, tile) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i],
      [x2, y2] = pts[i + 1],
      n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 3)); // at least once: a single spot (disc) too
    for (let k = 0; k <= n; k++) {
      const x = x1 + ((x2 - x1) * k) / n,
        y = y1 + ((y2 - y1) * k) / n;
      for (let yy = Math.floor(y - r); yy <= Math.ceil(y + r); yy++)
        for (let xx = Math.floor(x - r); xx <= Math.ceil(x + r); xx++) {
          if (
            xx < 0 ||
            yy < 0 ||
            xx >= W ||
            yy >= H ||
            (xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2 > r * r
          )
            continue;
          const t = map[yy * W + xx];
          if (tile === RAIL && t === WATER) continue;
          if (tile === ROAD && LAKE.has(yy * W + xx)) continue;
          // a road over the railway is a level crossing: the track still shows through it
          if (tile === ROAD && t === RAIL) G.crossings.push(yy * W + xx);
          if (tile === GRASS && t !== ROAD) continue;
          if (t === WALL || t === FLOOR || t === DOOR) continue;
          set(xx, yy, tile);
        }
    }
  }
}
function disc(cx, cy, r, tile) {
  paint(
    [
      [cx, cy],
      [cx, cy],
    ],
    r,
    tile,
  );
}
function field(x, y, w, h, name) {
  const l = loc("field", x, y, w, h, "farm");
  l.name = l.base = name;
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++)
      set(
        xx,
        yy,
        xx === x || yy === y || xx === x + w - 1 || yy === y + h - 1
          ? FENCE
          : CROP,
        l.id,
      );
  const gx = ri(x + 1, x + w - 3),
    gy = ri(y + 1, y + h - 3);
  for (const [a, b] of [
    [gx, y],
    [gx + 1, y],
    [gx, y + h - 1],
    [gx + 1, y + h - 1],
    [x, gy],
    [x + w - 1, gy],
  ])
    set(a, b, CROP, l.id);
  return l;
}
// sample a road every 1.5 tiles: position, direction and half-width
function samples(rd) {
  const out = [];
  for (let i = 0; i < rd.pts.length - 1; i++) {
    const [x1, y1] = rd.pts[i],
      [x2, y2] = rd.pts[i + 1],
      d = Math.hypot(x2 - x1, y2 - y1) || 1,
      n = Math.max(1, Math.round(d / 1.5));
    for (let k = 0; k < n; k++)
      out.push({
        x: x1 + ((x2 - x1) * k) / n,
        y: y1 + ((y2 - y1) * k) / n,
        dx: (x2 - x1) / d,
        dy: (y2 - y1) / d,
        r: rd.r,
        rd,
      });
  }
  return out;
}
// a footprint fronting the road at sample s, on one side, with a front garden of `gap` tiles
function rectAt(s, side, len, depth, gap) {
  if (Math.abs(s.dx) >= Math.abs(s.dy)) {
    const x0 = Math.round(s.x - len / 2);
    if (side < 0) {
      const y1 = Math.floor(s.y - s.r) - gap;
      return { x0, y0: y1 - depth + 1, w: len, h: depth, door: "s" };
    }
    return { x0, y0: Math.ceil(s.y + s.r) + gap, w: len, h: depth, door: "n" };
  }
  const y0 = Math.round(s.y - len / 2);
  if (side < 0) {
    const x1 = Math.floor(s.x - s.r) - gap;
    return { x0: x1 - depth + 1, y0, w: depth, h: len, door: "e" };
  }
  return { x0: Math.ceil(s.x + s.r) + gap, y0, w: depth, h: len, door: "w" };
}
function frontPath(l, side) {
  const [dx, dy] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[side],
    d = l.doors[0];
  if (!d) return;
  let x = d[0] + dx,
    y = d[1] + dy;
  for (let k = 0; k < 6; k++) {
    const t = map[y * W + x];
    if (t === ROAD || t === PAVE) return;
    if (t !== GRASS) return;
    set(x, y, PAVE);
    x += dx;
    y += dy;
  }
}
function building(kind, x0, y0, w, h, area, split = true, front = null) {
  if (w < 5 || h < 5) return null;
  const l = loc(kind, x0, y0, w, h, area);
  shell(l);
  // homes get a proper floor plan, laid out from the front door (floorplan.js)
  if (kind === "house" || kind === "farmhouse") {
    floorPlan(l, front || "n");
    l.front = front || "n";
    if (front) frontPath(l, front);
    return l;
  }
  if (split) {
    const g = [];
    rooms(l.id, x0 + 1, y0 + 1, x0 + w - 2, y0 + h - 2, g);
    for (const [x, y, v] of g) {
      set(x, y, FLOOR, l.id);
      if (v) {
        set(x - 1, y, FLOOR, l.id);
        set(x + 1, y, FLOOR, l.id);
      } else {
        set(x, y - 1, FLOOR, l.id);
        set(x, y + 1, FLOOR, l.id);
      }
    }
  }
  if (front === "n" || front === "s") {
    outerDoor(l, x0 + Math.floor(w / 2), front === "n" ? y0 : y0 + h - 1);
    outerDoor(l, random() < 0.5 ? x0 : x0 + w - 1, ri(y0 + 1, y0 + h - 2));
  } else if (front) {
    outerDoor(l, front === "w" ? x0 : x0 + w - 1, y0 + Math.floor(h / 2));
    outerDoor(l, ri(x0 + 1, x0 + w - 2), random() < 0.5 ? y0 : y0 + h - 1);
  } else {
    outerDoor(l, ri(x0 + 1, x0 + w - 2), random() < 0.5 ? y0 : y0 + h - 1);
    outerDoor(l, random() < 0.5 ? x0 : x0 + w - 1, ri(y0 + 1, y0 + h - 2));
  }
  if (front) frontPath(l, front);
  return l;
}
// find a spot fronting a road near (tx,ty) for a w×h footprint; `inner` builds it and returns the location
let SAMP = [];
function claim(tx, ty, len, depth, gap, margin, maxD, inner, filter) {
  const c = SAMP.filter(
    (s) => (!filter || filter(s)) && Math.hypot(s.x - tx, s.y - ty) < maxD,
  )
    .map((s) => [s, Math.hypot(s.x - tx, s.y - ty) + rnd(0, 4)])
    .sort((a, b) => a[1] - b[1]);
  for (const [s] of c)
    for (const side of shuffle([1, -1]))
      for (let g = gap; g < gap + 4; g++) {
        const r = rectAt(s, side, len, depth, g);
        if (
          free(r.x0 - margin, r.y0 - margin, r.w + 2 * margin, r.h + 2 * margin)
        )
          return inner(r);
      }
  return null;
}
const COTTAGES = [
  "Rose Cottage",
  "Ivy Cottage",
  "Keeper's Cottage",
  "Mill Cottage",
  "Lane End Cottage",
  "Holly Cottage",
  "Bramble Cottage",
  "Orchard Cottage",
  "Woodside Cottage",
  "Primrose Cottage",
  "Pear Tree Cottage",
  "Brook Cottage",
  "Fox Cottage",
  "Old School House",
];
const PUBS = [
  "The Red Lion",
  "The Crown",
  "The Kings Arms",
  "The White Hart",
  "The Royal Oak",
  "The Wheatsheaf",
  "The George",
  "The Swan",
  "The Black Horse",
  "The Bell",
  "The Rose and Crown",
  "The Fox and Hounds",
];
// the town is grown in proportion to the map: these counts were tuned on a 128 x 128 town
// The river widens into a lake somewhere away from the centre, where no main road crosses: a boathouse
// on the bank with a path to the nearest road, and a small wooded island with a hut, reached by a
// narrow footbridge.
const LAKE = new Set(); // lake tiles: later roads go round, not across
function lake(river, cx, cy) {
  LAKE.clear();
  G.LAKE = null;
  const R = 20;
  let best = null,
    bs = 1e9;
  for (const [px, py] of river) {
    if (
      !inZ(px, py) ||
      !inZ(px - R, py) ||
      !inZ(px + R, py) ||
      Math.hypot(px - cx, py - cy) < 60 ||
      (G.MR3 && Math.hypot(px - G.MR3.cx, py - G.MR3.cy) < 50)
    )
      continue;
    let roads = 0;
    for (let y = Math.floor(py - R - 4); y <= py + R + 4; y++)
      for (let x = Math.floor(px - R - 4); x <= px + R + 4; x++)
        if (x >= 0 && y >= 0 && x < W && y < H) {
          const t = map[y * W + x];
          if (t === ROAD || t === RAIL) roads++;
        }
    const sc = roads * 10 + rnd(0, 5);
    if (sc < bs) {
      bs = sc;
      best = [px, py];
    }
  }
  if (!best) return;
  const [lx, ly] = best,
    blobs = [[lx, ly, R]];
  for (let k = 0; k < 4; k++)
    blobs.push([lx + rnd(-14, 14), ly + rnd(-9, 9), R * rnd(0.45, 0.75)]);
  const wet = (x, y) =>
    blobs.some(
      ([bx, by, br]) => (x + 0.5 - bx) ** 2 + (y + 0.5 - by) ** 2 < br * br,
    );
  for (let y = Math.floor(ly - R * 2); y <= ly + R * 2; y++)
    for (let x = Math.floor(lx - R * 2); x <= lx + R * 2; x++)
      if (x >= 1 && y >= 1 && x < W - 1 && y < H - 1 && wet(x, y))
        if (map[y * W + x] === GRASS) {
          set(x, y, WATER);
          LAKE.add(y * W + x);
        }
  // the island, a little off centre, with trees round a hut
  const ix = Math.round(lx + rnd(-2, 2)),
    iy = Math.round(ly + rnd(-2, 2));
  for (let y = iy - 8; y <= iy + 8; y++)
    for (let x = ix - 8; x <= ix + 8; x++)
      if ((x - ix) ** 2 + (y - iy) ** 2 <= 50 && map[y * W + x] === WATER)
        set(x, y, GRASS);
  const hut = building("hut", ix - 2, iy - 2, 5, 5, "lake", false, null);
  if (hut) {
    hut.name = hut.base = "Island hut";
    hut.island = 1; // only reached by boat (boats.js)
  }
  for (let y = iy - 8; y <= iy + 8; y++)
    for (let x = ix - 8; x <= ix + 8; x++)
      if (map[y * W + x] === GRASS && random() < 0.4) {
        let byDoor = false;
        for (const [dx, dy] of D4)
          if (map[(y + dy) * W + x + dx] === DOOR) byDoor = true;
        if (!byDoor) set(x, y, TREE);
      }
  // the boathouse: on the bank facing the town, with a path to the nearest road
  let spot = null,
    sd = 1e9;
  for (let y = Math.floor(ly - R * 2); y <= ly + R * 2; y++)
    for (let x = Math.floor(lx - R * 2); x <= lx + R * 2; x++) {
      if (!free(x - 1, y - 1, 8, 6)) continue;
      // water just beyond one long side
      let water = 0;
      for (let k = 0; k < 6; k++)
        if (map[(y + 5) * W + x + k] === WATER) water++;
      if (water < 4) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d < sd) {
        sd = d;
        spot = [x, y];
      }
    }
  if (spot) {
    const b = building("boathouse", spot[0], spot[1], 6, 5, "lake", false, "n");
    if (b) {
      b.name = b.base = "Boathouse";
      const [dx0, dy0] = b.doors[0],
        p = bfs(
          dx0,
          dy0 - 1,
          (c) => map[c] === ROAD,
          (c) => map[c] === GRASS || map[c] === ROAD || map[c] === PAVE,
        );
      if (p)
        for (const c of p) if (map[c] === GRASS) set(c % W, (c / W) | 0, PAVE);
      // the jetty by the boathouse where the rowing boats are tied up, and a landing on the island
      const jetty = landing(b.cx, b.cy, 6, false),
        isle = hut && landing(hut.cx, hut.cy, 9, true);
      if (jetty && isle) {
        set(jetty[0] % W, (jetty[0] / W) | 0, PAVE);
        // a clear way from the island landing to the hut door
        const d = hut.doors[0],
          p2 =
            d &&
            bfs(
              isle[0] % W,
              (isle[0] / W) | 0,
              (c) => c === d[1] * W + d[0],
              (c) => map[c] === GRASS || map[c] === TREE || map[c] === DOOR,
              12,
            );
        if (p2)
          for (const c of p2)
            if (map[c] === TREE) set(c % W, (c / W) | 0, GRASS);
        G.LAKE = { hut: hut.id, house: b.id, jetty, isle };
      }
    }
  }
}
// Trees planted after the lake (woods, bushes) can wall the island landing off from the hut: clear
// a way through to every door of the hut again.
function islandPath() {
  const L = G.LAKE;
  if (!L || !L.isle) return;
  const hut = G.L[L.hut];
  for (const d of hut.doors) {
    const p = bfs(
      L.isle[0] % W,
      (L.isle[0] / W) | 0,
      (c) => c === d[1] * W + d[0],
      (c) => map[c] === GRASS || map[c] === TREE || map[c] === DOOR,
      16,
    );
    if (p)
      for (const c of p) if (map[c] === TREE) set(c % W, (c / W) | 0, GRASS);
  }
}
// a dry tile right by the water near (x, y), and the water tile beside it: [land, water]
function landing(x, y, r, grassOnly) {
  let best = null,
    bd = 1e9;
  for (let yy = Math.floor(y - r); yy <= y + r; yy++)
    for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
      const i = yy * W + xx,
        t = map[i];
      if (bid[i] >= 0 || !(t === GRASS || (!grassOnly && t === PAVE))) continue;
      for (const d of [1, -1, W, -W])
        if (map[i + d] === WATER) {
          const dd = Math.hypot(xx - x, yy - y);
          if (dd < bd) {
            bd = dd;
            best = [i, i + d];
          }
        }
    }
  return best;
}

// the row the railway runs along at column x
const railY = (x) => {
  for (let y = 1; y < H - 1; y++) if (map[y * W + x] === RAIL) return y;
  return -1;
};
// The station sits right beside the track, with a platform between them and a path out to the
// nearest road.
function station(cx) {
  let best = null,
    bs = 1e9;
  for (let x0 = cx - 50; x0 <= cx + 50; x0++) {
    const ry = Math.max(railY(x0), railY(x0 + 11));
    if (ry < 0) continue;
    const y0 = ry + 3;
    if (!free(x0 - 1, ry + 1, 13, 9)) continue;
    let road = 99;
    for (let y = y0; y < y0 + 14; y++)
      for (let x = x0 - 4; x < x0 + 15; x++)
        if (map[y * W + x] === ROAD)
          road = Math.min(road, Math.hypot(x - x0 - 5, y - y0 - 3));
    const sc = Math.abs(x0 - cx) * 0.3 + road;
    if (sc < bs) {
      bs = sc;
      best = [x0, y0, ry];
    }
  }
  if (!best) return;
  const [x0, y0, ry] = best,
    l = building("station", x0, y0, 11, 6, "civic", false, "n");
  if (!l) return;
  l.name = l.base = "Railway station";
  for (let x = x0 - 1; x <= x0 + 11; x++)
    for (let y = railY(x) + 1; y < y0; y++)
      if (map[y * W + x] === GRASS) set(x, y, PAVE);
  // a second way in from the town side, and a path from it to the road
  outerDoor(l, x0 + 5, y0 + 5);
  const p = bfs(
    x0 + 5,
    y0 + 6,
    (c) => map[c] === ROAD,
    (c) => map[c] === GRASS || map[c] === ROAD || map[c] === PAVE,
  );
  if (p) for (const c of p) if (map[c] === GRASS) set(c % W, (c / W) | 0, PAVE);
}
// Level crossings wherever a street comes up to the line on both sides.
function crossings() {
  let last = -99;
  for (let x = 2; x < W - 2; x++) {
    const ry = railY(x);
    if (ry < 4 || x - last < 14 || !inZ(x, ry)) continue;
    let n = -1,
      sth = -1;
    for (let d = 1; d <= 6; d++) {
      if (n < 0 && map[(ry - d) * W + x] === ROAD) n = ry - d;
      if (sth < 0 && map[(ry + d) * W + x] === ROAD) sth = ry + d;
    }
    if (n < 0 || sth < 0) continue;
    let ok = true;
    for (let y = n + 1; y < sth; y++) {
      const t = map[y * W + x];
      if (t !== GRASS && t !== RAIL && t !== PAVE && t !== TREE) ok = false;
    }
    if (!ok) continue;
    for (let y = n + 1; y < sth; y++)
      for (const xx of [x, x + 1]) {
        if (map[y * W + xx] === RAIL) G.crossings.push(y * W + xx);
        const t = map[y * W + xx];
        if (t === GRASS || t === RAIL || t === PAVE || t === TREE)
          set(xx, y, ROAD);
      }
    last = x;
  }
}

// The town's name and its street names, from src/world/town-names.js, on a generator of their own
// (seeded from the town seed) so the names never change the layout.
function nameTown() {
  const r = mulberry32(G.townSeed ^ 0x4e414d45),
    pick1 = (a) => a[Math.floor(r() * a.length)];
  G.townName = pick1(TOWNS);
  const used = new Set(["High Street"]),
    main = MAIN.slice();
  for (const rd of G.roads) {
    if (rd.name === "High Street") rd.street = "High Street";
    else if (rd.gated) rd.street = "The Paddocks";
    else if (rd.works) rd.street = "Enterprise Way";
    else if (rd.country) rd.street = null;
    else if (rd.main && main.length)
      rd.street = main.splice(Math.floor(r() * main.length), 1)[0];
    else {
      let n = "";
      for (let k = 0; k < 20 && (!n || used.has(n)); k++)
        n = pick1(FIRST) + " " + pick1(ENDING);
      rd.street = n;
    }
    if (rd.street) used.add(rd.street);
  }
}

// A shop unit on a parade or the high street: a front door onto the pavement and a back door to the
// service alley, never a side door (the units stand shoulder to shoulder).
function unit(kind, r) {
  const l = loc(kind, r.x0, r.y0, r.w, r.h, "civic");
  shell(l);
  const g = [];
  rooms(l.id, r.x0 + 1, r.y0 + 1, r.x0 + r.w - 2, r.y0 + r.h - 2, g);
  for (const [x, y, v] of g) {
    set(x, y, FLOOR, l.id);
    if (v) {
      set(x - 1, y, FLOOR, l.id);
      set(x + 1, y, FLOOR, l.id);
    } else {
      set(x, y - 1, FLOOR, l.id);
      set(x, y + 1, FLOOR, l.id);
    }
  }
  const mx = r.x0 + Math.floor(r.w / 2),
    my = r.y0 + Math.floor(r.h / 2),
    back = { n: "s", s: "n", w: "e", e: "w" }[r.door];
  for (const side of [r.door, back]) {
    if (side === "n") outerDoor(l, mx, r.y0);
    else if (side === "s") outerDoor(l, mx, r.y0 + r.h - 1);
    else if (side === "w") outerDoor(l, r.x0, my);
    else outerDoor(l, r.x0 + r.w - 1, my);
  }
  // pavement from the shop front out to the road
  const [dx, dy] = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[r.door];
  for (let k = 0; k < (r.door === "n" || r.door === "s" ? r.w : r.h); k++) {
    let x =
        r.door === "n" || r.door === "s"
          ? r.x0 + k
          : r.door === "w"
            ? r.x0 - 1
            : r.x0 + r.w,
      y =
        r.door === "w" || r.door === "e"
          ? r.y0 + k
          : r.door === "n"
            ? r.y0 - 1
            : r.y0 + r.h;
    for (let s = 0; s < 4 && map[y * W + x] === GRASS; s++) {
      set(x, y, PAVE);
      x += dx;
      y += dy;
    }
  }
  return l;
}
// a fence round a yard (rectangle r), with a gate `gate` tiles wide in the middle of side `side`;
// only open ground is fenced, never a road, a wall or water
function fenceRect(r, side, gate = 3, tile = FENCE, overPave = true) {
  const mx = r.x0 + Math.floor(r.w / 2),
    my = r.y0 + Math.floor(r.h / 2),
    half = Math.floor(gate / 2);
  for (let y = r.y0; y < r.y0 + r.h; y++)
    for (let x = r.x0; x < r.x0 + r.w; x++) {
      const n = y === r.y0,
        s = y === r.y0 + r.h - 1,
        w = x === r.x0,
        e = x === r.x0 + r.w - 1;
      if (!(n || s || w || e)) continue;
      const inGate =
        ((side === "n" && n) || (side === "s" && s)) && Math.abs(x - mx) <= half
          ? true
          : ((side === "w" && w) || (side === "e" && e)) &&
            Math.abs(y - my) <= half;
      if (inGate) continue;
      const tt = map[y * W + x];
      if (tt === GRASS || (overPave && tt === PAVE) || tt === TREE)
        set(x, y, tile);
    }
}
// Back gardens: a hedge or fence RULES.housing.fenceOut tiles out from each house's walls, round the sides and back,
// with a gap for a side gate nearest the front on each side. The front stays open to the street.
// Never a fence or hedge hard against a home's walls, or across anyone's doorway: any fence or
// hedge tile touching a house or farmhouse wall, or within two tiles of a door, comes out again.
// Run once the whole map is laid out, so every kind of fence (gardens, fields, yards) is caught.
function clearDoorsteps() {
  const homey = new Set(["house", "farmhouse", "flats", "hut"]);
  for (let i = 0; i < W * H; i++) {
    if (map[i] !== FENCE && map[i] !== HEDGE) continue;
    const x = i % W,
      y = (i / W) | 0;
    let clear = false;
    for (let dy = -2; dy <= 2 && !clear; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx,
          yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx,
          t = map[j];
        if (
          t === DOOR ||
          (Math.abs(dx) <= 1 &&
            Math.abs(dy) <= 1 &&
            (t === WALL || t === WINDOW || t === FLOOR) &&
            bid[j] >= 0 &&
            homey.has(G.L[bid[j]].kind))
        ) {
          clear = true;
          break;
        }
      }
    if (clear) {
      set(x, y, GRASS);
      G.lowFence[i] = 0;
    }
  }
}
function gardens() {
  const gates = [];
  G.lowFence = new Uint8Array(W * H);
  for (const l of G.L) {
    if (l.kind !== "house" || !l.front || l.caravan) continue;
    // the fence stands out in the garden, leaving a path all round the house between it and the walls
    const g = RULES.housing.fenceOut,
      tile = random() < RULES.housing.hedgeChance ? HEDGE : FENCE,
      x0 = l.x0 - g,
      y0 = l.y0 - g,
      x1 = l.x0 + l.w - 1 + g,
      y1 = l.y0 + l.h - 1 + g;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (x > x0 && x < x1 && y > y0 && y < y1) continue;
        const front =
          (l.front === "n" && y === y0) ||
          (l.front === "s" && y === y1) ||
          (l.front === "w" && x === x0) ||
          (l.front === "e" && x === x1);
        if (front) continue;
        // the side gate: the first tile back from the front corner
        const gate =
          (l.front === "n" && y === y0 + 1) ||
          (l.front === "s" && y === y1 - 1) ||
          (l.front === "w" && x === x0 + 1) ||
          (l.front === "e" && x === x1 - 1);
        if (gate) {
          gates.push(y * W + x);
          continue;
        }
        const tt = map[y * W + x];
        if (tt === GRASS || tt === TREE) {
          set(x, y, tile);
          G.lowFence[y * W + x] = 1; // low enough for the dead to flop over (movement.js blocked)
        }
      }
  }
  // a neighbour's hedge never closes off a side gate
  for (const i of gates)
    if (map[i] === HEDGE || map[i] === FENCE) {
      set(i % W, (i / W) | 0, GRASS);
      G.lowFence[i] = 0;
    }
}
// Woodland: open land well away from roads, buildings and fields grows into woods, thicker the
// further from anything it is. Trees stay sparse enough to walk between.
function woods() {
  const dist = new Int16Array(W * H).fill(-1);
  let h = 0,
    t = 0;
  for (let i = 0; i < W * H; i++)
    if (map[i] !== GRASS && map[i] !== TREE) {
      dist[i] = 0;
      Q[t++] = i;
    }
  while (h < t) {
    const c = Q[h++],
      x = c % W,
      y = (c / W) | 0;
    if (dist[c] >= 30) continue;
    for (const [dx, dy] of D4) {
      const nx = x + dx,
        ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx;
      if (dist[n] >= 0) continue;
      dist[n] = dist[c] + 1;
      Q[t++] = n;
    }
  }
  const R = RULES.woods;
  // woods come in patches with open ground between: a coarse grid of random values, blended
  // smoothly, says where the woods are
  const C = R.patch,
    gw = Math.ceil(W / C) + 2,
    grid = Array.from({ length: gw * (Math.ceil(H / C) + 2) }, () => random()),
    patch = (x, y) => {
      const gx = x / C,
        gy = y / C,
        ix = gx | 0,
        iy = gy | 0,
        fx = gx - ix,
        fy = gy - iy,
        v = (a, b) => grid[(iy + b) * gw + ix + a],
        n =
          (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) +
          (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy;
      return Math.min(1, Math.max(0, (n - R.cover) * 5));
    };
  for (let i = 0; i < W * H; i++) {
    const d = dist[i] < 0 ? 30 : dist[i];
    if (map[i] !== GRASS || d < R.from) continue;
    const x = i % W,
      y = (i / W) | 0,
      p = zone[i] ? 1 : patch(x, y);
    if (p && random() < p * Math.min(R.max, (d - R.from + 1) * R.ramp))
      set(i % W, (i / W) | 0, TREE);
  }
}

// Every building must be reachable on foot from the market square. Where fences, hedges or trees cut
// one off, open the shortest way through them.
function reconnect() {
  const N = W * H,
    seen = new Uint8Array(N),
    soft = (t) => t === FENCE || t === HEDGE || t === TREE,
    hard = (t) => t === WALL || t === WATER || t === WINDOW;
  const flood = (starts) => {
    const q = [...starts];
    for (const i of q) seen[i] = 1;
    while (q.length) {
      const c = q.pop();
      for (const d of [-1, 1, -W, W]) {
        const n = c + d;
        if (n < 0 || n >= N || seen[n]) continue;
        const tt = map[n];
        if (hard(tt) || soft(tt)) continue;
        seen[n] = 1;
        q.push(n);
      }
    }
  };
  flood([Math.floor(G.MR.cy) * W + Math.floor(G.MR.cx)]);
  for (const l of G.L) {
    if (
      l.island ||
      !l.doors.length ||
      l.doors.some(([x, y]) => seen[y * W + x])
    )
      continue;
    prev.fill(-2);
    let h = 0,
      t = 0,
      hit = -1;
    for (const [x, y] of l.doors) {
      Q[t++] = y * W + x;
      prev[y * W + x] = -1;
    }
    while (h < t && hit < 0) {
      const c = Q[h++];
      for (const d of [-1, 1, -W, W]) {
        const n = c + d;
        if (n < 0 || n >= N || prev[n] !== -2 || hard(map[n])) continue;
        if (bid[n] >= 0 && bid[n] !== l.id && map[n] !== DOOR) continue;
        prev[n] = c;
        if (seen[n]) {
          hit = n;
          break;
        }
        Q[t++] = n;
      }
    }
    if (hit < 0) continue;
    for (let k = hit; k >= 0; k = prev[k])
      if (soft(map[k])) set(k % W, (k / W) | 0, GRASS);
    flood(l.doors.map(([x, y]) => y * W + x));
  }
}

let SCALE = 1,
  ZN = 0; // tiles of town
const inZ = (x, y) =>
  x >= 0 &&
  y >= 0 &&
  x < W &&
  y < H &&
  zone[Math.floor(y) * W + Math.floor(x)] === 1;
// which town a spot is in: 1, 2, or 0 out in the countryside
const townOf = (x, y) => {
  if (!inZ(x, y)) return 0;
  if (!G.MR3) return 1;
  return Math.hypot(x - G.MR.cx, y - G.MR.cy) <=
    Math.hypot(x - G.MR3.cx, y - G.MR3.cy) / RULES.townShape.second.size
    ? 1
    : 2;
};
// The town's outline: a lumpy oval round the market square, set off to one side of the map, plus
// ribbons of houses along the main roads out. Everything outside it is countryside.
// sx, sy stretch it along and across, turned by rot (radians): a long thin town strung along a valley
function townShape(cx, cy, size = 1, sx = 1, sy = 1, rot = 0) {
  const T0 = RULES.townShape,
    T = { ...T0, rx: T0.rx * size * sx, ry: T0.ry * size * sy },
    co = Math.cos(rot),
    si = Math.sin(rot),
    // (x, y) in the town's own frame, scaled so its edge is about 1 out
    uv = (x, y) => [
      ((x - cx) * co + (y - cy) * si) / T.rx,
      (-(x - cx) * si + (y - cy) * co) / T.ry,
    ],
    ph = [rnd(0, 7), rnd(0, 7), rnd(0, 7)],
    reach = (a) =>
      1 +
      T.lumps[0] * Math.sin(2 * a + ph[0]) +
      T.lumps[1] * Math.sin(3 * a + ph[1]) +
      T.lumps[2] * Math.sin(5 * a + ph[2]);
  for (let y = 4; y < H - 4; y++)
    for (let x = 4; x < W - 4; x++) {
      const [dx, dy] = uv(x, y);
      if (Math.hypot(dx, dy) < reach(Math.atan2(dy, dx))) zone[y * W + x] = 1;
    }
  // towards the edge the town thins out: patches of it are left as fields and paddocks, more of them
  // the further out, so the suburbs fray into countryside instead of stopping at a line
  const C = T.thinCell;
  for (let by = 0; by < H; by += C)
    for (let bx = 0; bx < W; bx += C) {
      const [dx, dy] = uv(bx + C / 2, by + C / 2),
        rr = Math.hypot(dx, dy) / reach(Math.atan2(dy, dx));
      if (
        rr < T.thinFrom ||
        rr > 1.1 ||
        random() > ((rr - T.thinFrom) / (1 - T.thinFrom)) * T.thinMost
      )
        continue;
      for (let y = by; y < Math.min(H, by + C); y++)
        for (let x = bx; x < Math.min(W, bx + C); x++) zone[y * W + x] = 0;
    }
  reach.T = T;
  reach.uv = uv;
  return reach;
}
// ribbons: houses carry on a way along the main roads beyond the edge
function ribbons(cx, cy, reach, roads) {
  const T = reach.T;
  for (const rd of roads)
    for (const s of samples(rd)) {
      const [dx, dy] = reach.uv(s.x, s.y);
      if (Math.hypot(dx, dy) > reach(Math.atan2(dy, dx)) * T.ribbonReach)
        continue;
      for (
        let y = Math.floor(s.y - T.ribbonWidth);
        y <= s.y + T.ribbonWidth;
        y++
      )
        for (
          let x = Math.floor(s.x - T.ribbonWidth);
          x <= s.x + T.ribbonWidth;
          x++
        )
          if (x > 3 && y > 3 && x < W - 4 && y < H - 4) zone[y * W + x] = 1;
    }
}
// split each main road into the stretches inside a town and the country roads between
function splitRoads() {
  for (const rd of G.roads.slice()) {
    if (!rd.main || rd.ring || rd.country) continue;
    const runs = [];
    let cur = null;
    rd.pts.forEach(([x, y], i) => {
      const t = inZ(x, y);
      if (!cur || cur.t !== t) {
        if (cur) cur.pts.push([x, y]);
        cur = { t, pts: i ? [rd.pts[i - 1], [x, y]] : [[x, y]] };
        runs.push(cur);
      } else cur.pts.push([x, y]);
    });
    const ok = runs.filter((r) => r.pts.length > 1);
    if (!ok.length) continue;
    ok.forEach((r, i) => {
      const o = i === 0 ? rd : { r: 1, main: 1 };
      o.pts = r.pts;
      if (!r.t) {
        o.country = 1;
        o.name = "country road";
        o.r = rd.r;
      }
      if (i) G.roads.push(o);
    });
  }
}
function genTown() {
  FLOW.clear();
  map.fill(GRASS);
  bid.fill(-1);
  G.L = [];
  G.roads = [];
  G.crossings = [];
  SAMP = [];
  G.MR2 = null;
  const TS0 = RULES.townShape,
    cx = Math.round(W * rnd(...TS0.x)),
    cy = Math.round(H * rnd(...TS0.y));
  G.MR = { cx, cy };
  // the second town: smaller, well away across the countryside
  let c2x = 0,
    c2y = 0;
  // never straight across: well up or down the map from the first
  for (let k = 0; k < 80; k++) {
    c2x = Math.round(W * rnd(...TS0.second.x));
    c2y = Math.round(H * rnd(...TS0.second.y));
    if (
      Math.hypot(c2x - cx, c2y - cy) > TS0.second.apart &&
      Math.abs(c2y - cy) > H * TS0.second.offset
    )
      break;
  }
  G.MR3 = { cx: c2x, cy: c2y };
  zone.fill(0);
  const reach = townShape(cx, cy),
    t2a = rnd(0, Math.PI), // the second town's grid runs this way
    reach2 = townShape(
      c2x,
      c2y,
      TS0.second.size,
      TS0.second.long,
      TS0.second.narrow,
      t2a,
    );
  G.T2A = t2a;
  const through = (pts, step, j) => {
    const out = [];
    for (let i = 0; i + 1 < pts.length; i++)
      out.push(...wiggle(...pts[i], ...pts[i + 1], step, j).slice(i ? 1 : 0));
    return out;
  };
  // river and railway first, so roads crossing them make bridges and level crossings
  const river = through(
    [
      [-2, cy + 95 + rnd(-6, 6)],
      [cx, cy + 88 + rnd(-6, 6)],
      [c2x, c2y + 72 + rnd(-6, 6)],
      [W + 2, c2y + 80 + rnd(-6, 6)],
    ],
    5,
    0.28,
  );
  paint(river, 3.2, WATER); // a fairly wide river: about 6 tiles bank to bank
  const ry = cy - 80 + rnd(-3, 3),
    rail = through(
      [
        [-2, ry],
        [cx, ry],
        [c2x, c2y - 66],
        [W + 2, c2y - 66 + rnd(-6, 6)],
      ],
      8,
      0.05,
    );
  paint(rail, 0.6, RAIL);
  // main roads out of the market square
  const add = (pts, r, o = {}) => {
    const rd = { pts, r, ...o };
    G.roads.push(rd);
    paint(pts, r, ROAD);
    return rd;
  };
  const hsY = cy + rnd(-8, 8);
  // the high street runs east from the square to where the town ends, then on as the main road out
  let hsEnd = cx + 20;
  while (hsEnd < W - 10 && inZ(hsEnd, hsY)) hsEnd++;
  hsEnd -= 4;
  const hs = add(wiggle(cx + 8, cy, hsEnd, hsY, 6, 0.12), 1.5, {
    main: 1,
    name: "High Street",
  });
  // ...and on across the countryside to the second town
  add(wiggle(hsEnd, hsY, c2x - 8, c2y, 7, 0.18), 1, {
    main: 1,
  });
  // the second town's main street runs dead straight along its length, out both ends, with a
  // cross street through the square
  const toEdge = (a) => {
    let x = c2x,
      y = c2y;
    while (x > -2 && y > -2 && x < W + 2 && y < H + 2) {
      x += Math.cos(a) * 4;
      y += Math.sin(a) * 4;
    }
    return [x, y];
  };
  for (const a of [t2a, t2a + Math.PI])
    add(
      wiggle(
        c2x + Math.cos(a) * 8,
        c2y + Math.sin(a) * 8,
        ...toEdge(a),
        8,
        0.02,
      ),
      1.3,
      { main: 1 },
    );
  for (const a of [t2a + Math.PI / 2, t2a - Math.PI / 2]) {
    const L = TS0.ry * TS0.second.size * TS0.second.narrow * 0.9;
    add(
      wiggle(
        c2x + Math.cos(a) * 6,
        c2y + Math.sin(a) * 6,
        c2x + Math.cos(a) * L,
        c2y + Math.sin(a) * L,
        8,
        0.02,
      ),
      1.1,
      { main: 1 },
    );
  }
  add(wiggle(cx - 8, cy, -2, cy + rnd(-12, 12), 6, 0.15), 1.5, { main: 1 });
  add(wiggle(cx, cy - 6, cx + rnd(-14, 14), -2, 6, 0.15), 1.5, { main: 1 });
  add(wiggle(cx, cy + 6, cx + rnd(-14, 14), H + 2, 6, 0.15), 1.5, { main: 1 });
  // partial ring road with roundabouts where it meets the main roads
  const rx = 58,
    rr = 42,
    t0 = -Math.PI * 0.55,
    t1 = Math.PI * 1.15,
    ring = [];
  for (let t = t0; t <= t1; t += 0.12) {
    const j = rnd(-1.5, 1.5);
    ring.push([cx + Math.cos(t) * (rx + j), cy + Math.sin(t) * (rr + j)]);
  }
  const rg = add(
    ring.filter(([x, y]) => inZ(x, y)),
    1.3,
    { main: 1, ring: 1 },
  );
  for (const rd of G.roads.filter((r) => r.main && !r.ring && !r.country)) {
    let best = null,
      bd = 3;
    for (const [x, y] of rg.pts)
      for (const [a, b] of rd.pts) {
        const d = Math.hypot(x - a, y - b);
        if (d < bd) {
          bd = d;
          best = [(x + a) / 2, (y + b) / 2];
        }
      }
    if (best) {
      disc(best[0], best[1], 3, ROAD);
      disc(best[0], best[1], 1.1, GRASS);
    }
  }
  const outRoads = G.roads.filter((r) => r.main && !r.ring && r !== hs);
  ribbons(cx, cy, reach, outRoads);
  ribbons(c2x, c2y, reach2, outRoads);
  splitRoads();
  ZN = zone.reduce((a, v) => a + v, 0);
  SCALE = (ZN / (128 * 128)) * RULES.townShape.fill;
  // market square with a war memorial
  for (let y = cy - 6; y <= cy + 6; y++)
    for (let x = cx - 8; x <= cx + 8; x++)
      if (map[y * W + x] !== WATER) set(x, y, PAVE);
  lake(river, cx, cy);
  SAMP = G.roads.flatMap(samples);
  const town = (s) => inZ(s.x, s.y) && inZ(s.x + 2, s.y) && inZ(s.x - 2, s.y);
  // the high street: shop units shoulder to shoulder along both sides of the main road east out of the
  // square, with an alley every few units (Project Zomboid's towns line their main road the same way)
  {
    const R = RULES.highStreet,
      kinds = [...R.first, ...shuffle([...R.rest])],
      hsS = samples(hs).filter((s) => s.x > cx + 10 && s.x < cx + R.length);
    for (const side of [-1, 1]) {
      let run = 0,
        skip = 0;
      for (const s of hsS) {
        if (!kinds.length) break;
        if (skip > 0) {
          skip--;
          continue;
        }
        const r = rectAt(s, side, R.unitW, R.unitD, 1);
        if (!free(r.x0, r.y0, r.w, r.h)) continue;
        const kind = kinds.shift(),
          l = unit(kind, r);
        if (kind === "pub") l.name = l.base = PUBS[PUBS.length - 1];
        if (++run >= R.alleyEvery) {
          run = 0;
          skip = 2; // an alley through to the back
        }
      }
    }
  }
  // the police station takes its place near the square before the big landmarks
  claim(
    cx - 12,
    cy - 6,
    12,
    9,
    1,
    1,
    24,
    (r) => building("police", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
    town,
  );
  // big landmarks claim land before the side streets
  const paved = (kind, fw, fh, build) => (r) => {
    for (let y = r.y0; y < r.y0 + r.h; y++)
      for (let x = r.x0; x < r.x0 + r.w; x++) set(x, y, PAVE);
    return build(r);
  };
  for (const [mw, mh, md] of [
    [42, 30, 50],
    [38, 28, 80],
    [34, 24, 90],
  ]) {
    if (
      claim(
        cx + 18,
        cy + 4,
        mw,
        mh,
        1,
        1,
        md,
        (r) => {
          for (let y = r.y0; y < r.y0 + r.h; y++)
            for (let x = r.x0; x < r.x0 + r.w; x++) set(x, y, PAVE);
          mall(r.x0 + 4, r.y0 + 4, r.w - 8, r.h - 8);
          return G.L[G.L.length - 1];
        },
        (s) => town(s) && s.rd.main,
      )
    )
      break;
  }
  claim(
    cx + 42,
    cy + 8,
    34,
    18,
    1,
    1,
    30,
    paved("supermarket", 34, 18, (r) => {
      const a = building(
        "supermarket",
        r.x0 + 2,
        r.y0 + 2,
        18,
        10,
        "civic",
        false,
      );
      building("hardware", r.x0 + 22, r.y0 + 2, 10, 8, "civic", true);
      return a;
    }),
    town,
  );
  // the industrial park: out on the edge of town, its own road off a main road, lined with yards fenced
  // all round, each with a gate onto the estate road
  {
    const IP = RULES.industrialPark,
      rr = (x, y) => {
        const dx = (x - cx) / RULES.townShape.rx,
          dy = (y - cy) / RULES.townShape.ry;
        return Math.hypot(dx, dy) / reach(Math.atan2(dy, dx));
      },
      inMap = (x, y) => x > 12 && y > 12 && x < W - 12 && y < H - 12,
      starts = SAMP.filter(
        (q) =>
          q.rd.main &&
          !q.rd.ring &&
          !q.rd.country &&
          q.rd !== hs &&
          rr(q.x, q.y) > IP.from &&
          rr(q.x, q.y) < IP.to,
      );
    let spur = null;
    for (let k = 0; k < 40 && starts.length && !spur; k++) {
      const q = pick(starts),
        sd = random() < 0.5 ? 1 : -1,
        px = -q.dy * sd,
        py = q.dx * sd,
        ex = q.x + px * IP.length,
        ey = q.y + py * IP.length;
      if (!inMap(ex, ey) || rr(ex, ey) > 1.3) continue;
      let wet = false;
      for (let t = 0; t <= 1; t += 0.05) {
        const tt =
          map[
            Math.round(q.y + py * IP.length * t) * W +
              Math.round(q.x + px * IP.length * t)
          ];
        if (tt === WATER || tt === RAIL) wet = true;
      }
      if (wet) continue;
      spur = add(wiggle(q.x + px * 1.5, q.y + py * 1.5, ex, ey, 6, 0.05), 1.2, {
        works: 1,
      });
      // the park counts as town, whatever the thinning did there
      for (const s2 of samples(spur))
        for (let y = Math.floor(s2.y - 24); y <= s2.y + 24; y++)
          for (let x = Math.floor(s2.x - 24); x <= s2.x + 24; x++)
            if (x > 3 && y > 3 && x < W - 4 && y < H - 4) zone[y * W + x] = 1;
    }
    const sS = spur ? samples(spur) : [];
    SAMP.push(...sS);
    const kinds = shuffle([
      "foodwh",
      "timber",
      "depot",
      "storage",
      "bottling",
      "builders",
      "fuel",
      "units",
    ]);
    for (let k = 0; k < kinds.length; k++) {
      const q = sS.length
        ? sS[
            Math.floor(
              (((k >> 1) + 0.5) / (kinds.length / 2)) * (sS.length - 1),
            )
          ]
        : { x: cx + 16, y: cy + 40 };
      claim(
        q.x,
        q.y,
        20,
        15,
        1,
        1,
        spur ? 40 : 90,
        paved(kinds[k], 20, 15, (r) => {
          const l = building(
            kinds[k],
            r.x0 + 2,
            r.y0 + 2,
            16,
            kinds[k] === "units" ? 10 : 8,
            "industrial",
            kinds[k] === "units",
          );
          fenceRect(r, r.door, 3);
          return l;
        }),
        spur
          ? (s2) => s2.rd === spur
          : (s2) =>
              (s2.rd.ring || s2.rd.main) &&
              !s2.rd.country &&
              town(s2) &&
              Math.hypot(s2.x - cx, s2.y - cy) > 28,
      );
    }
  }
  claim(
    cx - 30,
    cy - 16,
    18,
    12,
    2,
    1,
    30,
    (r) => building("hospital", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
    town,
  );
  claim(
    cx + 20,
    cy - 20,
    18,
    12,
    2,
    1,
    30,
    (r) => {
      const l = building("school", r.x0, r.y0, r.w, r.h, "civic", true, r.door);
      for (let y = r.y0 - 1; y < r.y0 + r.h + 1; y++)
        for (let x = r.x0 + r.w + 1; x < r.x0 + r.w + 12 && inZ(x, y); x++)
          if (map[y * W + x] === GRASS && random() < 0.02) set(x, y, TREE);
      return l;
    },
    town,
  );
  claim(
    cx - 18,
    cy + 20,
    16,
    11,
    2,
    1,
    30,
    (r) => building("leisure", r.x0, r.y0, r.w, r.h, "civic", false, r.door),
    town,
  );
  claim(
    cx + 10,
    cy + 18,
    22,
    14,
    1,
    1,
    26,
    (r) => {
      const l = loc("park", r.x0, r.y0, r.w, r.h, "civic");
      for (let y = r.y0; y < r.y0 + r.h; y++)
        for (let x = r.x0; x < r.x0 + r.w; x++) {
          const edge =
            x === r.x0 ||
            y === r.y0 ||
            x === r.x0 + r.w - 1 ||
            y === r.y0 + r.h - 1;
          if (edge && random() < 0.5) set(x, y, TREE);
          else if (x === r.x0 + (r.w >> 1) || y === r.y0 + (r.h >> 1))
            set(x, y, PAVE);
          else if (random() < 0.04) set(x, y, TREE);
        }
      return l;
    },
    town,
  );
  claim(
    cx - 38,
    cy + 6,
    14,
    10,
    2,
    1,
    30,
    (r) => building("flats", r.x0, r.y0, r.w, r.h, "res", true, r.door),
    town,
  );
  for (const [fx, fy] of [
    [cx + 60, cy - 45],
    [cx - 60, cy - 40],
    [cx + 50, cy + 60],
  ])
    claim(
      fx,
      fy,
      14,
      10,
      2,
      1,
      30,
      (r) => building("flats", r.x0, r.y0, r.w, r.h, "res", true, r.door),
      town,
    );
  claim(
    hsEnd - 10,
    hsY,
    12,
    9,
    1,
    1,
    20,
    paved("petrol", 12, 9, (r) =>
      building("petrol", r.x0 + 1, r.y0 + 1, 6, 5, "civic", false),
    ),
    (s) => s.rd === hs,
  );
  // a vet's on a main road out of the centre
  claim(
    cx - 50,
    cy - 10,
    9,
    7,
    1,
    1,
    40,
    (r) => building("vet", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
    (s) => town(s) && s.rd.main && Math.hypot(s.x - cx, s.y - cy) > 35,
  );
  // a garden centre where the high street leaves town: a shop and a fenced yard of plants
  claim(
    hsEnd - 24,
    hsY,
    18,
    14,
    1,
    1,
    30,
    (r) => {
      for (let y = r.y0; y < r.y0 + r.h; y++)
        for (let x = r.x0; x < r.x0 + r.w; x++) set(x, y, PAVE);
      const l = building("garden", r.x0 + 2, r.y0 + 2, 10, 7, "civic", false);
      for (let y = r.y0 + 1; y < r.y0 + r.h - 1; y++)
        for (let x = r.x0 + 13; x < r.x0 + r.w - 1; x++)
          if (map[y * W + x] === PAVE && (x + y) % 3 === 0) set(x, y, CROP);
      fenceRect(r, r.door, 3, HEDGE);
      return l;
    },
    (s) => s.rd === hs,
  );
  // smaller civic buildings near the centre
  claim(
    cx - 4,
    cy - 10,
    10,
    9,
    1,
    1,
    18,
    (r) => building("church", r.x0, r.y0, r.w, r.h, "civic", false, r.door),
    town,
  );
  claim(
    cx + 6,
    cy - 12,
    8,
    6,
    1,
    1,
    22,
    (r) => building("surgery", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
    town,
  );
  claim(
    cx - 6,
    cy + 10,
    8,
    6,
    1,
    1,
    22,
    (r) => building("library", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
    town,
  );
  claim(
    cx + 4,
    cy + 9,
    6,
    5,
    1,
    1,
    22,
    (r) => building("chippy", r.x0, r.y0, r.w, r.h, "civic", false, r.door),
    town,
  );
  claim(
    cx - 26,
    cy + 26,
    12,
    9,
    2,
    1,
    30,
    (r) => building("carehome", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
    town,
  );
  const pubs = shuffle(PUBS.slice(0, -1)); // the last name went to the high street pub
  for (const [px, py] of [
    [cx + 2, cy - 8],
    [cx - 30, cy - 4],
    [cx + 40, cy - 30],
    [cx - 50, cy + 40],
  ]) {
    const l = claim(
      px,
      py,
      8,
      6,
      1,
      1,
      24,
      (r) => building("pub", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
      town,
    );
    if (l) l.name = l.base = pubs.pop();
  }
  station(cx);
  claim(
    cx - 30,
    cy - 26,
    14,
    9,
    1,
    1,
    30,
    (r) => field(r.x0, r.y0, r.w, r.h, "Allotments"),
    town,
  );
  // a second shopping area: a little square on a main road out on the edge of town, with a parade
  function secondCentre() {
    const far = SAMP.filter(
      (q) =>
        q.rd.main &&
        !q.rd.ring &&
        !q.rd.country &&
        town(q) &&
        q.x > 12 &&
        q.y > 12 &&
        q.y < H - 12 &&
        Math.abs(Math.hypot(q.x - cx, q.y - cy) - 100) < 14,
    );
    if (!far.length) return;
    const q = pick(far);
    for (let y = Math.round(q.y) - 4; y <= Math.round(q.y) + 4; y++)
      for (let x = Math.round(q.x) - 6; x <= Math.round(q.x) + 6; x++)
        if (map[y * W + x] === GRASS) set(x, y, PAVE);
    const sq = loc(
      "place",
      Math.round(q.x) - 2,
      Math.round(q.y) - 2,
      4,
      4,
      "civic",
    );
    sq.name = sq.base =
      pick(["Northgate", "Eastfield", "Westbrook", "Southend"]) + " parade";
    G.MR2 = { cx: q.x, cy: q.y };
    const near = (s2) => town(s2) && Math.hypot(s2.x - q.x, s2.y - q.y) < 30;
    for (const [kind, w, h] of [
      ["grocery", 8, 6],
      ["pharmacy", 7, 6],
      ["chippy", 6, 5],
      ["pub", 8, 6],
      ["surgery", 8, 6],
      ["bakery", 6, 6],
      ["newsagent", 6, 5],
      ["takeaway", 6, 5],
      ["barber", 6, 5],
      ["charity", 6, 6],
      ["bookies", 6, 5],
      ["foodcourt", 9, 7],
    ]) {
      const l = claim(
        q.x,
        q.y,
        w,
        h,
        1,
        1,
        20,
        (r) => building(kind, r.x0, r.y0, r.w, r.h, "civic", true, r.door),
        near,
      );
      if (l && kind === "pub") l.name = l.base = pubs.pop();
      if (l && kind === "grocery")
        l.name = l.base = sq.base.split(" ")[0] + " Stores";
      if (l && kind === "surgery")
        l.name = l.base = sq.base.split(" ")[0] + " Health Centre";
      if (l && kind === "foodcourt")
        l.name = l.base = sq.base.split(" ")[0] + " Café";
    }
    // a second school serves this side of town
    const sc = claim(
      q.x,
      q.y,
      16,
      11,
      2,
      1,
      40,
      (r) => building("school", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
      (s2) => town(s2) && Math.hypot(s2.x - q.x, s2.y - q.y) > 12,
    );
    if (sc)
      sc.name = sc.base =
        pick(["St Mary's", "St John's", "Holy Trinity"]) + " Primary";
  }
  // the second town: its own square with a war memorial, a parade of shops round it, a school,
  // a surgery, pubs and a church
  function secondTown() {
    const q = { x: c2x, y: c2y };
    for (let y = c2y - 5; y <= c2y + 5; y++)
      for (let x = c2x - 7; x <= c2x + 7; x++)
        if (map[y * W + x] === GRASS || map[y * W + x] === ROAD)
          set(x, y, PAVE);
    const sq = loc("place", c2x - 2, c2y - 2, 4, 4, "civic");
    sq.name = sq.base = "Market Place";
    sq.town2 = 1;
    const near = (d) => (s2) =>
      town(s2) && !s2.rd.country && Math.hypot(s2.x - q.x, s2.y - q.y) < d;
    for (const [kind, w, h, d] of RULES.townShape.second.shops) {
      // no room close in: look further along the main streets
      let l = null;
      for (let k = 1; k <= 3 && !l; k++)
        l = claim(
          q.x + rnd(-6, 6),
          q.y + rnd(-6, 6),
          w,
          h,
          1,
          1,
          d * k,
          (r) => building(kind, r.x0, r.y0, r.w, r.h, "civic", true, r.door),
          near(d * k),
        );
      if (l && kind === "pub") l.name = l.base = pubs.pop() || "The Ship";
      if (l && kind === "church") l.name = l.base = "St Peter's church";
      if (l && kind === "school") l.name = l.base = "Kingsley High School";
    }
  }
  secondTown();
  // corner shops on the side streets, away from the shopping areas and from each other
  function cornerShops() {
    SAMP = G.roads.flatMap(samples);
    const shops = [],
      streets = G.roads
        .filter((r) => r.side)
        .flatMap(samples)
        .filter(town);
    const names = shuffle([
      "Corner shop",
      "Mini-mart",
      "Newsagent",
      "Late shop",
      "Village stores",
    ]);
    for (let k = 0; k < 40 && shops.length < Math.round(SCALE); k++) {
      const q = pick(streets);
      if (!q) return;
      const away = (x, y) =>
        Math.hypot(x - cx, y - cy) > 30 &&
        (!G.MR2 || Math.hypot(x - G.MR2.cx, y - G.MR2.cy) > 25) &&
        Math.hypot(x - c2x, y - c2y) > 30 &&
        shops.every((o) => Math.hypot(x - o.x0, y - o.y0) > 30);
      if (!away(q.x, q.y)) continue;
      const l = claim(
        q.x,
        q.y,
        7,
        6,
        1,
        1,
        8,
        (r) => building("grocery", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
        (q2) => q2.rd === q.rd,
      );
      if (l) {
        l.name = l.base = names[shops.length % names.length];
        shops.push(l);
      }
    }
  }
  // side streets grow off any existing street, keeping room for houses on both sides
  // a new street needs open grass, and no other road within SP tiles ahead or beside it (the road it
  // branches from, behind its start, doesn't count)
  const SP = 22;
  const clear = (x, y, sx, sy, dx, dy) => {
    if (!inZ(x, y)) return false;
    for (let yy = Math.floor(y - 2); yy <= y + 2; yy++)
      for (let xx = Math.floor(x - 2); xx <= x + 2; xx++)
        if (map[yy * W + xx] !== GRASS) return false;
    for (let yy = Math.floor(y - SP); yy <= y + SP; yy++)
      for (let xx = Math.floor(x - SP); xx <= x + SP; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const t = map[yy * W + xx];
        if (
          (t === ROAD || t === PAVE) &&
          (xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2 < SP * SP &&
          (xx + 0.5 - sx) * dx + (yy + 0.5 - sy) * dy > 2.5
        )
          return false;
      }
    return true;
  };
  const grow = (s, side) => {
    // the second town is laid out on a grid: streets dead straight, square to its main street
    const grid = townOf(s.x, s.y) === 2;
    let a = Math.atan2(s.dy, s.dx) + (side * Math.PI) / 2;
    if (grid) a = t2a + Math.round((a - t2a) / (Math.PI / 2)) * (Math.PI / 2);
    let x = s.x + Math.cos(a) * (s.r + 0.5),
      y = s.y + Math.sin(a) * (s.r + 0.5);
    const pts = [[x, y]],
      len = grid ? ri(24, 48) : ri(12, 34);
    const sx = x,
      sy = y,
      dx0 = Math.cos(a),
      dy0 = Math.sin(a);
    for (let d = 0; d < len; d += 3) {
      if (!grid) a += rnd(-0.15, 0.15);
      const nx = x + Math.cos(a) * 3,
        ny = y + Math.sin(a) * 3;
      if (!clear(nx, ny, sx, sy, dx0, dy0)) break;
      x = nx;
      y = ny;
      pts.push([x, y]);
    }
    if (pts.length < 4) return null;
    const rd = add(pts, 0.9, { side: 1 });
    if (!grid && random() < 0.35) disc(x, y, 2, ROAD);
    return rd;
  };
  let grown = SAMP.filter((s) => town(s) && !s.rd.country);
  // a second shopping area out on the edge of town, with a parade of shops round a little square
  secondCentre();
  for (let it = 0; it < 800 * SCALE; it++) {
    const s = pick(grown);
    const rd = grow(s, random() < 0.5 ? 1 : -1);
    if (rd) grown = grown.concat(samples(rd));
  }
  // housing estates fill the remaining open land: a close per patch, joined to the nearest road
  const joinRoad = (sx, sy, skip) => {
    const s0 = sy * W + sx;
    prev.fill(-2);
    let h = 0,
      t = 0;
    Q[t++] = s0;
    prev[s0] = -1;
    while (h < t && h < 3000) {
      const c = Q[h++];
      if (c !== s0 && map[c] === ROAD && !skip.has(c)) {
        const p = [];
        let k = c;
        while (k >= 0) {
          p.push(k);
          k = prev[k];
        }
        return p;
      }
      const x = c % W,
        y = (c / W) | 0;
      for (const [dx, dy] of D4) {
        const nx = x + dx,
          ny = y + dy;
        if (!inZ(nx, ny)) continue;
        const n = ny * W + nx;
        if (prev[n] !== -2) continue;
        const tt = map[n];
        if (tt !== GRASS && tt !== ROAD) continue;
        prev[n] = c;
        Q[t++] = n;
      }
    }
    return null;
  };
  // corner shops dotted about the side streets
  cornerShops();
  // and a few locals out in the estates, so not everyone drinks in the centre
  {
    const streets = G.roads
        .filter((r) => r.side)
        .flatMap(samples)
        .filter(town),
      others = () => G.L.filter((l) => l.kind === "pub");
    for (let k = 0, n = 0; k < 60 && n < RULES.housing.localPubs; k++) {
      const q = pick(streets);
      if (!q || others().some((l) => Math.hypot(l.cx - q.x, l.cy - q.y) < 45))
        continue;
      const l = claim(
        q.x,
        q.y,
        8,
        6,
        1,
        1,
        8,
        (r) => building("pub", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
        (q2) => q2.rd === q.rd,
      );
      if (l) {
        l.name = l.base = pubs.pop() || "The Plough";
        n++;
      }
    }
  }
  for (let it = 0; it < 500 * SCALE; it++) {
    const horiz = random() < 0.55,
      cw = horiz ? ri(28, 40) : 28,
      ch = horiz ? 28 : ri(28, 40),
      ex = ri(3, W - 4 - cw),
      ey = ri(3, H - 4 - ch);
    if (!inZ(ex, ey) || !inZ(ex + cw, ey + ch) || townOf(ex, ey) === 2)
      continue;
    let g = 0;
    for (let y = ey; y < ey + ch; y++)
      for (let x = ex; x < ex + cw; x++) if (map[y * W + x] === GRASS) g++;
    if (g < 0.85 * cw * ch) continue;
    const pts = horiz
      ? [
          [ex + 2, ey + 14.5],
          [ex + cw - 2, ey + 14.5 + rnd(-1.5, 1.5)],
        ]
      : [
          [ex + 14.5, ey + 2],
          [ex + 14.5 + rnd(-1.5, 1.5), ey + ch - 2],
        ];
    let okLine = true;
    for (let k = 0; k <= 12; k++) {
      const x = Math.floor(pts[0][0] + ((pts[1][0] - pts[0][0]) * k) / 12),
        y = Math.floor(pts[0][1] + ((pts[1][1] - pts[0][1]) * k) / 12);
      // keep clear of other roads for a house's depth on both sides
      for (const o of [0, 2, -2, 6, -6, 11, -11]) {
        const [dx, dy] = horiz ? [0, o] : [o, 0],
          yy = y + dy,
          xx = x + dx;
        if (yy < 0 || yy >= H || xx < 0 || xx >= W) continue;
        const t = map[yy * W + xx];
        if (Math.abs(o) <= 2 ? t !== GRASS : t === ROAD) okLine = false;
      }
    }
    if (!okLine) continue;
    const ends = random() < 0.5 ? [pts[0], pts[1]] : [pts[1], pts[0]],
      [jx, jy] = ends[0].map(Math.floor);
    const path = joinRoad(jx, jy, new Set());
    if (!path || path.length > 45) continue;
    const est = add(pts, 0.9, { side: 1, estate: 1 });
    est.box = { x0: ex, y0: ey, w: cw, h: ch };
    disc(ends[1][0], ends[1][1], 2, ROAD);
    for (const c of path) disc((c % W) + 0.5, ((c / W) | 0) + 0.5, 0.9, ROAD);
  }
  crossings();
  // the estate farthest from the centre becomes a gated close of big detached houses
  const estates = G.roads.filter((r) => r.estate);
  let gated = null;
  for (const r of estates) {
    const d = Math.hypot(
      r.box.x0 + r.box.w / 2 - cx,
      r.box.y0 + r.box.h / 2 - cy,
    );
    if (!gated || d > gated.d) gated = { r, d };
  }
  if (gated) gated.r.gated = 1;
  const inGated = (x, y) =>
    gated &&
    x >= gated.r.box.x0 &&
    y >= gated.r.box.y0 &&
    x < gated.r.box.x0 + gated.r.box.w &&
    y < gated.r.box.y0 + gated.r.box.h;
  SAMP = G.roads.flatMap(samples);
  // houses: scan open land and build wherever a footprint fits with a road just beyond one side,
  // front door facing it. Terraces near the centre, semis further out, detached on the edge.
  const roadIn = (x0, y0, x1, y1) => {
    let n = 0;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const t = map[y * W + x];
        if (t === ROAD) n++;
        else if (t !== GRASS && t !== PAVE && t !== TREE) return -99;
      }
    return n;
  };
  for (let y0 = 2; y0 < H - 10; y0++)
    for (let x0 = 2; x0 < W - 12; x0++) {
      if (map[y0 * W + x0] !== GRASS || !zone[y0 * W + x0]) continue;
      const d = Math.min(
          Math.hypot(x0 - cx, y0 - cy),
          Math.hypot(x0 - c2x, y0 - c2y) / TS0.second.size,
        ),
        r = random(),
        t2 = townOf(x0, y0) === 2,
        H0 = RULES.housing,
        kind =
          H0.detachedOnly || inGated(x0, y0)
            ? "detached"
            : t2
              ? r < TS0.second.terraces
                ? "terrace"
                : r < TS0.second.terraces + TS0.second.semis
                  ? "semi"
                  : "detached"
              : d < H0.coreRadius
                ? r < H0.coreTerraces
                  ? "terrace"
                  : "semi"
                : d < H0.innerRadius
                  ? r < H0.innerTerraces
                    ? "terrace"
                    : r < H0.innerTerraces + H0.innerSemis
                      ? "semi"
                      : "detached"
                  : r < H0.outerSemis
                    ? "semi"
                    : "detached",
        // frontage a, depth b2 (see floorplan.js), how many side by side, and garden all round:
        // terraces in rows, semis in pairs, detached houses standing in their own gardens
        [a, b2, n, m] =
          kind === "terrace"
            ? [6, 10, 1, 0]
            : kind === "semi"
              ? [9, 9, 2, 1]
              : [10, 10, 1, H0.detachedGap],
        A = a * n;
      for (const [w, h] of shuffle([
        [A, b2],
        [b2, A],
      ])) {
        if (!free(x0 - m, y0 - m, w + 2 * m, h + 2 * m)) continue;
        // the front faces the road, along the frontage side
        const sides = [
          ["n", w === A ? roadIn(x0, y0 - 4 - m, x0 + w - 1, y0 - 1 - m) : 0],
          [
            "s",
            w === A ? roadIn(x0, y0 + h + m, x0 + w - 1, y0 + h + 3 + m) : 0,
          ],
          ["w", h === A ? roadIn(x0 - 4 - m, y0, x0 - 1 - m, y0 + h - 1) : 0],
          [
            "e",
            h === A ? roadIn(x0 + w + m, y0, x0 + w + 3 + m, y0 + h - 1) : 0,
          ],
        ].sort((p, q) => q[1] - p[1]);
        if (sides[0][1] < 2) continue;
        // no other building within RULES.housing.spacing tiles of its sides and back, so neighbours'
        // garden fences end up well apart (the front can sit closer: it faces the street)
        {
          const S = H0.spacing,
            f = sides[0][0];
          let x0b = x0 - (f === "w" ? m : S),
            x1b = x0 + w - 1 + (f === "e" ? m : S),
            y0b = y0 - (f === "n" ? m : S),
            y1b = y0 + h - 1 + (f === "s" ? m : S);
          let clash = false;
          for (
            let y = Math.max(0, y0b);
            y <= Math.min(H - 1, y1b) && !clash;
            y++
          )
            for (let x = Math.max(0, x0b); x <= Math.min(W - 1, x1b); x++)
              if (bid[y * W + x] >= 0) {
                clash = true;
                break;
              }
          if (clash) continue;
        }
        for (let k = 0; k < n; k++)
          if (w === A)
            building("house", x0 + k * a, y0, a, h, "res", true, sides[0][0]);
          else
            building("house", x0, y0 + k * a, w, a, "res", true, sides[0][0]);
        break;
      }
    }
  gardens();
  if (gated) {
    const b = gated.r.box;
    fenceRect(
      { x0: b.x0 - 1, y0: b.y0 - 1, w: b.w + 2, h: b.h + 2 },
      null,
      0,
      FENCE,
      false,
    );
  }
  // garden trees
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 2; x++)
      if (
        map[y * W + x] === GRASS &&
        zone[y * W + x] &&
        random() < RULES.housing.trees
      ) {
        // gardens and verges; never right by a door, a path or the railway
        let near = false;
        for (const [dx, dy] of D4) {
          const t = map[(y + dy) * W + x + dx];
          if (t === DOOR || t === RAIL || t === PAVE) near = true;
        }
        if (!near) set(x, y, TREE);
      }
  // countryside: a hamlet, two farmsteads down lanes, Hollow Farm at the far end, fields, hedgerows and woods
  // country roads, longest first; each sample knows how far along its road it is (0 at the town edge)
  const CR = G.roads
      .filter((r) => r.country && !r.lane)
      .map((r) => samples(r).map((q, i, a) => ((q.f = i / a.length), q)))
      .sort((a, b) => b.length - a.length),
    crS = CR.flat(),
    used = [],
    along = (k, f) => {
      const r = CR[Math.min(k, CR.length - 1)];
      const q = r[Math.floor(f * (r.length - 1))];
      used.push(q);
      return q;
    },
    // somewhere on a country road between these fractions of the way out, away from everything placed
    spot = (f0, f1, gap) => {
      const ok = crS.filter(
        (q) =>
          q.f >= f0 &&
          q.f <= f1 &&
          q.x > 15 &&
          q.y > 15 &&
          q.x < W - 15 &&
          q.y < H - 15 &&
          !inZ(q.x, q.y),
      );
      for (let k = 0; k < 80 && ok.length; k++) {
        const q = pick(ok);
        if (used.every((u) => Math.hypot(u.x - q.x, u.y - q.y) > gap)) {
          used.push(q);
          return q;
        }
      }
      return ok.length ? pick(ok) : crS[0];
    };
  const ctry = (s) => s.rd.country;
  const C0 = RULES.countryside,
    VILL = [
      [spot(0.3, 0.9, 160), "Kings Wenham", 18, "The Queen's Head", true, true],
      [spot(0.3, 0.9, 160), "Upper Hensley", 10, "The Green Man", true],
      [spot(0.3, 0.9, 160), "Little Ashby", 6, "The Plough", false],
      [spot(0.3, 0.9, 160), "Ashcombe", 8, "The Wagon and Horses", true],
      [spot(0.3, 0.9, 160), "Nether Stow", 5, "The Woolpack", false],
    ];

  // big houses dotted along the roads just out of town
  for (let k = 0; k < C0.edgeHouses; k++) {
    const q = spot(0, C0.edgeReach, 14);
    claim(
      q.x,
      q.y,
      10,
      10,
      ri(2, 4),
      2,
      12,
      (r) => building("house", r.x0, r.y0, r.w, r.h, "res", true, r.door),
      ctry,
    );
  }
  const FS = shuffle([
    "Ashby Farm",
    "Mill Lane Farm",
    "Brook End Farm",
    "Hensley Farm",
    "Coldharbour Farm",
    "Manor Farm",
    "Lower Green Farm",
    "Hill Top Farm",
    "Elm Tree Farm",
    "Church Farm",
    "Grange Farm",
    "Moor End Farm",
    "Rookery Farm",
    "Old Hall Farm",
    "Sandpit Farm",
  ]);
  for (let f = 0; f < C0.farms; f++) {
    const s = spot(0.15, 0.97, 45),
      north = random() < 0.5,
      len = ri(14, 20),
      sd = north ? -1 : 1,
      px = -s.dy * sd,
      py = s.dx * sd;
    const lane = add(
      wiggle(
        s.x + px * 1.5,
        s.y + py * 1.5,
        s.x + px * len + rnd(-4, 4),
        s.y + py * len + rnd(-4, 4),
        4,
        0.1,
      ),
      0.8,
      { country: 1, lane: 1 },
    );
    const ls = samples(lane),
      end = ls[ls.length - 1],
      name = FS[f] || "Hill Farm";
    SAMP.push(...ls);
    const fh = claim(
      end.x,
      end.y,
      9,
      9,
      1,
      1,
      14,
      (r) => building("farmhouse", r.x0, r.y0, r.w, r.h, "farm", true, r.door),
      (q) => q.rd === lane,
    );
    if (fh) fh.name = fh.base = name;
    const b = claim(
      end.x,
      end.y,
      6,
      6,
      1,
      1,
      10,
      (r) => building("barn", r.x0, r.y0, r.w, r.h, "farm", false, r.door),
      (q) => q.rd === lane,
    );
    if (b) b.name = b.base = name + " barn";
    for (let k = 0; k < 6; k++) {
      const fx2 = Math.round(end.x + rnd(-18, 10)),
        fy = Math.round(end.y + rnd(-16, 10));
      if (free(fx2 - 1, fy - 1, 12, 9)) field(fx2, fy, 10, 7, name + " field");
    }
  }
  // a caravan park off the country road: a fenced field with a track and a row of static caravans
  for (const cq of [
    spot(0.05, 0.35, 30),
    spot(0.05, 0.5, 30),
    spot(0.05, 0.6, 30),
  ])
    if (
      claim(
        cq.x,
        cq.y,
        36,
        15,
        2,
        1,
        40,
        (r) => {
          const park = loc("place", r.x0, r.y0, r.w, r.h, "farm");
          park.name = park.base =
            pick(["Willow", "Riverside", "Meadow", "Oakfield"]) +
            " caravan park";
          const front = r.door,
            across = front === "n" || front === "s";
          // the track runs just inside the fence on the road side
          for (let k = 1; k < (across ? r.w : r.h) - 1; k++) {
            const x = across
                ? r.x0 + k
                : front === "w"
                  ? r.x0 + 2
                  : r.x0 + r.w - 3,
              y = across
                ? front === "n"
                  ? r.y0 + 2
                  : r.y0 + r.h - 3
                : r.y0 + k;
            set(x, y, PAVE);
          }
          let n = 0;
          for (let k = 2; k + 6 < (across ? r.w : r.h) - 1; k += 8) {
            const cw = across ? 6 : 9,
              ch = across ? 9 : 6,
              x = across
                ? r.x0 + k
                : front === "w"
                  ? r.x0 + 4
                  : r.x0 + r.w - 4 - cw,
              y = across
                ? front === "n"
                  ? r.y0 + 4
                  : r.y0 + r.h - 4 - ch
                : r.y0 + k;
            if (!free(x, y, cw, ch)) continue;
            const c = building("house", x, y, cw, ch, "res", true, front);
            if (c) {
              c.caravan = true;
              c.name = c.base = `Caravan ${++n}`;
            }
          }
          fenceRect(r, front, 3, HEDGE);
          return park;
        },
        (s) => s.rd.country && !s.rd.lane,
      )
    )
      break;
  // homesteads: little clusters of three or four houses on their own out in the countryside
  {
    const names = shuffle([
      "Brook End",
      "Stony Cross",
      "Hollins",
      "Mill Green",
      "Coldwell",
      "Ash Bottom",
      "Pike's End",
      "Lower Dean",
      "Whitmore",
      "Broad Oak",
      "Kettle Hill",
      "Five Ways",
    ]);
    for (let k = 0; k < C0.homesteads; k++) {
      const q = spot(0.1, 1, 60);
      let n = 0;
      for (let h = 0, want = ri(3, 4); h < 8 && n < want; h++)
        if (
          claim(
            q.x + rnd(-6, 6),
            q.y + rnd(-6, 6),
            9,
            9,
            2,
            2,
            16,
            (r) => building("house", r.x0, r.y0, r.w, r.h, "res", true, r.door),
            ctry,
          )
        )
          n++;
      if (n) {
        const pl = loc(
          "place",
          Math.round(q.x) - 1,
          Math.round(q.y) - 1,
          2,
          2,
          "farm",
        );
        pl.name = pl.base = names[k % names.length];
      }
    }
  }
  // a few cottages on their own along the country road
  {
    const names = shuffle([...COTTAGES]);
    for (let k = 0; k < RULES.countryside.cottages; k++) {
      const s = spot(0.1, 1, 25),
        c = claim(
          s.x,
          s.y,
          9,
          9,
          2,
          2,
          24,
          (r) => building("house", r.x0, r.y0, r.w, r.h, "res", true, r.door),
          (q) => q.rd.country,
        );
      if (c) c.name = c.base = names.pop();
    }
  }
  {
    const s = spot(0.4, 0.95, 60),
      hx = s.x;
    const fh = claim(
      s.x,
      s.y,
      10,
      8,
      2,
      1,
      10,
      (r) => building("farmhouse", r.x0, r.y0, r.w, r.h, "farm", true, r.door),
      ctry,
    );
    claim(
      s.x + 6,
      s.y,
      9,
      8,
      2,
      1,
      12,
      (r) => building("barn", r.x0, r.y0, r.w, r.h, "farm", false, r.door),
      ctry,
    );
    let fn = 1;
    for (let x = hx - 30; x < hx + 26; x += 12)
      for (let y = s.y - 40; y < s.y + 36; y += 9)
        if (free(x - 1, y - 1, 12, 9))
          field(x, y, 10, 7, "Hollow Farm field " + fn++);
  } // villages along the country road: a few houses round a green, a pub, and a church in the bigger one
  // and at the far end, a proper village with a shop and its own little school
  for (const [h, vname, nh, pub, church, more] of VILL) {
    const place = loc("place", h.x - 2, h.y - 2, 4, 4, "farm");
    place.name = place.base = vname;
    const p = claim(
      h.x,
      h.y,
      8,
      6,
      2,
      1,
      16,
      (r) => building("pub", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
      ctry,
    );
    if (p) p.name = p.base = pub;
    if (church) {
      const c = claim(
        h.x,
        h.y,
        10,
        9,
        2,
        1,
        18,
        (r) => building("church", r.x0, r.y0, r.w, r.h, "civic", false, r.door),
        ctry,
      );
      if (c)
        c.name = c.base = (more ? "All Saints, " : "St Michael's, ") + vname;
    }
    if (more) {
      const sh = claim(
        h.x,
        h.y,
        7,
        6,
        2,
        1,
        20,
        (r) => building("grocery", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
        ctry,
      );
      if (sh) sh.name = sh.base = vname + " Stores";
      const sc = claim(
        h.x,
        h.y,
        12,
        9,
        2,
        1,
        26,
        (r) => building("school", r.x0, r.y0, r.w, r.h, "civic", true, r.door),
        ctry,
      );
      if (sc) sc.name = sc.base = vname + " C of E Primary";
      // two lanes off the green for the village's houses
      for (const sd of [-1, 1]) {
        const ox = h.x + h.dx * 8 * sd,
          oy = h.y + h.dy * 8 * sd,
          px = -h.dy * sd,
          py = h.dx * sd;
        const lane = add(
          wiggle(
            ox + px * 1.5,
            oy + py * 1.5,
            ox + px * 22 + rnd(-4, 4),
            oy + py * 22 + rnd(-4, 4),
            4,
            0.1,
          ),
          0.8,
          { country: 1, lane: 1 },
        );
        SAMP.push(...samples(lane));
      }
    }
    for (let k = 0; k < nh; k++)
      claim(
        h.x + rnd(-10, 10) * (more ? 2 : 1),
        h.y,
        9,
        9,
        2,
        1,
        more ? 24 : 16,
        (r) => building("house", r.x0, r.y0, r.w, r.h, "res", false, r.door),
        ctry,
      );
  }

  // ---- the empty east (Ren): a second small lake, two villages with a school and a few shops, and a
  // retail park with a cinema on the second town's outskirts. Each goes in the most open ground left,
  // joined to the nearest road.
  {
    const E = RULES.eastFill,
      N = W * H,
      clr = new Int16Array(N);
    // how far each tile is from anything built (roads, buildings, water, the railway)
    const clearance = () => {
      clr.fill(-1);
      let h = 0,
        t = 0;
      for (let i = 0; i < N; i++)
        if (
          map[i] !== GRASS ||
          bid[i] >= 0 ||
          i % W === 0 ||
          i % W === W - 1 ||
          i < W ||
          i >= N - W // the map's edge counts as built: nothing tucked against it
        ) {
          clr[i] = 0;
          Q[t++] = i;
        }
      while (h < t) {
        const c = Q[h++],
          cx = c % W,
          cy = (c / W) | 0;
        for (const [dx, dy] of D4) {
          const nx = cx + dx,
            ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const n = ny * W + nx;
          if (clr[n] >= 0) continue;
          clr[n] = clr[c] + 1;
          Q[t++] = n;
        }
      }
    };
    // the most open spot in the east with at least `need` tiles clear all round, or null
    const openSpot = (need, near, from = E.from) => {
      clearance();
      let best = -1,
        bv = -1e9;
      for (let y = need; y < H - need; y += 3)
        for (let x = Math.floor(W * from); x < W - need; x += 3) {
          const v =
            clr[y * W + x] +
            random() * 4 -
            (near ? Math.hypot(x - near.cx, y - near.cy) * E.nearPull : 0);
          if (clr[y * W + x] >= need && v > bv) {
            bv = v;
            best = y * W + x;
          }
        }
      return best < 0 ? null : { x: best % W, y: (best / W) | 0 };
    };
    // the main road network (the biggest joined-up piece): lanes join that, not some stray farm track
    const net = new Uint8Array(N);
    {
      let bestN = 0,
        bestI = -1;
      const lab = new Int32Array(N).fill(-1);
      for (let i = 0, id = 0; i < N; i++) {
        if (map[i] !== ROAD || lab[i] >= 0) continue;
        let h = 0,
          t = 0;
        Q[t++] = i;
        lab[i] = id;
        while (h < t) {
          const c = Q[h++];
          for (const d of [-1, 1, -W, W]) {
            const n = c + d;
            if (
              n < 0 ||
              n >= N ||
              lab[n] >= 0 ||
              (map[n] !== ROAD && map[n] !== PAVE)
            )
              continue;
            lab[n] = id;
            Q[t++] = n;
          }
        }
        if (t > bestN) {
          bestN = t;
          bestI = id;
        }
        id++;
      }
      for (let i = 0; i < N; i++)
        if (lab[i] === bestI && map[i] === ROAD) net[i] = 1;
    }
    // a lane from (x, y) to the nearest road, across open ground
    const joinUp = (x, y) => {
      const s0 = y * W + x;
      prev.fill(-2);
      let h = 0,
        t = 0,
        hit = -1;
      Q[t++] = s0;
      prev[s0] = -1;
      while (h < t && hit < 0) {
        const c = Q[h++],
          cx = c % W,
          cy = (c / W) | 0;
        for (const [dx, dy] of D4) {
          const nx = cx + dx,
            ny = cy + dy;
          if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) continue;
          const n = ny * W + nx;
          if (prev[n] !== -2) continue;
          const tt = map[n];
          if (net[n]) {
            prev[n] = c;
            hit = n;
            break;
          }
          // over open ground, through hedges, over the railway and the river (a bridge), never
          // into a lake or a building
          if (
            bid[n] >= 0 ||
            LAKE.has(n) ||
            !(
              tt === GRASS ||
              tt === TREE ||
              tt === CROP ||
              tt === RAIL ||
              tt === HEDGE ||
              tt === PAVE ||
              tt === WATER
            )
          )
            continue;
          prev[n] = c;
          Q[t++] = n;
        }
      }
      if (hit < 0) return null;
      const pts = [];
      let k = 0;
      for (let c = hit; c >= 0; c = prev[c], k++)
        if (k % 6 === 0 || prev[c] < 0)
          pts.push([(c % W) + 0.5, ((c / W) | 0) + 0.5]);
      return add(pts, 0.9, { country: 1, name: "lane" });
    };
    const LAKES = shuffle(["Fen Mere", "Holt Water", "Reedmere", "Swan Pool"]),
      VNAMES = shuffle(E.villages.map((v) => v.slice())),
      SHOPS = ["bakery", "newsagent", "chippy", "butcher", "pharmacy"];
    // the lake: a few overlapping pools with trees round the shore
    {
      const q =
        openSpot(E.lakeClear, null, E.lakeFrom) ||
        openSpot(E.lakeClear * 0.6, null, E.lakeFrom) ||
        openSpot(E.lakeClear);
      if (q) {
        const R0 = rnd(...E.lakeSize),
          parts = [[q.x, q.y, R0]],
          a0 = rnd(0, Math.PI * 2);
        // bays and arms round the main pool, so it isn't a plain circle
        for (let k = 0; k < 4; k++) {
          const a = a0 + (k * Math.PI) / 2 + rnd(-0.5, 0.5),
            d = R0 * rnd(0.6, 0.95);
          parts.push([
            q.x + Math.cos(a) * d,
            q.y + Math.sin(a) * d * 0.8,
            R0 * rnd(0.35, 0.6),
          ]);
        }
        for (const [x, y, r] of parts) disc(x, y, r, WATER);
        // a wooded island a little off the middle
        {
          const ir = rnd(...E.isle),
            ix = Math.round(q.x + rnd(-8, 8)),
            iy = Math.round(q.y + rnd(-8, 8));
          for (let yy = Math.floor(iy - ir); yy <= iy + ir; yy++)
            for (let xx = Math.floor(ix - ir); xx <= ix + ir; xx++) {
              const d = Math.hypot(xx + 0.5 - ix, yy + 0.5 - iy);
              if (d < ir && map[yy * W + xx] === WATER)
                set(xx, yy, d < ir - 1.5 && random() < 0.55 ? TREE : GRASS);
            }
        }
        for (const [x, y, r] of parts)
          for (let yy = Math.floor(y - r); yy <= y + r; yy++)
            for (let xx = Math.floor(x - r); xx <= x + r; xx++)
              if (map[yy * W + xx] === WATER) LAKE.add(yy * W + xx); // later roads go round
        for (const [x, y, r] of parts)
          for (let a = 0; a < Math.PI * 2; a += 0.25) {
            const tx = Math.round(x + Math.cos(a) * (r + 2)),
              ty = Math.round(y + Math.sin(a) * (r + 2));
            if (map[ty * W + tx] === GRASS && random() < 0.5) set(tx, ty, TREE);
          }
        const lk = loc("place", q.x - 2, q.y - 2, 4, 4, "farm");
        lk.name = lk.base = LAKES[0];
        lk.lake = true;
      }
    }
    // two villages: a street with a pub, a school, a few shops and houses either side
    for (let v = 0; v < 2; v++) {
      const q = openSpot(E.villageClear);
      if (!q) break;
      const [vname, pubName] = VNAMES[v],
        a = random() * Math.PI,
        dx = Math.cos(a),
        dy = Math.sin(a),
        L = E.streetLength / 2;
      // the lane out to the nearest road first (from the street's end), then the street itself
      joinUp(Math.round(q.x - dx * L), Math.round(q.y - dy * L));
      const street = add(
        wiggle(q.x - dx * L, q.y - dy * L, q.x + dx * L, q.y + dy * L, 6, 0.12),
        1,
        { country: 1, vill: 1, name: vname + " Street" },
      );
      SAMP.push(...samples(street));
      const here = (sm) => sm.rd === street;
      const place = loc("place", q.x - 2, q.y - 2, 4, 4, "farm");
      place.name = place.base = vname;
      const civic = (kind, w, h, name) => {
        const l = claim(
          q.x + rnd(-L, L) * dx,
          q.y + rnd(-L, L) * dy,
          w,
          h,
          2,
          1,
          L + 10,
          (r) => building(kind, r.x0, r.y0, r.w, r.h, "civic", true, r.door),
          here,
        );
        if (l && name) l.name = l.base = name;
        return l;
      };
      civic("school", 12, 9, vname + " Primary School");
      civic("pub", 8, 6, pubName);
      civic("grocery", 7, 6, vname + " Stores");
      for (const k of shuffle(SHOPS.slice()).slice(0, E.shops)) civic(k, 6, 6);
      for (let k = 0; k < E.houses; k++)
        claim(
          q.x + rnd(-L, L) * dx,
          q.y + rnd(-L, L) * dy,
          8,
          8,
          2,
          1,
          L + 10,
          (r) => building("house", r.x0, r.y0, r.w, r.h, "res", false, r.door),
          here,
        );
    }
    // the retail park: big sheds round a car park, off a main road on the second town's outskirts
    // the retail park: big sheds behind a car park, on open ground out past the second town, with a
    // service road along the front joined to the nearest road
    {
      const q = openSpot(E.retailClear, G.MR3);
      if (q) {
        const r = {
          x0: Math.round(q.x - E.retailW / 2),
          y0: Math.round(q.y - E.retailH / 2),
          w: E.retailW,
          h: E.retailH,
        };
        for (let y = r.y0; y < r.y0 + r.h; y++)
          for (let x = r.x0; x < r.x0 + r.w; x++) set(x, y, PAVE);
        const front = r.y0 + r.h + 1;
        add(
          [
            [r.x0 - 3, front + 0.5],
            [r.x0 + r.w + 3, front + 0.5],
          ],
          1,
          { country: 1, name: E.retailName },
        );
        joinUp(r.x0 + r.w + 4, front);
        const cin = building(
          "cinema",
          r.x0 + 1,
          r.y0 + 1,
          18,
          14,
          "civic",
          true,
          "s",
        );
        if (cin) cin.name = cin.base = E.cinemaName;
        let x = r.x0 + 21;
        for (const k of E.retailUnits) {
          if (x + 11 > r.x0 + r.w) break;
          building(k, x, r.y0 + 1, 11, 12, "civic", true, "s");
          x += 12;
        }
        const rp = loc(
          "place",
          r.x0 + r.w / 2 - 2,
          r.y0 + r.h - 6,
          4,
          4,
          "civic",
        );
        rp.name = rp.base = E.retailName;
      }
    }
  }
  const fEvery = RULES.countryside.fieldEvery;
  for (let k = 0; fEvery > 0 && k < (W * H - ZN) / fEvery; k++) {
    const x = ri(4, W - 14),
      y = ri(3, H - 12);
    if (inZ(x, y) || inZ(x + 11, y + 8)) continue;
    if (free(x - 1, y - 1, 13, 10)) field(x, y, 11, 8, "Field");
  }
  for (const s of crS)
    for (const side of [-1, 1]) {
      const x = Math.round(s.x - s.dy * side * 2.2),
        y = Math.round(s.y + s.dx * side * 2.2);
      if (
        !inZ(x, y) &&
        x < W &&
        y > 0 &&
        y < H &&
        map[y * W + x] === GRASS &&
        random() < 0.3
      )
        set(x, y, TREE);
    }
  for (let b = 0; b < (W * H - ZN) / RULES.countryside.copseEvery; b++) {
    const wx = ri(3, W - 4),
      wy = ri(3, H - 4),
      r = ri(3, 6);
    for (let y = wy - r; y <= wy + r; y++)
      for (let x = wx - r; x <= wx + r; x++) {
        if (
          inZ(x, y) ||
          x >= W - 1 ||
          y < 1 ||
          y >= H - 1 ||
          (x - wx) ** 2 + (y - wy) ** 2 > r * r
        )
          continue;
        let ok2 = map[y * W + x] === GRASS;
        for (const [dx, dy] of D4) {
          const t = map[(y + dy) * W + x + dx];
          if (t !== GRASS && t !== TREE) ok2 = false;
        }
        if (ok2 && random() < 0.45) set(x, y, TREE);
      }
  }
  woods();
  islandPath();
  reconnect();
  driveways();
  let n = 1;
  for (const l of G.L)
    if (l.kind === "house" && l.name === "House")
      l.name = l.base = "No. " + n++;
  computeParks();
  furnish();
  clearDoorsteps(); // no fence hard against a home or across a doorway
  placeWindows();
  nameTown();
}
// Where vehicles can go: roads, and wide paved ground (car parks, forecourts, the square), never
// footpaths or garden paths. Any street or car park the map maker left cut off from the rest gets a
// short access road to the nearest road (through grass, trees, hedges or fields, over the railway at a
// level crossing, never through buildings, fences or water). Whatever still can't be joined isn't
// driven on.
function driveways() {
  const N = W * H;
  drive.fill(0);
  for (let i = 0; i < N; i++) if (map[i] === ROAD) drive[i] = 1;
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++)
        for (let dx = -1; dx <= 1; dx++)
          if (map[(y + dy) * W + x + dx] !== PAVE) {
            ok = false;
            break;
          }
      if (ok)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) drive[(y + dy) * W + x + dx] = 1;
    }
  // the pieces, biggest first
  const comp = new Int32Array(N).fill(-1),
    tiles = [];
  for (let i = 0; i < N; i++) {
    if (!drive[i] || comp[i] >= 0) continue;
    const id = tiles.length,
      list = [i];
    comp[i] = id;
    for (let k = 0; k < list.length; k++) {
      const c = list[k];
      for (const d of [-1, 1, -W, W]) {
        const n = c + d;
        if (n < 0 || n >= N || comp[n] >= 0 || !drive[n]) continue;
        comp[n] = id;
        list.push(n);
      }
    }
    tiles.push(list);
  }
  if (!tiles.length) return;
  const root = tiles.map((_, k) => k),
    find = (k) => (root[k] === k ? k : (root[k] = find(root[k])));
  let main = 0;
  tiles.forEach((t, k) => {
    if (t.length > tiles[main].length) main = k;
  });
  const can = (t) =>
      t === GRASS ||
      t === TREE ||
      t === CROP ||
      t === HEDGE ||
      t === PAVE ||
      t === RAIL,
    depth = new Int16Array(N),
    reach = RULES.vehicles.joinReach;
  const order = tiles
    .map((_, k) => k)
    .sort((a, b) => tiles[b].length - tiles[a].length);
  for (const k of order) {
    if (find(k) === find(main)) continue;
    prev.fill(-2);
    let h = 0,
      t = 0,
      hit = -1;
    for (const c of tiles[k]) {
      Q[t++] = c;
      prev[c] = -1;
      depth[c] = 0;
    }
    while (h < t && hit < 0) {
      const c = Q[h++];
      if (depth[c] >= reach) continue;
      const cx = c % W,
        cy = (c / W) | 0;
      for (const [dx, dy] of D4) {
        const nx = cx + dx,
          ny = cy + dy;
        if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) continue;
        const n = ny * W + nx;
        if (prev[n] !== -2) continue;
        if (drive[n]) {
          prev[n] = c;
          depth[n] = find(comp[n]) === find(k) ? 0 : depth[c] + 1;
          if (find(comp[n]) === find(main)) {
            hit = n;
            break;
          }
          Q[t++] = n;
          continue;
        }
        if (bid[n] >= 0 || !can(map[n])) continue;
        prev[n] = c;
        depth[n] = depth[c] + 1;
        Q[t++] = n;
      }
    }
    if (hit < 0) continue;
    for (let c = prev[hit]; c >= 0; c = prev[c]) {
      if (drive[c]) {
        root[find(comp[c])] = find(main);
        continue;
      }
      if (map[c] === RAIL) G.crossings.push(c);
      set(c % W, (c / W) | 0, ROAD);
      drive[c] = 1;
    }
  }
  for (let i = 0; i < N; i++)
    if (drive[i] && (comp[i] < 0 ? false : find(comp[i]) !== find(main)))
      drive[i] = 0;
}
// the drivable tile nearest to each location's doors, on foot: where vehicles park for it
function computeParks() {
  prev.fill(-2);
  for (const l of G.L) {
    const src = [];
    for (const [x, y] of l.doors) src.push(y * W + x);
    if (!src.length)
      for (let y = l.y0; y < l.y0 + l.h; y++)
        for (let x = l.x0; x < l.x0 + l.w; x++) {
          const i = y * W + x;
          if (bid[i] === l.id && map[i] === CROP) src.push(i);
        }
    l.park = -1;
    if (!src.length) continue;
    let h = 0,
      t = 0;
    for (const s of src) {
      Q[t++] = s;
      prev[s] = -1;
    }
    while (h < t) {
      const c = Q[h++];
      if (drive[c]) {
        l.park = c;
        break;
      }
      if (t > 20000) break; // shut in (a fenced field): no road to park on
      const cx = c % W,
        cy = (c / W) | 0;
      for (const [dx, dy] of D4) {
        const nx = cx + dx,
          ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nn = ny * W + nx;
        if (prev[nn] !== -2) continue;
        const tt = map[nn];
        if (
          tt === WALL ||
          tt === TREE ||
          tt === FENCE ||
          tt === HEDGE ||
          tt === WATER
        )
          continue;
        prev[nn] = c;
        Q[t++] = nn;
      }
    }
    // tidy up only what this search touched, ready for the next
    for (let k = 0; k < t; k++) prev[Q[k]] = -2;
  }
}

export {
  free,
  rectFree,
  wiggle,
  paint,
  disc,
  field,
  samples,
  rectAt,
  frontPath,
  building,
  SAMP,
  claim,
  PUBS,
  genTown,
  computeParks,
};
