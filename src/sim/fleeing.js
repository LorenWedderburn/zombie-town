// Fleeing town early: in the strange days and the first days of the outbreak, some households
// pack up and get out to somewhere quiet in the countryside, before it's too late. Others won't go.
//
// Once a morning (arc.js choices), the most uneasy adult of each household in town weighs it up by
// character: looking after themselves (self-preservation) and children to protect push towards
// going; stubbornness, a wide circle of care (neighbours and friends they won't abandon) and a job
// people depend on (the hospital, the police, the surgery, the care home) hold them back. A stubborn
// member of the household can refuse outright. Fear tips it: someone who has seen the dead walk is
// far keener to go.
//
// If they go, they pick a house or farm out in the countryside well away from town, nobody dead
// nearby: "family out at ...". Everyone gets a key. The whole household waits at home while one of
// them fetches the car and drives them out; with no car, they walk out together. On arrival that
// place becomes home (the same as evacuating, mind.js arrive()).
//
// Light-detail townsfolk: not affected (townsfolk who have seen it already leave by train, arc.js).
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { DAY, W, pick, zone } from "../core.js";
import { KNOW } from "./awareness.js";
import { alive } from "./people.js";
import { inL, zNear } from "./movement.js";
import { giveKey } from "./keys.js";
import { pickCar } from "./vehicles.js";
import { log, say } from "./time.js";

const R = RULES.flee;
const inTown = (l) => zone[Math.floor(l.cy) * W + Math.floor(l.cx)] === 1;
const DUTY = new Set(["hospital", "police", "surgery", "carehome"]);

// how keen someone is to leave town, by character (positive = keen)
function keenness(s, kids) {
  return (
    (s.selfPreservation - 5) * R.selfPreservation +
    (kids ? R.kids : 0) +
    (s.aw - RULES.arc.keepHomeAt) * R.unease +
    (KNOW(s) === 2 ? R.seenIt : 0) +
    R.stageBoost[G.stage] -
    (s.stubbornness - 5) * R.stubbornness -
    (s.care || 0) * R.care -
    (s.job && DUTY.has(s.job.kind) ? R.duty : 0) +
    s.fleeMood * R.noise
  );
}

// somewhere quiet out in the country: a house or farm far enough from town, with nobody dead nearby
function refuge(s) {
  let best = null,
    bd = 1e9;
  for (const l of G.L) {
    if (l.kind !== "house" && l.kind !== "farmhouse") continue;
    if (inTown(l) || l.overrun) continue;
    const d = Math.hypot(l.cx - s.home.cx, l.cy - s.home.cy);
    if (d < R.minDistance || d > R.maxDistance) continue;
    if (zNear(l.cx, l.cy, R.quietWithin) > 0) continue;
    if (G.S.some((o) => o.home === l && o.hh !== s.hh)) continue;
    const sc = d + random() * R.pickSpread;
    if (sc < bd) {
      bd = sc;
      best = l;
    }
  }
  return best;
}

