// Little people: how everyone is drawn once you zoom in far enough (zoomed out they stay dots).
//
// Each person is a tiny standing figure built from a few flat layers: a shadow, legs, a top, a
// head, eyes and hair (or a headscarf, or a police cap), plus a hi-vis vest for officers and a
// walking stick for some of the elderly. Children are drawn smaller, the elderly a little shorter
// and stooped. Each layer is a plain white shape tinted with the person's own colours (skin,
// hair, clothes, from src/sim/looks.js), so a few dozen shapes make thousands of different people.
// The dead keep their looks but go greenish and grimy, with their arms out and red eyes; the sick
// stand on an orange ring, named survivors on a ring in their own colour.
//
// The same shapes are used two ways: painted white into one picture (an atlas) for the graphics
// card (gpu.js), and painted straight onto the canvas for the named survivors and when there's no
// WebGL (renderer.js). Nothing here draws on the simulation's random numbers.

// Shapes are drawn in a 24 x 36 box with the feet at FEET; one box is about HEIGHT tiles tall.
const BOX_W = 24,
  BOX_H = 36,
  FEET = 34.8,
  HEIGHT = 1.35, // tiles from the top of the box to the bottom
  SC = 3; // atlas pixels per box unit
const UNIT = HEIGHT / BOX_H; // tiles per box unit

// Body shapes for each build: adults (A), children (C), the elderly (E).
const BUILD = {
  A: {
    head: [12, 9, 4.6],
    torso: [7, 13.5, 10, 11.5],
    arms: [4.8, 14, 2.6, 10],
    legs: [8, 24.5, 3.6, 10.2],
    shadow: 6,
  },
  C: {
    head: [12, 19.5, 4],
    torso: [8.6, 23.4, 6.8, 6],
    arms: [6.9, 23.8, 2, 5],
    legs: [9.2, 29, 2.6, 5.6],
    shadow: 4.5,
  },
  E: {
    head: [12.9, 11.6, 4.4],
    torso: [7.4, 15.4, 9.4, 10.4],
    arms: [5.3, 16, 2.4, 9],
    legs: [8.2, 25.4, 3.3, 9.3],
    shadow: 6,
  },
};

function rr(c, x, y, w, h, r) {
  c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}
