// Location kinds (shops, houses, fields...) and the builders for buildings, rooms and the mall.
import { G } from "../state.js";
import { DOOR, FLOOR, H, W, WALL, bid, map, ri, shuffle } from "../core.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";

const Z0 = () => ({ food: 0, water: 0, meds: 0, ammo: 0, planks: 0, guns: 0 });
// Rolls one amount from a stock rule in rules.js: a fixed number, [a, b] for a random amount, or
// { chance, n } / { chance, range } for something only there some of the time.
const roll = (r) =>
  typeof r === "number"
    ? r
    : Array.isArray(r)
      ? ri(r[0], r[1])
      : random() < r.chance
        ? r.range
          ? ri(r.range[0], r.range[1])
          : r.n
        : 0;
// What a place starts with, from RULES.stock (places not listed there start empty).
const stockFor = (kind) => {
  const st = Z0();
  for (const [k, r] of Object.entries(RULES.stock[kind] || {})) st[k] = roll(r);
  return st;
};
const KIND = {
  house: { name: "House", f: [166, 142, 108], st: () => stockFor("house") },
  farmhouse: {
    name: "Hollow Farm",
    f: [172, 138, 98],
    st: () => stockFor("farmhouse"),
  },
  barn: {
    name: "Hollow Farm barn",
    f: [146, 108, 78],
    st: () => stockFor("barn"),
  },
  field: { name: "Field", f: null, st: () => stockFor("field") },
  police: {
    name: "Police station",
    f: [128, 142, 162],
    st: () => stockFor("police"),
  },
  hardware: {
    name: "DIY store",
    f: [186, 152, 104],
    st: () => stockFor("hardware"),
  },
  hospital: {
    name: "Town hospital",
    f: [200, 222, 214],
    st: () => stockFor("hospital"),
  },
  church: {
    name: "St Mary's church",
    f: [178, 168, 148],
    st: () => stockFor("church"),
  },
  school: { name: "School", f: [190, 180, 150], st: () => stockFor("school") },
  foodwh: {
    name: "Food distribution centre",
    f: [150, 152, 146],
    st: () => stockFor("foodwh"),
  },
  timber: {
    name: "Timber yard",
    f: [170, 142, 104],
    st: () => stockFor("timber"),
  },
  depot: {
    name: "Haulage depot",
    f: [140, 142, 152],
    st: () => stockFor("depot"),
  },
  storage: {
    name: "Storage warehouse",
    f: [150, 146, 136],
    st: () => stockFor("storage"),
  },
  bottling: {
    name: "Bottling plant",
    f: [158, 172, 178],
    st: () => stockFor("bottling"),
  },
  petrol: {
    name: "Petrol station",
    f: [206, 204, 194],
    st: () => stockFor("petrol"),
  },
  concourse: {
    name: "Kingsmead Mall",
    f: [216, 212, 202],
    st: () => stockFor("concourse"),
  },
  grocery: {
    name: "Greengrocer",
    f: [208, 200, 182],
    st: () => stockFor("grocery"),
  },
  foodcourt: {
    name: "Café",
    f: [222, 196, 160],
    st: () => stockFor("foodcourt"),
  },
  pharmacy: {
    name: "Chemist",
    f: [196, 222, 212],
    st: () => stockFor("pharmacy"),
  },
  sports: {
    name: "Sports shop",
    f: [150, 170, 192],
    st: () => stockFor("sports"),
  },
  outdoor: {
    name: "Outdoor shop",
    f: [160, 176, 140],
    st: () => stockFor("outdoor"),
  },
  clothes: {
    name: "Clothes shop",
    f: [204, 172, 192],
    st: () => stockFor("clothes"),
  },
  electronics: {
    name: "Phone shop",
    f: [170, 172, 188],
    st: () => stockFor("electronics"),
  },
  supermarket: {
    name: "Supermarket",
    f: [214, 206, 188],
    st: () => stockFor("supermarket"),
  },
  pub: { name: "Pub", f: [150, 112, 82], st: () => stockFor("pub") },
  chippy: {
    name: "Chip shop",
    f: [212, 196, 150],
    st: () => stockFor("chippy"),
  },
  library: {
    name: "Library",
    f: [176, 160, 138],
    st: () => stockFor("library"),
  },
  surgery: {
    name: "GP surgery",
    f: [204, 224, 220],
    st: () => stockFor("surgery"),
  },
  cinema: {
    name: "Cinema",
    f: [150, 120, 150],
    st: () => stockFor("cinema"),
  },
  leisure: {
    name: "Leisure centre",
    f: [170, 196, 210],
    st: () => stockFor("leisure"),
  },
  carehome: {
    name: "Care home",
    f: [200, 190, 170],
    st: () => stockFor("carehome"),
  },
  flats: {
    name: "Harlow Court flats",
    f: [160, 150, 136],
    st: () => stockFor("flats"),
  },
  station: {
    name: "Railway station",
    f: [180, 170, 150],
    st: () => stockFor("station"),
  },
  park: { name: "Victoria Park", f: null, st: () => stockFor("park") },
  boathouse: {
    name: "Boathouse",
    f: [150, 128, 98],
    st: () => stockFor("boathouse"),
  },
  hut: { name: "Island hut", f: [140, 118, 90], st: () => stockFor("hut") },
  place: { name: "", f: null, st: () => stockFor("place") },
  // high street units
  bakery: { name: "Bakery", f: [226, 204, 168], st: () => stockFor("bakery") },
  butcher: {
    name: "Butcher's",
    f: [214, 178, 172],
    st: () => stockFor("butcher"),
  },
  bookies: {
    name: "Bookmaker's",
    f: [168, 190, 160],
    st: () => stockFor("bookies"),
  },
  charity: {
    name: "Charity shop",
    f: [200, 186, 206],
    st: () => stockFor("charity"),
  },
  barber: {
    name: "Barber's",
    f: [182, 196, 214],
    st: () => stockFor("barber"),
  },
  takeaway: {
    name: "Takeaway",
    f: [220, 180, 140],
    st: () => stockFor("takeaway"),
  },
  newsagent: {
    name: "Newsagent",
    f: [206, 198, 176],
    st: () => stockFor("newsagent"),
  },
  gunsmith: {
    name: "Gunsmith",
    f: [150, 140, 122],
    st: () => stockFor("gunsmith"),
  },
  // edge of town
  vet: { name: "Vet's surgery", f: [196, 218, 200], st: () => stockFor("vet") },
  garden: {
    name: "Garden centre",
    f: [176, 200, 150],
    st: () => stockFor("garden"),
  },
  builders: {
    name: "Builders' merchant",
    f: [178, 160, 130],
    st: () => stockFor("builders"),
  },
  fuel: { name: "Fuel depot", f: [160, 156, 150], st: () => stockFor("fuel") },
  units: {
    name: "Self storage",
    f: [168, 160, 150],
    st: () => stockFor("units"),
  },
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
