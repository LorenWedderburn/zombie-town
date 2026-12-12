// Rooms and furniture: splits buildings into rooms, gives each a purpose and places furniture to match.
import { G } from "../state.js";
import {
  DOOR,
  FLOOR,
  T,
  W,
  WALL,
  bid,
  fb,
  map,
  pick,
  shuffle,
} from "../core.js";
import { RULES } from "../rules.js";
import { rooms } from "./locations.js";
import { random } from "../rng.js";

// Splits each building into rooms, gives each room a purpose (living room, kitchen, bedroom, bathroom,
// or the building's own use: pews, shelves, desks, racking...) and places furniture to match.
// Furniture holds items (sim/items.js), and shelves, racking and counters block the way (fb).
const FURN_COL = [
  "#8e3b46",
  "#3b6e8e",
  "#5b7d3a",
  "#8e6a3b",
  "#5d4a8e",
  "#2f6f6a",
  "#9c5b2e",
  "#4a4a62",
];
function furnish() {
  fb.fill(0);
  const blocks = new Set(RULES.furniture.blocks);
  for (const l of G.L) {
    l.furn = [];
    if (["park", "place", "field", "concourse"].includes(l.kind)) continue;
    const tiles = [];
    for (let y = l.y0; y < l.y0 + l.h; y++)
      for (let x = l.x0; x < l.x0 + l.w; x++) {
        const i = y * W + x;
        if (bid[i] === l.id && map[i] === FLOOR) tiles.push(i);
      }
    if (!tiles.length) continue;
    const wall = (i) => map[i] === WALL,
      // homes know their doorways (floorplan.js); elsewhere a gap between two walls is one
      doorway = l.gaps
        ? (i) => l.gaps.has(i)
        : (i) => (wall(i - 1) && wall(i + 1)) || (wall(i - W) && wall(i + W));
    const busy = new Set();
    for (const i of tiles) {
      if (doorway(i)) busy.add(i);
      for (const d of [-1, 1, -W, W])
        if (map[i + d] === DOOR || (map[i + d] === FLOOR && doorway(i + d)))
          busy.add(i);
    }
    // rooms: floor areas separated by doorways
    const seen = new Set(),
      rooms = [];
    for (const t of tiles) {
      if (seen.has(t) || doorway(t)) continue;
      const r = [],
        q = [t];
      seen.add(t);
      while (q.length) {
        const c = q.pop();
        r.push(c);
        for (const d of [-1, 1, -W, W]) {
          const n = c + d;
          if (
            !seen.has(n) &&
            bid[n] === l.id &&
            map[n] === FLOOR &&
            !doorway(n)
          ) {
            seen.add(n);
            q.push(n);
          }
        }
      }
      rooms.push(r);
    }
    rooms.sort((a, b) => b.length - a.length);
    const col = pick(FURN_COL);
    const side = (i) =>
      wall(i - W)
        ? "n"
        : wall(i + W)
          ? "s"
          : wall(i - 1)
            ? "w"
            : wall(i + 1)
              ? "e"
              : null;
    const put = (t, i) => {
      if (i == null || busy.has(i)) return false;
      busy.add(i);
      l.furn.push({ t, x: i % W, y: Math.floor(i / W), o: side(i), c: col });
      if (blocks.has(t)) fb[i] = 1;
      return true;
    };
    const edge = (r) => shuffle(r.filter((i) => side(i) && !busy.has(i))),
      inner = (r) => shuffle(r.filter((i) => !side(i) && !busy.has(i)));
    const along = (r, t, n) => {
      const e = edge(r);
      if (!e.length) return;
      const o = side(e[0]);
      let k = 0;
      for (const i of e.filter((i) => side(i) === o).sort((a, b) => a - b))
        if (k < n && put(t, i)) k++;
    };
    const rows = (r, t, every = 2) => {
      for (const i of inner(r)) {
        const x = i % W,
          y = Math.floor(i / W);
        if ((every === 2 ? y % 2 === 0 : true) && (x + y) % every !== 1)
          put(t, i);
      }
    };
    const aisles = (r, t, gapCol = -1) => {
      for (const i of inner(r)) {
        const x = i % W,
          y = Math.floor(i / W);
        if (y % 2 === 0 && x !== gapCol) put(t, i);
      }
    };
    const scatter = (r, t, n) => {
      let k = 0;
      for (const i of inner(r)) if (k < n && put(t, i)) k++;
    };
    const onWall = (r, t, n) => {
      let k = 0;
      for (const i of edge(r)) if (k < n && put(t, i)) k++;
    };
    // in the middle of the room if there's space, else against a wall
    const middle = (r, t, n) => {
      let k = 0;
      for (const i of inner(r)) if (k < n && put(t, i)) k++;
      for (const i of edge(r)) if (k < n && put(t, i)) k++;
    };
    // homes with a floor plan: furniture to suit each room's purpose
    const planned = () => {
      let beds = 0;
      for (const r of rooms) {
        const n = {};
        for (const i of r)
          if (l.plan[i]) n[l.plan[i]] = (n[l.plan[i]] || 0) + 1;
        const role = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
        if (role === "living") {
          onWall(r, "sofa", r.length >= 9 ? 2 : 1);
          onWall(r, "tv", 1);
          if (r.length >= 8) onWall(r, "armchair", 1);
          if (r.length >= 10) scatter(r, "rug", 1);
          if (rooms.length <= 2) onWall(r, "bed", 1); // a bedsit
        } else if (role === "kitchen") {
          along(r, "counter", Math.min(3, Math.ceil(r.length / 3)));
          onWall(r, "fridge", 1);
          middle(r, "table", 1);
        } else if (role === "bed") {
          // the first bedroom is the main one, with a double (two beds side by side)
          onWall(r, "bed", beds++ === 0 && r.length >= 6 ? 2 : 1);
          onWall(r, "wardrobe", 1);
          if (r.length >= 8 && random() < 0.4) onWall(r, "desk", 1);
        } else if (role === "bath") {
          onWall(r, "bath", 1);
          onWall(r, "toilet", 1);
        }
      }
    };
    const home = () => {
      if (l.plan) return planned();
      if (rooms.length === 1) {
        const r = rooms[0];
        onWall(r, "bed", 1);
        along(r, "counter", 2);
        onWall(r, "sofa", 1);
        scatter(r, "table", 1);
        return;
      }
      rooms.forEach((r, k) => {
        if (k === 0) {
          onWall(r, "sofa", 2);
          onWall(r, "tv", 1);
          onWall(r, "armchair", 1);
          scatter(r, "rug", 2);
        } else if (k === 1) {
          along(r, "counter", 3);
          onWall(r, "fridge", 1);
          scatter(r, "table", 1);
        } else if (r.length <= 6) {
          onWall(r, "bath", 1);
          onWall(r, "toilet", 1);
        } else {
          onWall(r, "bed", l.kind === "flats" ? 1 : pick([1, 2]));
          onWall(r, "wardrobe", 1);
          if (random() < 0.4) onWall(r, "desk", 1);
        }
      });
    };
    const big = rooms[0];
    switch (l.kind) {
      case "house":
      case "farmhouse":
      case "flats":
        home();
        break;
      case "church":
        along(big, "altar", 2);
        aisles(big, "pew", l.x0 + Math.floor(l.w / 2));
        break;
      case "school":
        rooms.forEach((r, k) => {
          if (k === 0) {
            rows(r, "desk", 2);
          } else {
            rows(r, "desk", 2);
            onWall(r, "bookshelf", 2);
          }
        });
        break;
      case "hospital":
      case "carehome":
      case "surgery":
        rooms.forEach((r, k) => {
          if (k === 0 && l.kind !== "carehome") {
            onWall(r, "desk", 2);
            onWall(r, "bench", 3);
          } else {
            onWall(r, "hbed", Math.ceil(r.length / 5));
          }
        });
        break;
      case "police":
        rooms.forEach((r, k) => {
          if (k === 0) rows(r, "desk", 2);
          else if (r.length <= 12) onWall(r, "cot", 1);
          else onWall(r, "cabinet", 3);
        });
        break;
      case "pub":
        along(big, "bar", 5);
        rows(big, "table", 2);
        onWall(big, "bench", 3);
        rooms.slice(1).forEach((r) => {
          along(r, "counter", 2);
          onWall(r, "keg", 2);
        });
        break;
      case "chippy":
      case "foodcourt":
        along(big, "counter", 3);
        rows(big, "table", 2);
        break;
      case "supermarket":
      case "grocery":
      case "hardware":
      case "petrol":
      case "outdoor":
      case "sports":
      case "pharmacy":
      case "electronics":
        along(big, "counter", 2);
        rooms.forEach((r) => {
          aisles(r, "shelf");
          onWall(r, "shelf", 99);
        });
        break;
      case "clothes":
        along(big, "counter", 1);
        aisles(big, "rack");
        onWall(big, "rack", 99);
        break;
      case "library":
        rooms.forEach((r, k) => {
          if (k === 0 && rooms.length > 1) {
            onWall(r, "desk", 3);
            scatter(r, "table", 3);
          } else {
            aisles(r, "bookshelf");
            onWall(r, "bookshelf", 99);
          }
        });
        break;
      case "leisure":
        for (const i of inner(big)) if (!busy.has(i)) put("pool", i);
        onWall(big, "bench", 6);
        break;
      case "station":
        onWall(big, "bench", 6);
        along(big, "counter", 2);
        break;
      case "barn":
        scatter(big, "hay", Math.ceil(big.length / 4));
        onWall(big, "pallet", 3);
        break;
      default:
        if (l.area === "industrial") {
          aisles(big, "pallet");
          onWall(big, "pallet", 99);
        } else
          rooms.forEach((r) => {
            onWall(r, "desk", 2);
            scatter(r, "table", 1);
          });
    }
    unblockIfCut(l, tiles);
  }
}
// Furniture may only block the way if every bit of floor can still be reached from the doors;
// where it would cut part of a building off, that building's furniture doesn't block at all.
function unblockIfCut(l, tiles) {
  if (!tiles.some((i) => fb[i])) return;
  const seen = new Set(),
    q = [];
  for (const i of tiles)
    for (const d of [-1, 1, -W, W])
      if (map[i + d] === DOOR && !fb[i] && !seen.has(i)) {
        seen.add(i);
        q.push(i);
      }
  while (q.length) {
    const c = q.pop();
    for (const d of [-1, 1, -W, W]) {
      const n = c + d;
      if (bid[n] === l.id && map[n] === FLOOR && !fb[n] && !seen.has(n)) {
        seen.add(n);
        q.push(n);
      }
    }
  }
  if (tiles.some((i) => !fb[i] && !seen.has(i)))
    for (const i of tiles) fb[i] = 0;
}
function drawFurn(g, f) {
  const X = f.x * T,
    Y = f.y * T,
    box = (x, y, w, h, c) => {
      g.fillStyle = c;
      g.fillRect(X + x, Y + y, w, h);
    };
  const strip = (d, c) => {
    const o = f.o || "n";
    if (o === "n") box(0, 0, T, d, c);
    else if (o === "s") box(0, T - d, T, d, c);
    else if (o === "w") box(0, 0, d, T, c);
    else box(T - d, 0, d, T, c);
  };
  switch (f.t) {
    case "rug":
      g.globalAlpha = 0.45;
      box(0, 0, T, T, f.c);
      g.globalAlpha = 1;
      break;
    case "sofa":
      strip(7, f.c);
      strip(3, "#0006");
      break;
    case "armchair":
      box(2, 2, 6, 6, f.c);
      box(2, 2, 6, 2, "#0006");
      break;
    case "tv":
      strip(2, "#111");
      break;
    case "counter":
      strip(6, "#a7a39c");
      break;
    case "bar":
      strip(6, "#4e342e");
      break;
    case "fridge":
      box(1, 1, 8, 8, "#eef1f3");
      box(1, 4, 8, 1, "#b0b6ba");
      break;
    case "table":
      box(2, 2, 6, 6, "#8d6e63");
      box(0, 4, 2, 2, "#5d4037");
      box(8, 4, 2, 2, "#5d4037");
      box(4, 0, 2, 2, "#5d4037");
      box(4, 8, 2, 2, "#5d4037");
      break;
    case "bed":
      box(1, 1, 8, 8, "#e8e2d6");
      box(1, 4, 8, 5, f.c);
      box(2, 1, 6, 2, "#ffffff");
      break;
    case "hbed":
      box(1, 1, 8, 8, "#f4f6f7");
      box(1, 5, 8, 4, "#90caf9");
      break;
    case "cot":
      box(2, 1, 6, 8, "#9e9e9e");
      break;
    case "wardrobe":
      strip(5, "#5d4037");
      break;
    case "cabinet":
      strip(4, "#78909c");
      break;
    case "desk":
      box(1, 2, 8, 5, "#a1887f");
      box(4, 7, 2, 2, "#5d4037");
      break;
    case "bath":
      box(1, 1, 8, 8, "#f5f5f5");
      box(2, 2, 6, 6, "#cfe8f3");
      break;
    case "toilet":
      box(3, 2, 4, 6, "#f5f5f5");
      break;
    case "pew":
      box(0, 3, T, 3, "#6d4c41");
      break;
    case "altar":
      strip(4, "#e6e0d2");
      break;
    case "bookshelf":
      strip(4, "#5d4037");
      for (let k = 0; k < 4; k++) {
        g.fillStyle = FURN_COL[(f.x + f.y + k) % FURN_COL.length];
        const o = f.o || "n";
        if (o === "n" || o === "s")
          g.fillRect(X + 1 + k * 2, Y + (o === "n" ? 1 : T - 3), 1, 2);
        else g.fillRect(X + (o === "w" ? 1 : T - 3), Y + 1 + k * 2, 2, 1);
      }
      break;
    case "shelf":
      box(1, 1, 8, 8, "#78909c");
      for (let k = 0; k < 6; k++) {
        g.fillStyle = FURN_COL[(f.x * 3 + f.y + k) % FURN_COL.length];
        g.fillRect(X + 2 + (k % 3) * 2, Y + 2 + Math.floor(k / 3) * 3, 1, 2);
      }
      break;
    case "rack":
      box(1, 4, 8, 1, "#9e9e9e");
      for (let k = 0; k < 4; k++) {
        g.fillStyle = FURN_COL[(f.x + f.y * 2 + k) % FURN_COL.length];
        g.fillRect(X + 1 + k * 2, Y + 5, 2, 3);
      }
      break;
    case "pallet":
      box(1, 1, 8, 8, "#8d6e63");
      box(2, 2, 3, 3, "#d7ccc8");
      box(5, 5, 3, 3, "#d7ccc8");
      break;
    case "hay":
      g.fillStyle = "#e6c35c";
      g.beginPath();
      g.arc(X + 5, Y + 5, 4, 0, 7);
      g.fill();
      break;
    case "keg":
      g.fillStyle = "#795548";
      g.beginPath();
      g.arc(X + 5, Y + 5, 3, 0, 7);
      g.fill();
      break;
    case "bench":
      strip(3, "#795548");
      break;
    case "pool":
      box(0, 0, T, T, "#4fa3d1");
      break;
  }
}

export { FURN_COL, furnish, drawFurn };
