// Location kinds (shops, houses, fields...) and the builders for buildings, rooms and the mall.
import { G } from "../state.js";
import { DOOR, FLOOR, H, W, WALL, bid, map, ri, shuffle } from "../core.js";
import { random } from "../rng.js";

const Z0 = () => ({ food: 0, water: 0, meds: 0, ammo: 0, planks: 0, guns: 0 });
const KIND = {
  house: {
    name: "House",
    f: [166, 142, 108],
    st: () => ({
      ...Z0(),
      food: ri(0, 3),
      water: ri(0, 3),
      meds: random() < 0.3 ? 1 : 0,
      ammo: random() < 0.12 ? ri(3, 8) : 0,
      planks: ri(0, 2),
    }),
  },
  farmhouse: {
    name: "Hollow Farm",
    f: [172, 138, 98],
    st: () => ({
      ...Z0(),
      food: 8,
      water: 6,
      meds: 1,
      ammo: 10,
      planks: 4,
      guns: 1,
    }),
  },
  barn: {
    name: "Hollow Farm barn",
    f: [146, 108, 78],
    st: () => ({ ...Z0(), food: 20, water: 10, planks: 40 }),
  },
  field: { name: "Field", f: null, st: () => ({ ...Z0(), food: ri(8, 14) }) },
  police: {
    name: "Police station",
    f: [128, 142, 162],
    st: () => ({ ...Z0(), food: 4, water: 6, meds: 4, ammo: 150, guns: 6 }),
  },
  hardware: {
    name: "DIY store",
    f: [186, 152, 104],
    st: () => ({ ...Z0(), water: 4, planks: 70 }),
  },
  hospital: {
    name: "Town hospital",
    f: [200, 222, 214],
    st: () => ({ ...Z0(), food: 4, water: 15, meds: 30 }),
  },
  church: {
    name: "St Mary's church",
    f: [178, 168, 148],
    st: () => ({ ...Z0(), food: 10, water: 15, meds: 3, planks: 6 }),
  },
  school: {
    name: "School",
    f: [190, 180, 150],
    st: () => ({ ...Z0(), food: 12, water: 12, meds: 4, planks: 4 }),
  },
  foodwh: {
    name: "Food distribution centre",
    f: [150, 152, 146],
    st: () => ({ ...Z0(), food: 90, water: 40 }),
  },
  timber: {
    name: "Timber yard",
    f: [170, 142, 104],
    st: () => ({ ...Z0(), planks: 100 }),
  },
  depot: {
    name: "Haulage depot",
    f: [140, 142, 152],
    st: () => ({ ...Z0(), food: 6, water: 10, meds: 2 }),
  },
  storage: {
    name: "Storage warehouse",
    f: [150, 146, 136],
    st: () => ({ ...Z0(), food: 15, water: 15, meds: 6, planks: 15 }),
  },
  bottling: {
    name: "Bottling plant",
    f: [158, 172, 178],
    st: () => ({ ...Z0(), water: 90 }),
  },
  petrol: {
    name: "Petrol station",
    f: [206, 204, 194],
    st: () => ({ ...Z0(), food: 10, water: 15, meds: 1 }),
  },
  concourse: { name: "Kingsmead Mall", f: [216, 212, 202], st: Z0 },
  grocery: {
    name: "Greengrocer",
    f: [208, 200, 182],
    st: () => ({ ...Z0(), food: 60, water: 50 }),
  },
  foodcourt: {
    name: "Café",
    f: [222, 196, 160],
    st: () => ({ ...Z0(), food: 25, water: 30 }),
  },
  pharmacy: {
    name: "Chemist",
    f: [196, 222, 212],
    st: () => ({ ...Z0(), water: 10, meds: 25 }),
  },
  sports: {
    name: "Sports shop",
    f: [150, 170, 192],
    st: () => ({ ...Z0(), water: 6, ammo: 80, guns: 4 }),
  },
  outdoor: {
    name: "Outdoor shop",
    f: [160, 176, 140],
    st: () => ({ ...Z0(), food: 6, water: 20, meds: 4, planks: 10 }),
  },
  clothes: { name: "Clothes shop", f: [204, 172, 192], st: Z0 },
  electronics: { name: "Phone shop", f: [170, 172, 188], st: Z0 },
  supermarket: {
    name: "Supermarket",
    f: [214, 206, 188],
    st: () => ({ ...Z0(), food: 120, water: 80, meds: 4 }),
  },
  pub: {
    name: "Pub",
    f: [150, 112, 82],
    st: () => ({ ...Z0(), food: 8, water: 20 }),
  },
  chippy: {
    name: "Chip shop",
    f: [212, 196, 150],
    st: () => ({ ...Z0(), food: 10, water: 4 }),
  },
  library: {
    name: "Library",
    f: [176, 160, 138],
    st: () => ({ ...Z0(), water: 4 }),
  },
  surgery: {
    name: "GP surgery",
    f: [204, 224, 220],
    st: () => ({ ...Z0(), water: 4, meds: 12 }),
  },
  leisure: {
    name: "Leisure centre",
    f: [170, 196, 210],
    st: () => ({ ...Z0(), food: 6, water: 20, meds: 4 }),
  },
  carehome: {
    name: "Care home",
    f: [200, 190, 170],
    st: () => ({ ...Z0(), food: 10, water: 10, meds: 10 }),
  },
  flats: {
    name: "Harlow Court flats",
    f: [160, 150, 136],
    st: () => ({ ...Z0(), food: 8, water: 8, meds: 2, planks: 2 }),
  },
  station: {
    name: "Railway station",
    f: [180, 170, 150],
    st: () => ({ ...Z0(), food: 4, water: 6 }),
  },
  park: { name: "Victoria Park", f: null, st: Z0 },
  place: { name: "", f: null, st: Z0 },
};

