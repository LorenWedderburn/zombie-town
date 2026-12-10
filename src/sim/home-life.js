// Everyday use of rooms: beds, sofas, tables, kitchens, windows; civilians at home and at work.
import { G } from "../state.js";
import { FLOOR, W, bid, map, pick, shuffle } from "../core.js";
import { asWho, bfs } from "./movement.js";
import { hour } from "./time.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";

// Everyday use of rooms: sleeping in beds, lounging on sofas, sitting at tables, pottering in the kitchen,
// watching the street from a window, washing, reading. People walk to the right piece of furniture and
// stay a while, so homes (and workplaces) look lived in.
const ACT = {
  sleep: ["bed", "hbed", "cot"],
  lounge: ["sofa", "armchair"],
  sit: ["table", "desk", "pew", "bench"],
  cook: ["counter", "fridge", "bar"],
  wash: ["bath", "toilet"],
  read: ["bookshelf", "shelf"],
  work: [
    "desk",
    "counter",
    "table",
    "bar",
    "shelf",
    "bookshelf",
    "pew",
    "bench",
    "pallet",
    "hbed",
  ],
};
const ACT_ON = [
  "bed",
  "hbed",
  "cot",
  "sofa",
  "armchair",
  "pew",
  "bench",
  "bath",
  "toilet",
];
const ACTXT = {
  lounge: "Lounging on the sofa",
  sit: "Sitting at the table",
  cook: "Pottering in the kitchen",
  window: "Watching the street from the window",
  wash: "In the bathroom",
  read: "Reading",
};
const ACTH = {
  lounge: ["Feet up for five minutes.", "Nice to sit on a proper sofa."],
  sit: ["Sitting down for a bit.", "Just need to sit."],
  cook: ["Let's see what's in the cupboards.", "Kettle on."],
  window: ["Keeping an eye on the street.", "Anything moving out there?"],
  wash: ["Need a wash."],
  read: ["Might read for a bit."],
};
// a tile to stand on for an activity: on the furniture (beds, sofas, pews) or beside it (tables, counters)
function furnSpot(l, kinds) {
  if (!l || !l.furn) return -1;
  for (const f of shuffle(l.furn.filter((f) => kinds.includes(f.t)))) {
    const t = f.y * W + f.x;
    if (ACT_ON.includes(f.t)) return t;
    for (const d of shuffle([-1, 1, -W, W])) {
      const n = t + d;
      if (bid[n] === l.id && map[n] === FLOOR) return n;
    }
  }
  return -1;
}
// a bed for someone sick: one nobody else is lying in if there is one (a hospital ward has several)
function bedSpot(a, l) {
  if (!l || !l.furn) return -1;
  const beds = l.furn.filter((f) => ACT.sleep.includes(f.t));
  if (!beds.length) return -1;
  const taken = new Set(
    G.ag
      .filter((o) => o !== a && o.type === "i" && o.bedT >= 0)
      .map((o) => o.bedT),
  );
  const free = beds.map((f) => f.y * W + f.x).filter((t) => !taken.has(t));
  return free.length ? pick(free) : pick(beds.map((f) => f.y * W + f.x));
}
function windowSpot(l) {
  if (!l || !l.win || !l.win.length) return -1;
  for (const i of shuffle([...l.win]))
    for (const d of [-1, 1, -W, W]) {
      const n = i + d;
      if (bid[n] === l.id && map[n] === FLOOR) return n;
    }
  return -1;
}
const spotPath = (a, t) =>
  t >= 0 ? asWho(a, bid[t], () => bfs(a.x, a.y, (c) => c === t)) : null;
// a tile beside a hospital bed, for staff on the ward
function wardSpot(l) {
  if (!l || !l.furn) return -1;
  for (const f of shuffle(l.furn.filter((f) => f.t === "hbed")))
    for (const d of shuffle([-1, 1, -W, W])) {
      const n = f.y * W + f.x + d;
      if (bid[n] === l.id && map[n] === FLOOR) return n;
    }
  return -1;
}
// civilians: bed at night at home, a home activity by day, something to do at work
function civSpot(a, l) {
  const h = hour(),
    sleepDay =
      a.nightShift &&
      h >= RULES.hospital.nightStaffSleep[0] &&
      h < RULES.hospital.nightStaffSleep[1];
  if (l === a.home) {
    if (
      (!a.nightShift &&
        (h >= RULES.civilians.bedFrom || h < RULES.civilians.bedUntil)) ||
      sleepDay ||
      a.type === "i"
    )
      return furnSpot(l, ACT.sleep);
    const act = pick(["lounge", "lounge", "sit", "cook", "window", "wash"]);
    return act === "window" ? windowSpot(l) : furnSpot(l, ACT[act]);
  }
  // hospital staff on shift spend much of their time on the wards, beside the beds
  if (a.shift && l === a.job && random() < RULES.hospital.onWard)
    return wardSpot(l);
  return random() < RULES.civilians.workSpotChance ? furnSpot(l, ACT.work) : -1;
}

export {
  ACT,
  ACT_ON,
  ACTXT,
  ACTH,
  bedSpot,
  furnSpot,
  windowSpot,
  spotPath,
  civSpot,
};
