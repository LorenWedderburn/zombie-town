// Welfare checks (Ren). Someone who turned at home with nobody else in stays shut in there: the dead
// don't find their own way out. But people notice when someone they know hasn't been seen. After
// a while a family member or friend goes round to check on them (RULES.welfare.friendsAfter), and if
// nobody has, the police are asked to do a welfare check (RULES.welfare.policeAfter). Whoever goes
// lets themselves in, and what's waiting inside is the rest of the story.
//
// Light-detail townsfolk aren't checked on by friends (they have none on record); the police check
// on anyone.
import { G } from "../state.js";
import { DAY, DT, bid, ti } from "../core.js";
import { alive, rel } from "./people.js";
import { flowStep, follow, inL, pathTo } from "./movement.js";
import { log } from "./time.js";
import { RULES } from "../rules.js";

const R = () => RULES.welfare;

// once a second: who has been shut in at home, alone, for how long
function welfareTick() {
  if ((G.welT = (G.welT || 0) + DT) < 1) return;
  G.welT = 0;
  for (const z of G.ag) {
    if (z.type !== "z" || z.dead || z.jail || !z.home) continue;
    const b = bid[ti(z)];
    if (
      b !== z.home.id ||
      G.ag.some((o) => o !== z && o.type !== "z" && !o.dead && bid[ti(o)] === b)
    ) {
      z.shutSince = null;
      continue;
    }
    if (z.shutSince == null) z.shutSince = G.clock;
    const gone = G.clock - z.shutSince;
    if (!z.friendAsked && gone > R().friendsAfter * DAY) {
      z.friendAsked = true;
      const f = z.name ? friendFor(z) : null;
      if (f) {
        f.welfare = z;
        log(
          f,
          `${f.first} hasn't heard from ${z.first} all day. Going round to check on them.`,
          1,
          "welfare",
        );
      }
    }
    if (!z.policeAsked && gone > R().policeAfter * DAY) {
      z.policeAsked = true;
      const o = officerFor(z.home);
      if (o) {
        o.welfare = z.home;
        o.path = null;
        log(
          null,
          `A neighbour asked the police to check on ${z.name ? z.first : "whoever lives at " + z.home.name}: nobody has seen them for days. ${o.pname} is on the way.`,
          0,
          "welfare",
        );
      }
    }
  }
}
// the family member or friend who'd notice: alive, not already shut away from the world, closest bond first
function friendFor(z) {
  let best = null,
    bt = R().minTrust;
  for (const s of G.S) {
    if (s === z || !alive(s) || s.welfare || s.type !== "s") continue;
    const r = rel(s, z),
      fam = ["partner", "sibling", "parent", "child"].includes(r.k),
      t = r.t + (fam ? 30 : 0);
    if (t > bt) {
      bt = t;
      best = s;
    }
  }
  return best;
}
// the nearest officer who isn't busy
function officerFor(l) {
  let best = null,
    bd = 1e9;
  for (const o of G.ag) {
    if (o.type !== "p" || o.dead || o.held || o.welfare || o.inCar) continue;
    const d = Math.hypot(o.x - l.cx, o.y - l.cy);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}
// an officer on a welfare check walks there and goes in; true while it's in hand
function officerWelfare(o) {
  const l = o.welfare;
  if (!l) return false;
  if (inL(o, l)) {
    log(
      null,
      `${o.pname} let themselves into ${l.name} on a welfare check.`,
      0,
      "welfare",
    );
    o.welfare = null;
    o.path = null;
    return false;
  }
  if (!flowStep(o, l, RULES.police.walk)) {
    o.repT -= DT;
    if (o.repT <= 0 || !o.path) {
      o.repT = 2;
      o.path = pathTo(o, l);
      if (!o.path) {
        o.welfare = null;
        return false;
      }
    }
    follow(o, RULES.police.walk);
  }
  return true;
}

export { welfareTick, officerWelfare };
