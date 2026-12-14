// Furniture and what's in it, drawn as clean little shapes instead of blocks of colour.
//
// Every piece of furniture (beds, sofas, tables, fridges, cupboards, shop shelves, pews...) is a
// handful of flat shapes in tile units, so it stays sharp however far you zoom in. Pieces against a
// wall (sofas, counters, wardrobes, bookshelves) are drawn facing out of the wall they stand on.
//
// On top go small icons for what each cupboard, fridge or shelf still holds: a tin for food, a
// bottle for drink, a first-aid box, a bat for weapons, a hammer for tools, cartridges, a shirt
// for clothes, a book for comforts and a red can for fuel. When a place is picked clean the icons
// go, so you can watch shops and houses being emptied. The simulation sends what each container
// holds now and then (snapshot.js); nothing here changes or reads the simulation directly.
//
// The same shapes are drawn two ways: onto the graphics card with PixiJS (gpu.js), or straight onto
// the canvas when there's no WebGL (renderer.js). `pen` below wraps either one.

// what kinds of thing a container can hold, in the order the icons are drawn (one bit each)
import { CATS } from "../sim/snapshot.js";

// A pen draws filled shapes, in tiles, onto a PixiJS Graphics or a 2D canvas context.
// px: tiles -> pixels (for the canvas); unused for PixiJS, which draws in tile units.
function pixiPen(g) {
  const fill = (col, a = 1) => g.fill({ color: col, alpha: a });
  return {
    rect: (x, y, w, h, col, a) => (g.rect(x, y, w, h), fill(col, a)),
    round: (x, y, w, h, r, col, a) => (
      g.roundRect(x, y, w, h, r),
      fill(col, a)
    ),
    circ: (x, y, r, col, a) => (g.circle(x, y, r), fill(col, a)),
    oval: (x, y, rx, ry, col, a) => (g.ellipse(x, y, rx, ry), fill(col, a)),
    poly: (pts, col, a) => (g.poly(pts), fill(col, a)),
  };
}
function canvasPen(c, X, Y, k) {
  const go = (col, a = 1) => {
    c.globalAlpha = a;
    c.fillStyle = col;
    c.fill();
    c.globalAlpha = 1;
  };
  return {
    rect: (x, y, w, h, col, a) => {
      c.beginPath();
      c.rect(X(x), Y(y), w * k, h * k);
      go(col, a);
    },
    round: (x, y, w, h, r, col, a) => {
      c.beginPath();
      c.roundRect(X(x), Y(y), w * k, h * k, r * k);
      go(col, a);
    },
    circ: (x, y, r, col, a) => {
      c.beginPath();
      c.arc(X(x), Y(y), r * k, 0, 7);
      go(col, a);
    },
    oval: (x, y, rx, ry, col, a) => {
      c.beginPath();
      c.ellipse(X(x), Y(y), rx * k, ry * k, 0, 0, 7);
      go(col, a);
    },
    poly: (pts, col, a) => {
      c.beginPath();
      for (let i = 0; i < pts.length; i += 2)
        c[i ? "lineTo" : "moveTo"](X(pts[i]), Y(pts[i + 1]));
      c.closePath();
      go(col, a);
    },
  };
}

const SPINES = [
  "#8e3b46",
  "#3b6e8e",
  "#5b7d3a",
  "#8e6a3b",
  "#5d4a8e",
  "#2f6f6a",
  "#9c5b2e",
  "#d8d2c4",
];

