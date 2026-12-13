// Items (Session 10): real things in real cupboards, in place of the old stock counts.
//
// Every building's furniture becomes containers (a fridge, a kitchen cupboard, a wardrobe, shop
// shelves), filled at the start from that building's loot list (RULES.loot): the pub has crisps
// and beer, the chemist bandages and painkillers, the DIY store hammers and crowbars. A survivor's
// pockets and backpack are a container too.
//
// The rest of the sim still asks simple questions ("how much food is here?", "take one water"):
// `stock` and `inv` answer them by adding up the items, and taking or adding a number takes or
// adds real items. Searching (mind.js) opens containers one at a time and takes item by item, so
// the log can say "found 2 tins of beans in a kitchen cupboard" and shops empty item by item.
//
// Light-detail townsfolk carry nothing, so this doesn't touch them.
import { rotted } from "./chores.js";
import { RULES } from "../rules.js";
import { random } from "../rng.js";
import { pick, ri } from "../core.js";

const I = RULES.items,
  CON = RULES.containers,
  LOOT = RULES.loot;
const USES = ["food", "water", "meds", "ammo", "planks", "guns", "petfood"];

// a store: containers of items, with running totals per use so asking is cheap
function makeStore(boxes) {
  const st = { boxes, tot: {} };
  for (const k of USES) st.tot[k] = 0;
  return st;
}
function addItem(st, box, id, n = 1) {
  box.items[id] = (box.items[id] || 0) + n;
  const u = I[id].use;
  if (u) st.tot[u] += n;
}
function removeItem(st, box, id, n = 1) {
  box.items[id] -= n;
  if (box.items[id] <= 0) delete box.items[id];
  const u = I[id].use;
  if (u) st.tot[u] -= n;
}
// take n of a use from anywhere in the store (the lightest item first)
function removeUse(st, use, n) {
  while (n > 0 && st.tot[use] > 0) {
    let bb = null,
      bi = null;
    for (const b of st.boxes)
      for (const id in b.items)
        if (I[id].use === use && (!bi || I[id].kg < I[bi].kg)) {
          bb = b;
          bi = id;
        }
    if (!bb) break;
    removeItem(st, bb, bi, 1);
    n--;
  }
}
// a view that looks like the old { food, water, ... } counts
function counts(st, defaults) {
  return new Proxy(st.tot, {
    set(t, k, v) {
      if (!USES.includes(k)) return true;
      const d = Math.round(v - t[k]);
      if (d > 0) addItem(st, st.boxes[0], defaults[k] || LOOT.default[k][0], d);
      else if (d < 0) removeUse(st, k, -d);
      return true;
    },
  });
}

// fill a building's furniture with its starting stock
function stockBuilding(l, start) {
  const lt = LOOT[l.kind] || {},
    boxes = [];
  const home = ["house", "farmhouse", "flats", "hut"].includes(l.kind);
  (l.furn || []).forEach((f, fi) => {
    if (CON[f.t])
      boxes.push({
        name: (!home && CON[f.t].shop) || CON[f.t].name,
        holds: CON[f.t].holds,
        items: {},
        f: fi, // which piece of furniture it is, so the screen can show what's in it
      });
  });
  if (!boxes.length)
    boxes.push({
      name: l.kind === "field" ? "in the crops" : "in the stores",
      holds: null,
      items: {},
    });
  const st = makeStore(boxes);
  const place = (id) => {
    const cat = I[id].cat,
      ok = boxes.filter((b) => !b.holds || b.holds.includes(cat));
    addItem(st, ok.length ? pick(ok) : boxes[0], id);
  };
  for (const k of USES)
    for (let n = 0; n < (start[k] || 0); n++)
      place(pick(lt[k] || LOOT.default[k]));
  for (const [id, r] of lt.extra || []) {
    const n = Array.isArray(r)
      ? ri(...r)
      : typeof r === "number"
        ? r
        : random() < r.chance
          ? 1
          : 0;
    for (let i = 0; i < n; i++) place(id);
  }
  // things added later (regrowing crops, a survivor emptying their pockets at home) go here
  const def = {};
  for (const k of USES) def[k] = (lt[k] || LOOT.default[k])[0];
  l.store = st;
  l.stock = counts(st, def);
}

// a survivor's pockets and backpack, from starting counts
function giveBag(s, start) {
  s.bag = makeStore([{ name: "bag", holds: null, items: {} }]);
  s.inv = counts(s.bag, {
    food: "beans",
    water: "water",
    meds: "bandage",
    ammo: "round",
    planks: "plank",
  });
  for (const k in start) s.inv[k] = start[k];
}
// put one item straight into someone's bag (a starting truncheon, say)
const giveItem = (s, id) => addItem(s.bag, s.bag.boxes[0], id);
// a melee weapon breaking: out of the bag
const dropItem = (s, id) => removeItem(s.bag, s.bag.boxes[0], id);
const bagItems = (s) => (s.bag ? s.bag.boxes[0].items : {});
const bagKg = (s) => {
  let w = 0;
  const b = bagItems(s);
  for (const id in b) w += I[id].kg * b[id];
  return w;
};
const comfortItem = (s) =>
  Object.keys(bagItems(s)).find((id) => RULES.comfort[id]);
