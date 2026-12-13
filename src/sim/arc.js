// The arc of an outbreak: four stages and the small things that fill the strange days.
//
// Nothing here is scheduled. Once an hour the town is counted and the stage moves on when the
// numbers say so: before (normal life, one sick man), strange days (a few of the dead walking,
// nobody sure what it is), the outbreak (the dead everywhere) and the aftermath (few left alive,
// holed up). Each change is a line in the log and a row in the report.
//
// In the strange days, small things add to people's unease: a neighbour nobody has seen since
// yesterday, a colleague who went home with a fever, sirens in the night. Every morning the uneasy
// make an early choice by character: keep the children home from school, do a big shop just in
// case, or laugh it off. Townsfolk who have seen something may head for the station and leave town.
//
// Light-detail townsfolk: leaving only applies to people who have seen it, who are never light
// for long, and the station trip goes through civWhere like any other trip.
import { story } from "./story.js";
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { pick } from "../core.js";
import { KNOW } from "./awareness.js";
import { recompute } from "./knowledge.js";
import { alive } from "./people.js";
import { inL } from "./movement.js";
import { considerLeaving } from "./fleeing.js";
import { dayNo, hour, log, say, stamp, stampAt } from "./time.js";

const R = RULES.arc;
const STAGES = [
  ["Before", ""],
  [
    "Strange days",
    "Strange days: something is going round. Most people put it down to a nasty bug.",
  ],
  [
    "The outbreak",
    "The outbreak: the dead are on the streets now, and the town starts to panic.",
  ],
  [
    "The aftermath",
    "The aftermath: the town has fallen. The last few are holed up wherever they could.",
  ],
];

function arcReset() {
  G.stage = 0;
  G.arcPos = 0;
  G.stages = [{ stage: 0, t: stampAt(0) }];
  G.pop0 = 0;
  G.townsfolk = new Set();
  G.missing = [];
  G.leftTown = 0;
  G.leftToday = 0;
}

const worry = (s, n) => {
  s.awBase = (s.awBase || 0) + n;
  recompute(s);
};
const awake = (s) => alive(s) && !s.sleeping;

function arcHour() {
  if (G.stage == null) arcReset();
  const h = Math.floor(hour()),
    d = dayNo();
  // count the town
  let living = 0,
    dead = 0;
  const now = new Set();
  for (const a of G.ag) {
    if (a.type === "z") dead++;
    else if (!a.name || alive(a)) living++;
    if (!a.name && (a.type === "c" || a.type === "i")) now.add(a);
  }
  if (!G.pop0) G.pop0 = living;
  // townsfolk gone since the last hour (turned, killed or left town), noticed by neighbours tomorrow
  for (const a of G.townsfolk)
    if (!now.has(a) && !a.left && a.home)
      G.missing.push({ home: a.home, day: d });
  G.townsfolk = now;
  // the stage
  const next =
    G.stage < 3 && living <= G.pop0 * R.aftermathShare
      ? 3
      : G.stage < 2 && dead >= G.pop0 * R.outbreakShare
        ? 2
        : G.stage < 1 && dead >= R.strangeAt
          ? 1
          : G.stage;
  // what tipped it, in a few words (shown when you hover over the arc bar)
  const lost = Math.max(0, G.pop0 - living),
    why = [
      "",
      `${dead} of the dead walking`,
      `${dead} of the dead walking: ${Math.round((100 * dead) / G.pop0)}% of the town`,
      `only ${Math.round((100 * living) / G.pop0)}% of the town still alive and well`,
    ];
  if (next > G.stage) {
    for (let k = G.stage + 1; k <= next; k++) {
      G.stages.push({ stage: k, t: stamp(), why: why[k] });
      log(null, STAGES[k][1], 0, "stage");
    }
    G.stage = next;
  }
  // how far along the arc the town is, smoothly: the stage plus how close it is to the next one
  const frac = [
    dead / R.strangeAt,
    dead / (G.pop0 * R.outbreakShare),
    lost / (G.pop0 * (1 - R.aftermathShare)),
    1 - living / Math.max(1, G.pop0 * R.aftermathShare),
  ][G.stage];
  // never slides back (the walking dead get put down, but the town has seen what it has seen)
  G.arcPos = Math.max(
    G.arcPos || 0,
    G.stage + Math.min(0.99, Math.max(0, frac || 0)),
  );
  if (G.stage === 0 || G.stage === 3) return;
  oddities(h, d);
  if (h === R.choiceHour) choices(d);
  if (h >= R.choiceHour && h <= R.fleeUntilHour) leavingTown(d);
  leaving();
}