// One piece of furniture at its tile.
function drawPiece(p, f) {
  const X = f.x,
    Y = f.y,
    o = f.o || "n";
  // a box against the wall: u runs along the wall, v out from it (both 0 to 1 across the tile)
  const wallBox = (u, v, du, dv, col, a, r = 0) => {
    let x, y, w, h;
    if (o === "n") [x, y, w, h] = [u, v, du, dv];
    else if (o === "s") [x, y, w, h] = [u, 1 - v - dv, du, dv];
    else if (o === "w") [x, y, w, h] = [v, u, dv, du];
    else [x, y, w, h] = [1 - v - dv, u, dv, du];
    if (r) p.round(X + x, Y + y, w, h, r, col, a);
    else p.rect(X + x, Y + y, w, h, col, a);
  };
  switch (f.t) {
    case "rug":
      p.round(X + 0.06, Y + 0.06, 0.88, 0.88, 0.1, f.c, 0.45);
      p.round(X + 0.22, Y + 0.22, 0.56, 0.56, 0.06, "#ffffff", 0.12);
      break;
    case "sofa":
      wallBox(0, 0, 1, 0.3, "#000000", 0.25);
      wallBox(0.02, 0.04, 0.96, 0.66, f.c, 1, 0.08);
      wallBox(0.02, 0.04, 0.96, 0.22, "#000000", 0.25, 0.06);
      wallBox(0.02, 0.04, 0.13, 0.66, "#000000", 0.2, 0.05);
      wallBox(0.85, 0.04, 0.13, 0.66, "#000000", 0.2, 0.05);
      wallBox(0.495, 0.28, 0.01, 0.4, "#000000", 0.25);
      break;
    case "armchair":
      p.round(X + 0.16, Y + 0.16, 0.68, 0.68, 0.12, f.c);
      p.round(X + 0.16, Y + 0.16, 0.68, 0.2, 0.08, "#000000", 0.28);
      p.round(X + 0.16, Y + 0.16, 0.12, 0.68, 0.06, "#000000", 0.2);
      p.round(X + 0.72, Y + 0.16, 0.12, 0.68, 0.06, "#000000", 0.2);
      break;
    case "tv":
      wallBox(0.12, 0.04, 0.76, 0.12, "#1a1a1a", 1, 0.03);
      wallBox(0.16, 0.06, 0.68, 0.06, "#2c3e57");
      wallBox(0.3, 0.16, 0.4, 0.08, "#5d4037");
      break;
    case "counter":
      wallBox(0, 0, 1, 0.62, "#a7a39c");
      wallBox(0, 0.54, 1, 0.08, "#8a867f");
      wallBox(0.04, 0.06, 0.92, 0.46, "#c9c5be");
      break;
    case "bar":
      wallBox(0, 0, 1, 0.62, "#4e342e");
      wallBox(0.04, 0.06, 0.92, 0.44, "#6d4c41");
      break;
    case "fridge":
      p.round(X + 0.12, Y + 0.08, 0.76, 0.84, 0.08, "#eef1f3");
      p.rect(X + 0.12, Y + 0.38, 0.76, 0.04, "#b0b6ba");
      p.rect(X + 0.74, Y + 0.14, 0.05, 0.18, "#8a9096");
      p.rect(X + 0.74, Y + 0.48, 0.05, 0.3, "#8a9096");
      break;
    case "table":
      for (const [cx, cy] of [
        [0.5, 0.08],
        [0.5, 0.92],
        [0.08, 0.5],
        [0.92, 0.5],
      ])
        p.round(X + cx - 0.1, Y + cy - 0.1, 0.2, 0.2, 0.05, "#5d4037");
      p.round(X + 0.18, Y + 0.18, 0.64, 0.64, 0.08, "#8d6e63");
      p.round(X + 0.24, Y + 0.24, 0.52, 0.52, 0.05, "#a1887f");
      break;
    case "bed":
      p.round(X + 0.06, Y + 0.04, 0.88, 0.92, 0.06, "#6d4c41");
      p.round(X + 0.1, Y + 0.08, 0.8, 0.84, 0.05, "#e8e2d6");
      p.round(X + 0.18, Y + 0.12, 0.64, 0.2, 0.07, "#ffffff");
      p.round(X + 0.1, Y + 0.38, 0.8, 0.54, 0.05, f.c);
      p.rect(X + 0.1, Y + 0.38, 0.8, 0.07, "#ffffff", 0.35);
      break;
    case "hbed":
      p.round(X + 0.06, Y + 0.04, 0.88, 0.92, 0.06, "#9aa4ab");
      p.round(X + 0.1, Y + 0.08, 0.8, 0.84, 0.05, "#f4f6f7");
      p.round(X + 0.2, Y + 0.12, 0.6, 0.18, 0.07, "#ffffff");
      p.round(X + 0.1, Y + 0.42, 0.8, 0.5, 0.05, "#90caf9");
      break;
    case "cot":
      p.round(X + 0.2, Y + 0.08, 0.6, 0.84, 0.05, "#9e9e9e");
      p.round(X + 0.25, Y + 0.13, 0.5, 0.74, 0.04, "#e8e2d6");
      for (let i = 0; i < 4; i++)
        p.rect(X + 0.22, Y + 0.2 + i * 0.18, 0.56, 0.02, "#9e9e9e");
      break;
    case "wardrobe":
      wallBox(0, 0, 1, 0.5, "#5d4037");
      wallBox(0.04, 0.04, 0.92, 0.42, "#6d4c41");
      wallBox(0.49, 0.04, 0.02, 0.42, "#3e2723");
      wallBox(0.4, 0.38, 0.06, 0.06, "#c9a640");
      wallBox(0.54, 0.38, 0.06, 0.06, "#c9a640");
      break;
    case "cabinet":
      wallBox(0, 0, 1, 0.42, "#78909c");
      for (const u of [0.32, 0.65]) wallBox(u, 0.04, 0.02, 0.34, "#546e7a");
      for (const u of [0.13, 0.46, 0.79])
        wallBox(u, 0.3, 0.08, 0.05, "#cfd8dc");
      break;
    case "desk":
      p.circ(X + 0.5, Y + 0.8, 0.14, "#37474f");
      p.round(X + 0.06, Y + 0.12, 0.88, 0.52, 0.04, "#a1887f");
      p.rect(X + 0.32, Y + 0.18, 0.36, 0.08, "#222222");
      p.rect(X + 0.36, Y + 0.38, 0.28, 0.12, "#eeeeee", 0.8);
      break;
    case "bath":
      p.round(X + 0.08, Y + 0.08, 0.84, 0.84, 0.18, "#f5f5f5");
      p.round(X + 0.16, Y + 0.16, 0.68, 0.68, 0.14, "#cfe8f3");
      p.circ(X + 0.5, Y + 0.2, 0.05, "#b0bec5");
      break;
    case "toilet":
      p.round(X + 0.3, Y + 0.1, 0.4, 0.18, 0.04, "#f5f5f5");
      p.oval(X + 0.5, Y + 0.56, 0.2, 0.26, "#f5f5f5");
      p.oval(X + 0.5, Y + 0.58, 0.12, 0.16, "#dfe9ee");
      break;
    case "pew":
      p.rect(X, Y + 0.24, 1, 0.1, "#4e342e");
      p.rect(X, Y + 0.32, 1, 0.3, "#6d4c41");
      break;
    case "altar":
      wallBox(0, 0, 1, 0.42, "#e6e0d2");
      wallBox(0.34, 0, 0.32, 0.42, "#8e3b46");
      wallBox(0.47, 0.1, 0.06, 0.24, "#c9a640");
      break;
    case "bookshelf":
      wallBox(0, 0, 1, 0.36, "#5d4037");
      for (let i = 0; i < 8; i++)
        wallBox(
          0.06 + i * 0.112,
          0.05,
          0.08,
          0.24 - ((f.x + f.y + i) % 3) * 0.04,
          SPINES[(f.x + f.y * 3 + i) % SPINES.length],
        );
      break;
    case "shelf":
      // shop shelving: what's on it shows as icons on top
      p.round(X + 0.06, Y + 0.06, 0.88, 0.88, 0.04, "#78909c");
      p.rect(X + 0.1, Y + 0.1, 0.8, 0.8, "#90a4ae");
      p.rect(X + 0.1, Y + 0.48, 0.8, 0.04, "#607d8b");
      break;
    case "rack":
      p.rect(X + 0.06, Y + 0.18, 0.88, 0.05, "#9e9e9e");
      for (let i = 0; i < 5; i++)
        p.poly(
          [
            X + 0.1 + i * 0.17,
            Y + 0.22,
            X + 0.24 + i * 0.17,
            Y + 0.22,
            X + 0.26 + i * 0.17,
            Y + 0.78,
            X + 0.08 + i * 0.17,
            Y + 0.78,
          ],
          SPINES[(f.x + f.y * 2 + i) % SPINES.length],
        );
      break;
    case "pallet":
      p.rect(X + 0.06, Y + 0.06, 0.88, 0.88, "#8d6e63");
      for (let i = 0; i < 4; i++)
        p.rect(X + 0.06, Y + 0.14 + i * 0.22, 0.88, 0.04, "#6d4c41");
      p.rect(X + 0.14, Y + 0.14, 0.34, 0.34, "#d7ccc8");
      p.rect(X + 0.52, Y + 0.52, 0.34, 0.34, "#d7ccc8");
      p.rect(X + 0.14, Y + 0.3, 0.34, 0.03, "#bcaaa4");
      p.rect(X + 0.52, Y + 0.68, 0.34, 0.03, "#bcaaa4");
      break;
    case "hay":
      p.circ(X + 0.5, Y + 0.5, 0.42, "#e6c35c");
      p.circ(X + 0.5, Y + 0.5, 0.28, "#d4ae48");
      p.circ(X + 0.5, Y + 0.5, 0.12, "#c9a640");
      break;
    case "keg":
      p.circ(X + 0.5, Y + 0.5, 0.3, "#5d4037");
      p.circ(X + 0.5, Y + 0.5, 0.24, "#795548");
      p.circ(X + 0.5, Y + 0.5, 0.06, "#3e2723");
      break;
    case "bench":
      wallBox(0, 0.02, 1, 0.1, "#5d4037");
      wallBox(0, 0.14, 1, 0.1, "#795548");
      wallBox(0, 0.26, 1, 0.1, "#795548");
      break;
    case "pool":
      p.rect(X, Y, 1, 1, "#4fa3d1");
      p.rect(X + 0.1, Y + 0.3, 0.5, 0.05, "#ffffff", 0.25);
      break;
  }
}