const weapon = (s) => Object.keys(bagItems(s)).find((id) => I[id].melee);

// "a, b and c"
const andList = (parts) =>
  parts.length <= 1
    ? parts[0] || ""
    : parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
// "2 tins of beans and a bottle of water"
const listOf = (items) =>
  andList(
    Object.entries(items)
      .filter(([, n]) => n > 0)
      .map(([id, n]) => (n === 1 ? `a ${I[id].one}` : `${n} ${I[id].many}`)),
  );

// search a building for things of one use (or a weapon): open containers one at a time and take
// items while they fit. Returns what was found where, and whether some had to stay behind.
function searchFor(s, l, use, want, room) {
  const st = l.store,
    found = [];
  let got = 0,
    left = false,
    opened = 0;
  for (const b of st.boxes) {
    if (got >= want || opened >= RULES.itemSearch.maxOpen) break;
    const ids = Object.keys(b.items).filter((id) => I[id].use === use);
    if (!ids.length) continue;
    opened++;
    const took = {};
    for (const id of ids)
      while (got < want && b.items[id] > 0) {
        if (I[id].kg > room()) {
          left = true;
          break;
        }
        removeItem(st, b, id);
        addItem(s.bag, s.bag.boxes[0], id);
        took[id] = (took[id] || 0) + 1;
        got++;
      }
    if (Object.keys(took).length) {
      const same = found.find((f) => f.where === b.name);
      if (same)
        for (const id in took)
          same.items[id] = (same.items[id] || 0) + took[id];
      else found.push({ where: b.name, items: took });
    }
  }
  // a survivor without a weapon picks one up if it's to hand
  if (!weapon(s))
    for (const b of st.boxes) {
      const id = Object.keys(b.items).find((i) => I[i].melee);
      if (id && I[id].kg <= room()) {
        removeItem(st, b, id);
        addItem(s.bag, s.bag.boxes[0], id);
        found.push({ where: b.name, items: { [id]: 1 } });
        break;
      }
    }
  // someone whose nerves are frayed pockets a comfort if there's one to hand
  if ((s.dread || 0) >= RULES.comfort.pickUpAt && !comfortItem(s))
    for (const b of st.boxes) {
      const id = Object.keys(b.items).find((i) => RULES.comfort[i]);
      if (id && I[id].kg <= room()) {
        removeItem(st, b, id);
        addItem(s.bag, s.bag.boxes[0], id);
        found.push({ where: b.name, items: { [id]: 1 } });
        break;
      }
    }
  if (got < want && st.tot[use] > 0) left = true;
  return { got, found, left };
}
// how many containers a search will open, for how long it takes
const toOpen = (l, use) =>
  Math.min(
    RULES.itemSearch.maxOpen,
    l.store
      ? l.store.boxes.filter((b) =>
          Object.keys(b.items).some((id) => I[id].use === use),
        ).length
      : 0,
  );

// Once a day at dawn fresh food goes off, in cupboards and in pockets alike.
function spoilDay(G, log) {
  const rot = (st, who, l) => {
    for (const b of st.boxes)
      for (const id of Object.keys(b.items)) {
        const d = I[id].spoils;
        if (!d) continue;
        let n = 0;
        for (let k = 0; k < b.items[id]; k++) if (random() < 1 / d) n++;
        if (!n) continue;
        removeItem(st, b, id, n);
        if (l) rotted(l, n); // a stink in a lived-in home until someone clears it (chores.js)
        if (who)
          log(
            who,
            `${who.first} threw out ${n === 1 ? `a ${I[id].one}` : `${n} ${I[id].many}`} that had gone off.`,
            0,
            "spoil",
          );
      }
  };
  for (const l of G.L) if (l.store) rot(l.store, null, l);
  for (const s of G.S) if (s.bag && s.type !== "z" && !s.gone) rot(s.bag, s);
}

// In the evening, at home, someone with dread on their mind reaches for a comfort (once a day).
function comfortEvening(s, day, log) {
  const C = RULES.comfort;
  if ((s.dread || 0) < C.useAt || s.comfortDay === day) return;
  const id = comfortItem(s);
  if (!id) return;
  s.comfortDay = day;
  s.dread = Math.max(0, s.dread - C[id].dread);
  if (!C[id].keep) removeItem(s.bag, s.bag.boxes[0], id);
  log(s, `${s.first} ${C[id].line}.`, 0, "comfort");
}

export {
  giveItem,
  dropItem,
  spoilDay,
  comfortEvening,
  comfortItem,
  USES,
  stockBuilding,
  giveBag,
  bagItems,
  bagKg,
  weapon,
  listOf,
  andList,
  searchFor,
  toOpen,
};
