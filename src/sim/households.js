// Townsfolk households decide together. Ordinary townsfolk don't think for themselves the way named
// survivors do (too slow for a thousand people), but each household makes a few big decisions on a
// slow clock, once an hour, so that every family in town has a small arc of its own:
//   - stock up: once things start to feel wrong, a grown-up goes to the nearest food shop and comes
//     back with bags of tins and water (real items, moved from the shop to the house: whoever
//     searches that house later finds them);
//   - stay in: keep the children home, lock the door, stop going out (the same "hide" townsfolk
//     already do once they've seen the dead);
//   - board up: once it's bad, a household that's staying in boards up the doors;
//   - get out: pack a bag and head for the station to leave town.
// How likely each is depends on how bad things are (the arc stage), whether anyone in the household
// has seen the dead, whether there are children, a car, and the household's temperament (rolled once:
// some households are careful, some carry on regardless). Each decision is made once, and goes into
// every member's life story (story.js).
//
// Light-detail townsfolk: covered. Decisions work through civWhere() (where they should be), which
// light detail already follows, so a decision wakes them to walk where it sends them.
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { DAY } from "../core.js";
import { inL } from "./movement.js";
import { hour, log } from "./time.js";
import { story } from "./story.js";

const R = RULES.households;
const FOOD = ["supermarket", "grocery", "newsagent", "bakery", "butcher"];
const HOUR = DAY / 24;

// at setup: group the townsfolk into households (a block of flats holds one per family name)
function householdsSetup() {
  const by = new Map();
  for (const a of G.ag) {
    if (a.type !== "c" || a.name || !a.home) continue;
    const k =
      a.home.id + (a.home.kind === "flats" && a.look ? ":" + a.look.sur : "");
    let h = by.get(k);
    if (!h) {
      h = { home: a.home, members: [], careful: random(), did: {} };
      by.set(k, h);
    }
    h.members.push(a);
    a.house = h;
  }
  G.houses = [...by.values()];
  G.houseStats = { stock: 0, in: 0, board: 0, flee: 0 };
  G.houseToday = { stock: 0, in: 0, board: 0, flee: 0 };
}

const kid = (a) => a.ageGroup === "child";
const tell = (h, txt) => {
  for (const m of h.members) if (!m.dead && !m.left) story(m, txt);
};

// once an hour (step.js)
function householdsHour() {
  if (!G.houses || (G.stage || 0) < 1) return;
  const hr = Math.floor(hour()),
    day = hr >= R.dayFrom && hr < R.dayUntil;
  for (const h of G.houses) {
    const live = h.members.filter(
      (m) => !m.dead && !m.left && m.type === "c" && !m.leaving,
    );
    const adults = live.filter((m) => !kid(m));
    if (!adults.length) continue;
    const kids = live.some(kid),
      seen = live.some((m) => m.aw),
      car = adults.some((m) => m.car && !m.car.wreck);
    // how worried this household is right now
    const worry =
      R.stageWorry[Math.min(3, G.stage)] +
      (seen ? R.seenWorry : 0) +
      (kids ? R.kidsWorry : 0);
    const care = R.temperament[0] + h.careful * R.temperament[1];
    // stock up
    if (
      !h.did.stock &&
      day &&
      !h.did.in &&
      random() < R.stockUp * worry * care
    ) {
      h.did.stock = true;
      const shop = nearestFood(h.home),
        who = adults.find((m) => !m.hide) || null;
      if (shop && who) {
        who.errand = shop;
        who.errandAt = null;
        story(who, `Went to stock up at ${shop.name}.`);
        G.houseStats.stock++;
        G.houseToday.stock++;
      }
      continue;
    }
    // stay in
    if (!h.did.in && random() < R.stayIn * worry * care) {
      h.did.in = true;
      for (const m of live) {
        m.hide = true;
        m.errand = null;
      }
      tell(
        h,
        kids
          ? "The household agreed: the kids stay home, and nobody goes out."
          : "The household agreed to stay in and keep the door locked.",
      );
      G.houseStats.in++;
      G.houseToday.in++;
      continue;
    }
    // board up, once they're staying in and it's bad
    if (
      h.did.in &&
      !h.did.board &&
      G.stage >= 2 &&
      random() < R.boardUp * worry
    ) {
      h.did.board = true;
      h.home.bar = Math.max(h.home.bar || 0, R.boardTo);
      tell(h, "Boarded up the doors at home.");
      G.houseStats.board++;
      G.houseToday.board++;
      continue;
    }
    // get out of town
    if (
      !h.did.flee &&
      day &&
      G.stage <= 2 &&
      random() < R.flee * worry * care * (car ? R.carMul : 1)
    ) {
      h.did.flee = true;
      const st = G.L.find((l) => l.kind === "station");
      if (!st) continue;
      for (const m of live) {
        m.leaving = st;
        m.hide = false;
        m.errand = null;
      }
      tell(
        h,
        "Packed a bag each and headed for the station to get out of town.",
      );
      G.houseStats.flee++;
      G.houseToday.flee++;
    }
  }
  if (hr === R.summaryHour) {
    const t = G.houseToday,
      bits = [
        [t.stock, "stocked up"],
        [t.in, "shut themselves in"],
        [t.board, "boarded up"],
        [t.flee, "set off for the station"],
      ]
        .filter(([n]) => n)
        .map(([n, w]) => `${n} ${w}`);
    if (bits.length)
      log(
        null,
        `Across town today, households ${bits.join(", ")}.`,
        0,
        "households",
      );
    G.houseToday = { stock: 0, in: 0, board: 0, flee: 0 };
  }
}

function nearestFood(home) {
  let best = null,
    bd = R.shopWithin;
  for (const l of G.L)
    if (FOOD.includes(l.kind)) {
      const d = Math.hypot(l.cx - home.cx, l.cy - home.cy);
      if (d < bd) {
        bd = d;
        best = l;
      }
    }
  return best;
}

// where someone on a shopping errand should be (civilians.js civWhere): the shop, a while, then home
function errandWhere(a) {
  const l = a.errand;
  if (!inL(a, l)) return l;
  if (a.errandAt == null) a.errandAt = G.clock;
  if (G.clock - a.errandAt < R.shopFor * HOUR) return l;
  // done: bags of tins and water, moved from the shop to the house
  for (const k of ["food", "water"]) {
    const n = Math.min(R.bring, l.stock[k] || 0);
    if (n > 0) {
      l.stock[k] -= n;
      a.home.stock[k] += n;
    }
  }
  story(a, "Came home with bags of tins and bottled water.");
  a.errand = null;
  a.errandAt = null;
  return a.home;
}

function householdReport() {
  const t = G.houseStats;
  if (!t || !G.houses) return null;
  return `${G.houses.length} townsfolk households: ${t.stock} stocked up, ${t.in} shut themselves in, ${t.board} boarded up, ${t.flee} set off to leave town.`;
}

export { householdsSetup, householdsHour, errandWhere, householdReport };
