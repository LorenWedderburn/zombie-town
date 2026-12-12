// Guns and the dead (Session 11).
//
// Guns are rare here. Besides the farms and the police armoury, there are only a licensed shotgun
// in a home or two, the shotgun locked in each police car, and the officers' own guns. When an
// officer or a named survivor is put down, their body stays where they fell, with whatever they
// had on them: an officer's gun and rounds, a survivor's bag and keys.
//
// Anyone can search a body. It's grim work, though. Someone may refuse to search a body they
// knew, depending on how much they put themselves first. Anyone who sees a friend or relative's
// body searched loses trust in whoever did it, and every witness is shaken by it.
//
// Light-detail townsfolk: bodies only come from officers and named survivors, who are never light.
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { pick, ri } from "../core.js";
import { FAMILY, alive, rel, trust } from "./people.js";
import { los } from "./movement.js";
import { log, say } from "./time.js";
import { bagItems, listOf } from "./items.js";

const D = RULES.dead,
  I = RULES.items;

function deadReset() {
  G.bodies = [];
}

// a licensed shotgun in a home or two, and one in each police car
function placeGuns() {
  const homes = G.L.filter((l) => l.kind === "house" && l.store);
  for (let k = ri(...RULES.guns.licensedHomes); k > 0 && homes.length; k--) {
    const l = homes.splice(Math.floor(random() * homes.length), 1)[0],
      box =
        l.store.boxes.find(
          (b) => b.name.includes("cabinet") || b.name.includes("wardrobe"),
        ) || l.store.boxes[0];
    box.items.shotgun = (box.items.shotgun || 0) + 1;
    box.items.round = (box.items.round || 0) + ri(...RULES.guns.licensedAmmo);
    l.store.tot.guns++;
    l.store.tot.ammo += box.items.round;
  }
  for (const v of G.V) if (v.kind === "police") v.armed = true;
}

// someone put down: leave a body with what they had
function leaveBody(a) {
  const items = {};
  let gun = false;
  if (a.pname) {
    gun = true;
    items.round = ri(...RULES.guns.officerAmmo);
  } else if (a.name) {
    gun = !!a.gun;
    Object.assign(items, bagItems(a));
  }
  if (!gun && !Object.keys(items).length) return;
  G.bodies.push({
    x: a.x,
    y: a.y,
    who: a.name ? a : null,
    name: a.name ? a.first : a.pname,
    gun,
    items,
    refused: {},
  });
}

// a survivor taking a police car finds the shotgun in it
function carGun(s, v) {
  if (!v.armed || s.gun) return;
  v.armed = false;
  s.gun = true;
  s.inv.ammo += RULES.guns.carAmmo;
  log(s, `${s.first} found a shotgun locked in the police car.`, 0, "gun");
}

// a body worth going to, for think()
function bodyNear(s) {
  let best = null,
    bd = D.range;
  for (const b of G.bodies) {
    if (b.empty || b.refused[s.id]) continue;
    const d = Math.hypot(b.x - s.x, b.y - s.y);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}
const bodyWeight = (s, b) => (b.gun && !s.gun ? D.weightGun : D.weight);

// at the body: search it, or can't bring themselves to
function searchBody(s, b) {
  const knew = b.who && ["friend", ...FAMILY].includes(rel(s, b.who).k);
  if (
    knew &&
    random() < D.refuseKnown * (1 - ((s.selfPreservation ?? 5) - 1) / 12)
  ) {
    b.refused[s.id] = true;
    log(
      s,
      `${s.first} couldn't bring themselves to go through ${b.name}'s pockets.`,
      0,
      "dead",
    );
    say(s, "I can't. Not them.");
    return;
  }
  const took = {};
  if (b.gun && !s.gun) {
    s.gun = true;
    b.gun = false;
    took[b.who ? "shotgun" : "pistol"] = 1;
  }
  for (const id of Object.keys(b.items)) {
    const u = I[id].use;
    if (!u || (u === "ammo" && !s.gun)) continue;
    s.inv[u] += b.items[id];
    took[id] = b.items[id];
    delete b.items[id];
  }
  if (!b.gun && !Object.keys(b.items).some((id) => I[id].use)) b.empty = true;
  const what = listOf(took);
  log(
    s,
    what
      ? `${s.first} searched ${b.who ? `${b.name}'s body` : `the body of ${b.name}`} and took ${what}.`
      : `${s.first} searched ${b.name}'s body and found nothing worth taking.`,
    0,
    "dead",
  );
  b.empty = b.empty || !what;
  // who saw it
  for (const w of G.S) {
    if (w === s || !alive(w) || w.sleeping) continue;
    if (Math.hypot(w.x - s.x, w.y - s.y) > D.witnessRange || !los(w, s))
      continue;
    w.dread = Math.min(100, (w.dread || 0) + D.witnessDread);
    if (
      b.who &&
      w !== b.who &&
      ["friend", ...FAMILY].includes(rel(w, b.who).k)
    ) {
      trust(w, s, D.witnessTrust);
      log(
        w,
        `${w.first} watched ${s.first} go through ${b.name}'s pockets.`,
        1,
        "dead",
      );
      say(
        w,
        pick(["Have some respect.", "That was my friend.", "Don't you dare."]),
      );
    }
  }
}

export {
  deadReset,
  placeGuns,
  leaveBody,
  carGun,
  bodyNear,
  bodyWeight,
  searchBody,
};