// how the refuge reads in the log: a farm by its name, a house by the nearest hamlet or village
function refugeName(l) {
  if (l.kind === "farmhouse") return l.name;
  let best = null,
    bd = 1e9;
  for (const p of G.L)
    if (p.kind === "place" && !inTown(p)) {
      const d = Math.hypot(p.cx - l.cx, p.cy - l.cy);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
  return best ? `${best.name} (${l.name})` : l.name;
}

// called from arc.js every daytime hour for each household's most uneasy adult (strange days, outbreak)
function considerLeaving(s, d) {
  if (s.fleeTo || s.evac || s.fleeDone || !inTown(s.home)) return false;
  if (G.stage < 1 || G.stage > R.lastStage) return false;
  // how they feel about it today (the same all day, so asking every hour doesn't add up)
  if (s.fleeMoodDay !== d) {
    s.fleeMoodDay = d;
    s.fleeMood = random() * 2 - 1;
  }
  const fam = G.S.filter((o) => alive(o) && o.hh === s.hh);
  if (fam.some((o) => o.evac || o.fleeDone)) return false;
  const kids = fam.some((o) => o.ageGroup === "child");
  const want = keenness(s, kids);
  if (want < R.at) {
    if (want >= R.at - R.talkedAbout && s.fleeTalk !== d) {
      s.fleeTalk = d;
      log(
        s,
        `${s.first} wondered aloud about getting out of town for a bit, then thought better of it.`,
        0,
        "choice",
      );
    }
    return false;
  }
  // a stubborn member of the household can refuse to go
  const no = fam
    .filter((o) => o !== s && o.ageGroup !== "child")
    .sort((a, b) => b.stubbornness - a.stubbornness)[0];
  if (no && no.stubbornness >= R.refuseStubborn && KNOW(no) < 2) {
    if (s.fleeRefused !== d) {
      s.fleeRefused = d;
      log(
        s,
        `${s.first} wanted to get the family out of town. ${no.first} wouldn't hear of it.`,
        1,
        "choice",
      );
      say(
        no,
        pick([
          "We're not running from a bug.",
          "This is our home. We're staying.",
        ]),
      );
    }
    return false;
  }
  const l = refuge(s);
  if (!l) return false;
  for (const o of fam) {
    giveKey(o, l);
    o.fleeWith = s;
    o.fleeDone = true;
  }
  s.fleeTo = l;
  s.fleeDone = true;
  s.fleeAt = G.clock;
  const car = pickCar(s);
  s.drivesFlee = !!car;
  const away = fam.filter((o) => !inL(o, s.home));
  log(
    s,
    `The ${s.sur} household is leaving town, for family out at ${refugeName(l)}. ${away.length ? `First everyone has to get home (${away.map((o) => o.first).join(", ")}), then ` : ""}${car ? `${s.first} will drive them out` : "they'll walk it"}.`,
    1,
    "evacuate",
  );
  say(
    s,
    pick(["Pack a bag. We're going.", "Just for a few days. Get your coat."]),
  );
  return true;
}

// options in think(): the one leading drives (or walks) to the refuge; the rest wait at home for the
// car, or follow on foot if there isn't one ("follow": think() stops there)
function fleeOption(s) {
  const h = s.fleeWith;
  if (!h) return null;
  const to = h.fleeTo;
  if (!to || s.evac || h.dead || !alive(h)) {
    s.fleeWith = null;
    return null;
  }
  // a day on and still not there (no way through, or the car never came): give it up
  if (G.clock - h.fleeAt > (R.giveUpHours * DAY) / 24) {
    if (h === s)
      log(s, `${s.first} gave up on getting out to ${to.name}.`, 1, "evacuate");
    arrivedOut(s);
    return null;
  }
  // first everyone gets home, so they can go together
  if (!h.fleeGo) {
    const fam = G.S.filter((o) => alive(o) && o.fleeWith === h);
    if (fam.every((o) => inL(o, o.home))) h.fleeGo = true;
    else if (s.inCar) return null;
    else return { kind: "home", b: s.home, act: "sit", v: R.weight };
  }
  if (h === s) return { kind: "evacuate", b: to, v: R.weight };
  // on foot: everyone falls in behind the one leading, and they walk out together
  if (!h.drivesFlee) {
    if (s.lead !== h) {
      s.goal = { kind: "escort", p: h };
      s.lead = h;
      s.path = null;
      s.status = `Walking out of town with ${h.first}`;
    }
    return "follow";
  }
  // waiting for the car
  if (inL(s, s.home) && !s.inCar)
    return { kind: "home", b: s.home, act: "sit", v: R.weight };
  return null;
}

// the one leading has arrived on foot: everyone who walked with them lives here now too
function walkedIn(s, b) {
  for (const o of G.S)
    if (o !== s && o.lead === s && o.fleeWith === s && alive(o)) {
      o.home = b;
      o.haven = null;
      o.evac = true;
      o.lead = null;
      o.goal = null;
      o.thinkT = 0;
      arrivedOut(o);
    }
}

// once they've arrived (or given up)
function arrivedOut(s) {
  s.fleeTo = null;
  s.fleeWith = null;
  s.drivesFlee = false;
  s.fleeGo = false;
}

export { considerLeaving, fleeOption, arrivedOut, walkedIn };