// A small picture of one kind of thing, about a fifth of a tile, with its top-left at (x, y).
function drawIcon(p, cat, x, y) {
  switch (cat) {
    case "food": // a tin of beans: silver lid and base, bright orange label
      p.round(x + 0.01, y, 0.17, 0.21, 0.03, "#d9d9d9");
      p.rect(x + 0.01, y + 0.04, 0.17, 0.13, "#ef7d17");
      p.rect(x + 0.05, y + 0.08, 0.09, 0.05, "#fff3c4");
      break;
    case "drink": // a bottle
      p.round(x + 0.04, y + 0.04, 0.1, 0.17, 0.03, "#4fa3d1");
      p.rect(x + 0.065, y, 0.05, 0.05, "#1e5a8a");
      break;
    case "medical": // a first-aid box
      p.round(x, y + 0.02, 0.2, 0.17, 0.02, "#fafafa");
      p.rect(x + 0.08, y + 0.04, 0.04, 0.13, "#d32f2f");
      p.rect(x + 0.035, y + 0.085, 0.13, 0.04, "#d32f2f");
      break;
    case "weapon": // a cricket bat
      p.poly(
        [x, y + 0.2, x + 0.03, y + 0.21, x + 0.2, y + 0.04, x + 0.17, y + 0.01],
        "#c8a165",
      );
      p.poly(
        [
          x,
          y + 0.2,
          x + 0.03,
          y + 0.21,
          x + 0.07,
          y + 0.17,
          x + 0.04,
          y + 0.16,
        ],
        "#3e2723",
      );
      break;
    case "tools": // a hammer
      p.rect(x + 0.085, y + 0.05, 0.035, 0.17, "#8d6e63");
      p.round(x + 0.02, y + 0.01, 0.17, 0.06, 0.01, "#607d8b");
      break;
    case "ammo": // cartridges
      for (let i = 0; i < 3; i++) {
        p.rect(x + 0.02 + i * 0.06, y + 0.07, 0.04, 0.13, "#d4a017");
        p.round(x + 0.02 + i * 0.06, y + 0.03, 0.04, 0.06, 0.02, "#a0522d");
      }
      break;
    case "clothing": // a folded jumper
      p.poly(
        [
          x,
          y + 0.05,
          x + 0.06,
          y + 0.02,
          x + 0.14,
          y + 0.02,
          x + 0.2,
          y + 0.05,
          x + 0.17,
          y + 0.1,
          x + 0.15,
          y + 0.09,
          x + 0.15,
          y + 0.2,
          x + 0.05,
          y + 0.2,
          x + 0.05,
          y + 0.09,
          x + 0.03,
          y + 0.1,
        ],
        "#3b6e8e",
      );
      break;
    case "comfort": // a book
      p.rect(x + 0.02, y + 0.02, 0.16, 0.18, "#8e3b46");
      p.rect(x + 0.04, y + 0.03, 0.02, 0.16, "#f3efe2", 0.7);
      break;
    case "fuel": // a red can
      p.round(x + 0.02, y + 0.04, 0.16, 0.17, 0.02, "#c62828");
      p.rect(x + 0.12, y + 0.01, 0.05, 0.04, "#212121");
      break;
  }
}

