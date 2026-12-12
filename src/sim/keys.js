// Door keys (Session 10): everyone carries the key to their own home. A household gives a spare to
// someone they trust, which lets that person in without knocking, and the keys of someone who has
// been put down can be taken from the body. Everyone else knocks, waits to be let in, or forces the
// door, which takes time and makes noise (mind.js).
//
// Light-detail townsfolk: their homes are locked to survivors anyway (movement.js access), so keys
// only matter between named survivors.
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { alive, rel, trust } from "./people.js";
import { RESK } from "./movement.js";
import { log, say } from "./time.js";

const K = RULES.keys;
const hasKey = (s, l) => !!(s.keys && s.keys.includes(l.id));
const giveKey = (s, l) => {
  s.keys = s.keys || [];
  if (!s.keys.includes(l.id)) s.keys.push(l.id);
};

// once an hour: friends who trust each other enough hand over a spare
function keysHour() {
  for (const o of G.S) {
    if (!alive(o) || o.sleeping || !RESK.has(o.home.kind)) continue;
    for (const a of G.S) {
      if (a === o || !alive(a) || a.sleeping || a.hh === o.hh) continue;
      if (hasKey(a, o.home) || rel(o, a).t < K.spareTrust) continue;
      if (Math.hypot(a.x - o.x, a.y - o.y) > 3) continue;
      if (random() >= K.spareChance) continue;
      giveKey(a, o.home);
      trust(a, o, 5);
      log(
        o,
        `${o.first} gave ${a.first} a spare key to ${o.home.name}.`,
        1,
        "key",
      );
      say(o, "Here. In case you ever need it.");
    }
  }
}

// someone put down: the nearest survivor close by takes their keys
function keysFromBody(dead) {
  if (!dead.keys || !dead.keys.length) return;
  let best = null,
    bd = K.takeFromBody;
  for (const s of G.S) {
    if (!alive(s) || s === dead) continue;
    const d = Math.hypot(s.x - dead.x, s.y - dead.y);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  if (!best) return;
  let n = 0;
  for (const id of dead.keys)
    if (!hasKey(best, G.L[id])) {
      giveKey(best, G.L[id]);
      n++;
    }
  if (n)
    log(
      best,
      `${best.first} took ${dead.first}'s keys from the body.`,
      0,
      "key",
    );
}

export { hasKey, giveKey, keysHour, keysFromBody };
