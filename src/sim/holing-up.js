// Holing up: staying put wherever you are once getting home looks too dangerous.
//
// Every survivor has a haven (`s.haven`): the building they treat as their bolt hole. It starts as
// their home. Once things are bad for them (they're at least uneasy, and they've seen the dead
// recently or are badly frightened), they weigh up the trip back to their haven: how many of the
// dead are along the way and around it, whether it's dark, and how far it is. If that trip looks
// too risky and the building they're standing in is safe, they stay put: it becomes their new haven,
// and they rest, keep watch and potter there with whoever else is inside. People who hole up
// together get a little closer, which is how new groups that aren't family start.
//
// While things are bad, survivors are also risk-averse about everything else: supply runs favour
// places close to their haven, and they don't wander about outside for the sake of it.
//
// A haven away from home isn't for ever. Once they haven't seen the dead for a while, it's daylight,
// and the way home is clear, they head back. Homes are bolt holes, not prisons.
// All the numbers are in RULES.holeUp.
import { G } from "../state.js";
import { DAY, bid, ti } from "../core.js";
import { KNOW } from "./awareness.js";
import { RESK, access, inL, zInside, zNear } from "./movement.js";
import { alive, rel, trust } from "./people.js";
import { darkness, log, say } from "./time.js";
import { note } from "./journal.js";
import { nameOf } from "./looks.js";
import { RULES } from "../rules.js";

const R = RULES.holeUp;
const HOUR = DAY / 24;

const haven = (s) => s.haven || s.home;

// Are things bad for this survivor right now? They have to sense something is wrong, and either
// have seen the dead lately or be badly frightened.
const spooked = (s) =>
  KNOW(s) >= 1 &&
  (G.clock - (s.zSeenT ?? -1e9) < R.spookedHours * HOUR || s.fear >= R.fearAt);

// How risky the trip from where s is to place l looks: the dead seen along the straight line there
// and around the place itself, made worse by darkness and by distance.
function tripRisk(s, l) {
  const dx = l.cx - s.x,
    dy = l.cy - s.y,
    d = Math.hypot(dx, dy),
    n = Math.max(1, Math.round(d / R.sampleEvery));
  let z = zNear(l.cx, l.cy, R.sampleRadius);
  for (let i = 1; i < n; i++)
    z += zNear(s.x + (dx * i) / n, s.y + (dy * i) / n, R.sampleRadius);
  return (
    z * (1 + darkness() * R.darkness) + (d / R.distanceScale) * (1 + darkness())
  );
}

// The building s is standing in, if any (fields and parks don't count as shelter).
function hereL(s) {
  const b = bid[ti(s)];
  if (b < 0) return null;
  const l = G.L[b];
  return l && !["field", "park", "place"].includes(l.kind) ? l : null;
}

const safeHere = (l) =>
  zInside(l) === 0 && zNear(l.cx, l.cy, R.safeRadius) < R.safeZombies;

// Who else is sheltering in l: named survivors first, then a count of townsfolk.
function company(s, l) {
  const named = G.S.filter((o) => o !== s && alive(o) && inL(o, l));
  let civs = 0;
  const folk = [];
  for (const a of G.ag)
    if (a.type === "c" && !a.dead && inL(a, l)) {
      civs++;
      if (folk.length < R.namesInLog) folk.push(a);
    }
  return { named, civs, folk };
}

// "with Tom, Dave Hollis, Priya Shah and 3 others": survivors by first name, townsfolk in full
// (looks.js), so you can see who a new group is made of
function withWhom({ named, civs, folk }) {
  const bits = named.map((o) => o.first);
  for (const a of folk) bits.push(nameOf(a) || "a stranger");
  const rest = civs - folk.length;
  if (rest > 0) bits.push(rest === 1 ? "one other" : `${rest} others`);
  if (!bits.length) return "";
  return (
    " with " +
    (bits.length === 1
      ? bits[0]
      : bits.slice(0, -1).join(", ") + " and " + bits[bits.length - 1])
  );
}

// Called at the start of every rethink: decide whether to stay put here, or head back home.
function holeUp(s) {
  const h = haven(s);
  if (s.evac || s.goal?.kind === "evacuate") return;
  // going home once the coast is clear
  if (h !== s.home) {
    const calm =
      G.clock - (s.zSeenT ?? -1e9) > R.homeAfterQuietHours * HOUR &&
      darkness() < 0.3;
    if (calm && zInside(s.home) === 0 && tripRisk(s, s.home) < R.homeRisk) {
      s.haven = null;
      log(
        s,
        `${s.first} decided the streets were quiet enough to head back to ${s.home.name}.`,
        1,
        "holeup",
      );
      note(s, "headHome", { place: s.home.name });
      return;
    }
  }
  if (!spooked(s)) return;
  const l = hereL(s);
  if (!l || l === h || !safeHere(l)) return;
  // don't hop from one bolt hole to the next on every errand, unless the current one has fallen
  if (G.clock - (s.holedAt ?? -1e9) < R.settleHours * HOUR && zInside(h) === 0)
    return;
  // someone else's home is private: only stay in one you'd be let into, or one nobody lives in now
  if (RESK.has(l.kind) && !access(s, l)) return;
  if (tripRisk(s, h) < R.stayRisk && !(zInside(h) > 0)) return;
  s.haven = l === s.home ? null : l;
  s.holedAt = G.clock;
  const c = company(s, l);
  log(
    s,
    `${s.first} decided it wasn't safe to go back to ${h.name}, and is holing up at ${l.name}${withWhom(c)}.`,
    1,
    "holeup",
  );
  note(s, "holedUp", {
    place: l.name,
    home: h.name,
    o: c.named[0],
    alone: !c.named.length && !c.civs,
  });
  say(
    s,
    c.named.length || c.civs
      ? "We stay here. Nobody goes out there."
      : "I'm not going back out there.",
  );
  // sheltering together draws people closer
  for (const o of c.named) {
    const r = rel(s, o),
      ro = rel(o, s);
    if (r.k === "stranger") r.k = ro.k = "met";
    trust(s, o, R.togetherTrust);
    trust(o, s, R.togetherTrust);
  }
}

// How much a supply run to place l is worth, given the risk, while things are bad.
// Supplies at the haven itself are always fine.
// 1 = no change; smaller = less tempting.
// Food and water: they make do with what they have, and only go out once hunger or thirst bites.
function caution(s, l, key) {
  const h = haven(s);
  if (l === h || KNOW(s) < 1) return 1;
  // once they know it's bad out there, they ration rather than pop out for more
  if (key === "food" && s.hunger < R.goOutHungry) return 0;
  if (key === "water" && s.thirst < R.goOutHungry) return 0;
  if (!spooked(s)) return 1;
  const d = Math.hypot(l.cx - h.cx, l.cy - h.cy);
  return 1 / (1 + d / R.runDistanceScale);
}

export { haven, spooked, tripRisk, holeUp, caution, hereL };
