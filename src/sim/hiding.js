// Hiding in place: when the dead get inside, not everyone runs or fights. Some hide: in the
// wardrobe, under the bed, in the bath behind the curtain, behind the counter. The strong may
// barricade themselves in. Then they keep very still and very quiet, and hope.
//
// The dead breaking through a barricade gives everyone inside the same choice, more likely to hide.
// Otherwise the choice comes at the moment they'd otherwise run, indoors, with one of the dead inside or at
// the door or window.
// Children, the elderly, the timid (low bravery, Cowardly) and the sneaky (sneaking skill) are the
// likeliest to hide; anyone with a loaded gun stands their ground instead. They pick the hiding
// place furthest from the dead that they can reach inside the building.
//
// Hidden, the dead only find them by stumbling right onto them (RULES.hiding.foundWithin), and a
// barricade holds a while even then. The jumpy (low nerve) may break cover and bolt. Once the
// building has been quiet for a bit they come out.
//
// Light-detail townsfolk: not affected (townsfolk who have seen it already shelter, step.js a.hide).
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { DT, W, bid, pick, ti } from "../core.js";
import { bfs, follow, zInside } from "./movement.js";
import { has } from "./people.js";
import { KNOW } from "./awareness.js";
import { note } from "./journal.js";
import { log } from "./time.js";

const R = RULES.hiding;
// where in a room someone can hide, and how it reads
const SPOTS = {
  wardrobe: "in the wardrobe",
  bed: "under the bed",
  hbed: "under a bed",
  cot: "behind the cot",
  bath: "in the bath, behind the curtain",
  cabinet: "behind a cabinet",
  counter: "behind the counter",
  desk: "under a desk",
  toilet: "in the toilet, door locked",
  sofa: "behind the sofa",
};

// how likely they are to hide rather than run, by character
function hideChance(s) {
  if (s.gun && s.inv.ammo > 0) return 0;
  let p =
    R.base +
    (5 - (s.bravery ?? 5)) * R.perBravery +
    ((s.skills && s.skills.sneaking) || 3) * R.perSneaking;
  if (s.ageGroup === "child") p += R.child;
  if (s.ageGroup === "elderly") p += R.elderly;
  if (has(s, "Cowardly")) p += R.cowardly;
  if (has(s, "Brave")) p -= R.brave;
  return Math.max(0, Math.min(R.most, p));
}

// the hiding place furthest from the dead that they can reach without passing it
function findSpot(s, l, z) {
  let best = null,
    bd = R.minFromDead;
  for (const f of l.furn || []) {
    if (!SPOTS[f.t]) continue;
    const d = Math.hypot(f.x + 0.5 - z.x, f.y + 0.5 - z.y);
    if (d > bd && Math.hypot(f.x + 0.5 - s.x, f.y + 0.5 - s.y) < R.reach) {
      bd = d;
      best = f;
    }
  }
  if (!best) return null;
  const t = best.y * W + best.x;
  const path = bfs(
    s.x,
    s.y,
    (c) =>
      bid[c] === l.id &&
      Math.abs((c % W) - best.x) + Math.abs(((c / W) | 0) - best.y) <= 1,
    undefined,
    R.reach * 2,
  );
  if (!path) return null;
  return { f: best, t, path };
}

// called where they'd otherwise run from one of the dead (survivor.js): true if they hide instead
function hideNow(s, z, kn) {
  if (s.hiding || s.busy > 0 || kn < 1 || s.inCar) return false;
  const here = bid[ti(s)];
  // indoors, with one of the dead inside too or right at the door or window
  if (here < 0 || !G.L[here] || !G.L[here].furn) return false;
  if (bid[ti(z)] !== here && Math.hypot(z.x - s.x, z.y - s.y) > R.atTheDoor)
    return false;
  if (G.clock < (s.hideRollT ?? -1e9) + R.rollGap) return false;
  s.hideRollT = G.clock;
  if (random() >= hideChance(s)) return false;
  return startHide(s, G.L[here], z);
}

// they've decided to hide: find somewhere and go
function startHide(s, l, z) {
  const sp = findSpot(s, l, z);
  if (!sp) return false;
  const bar =
    s.ageGroup !== "child" &&
    s.body &&
    s.body.strength >= R.barricadeStrength &&
    random() < R.barricadeChance;
  s.hiding = {
    l,
    where: SPOTS[sp.f.t],
    bar,
    in: false,
    since: G.clock,
    quietT: 0,
  };
  s.path = sp.path;
  s.goal = null;
  s.sleeping = false;
  s.guarding = false;
  s.status = "Hiding!";
  return true;
}

function endHide(s) {
  s.hiding = null;
  s.path = null;
  s.thinkT = 0;
}

// each tick while hiding: get there, keep still, and come out when it's quiet (or when found)
function hideTick(s, n) {
  const h = s.hiding;
  if (!h.in) {
    if (follow(s, R.dashSpeed)) {
      h.in = true;
      log(
        s,
        h.bar
          ? `${s.first} barricaded themselves into a room at ${h.l.name} and hid ${h.where}.`
          : `As the dead came into ${h.l.name}, ${s.first} hid ${h.where}.`,
        1,
        "hide",
      );
      note(s, "hid", { where: h.where, place: h.l.name });
    }
    s.status = "Hiding!";
    return true;
  }
  s.status = h.bar
    ? "Barricaded in, keeping quiet"
    : "Hiding " + h.where + ", keeping quiet";
  // the dead right on top of them: found (a barricade holds a while)
  if (
    n &&
    n[1] < R.foundWithin &&
    (!h.bar || random() < R.barricadeBreak * DT)
  ) {
    log(
      s,
      h.bar
        ? `The dead broke through ${s.first}'s barricade at ${h.l.name}.`
        : `One of the dead found ${s.first} ${h.where} at ${h.l.name}.`,
      1,
      "hide",
    );
    note(s, "found", { place: h.l.name });
    endHide(s);
    return false;
  }
  // the jumpy can't bear it and bolt
  if (
    n &&
    n[1] < R.panicWithin &&
    random() < (10 - (s.nerve ?? 5.5)) * R.panicPer * DT
  ) {
    log(s, `${s.first} couldn't stand it any more and broke cover.`, 1, "hide");
    endHide(s);
    return false;
  }
  // quiet for long enough (or hidden as long as anyone could): come out
  h.quietT = n || zInside(h.l) > 0 ? 0 : h.quietT + DT;
  if (h.quietT > R.quietFor || G.clock - h.since > R.longest) {
    log(s, `${s.first} crept out of hiding once it went quiet.`, 0, "hide");
    endHide(s);
    return false;
  }
  return true;
}

// the dead have just broken through the barricade at l (movement.js): everyone inside who knows
// what's coming may hide, more likely than usual (they heard it coming)
function breachHide(l, z) {
  for (const s of G.S) {
    if (s.type !== "s" || s.dead || s.hiding || s.inCar || s.busy > 0) continue;
    if (bid[ti(s)] !== l.id || KNOW(s) < 1) continue;
    s.sleeping = false;
    if (random() < Math.min(R.most, hideChance(s) + R.breach))
      startHide(s, l, z);
  }
}

// the dead don't see someone hidden unless they stumble right onto them (step.js)
const hiddenFrom = (b, a) =>
  b.hiding &&
  b.hiding.in &&
  Math.hypot(b.x - a.x, b.y - a.y) >= RULES.hiding.foundWithin;

export { breachHide, hideNow, hideTick, hiddenFrom };
