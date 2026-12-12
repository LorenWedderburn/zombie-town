// Pre-renders the static town map to an offscreen canvas.
import { V } from "../ui/client.js";
import {
  CROP,
  DOOR,
  FENCE,
  FLOOR,
  GRASS,
  H,
  PAVE,
  RAIL,
  ROAD,
  T,
  TREE,
  HEDGE,
  W,
  WALL,
  WATER,
  WINDOW,
  bid,
  map,
  zone,
} from "../core.js";
import { mulberry32 } from "../rng.js";
import { KIND } from "../world/locations.js";

// The map is too big for one picture (graphics cards cap a picture's size), so it's baked in square
// chunks, at RES pixels a tile rather than the full T: about a third of the memory.
const RES = 6,
  CHUNK = 256; // tiles a side
const chunks = [];
for (let y0 = 0; y0 < H; y0 += CHUNK)
  for (let x0 = 0; x0 < W; x0 += CHUNK) {
    const w = Math.min(CHUNK, W - x0),
      h = Math.min(CHUNK, H - y0),
      canvas = document.createElement("canvas");
    canvas.width = w * RES;
    canvas.height = h * RES;
    chunks.push({ x0, y0, w, h, canvas });
  }
const town = { ver: 0, chunks, RES };
function drawTown() {
  town.ver++; // lets gpu.js know to re-upload the pictures
  chunks.forEach((c, k) => {
    const g = c.canvas.getContext("2d");
    g.setTransform(RES / T, 0, 0, RES / T, -c.x0 * RES, -c.y0 * RES);
    paint(g, c, k);
  });
}
function paint(g, c, k) {
  // the speckle on the ground has its own generator, seeded from the town seed: the same town
  // always looks the same, and drawing never touches the simulation's generators
  const rand = mulberry32((V.townSeed ^ 0x5bd1e995) + k * 7919);
  const X0 = Math.max(0, c.x0 - 1),
    X1 = Math.min(W, c.x0 + c.w + 1),
    Y0 = Math.max(0, c.y0 - 1),
    Y1 = Math.min(H, c.y0 + c.h + 1);
  for (let y = Y0; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      const i = y * W + x,
        t = map[i],
        n = rand() * 10,
        ctry = !zone[i];
      let c;
      if (t === ROAD) c = ctry ? [96, 88, 72] : [56, 59, 64];
      else if (t === PAVE) c = [150, 146, 138];
      else if (t === WALL || t === WINDOW) c = [43, 36, 32];
      else if (t === WATER) c = [46, 86, 120];
      else if (t === RAIL) c = [92, 84, 76];
      else if (t === FLOOR || t === DOOR) c = KIND[V.L[bid[i]].kind].f;
      else if (t === CROP) c = y % 2 ? [110, 84, 56] : [86, 124, 52];
      else c = ctry ? [70, 98, 54] : [62, 88, 50];
      g.fillStyle = `rgb(${c[0] + n},${c[1] + n},${c[2] + n})`;
      g.fillRect(x * T, y * T, T, T);
      if (t === WALL || t === WINDOW) {
        g.fillStyle = "#5a4c41";
        g.fillRect(x * T, y * T, T, 2);
      }
      if (t === WATER && rand() < 0.3) {
        g.fillStyle = "#ffffff22";
        g.fillRect(x * T + 2, y * T + 4, 5, 1);
      }
      if (t === RAIL) {
        g.fillStyle = "#4a3b2c";
        g.fillRect(x * T, y * T + 1, T, 2);
        g.fillRect(x * T, y * T + 7, T, 2);
        g.fillStyle = "#b8b8b8";
        g.fillRect(x * T + 3, y * T, 1, T);
        g.fillRect(x * T + 6, y * T, 1, T);
      }
      if (
        t === ROAD &&
        (map[i - W] === WATER ||
          map[i + W] === WATER ||
          map[i - 1] === WATER ||
          map[i + 1] === WATER)
      ) {
        g.fillStyle = "#8d8378";
        g.fillRect(x * T, y * T, T, T);
        g.fillStyle = "#5a534c";
        g.fillRect(x * T, y * T, T, 1);
      }
      if (t === FENCE) {
        g.fillStyle = "#8a6a44";
        g.fillRect(x * T, y * T + 4, T, 2);
        g.fillRect(x * T + 4, y * T, 2, T);
      }
      if (t === HEDGE) {
        g.fillStyle = "#2a4a22";
        g.fillRect(x * T + 1, y * T + 1, T - 2, T - 2);
        g.fillStyle = "#3d6b2f";
        g.fillRect(x * T + 2, y * T + 2, T - 5, T - 5);
      }
      if (t === TREE) {
        g.fillStyle = "#24391c";
        g.beginPath();
        g.arc(x * T + 5, y * T + 6, 5, 0, 7);
        g.fill();
        g.fillStyle = "#3f6630";
        g.beginPath();
        g.arc(x * T + 4, y * T + 4, 3.4, 0, 7);
        g.fill();
      }
    }
  // level crossings: the rails carry on across the road
  for (const i of V.crossings) {
    const x = i % W,
      y = (i / W) | 0;
    g.fillStyle = "#b8b8b8";
    g.fillRect(x * T, y * T + 3, T, 1);
    g.fillRect(x * T, y * T + 6, T, 1);
  }
  // bushes and shrubs dotted over open grass (just for looks: they don't get in anyone's way)
  for (let y = Math.max(1, Y0); y < Math.min(H - 1, Y1); y++)
    for (let x = Math.max(1, X0); x < Math.min(W - 1, X1); x++) {
      const i = y * W + x;
      if (map[i] !== GRASS || rand() > 0.045) continue;
      const r = 1.6 + rand() * 1.6;
      g.fillStyle = rand() < 0.5 ? "#2f5427" : "#3b6a2e";
      g.beginPath();
      g.arc(x * T + 5, y * T + 5, r, 0, 7);
      g.arc(x * T + 5 + r, y * T + 5.5, r * 0.8, 0, 7);
      g.fill();
    }
  // furniture is drawn on top as sharp shapes (furniture.js), not baked into this picture
  g.lineWidth = 1.2;
  g.strokeStyle = "#e0d58a77";
  g.setLineDash([5, 6]);
  for (const rd of V.roads)
    if (rd.main && !rd.lane) {
      g.beginPath();
      rd.pts.forEach(([x, y], i) =>
        i ? g.lineTo(x * T, y * T) : g.moveTo(x * T, y * T),
      );
      g.stroke();
    }
  g.setLineDash([]);
  if (V.MR) {
    g.fillStyle = "#d8d2c4";
    g.fillRect((V.MR.cx - 0.5) * T, (V.MR.cy - 0.5) * T, T, T);
    g.fillStyle = "#6b6458";
    g.fillRect((V.MR.cx - 0.1) * T, (V.MR.cy - 0.9) * T, T * 0.2, T * 1.4);
    g.fillRect((V.MR.cx - 0.4) * T, (V.MR.cy - 0.5) * T, T * 0.8, T * 0.2);
  }
  g.fillStyle = "#c0392b";
  for (const l of V.L)
    if (l.kind === "petrol")
      for (let k = 0; k < 3; k++)
        g.fillRect(
          (l.x0 + l.w + 1 + k * 2) * T,
          (l.y0 + 2) * T,
          T * 0.8,
          T * 0.8,
        );
}

export { town, drawTown };