// small things that make people uneasy
function oddities(h, d) {
  for (const s of G.S) {
    if (!awake(s) || KNOW(s) === 2) continue;
    s.oddDay = s.oddDay || {};
    // a neighbour not seen since yesterday (noticed in the morning)
    if (h >= 7 && h <= 10 && s.oddDay.missing !== d && inL(s, s.home)) {
      const m = G.missing.find(
        (m) =>
          m.day < d &&
          m.home !== s.home &&
          Math.hypot(m.home.cx - s.home.cx, m.home.cy - s.home.cy) <
            R.neighbourRange &&
          !(s.seenMissing || []).includes(m),
      );
      if (m) {
        s.oddDay.missing = d;
        (s.seenMissing = s.seenMissing || []).push(m);
        log(
          s,
          `${s.first} hasn't seen anyone at ${m.home.name} since yesterday. The curtains are still drawn.`,
          0,
          "odd",
        );
        say(s, "Funny. No sign of them next door.");
        worry(s, R.missingWorry);
      }
    }
    // a colleague gone home with a fever
    if (s.job && s.oddDay.sick !== d && inL(s, s.job)) {
      const c = G.ag.find((a) => a.type === "i" && !a.name && a.job === s.job);
      if (c) {
        s.oddDay.sick = d;
        log(
          s,
          `Someone at ${s.job.name} went home with a fever. ${s.first} heard it was a bite.`,
          0,
          "odd",
        );
        worry(s, R.sickColleagueWorry);
      }
    }
  }
  // sirens in the night
  if (h >= 22 || h < 5)
    for (const v of G.V) {
      if (v.kind !== "police" || !v.driver || !(v.spd > 1)) continue;
      for (const s of G.S) {
        if (!alive(s) || KNOW(s) === 2 || s.oddDay.siren === d) continue;
        if (Math.hypot(v.x - s.x, v.y - s.y) > R.sirenRange) continue;
        s.oddDay.siren = d;
        log(s, `${s.first} heard sirens in the night.`, 0, "odd");
        worry(s, R.sirenWorry);
      }
    }
}

// each morning, the uneasy decide what to do about it, by character
function choices(d) {
  const homes = new Map();
  for (const s of G.S)
    if (alive(s) && s.ageGroup === "adult" && KNOW(s) >= 1) {
      const b = homes.get(s.hh);
      if (!b || s.aw > b.aw) homes.set(s.hh, s);
    }
  for (const s of homes.values()) {
    const kids = G.S.filter(
      (o) => alive(o) && o.hh === s.hh && o.ageGroup === "child",
    );
    if (KNOW(s) === 2) continue;
    if (kids.length && s.aw >= R.keepHomeAt && G.stage === 1) {
      for (const k of kids) k.keptHome = d;
      log(
        s,
        `${s.first} kept ${kids.map((k) => k.first).join(" and ")} home from school today. Just to be safe.`,
        1,
        "choice",
      );
      say(s, "No school today. Don't argue.");
    } else if (
      G.stage === 1 &&
      s.stubbornness >= R.laughOffStubborn &&
      s.wits <= R.laughOffWits
    ) {
      worry(s, -R.laughOffDrop);
      log(
        s,
        `${s.first} laughed it off: "It's just something going round."`,
        0,
        "choice",
      );
      say(s, pick(["Everyone's overreacting.", "It's just the flu."]));
    } else if (
      s.selfPreservation >= R.stockUpSelfPres ||
      s.wits >= R.stockUpWits
    ) {
      s.stockUp = d;
      log(s, `${s.first} is doing a big shop, just in case.`, 0, "choice");
    }
  }
}

// any daytime hour, a household may decide to get out to the countryside (fleeing.js)
function leavingTown(d) {
  const homes = new Map();
  for (const s of G.S)
    if (alive(s) && s.ageGroup === "adult") {
      const b = homes.get(s.hh);
      if (!b || s.aw > b.aw) homes.set(s.hh, s);
    }
  for (const s of homes.values()) considerLeaving(s, d);
}

// townsfolk who have seen it head for the station and leave town
function leaving() {
  const st = G.L.find((l) => l.kind === "station");
  if (!st) return;
  for (const a of G.ag) {
    if (a.type !== "c" || a.name || a.left) continue;
    if (a.leaving && inL(a, st)) {
      a.left = true;
      a.dead = true; // off the map, not killed
      G.leftTown++;
      G.leftToday++;
    } else if (!a.leaving && a.aw && random() < R.leaveChance) {
      a.leaving = st;
      story(a, "Decided to get out of town on the train."); // story.js
    }
  }
  if (Math.floor(hour()) === 21 && G.leftToday) {
    log(
      null,
      `${G.leftToday} ${G.leftToday === 1 ? "person" : "people"} caught a train out of town today.`,
      0,
      "leave",
    );
    G.leftToday = 0;
  }
}

function arcReport() {
  return (G.stages || []).map((x) => ({
    name: STAGES[x.stage][0],
    t: x.t.replace(/^D(\d+)/, "Day $1"),
    why: x.why || "",
  }));
}

export { arcReset, arcHour, arcReport, STAGES };