// each shape builds a path on c (in box units); the caller fills it
const SHAPES = {};
for (const [b, B] of Object.entries(BUILD)) {
  const [hx, hy, r] = B.head,
    [tx, ty, tw, th] = B.torso,
    [ax, ay, aw, ah] = B.arms,
    [lx, ly, lw, lh] = B.legs,
    mx = tx + tw / 2,
    gap = 2 * (mx - lx - lw);
  SHAPES["legs" + b] = (c) => {
    rr(c, lx, ly, lw, lh, 1);
    rr(c, lx + lw + gap, ly, lw, lh, 1);
  };
  SHAPES["torso" + b] = (c) => {
    rr(c, tx, ty, tw, th, 2.5);
    rr(c, ax, ay, aw, ah, 1.2);
    rr(c, 2 * mx - ax - aw, ay, aw, ah, 1.2);
  };
  // the dead: arms held out, a torn hem
  SHAPES["torsoZ" + b] = (c) => {
    c.moveTo(tx + 1.5, ty);
    c.lineTo(tx + tw - 1.5, ty);
    c.quadraticCurveTo(tx + tw, ty, tx + tw, ty + 1.5);
    const n = 5,
      step = tw / n;
    c.lineTo(tx + tw, ty + th);
    for (let i = n - 1; i >= 0; i--)
      (c.lineTo(tx + i * step + step / 2, ty + th - (i % 2 ? 1.8 : 0.6)),
        c.lineTo(tx + i * step, ty + th));
    c.lineTo(tx, ty + 1.5);
    c.quadraticCurveTo(tx, ty, tx + 1.5, ty);
    c.closePath();
    rr(c, ax - aw * 1.2, ay - 0.5, aw * 2.4, aw, 1);
    rr(c, 2 * mx - ax - aw * 1.2, ay - 0.5, aw * 2.4, aw, 1);
  };
  SHAPES["head" + b] = (c) => {
    c.moveTo(hx + r, hy);
    c.arc(hx, hy, r, 0, 7);
  };
  SHAPES["eyes" + b] = (c) => {
    const e = r * 0.17;
    c.moveTo(hx - r * 0.38 + e, hy + r * 0.15);
    c.arc(hx - r * 0.38, hy + r * 0.15, e, 0, 7);
    c.moveTo(hx + r * 0.38 + e, hy + r * 0.15);
    c.arc(hx + r * 0.38, hy + r * 0.15, e, 0, 7);
  };
  const dome = (c, rx, ry, dy = 0.45) => {
    c.moveTo(hx - rx, hy - r * dy);
    c.ellipse(hx, hy - r * dy, rx, ry, 0, Math.PI, 2 * Math.PI);
    c.lineTo(hx + rx, hy - r * (dy - 0.28));
    c.lineTo(hx - rx, hy - r * (dy - 0.28));
    c.closePath();
  };
  SHAPES["hairshort" + b] = (c) => dome(c, r * 1.08, r * 0.75);
  SHAPES["hairlong" + b] = (c) => {
    dome(c, r * 1.1, r * 0.78);
    rr(c, hx - r * 1.18, hy - r * 0.5, r * 0.5, r * 2.1, r * 0.25);
    rr(c, hx + r * 0.68, hy - r * 0.5, r * 0.5, r * 2.1, r * 0.25);
  };
  SHAPES["hairbun" + b] = (c) => {
    dome(c, r * 1.08, r * 0.75);
    c.moveTo(hx + r * 0.5, hy - r * 1.2);
    c.arc(hx, hy - r * 1.2, r * 0.5, 0, 7);
  };
  SHAPES["haircurly" + b] = (c) => dome(c, r * 1.28, r * 1.05, 0.3);
  SHAPES["hairbald" + b] = (c) => {
    rr(c, hx - r * 1.05, hy - r * 0.35, r * 0.32, r * 0.6, r * 0.12);
    rr(c, hx + r * 0.73, hy - r * 0.35, r * 0.32, r * 0.6, r * 0.12);
  };
  // a headscarf: round the face and down to the shoulders (filled even-odd, so the face shows)
  SHAPES["hairscarf" + b] = (c) => {
    c.moveTo(hx + r * 1.2, hy);
    c.arc(hx, hy, r * 1.2, 0, Math.PI * 2);
    c.moveTo(hx + r * 0.74, hy + r * 0.15);
    c.ellipse(hx, hy + r * 0.15, r * 0.74, r * 0.86, 0, 0, Math.PI * 2, true);
    c.moveTo(hx - r * 1.15, hy + r * 0.4);
    c.lineTo(hx - r * 1.35, hy + r * 1.9);
    c.lineTo(hx + r * 1.35, hy + r * 1.9);
    c.lineTo(hx + r * 1.15, hy + r * 0.4);
    c.lineTo(hx + r * 0.6, hy + r * 0.85);
    c.lineTo(hx - r * 0.6, hy + r * 0.85);
    c.closePath();
  };
  SHAPES["cap" + b] = (c) => {
    dome(c, r * 1.12, r * 0.95, 0.4);
    rr(c, hx - r * 1.3, hy - r * 0.5, r * 2.6, r * 0.38, r * 0.15);
  };
  SHAPES["vest" + b] = (c) => {
    rr(c, tx + tw * 0.08, ty + 0.6, tw * 0.84, th * 0.72, 1.5);
  };
  SHAPES["stick" + b] = (c) => {
    const sx = 2 * mx - ax + 0.4;
    c.moveTo(sx - 1.2, ay + ah - 1);
    c.lineTo(sx + 0.8, ay + ah - 1);
    c.lineTo(sx + 1.3, FEET);
    c.lineTo(sx + 0.3, FEET);
    c.lineTo(sx, ay + ah);
    c.lineTo(sx - 1.2, ay + ah);
    c.closePath();
  };
  SHAPES["shadow" + b] = (c) => {
    c.moveTo(12 + B.shadow, FEET);
    c.ellipse(12, FEET, B.shadow, 1.5, 0, 0, 7);
  };
  SHAPES["ring" + b] = (c) => {
    const o = B.shadow + 2.4;
    c.moveTo(12 + o, FEET);
    c.ellipse(12, FEET, o, 2.6, 0, 0, Math.PI * 2);
    c.moveTo(12 + o - 1.6, FEET);
    c.ellipse(12, FEET, o - 1.6, 1.6, 0, 0, Math.PI * 2, true);
  };
}
const EVENODD = (name) =>
  name.startsWith("hairscarf") || name.startsWith("ring");