// A pen that draws scaled by s about (ox, oy), so the icons can be made bigger or smaller.
function scaled(p, ox, oy, s) {
  const X = (x) => ox + (x - ox) * s,
    Y = (y) => oy + (y - oy) * s;
  return {
    rect: (x, y, w, h, c, a) => p.rect(X(x), Y(y), w * s, h * s, c, a),
    round: (x, y, w, h, r, c, a) =>
      p.round(X(x), Y(y), w * s, h * s, r * s, c, a),
    circ: (x, y, r, c, a) => p.circ(X(x), Y(y), r * s, c, a),
    oval: (x, y, rx, ry, c, a) => p.oval(X(x), Y(y), rx * s, ry * s, c, a),
    poly: (pts, c, a) =>
      p.poly(
        pts.map((v, i) => (i % 2 ? Y(v) : X(v))),
        c,
        a,
      ),
  };
}

// The icons for one container: up to three kinds of thing it still holds, side by side on a pale
// badge, bigger when there are fewer.
function drawContents(p, f, mask) {
  const cats = [];
  for (let i = 0; i < CATS.length && cats.length < 3; i++)
    if (mask & (1 << i)) cats.push(CATS[i]);
  if (!cats.length) return;
  const s = [0, 1.9, 1.6, 1.3][cats.length],
    size = 0.22 * s,
    x0 = f.x + 0.5 - (size * cats.length) / 2,
    y0 = f.y + 0.5 - size / 2;
  p.round(
    x0 - 0.03,
    y0 - 0.03,
    size * cats.length + 0.06,
    size + 0.06,
    0.06,
    "#f3efe2",
    0.55,
  );
  cats.forEach((c, n) => {
    const x = x0 + n * size + 0.01 * s,
      y = y0 + 0.005 * s;
    drawIcon(scaled(p, x, y, s), c, x, y);
  });
}

export { pixiPen, canvasPen, drawPiece, drawContents };