const set = (x, y, t, b = -1) => {
  if (x >= 0 && y >= 0 && x < W && y < H) {
    map[y * W + x] = t;
    bid[y * W + x] = b;
  }
};
function loc(kind, x0, y0, w, h, area) {
  const id = G.L.length,
    l = {
      id,
      kind,
      area,
      base: KIND[kind].name,
      name: KIND[kind].name,
      x0,
      y0,
      w,
      h,
      bar: 0,
      owner: null,
      doors: [],
      stock: KIND[kind].st(),
      cx: x0 + w / 2,
      cy: y0 + h / 2,
      rg: 0,
    };
  G.L.push(l);
  return l;
}
function shell(l) {
  for (let y = l.y0; y < l.y0 + l.h; y++)
    for (let x = l.x0; x < l.x0 + l.w; x++)
      set(
        x,
        y,
        x === l.x0 || y === l.y0 || x === l.x0 + l.w - 1 || y === l.y0 + l.h - 1
          ? WALL
          : FLOOR,
        l.id,
      );
}
function outerDoor(l, x, y) {
  set(x, y, DOOR, l.id);
  l.doors.push([x, y]);
  if (y === l.y0) set(x, y + 1, FLOOR, l.id);
  else if (y === l.y0 + l.h - 1) set(x, y - 1, FLOOR, l.id);
  else if (x === l.x0) set(x + 1, y, FLOOR, l.id);
  else set(x - 1, y, FLOOR, l.id);
}
// recursive room splitting: interior walls with doorways
function rooms(id, x0, y0, x1, y1, gaps) {
  const w = x1 - x0 + 1,
    h = y1 - y0 + 1;
  if ((w < 7 && h < 6) || (w * h < 30 && random() < 0.5)) return;
  if (w >= 7 && (w >= h || h < 6)) {
    const sx = ri(x0 + 3, x1 - 3);
    for (let y = y0; y <= y1; y++) set(sx, y, WALL, id);
    gaps.push([sx, ri(y0, y1), 1]);
    rooms(id, x0, y0, sx - 1, y1, gaps);
    rooms(id, sx + 1, y0, x1, y1, gaps);
  } else {
    const sy = ri(y0 + 2, y1 - 2);
    for (let x = x0; x <= x1; x++) set(x, sy, WALL, id);
    gaps.push([ri(x0, x1), sy, 0]);
    rooms(id, x0, y0, x1, sy - 1, gaps);
    rooms(id, x0, sy + 1, x1, y1, gaps);
  }
}
function mall(x0, y0, w, h) {
  const c = loc("concourse", x0, y0, w, h, "mall");
  shell(c);
  G.mallBox = { x0, y0, w, h };
  const cy = y0 + Math.floor(h / 2) - 1;
  for (let x = x0; x < x0 + w; x++) {
    set(x, cy - 1, WALL, c.id);
    set(x, cy + 2, WALL, c.id);
  }
  const shops = [
    "grocery",
    "pharmacy",
    "sports",
    ...shuffle(["foodcourt", "outdoor", "clothes", "electronics"]),
  ];
  shuffle(shops);
  shops.sort(
    (a, b) =>
      ["grocery", "pharmacy", "sports"].includes(b) -
      ["grocery", "pharmacy", "sports"].includes(a),
  );
  for (const [top, bot] of [
    [y0, cy - 1],
    [cy + 2, y0 + h - 1],
  ]) {
    let x = x0;
    while (x < x0 + w - 5) {
      let sw = ri(6, 9);
      if (x + sw > x0 + w - 6) sw = x0 + w - 1 - x;
      const kind = shops.shift() || "clothes",
        l = loc(kind, x, top, sw + 1, bot - top + 1, "mall");
      for (let y = top + 1; y < bot; y++)
        for (let xx = x + 1; xx < x + sw; xx++) set(xx, y, FLOOR, l.id);
      for (let y = top; y <= bot; y++) set(x + sw, y, WALL, c.id);
      const gx = ri(x + 1, x + sw - 1),
        gy = top === y0 ? bot : top;
      set(gx, gy, FLOOR, l.id);
      set(gx + 1 < x + sw ? gx + 1 : gx, gy, FLOOR, l.id);
      x += sw;
    }
  }
  for (const y of [cy, cy + 1]) {
    outerDoor(c, x0, y);
    outerDoor(c, x0 + w - 1, y);
  }
}

export { Z0, KIND, set, loc, shell, outerDoor, rooms, mall };