// colours as numbers, for tinting on the graphics card
const NUM = new Map();
const num = (h) => {
  let n = NUM.get(h);
  if (n === undefined) NUM.set(h, (n = parseInt(h.slice(1), 16)));
  return n;
};
function mix(a, b, t) {
  const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  let o = "#";
  for (let i = 0; i < 3; i++)
    o += Math.round(p(a, i) * (1 - t) + p(b, i) * t)
      .toString(16)
      .padStart(2, "0");
  return o;
}

const PLAIN = {
  group: "adult",
  skin: "#d8b8a0",
  hair: "#4a3a2a",
  style: "short",
  top: "#6a6a6a",
  legs: "#3a3a3a",
};
const DEAD = { skin: "#86a866", top: "#3d3a2c", legs: "#24221a" };
const cache = new WeakMap();
// The layers for one person, back to front: [shape, colour, alpha]. `kind` is "c" (well), "i" (sick),
// "z" (dead) or "p" (police); `ring` is a colour to stand them on, if any.
function layers(look, kind, ring) {
  look = look || PLAIN;
  let per = cache.get(look);
  if (!per) cache.set(look, (per = {}));
  const key = kind + (ring || "");
  if (per[key]) return per[key];
  const b = look.group === "child" ? "C" : look.group === "elderly" ? "E" : "A",
    Z = kind === "z",
    skin = Z ? mix(look.skin, DEAD.skin, 0.6) : look.skin,
    top = Z ? mix(look.top, DEAD.top, 0.45) : look.top,
    legs = Z ? mix(look.legs, DEAD.legs, 0.4) : look.legs,
    hair = Z ? mix(look.hair, "#4a4a40", 0.25) : look.hair,
    L = [["shadow" + b, "#000000", 0.28]];
  if (ring) L.push(["ring" + b, ring, 0.95]);
  else if (kind === "i") L.push(["ring" + b, "#ff8a3d", 0.9]);
  L.push(["legs" + b, legs, 1], [(Z ? "torsoZ" : "torso") + b, top, 1]);
  if (look.police) L.push(["vest" + b, Z ? "#8a9a3a" : "#d4ef3a", 1]);
  L.push(["head" + b, skin, 1], ["eyes" + b, Z ? "#b01818" : "#1a1a1a", 1]);
  if (look.police) L.push(["cap" + b, "#1b2235", 1]);
  else if (look.style === "scarf")
    L.push([
      "hairscarf" + b,
      Z ? mix(look.scarf, DEAD.top, 0.3) : look.scarf,
      1,
    ]);
  else L.push(["hair" + look.style + b, hair, 1]);
  if (look.stick) L.push(["stick" + b, "#6b4a2a", 1]);
  for (const l of L) l.push(num(l[1]));
  per[key] = L;
  return L;
}

// The atlas: every shape in white, in a grid, for the graphics card. Returns the canvas and each
// shape's frame in pixels.
function atlas() {
  const names = Object.keys(SHAPES),
    cols = 12,
    fw = BOX_W * SC,
    fh = BOX_H * SC,
    cv = document.createElement("canvas");
  cv.width = cols * fw;
  cv.height = Math.ceil(names.length / cols) * fh;
  const c = cv.getContext("2d"),
    frames = {};
  c.fillStyle = "#fff";
  names.forEach((n, i) => {
    const x = (i % cols) * fw,
      y = Math.floor(i / cols) * fh;
    c.save();
    c.translate(x, y);
    c.scale(SC, SC);
    c.beginPath();
    SHAPES[n](c);
    c.fill(EVENODD(n) ? "evenodd" : "nonzero");
    c.restore();
    frames[n] = { x, y, w: fw, h: fh };
  });
  return { canvas: cv, frames };
}

// Paint one person straight onto a 2D canvas: feet at (px, py) in pixels, k pixels per tile.
function paint(ctx, px, py, k, look, kind, ring) {
  const u = k * UNIT;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(u, u);
  ctx.translate(-BOX_W / 2, -FEET);
  for (const [n, col, a] of layers(look, kind, ring)) {
    ctx.globalAlpha = a;
    ctx.fillStyle = col;
    ctx.beginPath();
    SHAPES[n](ctx);
    ctx.fill(EVENODD(n) ? "evenodd" : "nonzero");
  }
  ctx.restore();
}

// Figures from this many pixels per tile; below it everyone is a dot.
const FIGURES_FROM = 11;
// a person's feet sit this far below their position (in tiles), so they stand on their spot
const FOOT_DROP = 0.3;

export {
  atlas,
  layers,
  paint,
  BOX_W,
  BOX_H,
  FEET,
  SC,
  UNIT,
  FIGURES_FROM,
  FOOT_DROP,
};
