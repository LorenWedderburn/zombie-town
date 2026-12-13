// Sounds: what the dead (and the living) hear, and how the dead bunch into hordes.
//
// Every noisy thing someone does makes a sound with its own reach (RULES.sounds.reach): talking is
// quiet, a scream carries further, breaking in or smashing glass further still, and a gunshot
// furthest of all. Moving cars draw the dead as well (step.js, RULES.zombies.hearCars).
//   - The dead inside the reach turn and shamble towards where the sound came from, and keep going
//     until they get there or lose interest (RULES.sounds.followFor).
//   - A survivor who hears another survivor (talking, screaming, shooting) while alone and frightened
//     may make for that building to find them: mind.js asks regroup().
//
// Hordes: each of the dead has a pull towards others of its kind (`z.herd`, 0 to 1, drawn when it
// first moves). When it stops swaying and shuffles on, a strongly herding one heads for the dead it
// can see nearby, so they bunch up over time; a weakly herding one wanders off alone, and some never
// join at all. One that sees someone moans, and the dead close by follow it, so a horde moves together.
//
// Light detail (once Session 7 exists): sounds only reach the dead and survivors in full detail;
// townsfolk in light detail neither make nor hear them.
import { G } from "../state.js";
import { W, bid, dist, rnd, zone } from "../core.js";
import { KNOW } from "./awareness.js";
import { each } from "./movement.js";
import { alive } from "./people.js";
import { log } from "./time.js";
import { BOOK, note } from "./journal.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { wake } from "./sleep.js";

const R = RULES.sounds;

// A sound of `kind` at (x, y), made by `by` (a survivor, or nobody).
function sound(x, y, kind, by = null) {
  const r = R.reach[kind] || 6;
  each(x, y, r, (z) => {
    if ((z.x - x) ** 2 + (z.y - y) ** 2 >= r * r) return;
    if (z.type === "z") {
      if (z.dead || z.held || z.jail) return;
      z.a = Math.atan2(y - z.y, x - z.x) + rnd(-0.3, 0.3);
      z.heardAt = {
        x,
        y,
        until:
          G.clock +
          Math.max(
            R.followFor,
            Math.sqrt((z.x - x) ** 2 + (z.y - y) ** 2) * R.followPerTile,
          ),
      };
      z.idle = false;
    } else if (z.type === "s" && z.sleeping && RULES.sleep.wokenBy[kind]) {
      wake(z, kind); // a scream, a gunshot or breaking glass wakes anyone in reach (sleep.js)
    } else if (
      by &&
      by !== z &&
      z.type === "s" &&
      alive(z) &&
      by.type === "s" &&
      !z.sleeping &&
      R.carries[kind]
    ) {
      // a survivor hearing another survivor
      const b = bid[Math.floor(y) * W + Math.floor(x)];
      const l = b >= 0 ? G.L[b] : null;
      if (!l || ["field", "park", "place"].includes(l.kind)) return;
      if (z.heardS && z.heardS.l === l && G.clock - z.heardS.t < R.heardFor)
        return;
      z.heardS = { l, by: by.id, t: G.clock, kind };
    }
  });
}

// Where an idle zombie with nothing to chase is heading, if anywhere. Returns true if it set a.a.
function zombieDrift(a) {
  if (a.heardAt) {
    if (G.clock > a.heardAt.until || dist(a, a.heardAt) < 1.5) a.heardAt = null;
    else {
      a.a = Math.atan2(a.heardAt.y - a.y, a.heardAt.x - a.x) + rnd(-0.4, 0.4);
      return true;
    }
  }
  return false;
}

// A zombie that has stood swaying a while and shuffles on: towards others of its kind, or off alone.
function herdTurn(a) {
  if (a.herd == null) a.herd = random() < R.loners ? 0 : random();
  if (a.herd === 0 || random() > a.herd * R.join) return;
  let sx = 0,
    sy = 0,
    n = 0;
  each(a.x, a.y, R.herdSight, (b) => {
    if (b === a || b.type !== "z" || b.dead || b.jail) return;
    const d2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    if (d2 > R.herdSight ** 2 || d2 < R.herdClose ** 2) return;
    sx += b.x;
    sy += b.y;
    n++;
  });
  if (n) a.a = Math.atan2(sy / n - a.y, sx / n - a.x) + rnd(-0.3, 0.3);
}

// A zombie that has seen someone moans; the dead close by follow (a horde moves together).
function moan(a) {
  if (G.clock - (a.moanT || -99) < R.moanGap) return;
  a.moanT = G.clock;
  each(a.x, a.y, R.reach.moan, (b) => {
    if (b === a || b.type !== "z" || b.dead || b.held || b.jail || b.chase)
      return;
    if ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 > R.reach.moan ** 2) return;
    if (random() > (b.herd ?? 0.5)) return; // loners pay no heed
    b.heardAt = { x: a.x, y: a.y, until: G.clock + R.followFor };
    b.idle = false;
  });
}

// Survivor `s` heard another survivor: if they're alone and it's bad out, that building is worth
// making for. Returns the building, or null.
function regroup(s) {
  const h = s.heardS;
  if (!h || G.clock - h.t > R.heardFor || KNOW(s) < 1) return null;
  if (bid[Math.floor(s.y) * W + Math.floor(s.x)] === h.l.id) return null;
  for (const o of G.S)
    if (o !== s && alive(o) && dist(o, s) < R.aloneRange) return null;
  if (dist(s, { x: h.l.cx, y: h.l.cy }) > R.regroupRange) return null;
  if (!h.logged) {
    h.logged = true;
    const by = G.S[h.by];
    log(
      s,
      `${s.first} heard ${R.heardAs[h.kind]} from ${h.l.name} and made for it, hoping for company.`,
      0,
      "regroup",
    );
    note(s, "heardSomeone", { place: h.l.name, kind: h.kind, o: by });
  }
  return h.l;
}

Object.assign(BOOK, {
  heardSomeone: (s, t, { place, kind }) => [
    `Heard ${R.heardAs[kind]} from ${place}. Went to find them.`,
    "hope",
    2,
    ["Anyone. I just don't want to be on my own.", "Please be people. Please."],
  ],
});

// Out in the countryside, with nothing closer to go for, the dead drift towards the glow and hum of
// the nearest town or village (RULES.sounds.townPull). Every town and village has a school, so
// those stand for where people are. Only out in the open: the dead never leave a building by
// themselves. Returns true if it turned them.
function townPull(a) {
  const T = R.townPull,
    c = Math.floor(a.y) * W + Math.floor(a.x);
  a.pulled = zone[c] !== 1 && bid[c] < 0; // out in the countryside (shorter pauses at night)
  if (!a.pulled || random() >= T.chance) return false;
  if (!G.popC || G.popC.run !== G.L)
    G.popC = Object.assign(
      G.L.filter((l) => l.kind === "school").map((l) => [l.cx, l.cy]),
      { run: G.L },
    );
  let best = null,
    bd = Infinity;
  for (const [x, y] of G.popC) {
    const d = (x - a.x) ** 2 + (y - a.y) ** 2;
    if (d < bd) {
      bd = d;
      best = [x, y];
    }
  }
  if (!best) return false;
  a.a = Math.atan2(best[1] - a.y, best[0] - a.x) + rnd(-T.jitter, T.jitter);
  return true;
}

export { sound, zombieDrift, herdTurn, moan, regroup, townPull };
