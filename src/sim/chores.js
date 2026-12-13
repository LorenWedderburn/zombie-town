// Everyday chores and hygiene: homes get dirty, people get grubby, and households share out the
// work of keeping on top of it. Living in filth too long wears people down.
//
// People: grime (0 to 100) builds through the day, faster out and about and after a fight. A wash
// (the bath or shower at home) clears it; teeth get brushed morning and night. Being filthy for
// hours on end makes them miserable.
//
// Homes (wherever named survivors live or are holed up): mess builds from the people living there
// and every meal eaten in (dirty dishes, the bin filling up). Food going off in the cupboards adds
// a stink until someone clears it out. A body lying near the house is the worst: the smell and the
// flies, until someone steels themselves to drag it away (grim work: it adds dread).
//
// Chores are options in think() for whoever is at home: wash up, empty the bins, clear out spoiled
// food, give the place a clean, drag a body away, wash, brush teeth. Each is worth more the worse
// things are, and more to whoever has done the fewest chores in the household lately (so the
// work gets shared round), to the caring, and less to children (light jobs only) and the
// frightened. One person takes on each job at a time.
//
// Once an hour: someone at home in a filthy house, or filthy themselves, for too long gets more and
// more miserable (dread), says so, and may snap at a housemate who never lifts a finger.
//
// Light-detail townsfolk: not affected (named survivors and the places they live only).
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { DAY, W, pick } from "../core.js";
import { alive, trust } from "./people.js";
import { inL, los } from "./movement.js";
import { hour, log, say } from "./time.js";

const R = RULES.chores;
const HOUR = DAY / 24;
const hereL = (s) =>
  s.haven && inL(s, s.haven) ? s.haven : inL(s, s.home) ? s.home : null;
const housemates = (s, l) =>
  G.S.filter((o) => alive(o) && (o.haven || o.home) === l);

// the jobs: what they're for, which furniture they're done at, how long they take (seconds)
const JOBS = {
  washup: {
    at: "cook",
    for: [6, 12],
    txt: "Washing up",
    line: "washed up",
    kid: false,
  },
  bins: {
    at: "cook",
    for: [4, 8],
    txt: "Taking the bins out",
    line: "took the bins out",
    kid: true,
  },
  spoiled: {
    at: "cook",
    for: [5, 10],
    txt: "Clearing out food that's gone off",
    line: "cleared out the food that had gone off",
    kid: false,
  },
  clean: {
    at: "sit",
    for: [10, 18],
    txt: "Cleaning the house",
    line: "gave the place a clean",
    kid: false,
  },
  wash: {
    at: "wash",
    for: [6, 10],
    txt: "Having a wash",
    line: null,
    kid: true,
  },
  teeth: {
    at: "wash",
    for: [2, 3],
    txt: "Brushing teeth",
    line: null,
    kid: true,
  },
  body: {
    at: null,
    for: [10, 16],
    txt: "Dragging a body away from the house",
    line: null,
    kid: false,
  },
};

// mess a place picks up, worked out once an hour (and from meals as they happen)
function placeState(l) {
  if (!l.chore) l.chore = { mess: 0, dishes: 0, bins: 0, rot: 0 };
  return l.chore;
}

// a meal eaten at home: a dirty plate, and something in the bin
function ateAt(s) {
  const l = hereL(s);
  if (!l) return;
  const c = placeState(l);
  c.dishes += 1;
  c.bins += R.binPerMeal;
}

// food that went off in a lived-in home's cupboards (items.js spoilDay)
function rotted(l, n) {
  if (!G.S.some((o) => alive(o) && (o.haven || o.home) === l)) return;
  placeState(l).rot += n;
}

// a body lying close to the house
function bodyNear(l) {
  if (!G.corpses || !G.corpses.length) return null;
  let best = null,
    bd = R.bodyNear;
  for (const c of G.corpses) {
    const d = Math.hypot(c.x - l.cx, c.y - l.cy);
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

// how bad a place is right now, 0 to 100 (mess, dishes, a full bin, rot, a body outside)
function squalor(l) {
  const c = placeState(l);
  return Math.min(
    100,
    c.mess +
      c.dishes * R.perDish +
      Math.max(0, c.bins - R.binFull) * R.perBin +
      c.rot * R.perRot +
      (bodyNear(l) ? R.bodySqualor : 0),
  );
}

// once an hour: places get messier, people grubbier, and living in it wears them down
function choresHour() {
  const done = new Set();
  for (const s of G.S) {
    if (!alive(s)) continue;
    s.grime = Math.min(
      100,
      (s.grime || 0) +
        (s.sleeping ? R.grimeAsleep : hereL(s) ? R.grimeHome : R.grimeOut) +
        (s.fear > 50 ? R.grimeFright : 0),
    );
    const l = s.haven || s.home;
    if (l && !done.has(l)) {
      done.add(l);
      const c = placeState(l);
      c.mess = Math.min(
        100,
        c.mess + R.messPerPerson * housemates(s, l).length,
      );
    }
  }
  // living in filth
  for (const s of G.S) {
    if (!alive(s) || s.sleeping) continue;
    const l = hereL(s);
    const bad =
      (l && squalor(l) >= R.squalidAt) || (s.grime || 0) >= R.filthyAt;
    s.squalidH = bad
      ? (s.squalidH || 0) + 1
      : Math.max(0, (s.squalidH || 0) - 2);
    if (s.squalidH < R.miserableAfter) continue;
    s.dread = Math.min(RULES.dread.most, (s.dread || 0) + R.dreadPerHour);
    const d = Math.floor(G.clock / DAY);
    if (s.squalorDay === d) continue;
    s.squalorDay = d;
    const why =
      l && bodyNear(l)
        ? "the smell from the body outside"
        : l && placeState(l).rot > 0
          ? "the stink of food gone off"
          : (s.grime || 0) >= R.filthyAt
            ? "not having had a proper wash in days"
            : "living in this mess";
    log(s, `${s.first} is sick of ${why}.`, 0, "squalor");
    say(
      s,
      pick([
        "I can't live like this.",
        "This place is disgusting.",
        "Will someone please clean up?",
      ]),
    );
    // ...and takes it out on a housemate who never lifts a finger
    if (l) {
      const slack = housemates(s, l)
        .filter((o) => o !== s && o.ageGroup !== "child")
        .sort((a, b) => (a.choreN || 0) - (b.choreN || 0))[0];
      if (slack && (s.choreN || 0) - (slack.choreN || 0) >= R.slackerGap) {
        trust(s, slack, -R.slackerTrust);
        log(
          s,
          `${s.first} snapped at ${slack.first} for never lifting a finger round ${l.name}.`,
          1,
          "squalor",
        );
      }
    }
  }
}

// chore options in think(), for someone at home (or where they're holed up)
function choreOptions(s, scared, opts) {
  const l = hereL(s);
  if (!l || !l.furn || !l.furn.length) return;
  const c = placeState(l);
  const kid = s.ageGroup === "child";
  const mates = housemates(s, l);
  const avg =
    mates.reduce((t, o) => t + (o.choreN || 0), 0) / Math.max(1, mates.length);
  const share = Math.max(0.3, 1 + (avg - (s.choreN || 0)) * R.fairShare);
  const mul = share * (1 + (s.care || 0) * R.perCare) * (scared ? R.scared : 1);
  const h = hour();
  const add = (job, need) => {
    if (need <= 0) return;
    if (kid && !JOBS[job].kid) return;
    const by = l.choreBy && l.choreBy[job];
    if (by && by !== s && alive(by) && by.goal && by.goal.kind === "chore")
      return;
    opts.push({
      kind: "chore",
      b: l,
      job,
      act: JOBS[job].at,
      v: R.weight * need * mul,
    });
  };
  add("washup", Math.min(1, c.dishes / R.dishesFull));
  add("bins", c.bins >= R.binFull ? 1 : 0);
  add("spoiled", c.rot > 0 ? 1 : 0);
  add("clean", c.mess >= R.cleanAt ? c.mess / 100 : 0);
  add("wash", (s.grime || 0) >= R.washAt ? (s.grime || 0) / 100 + 0.3 : 0);
  const morning = h >= 6 && h < 9,
    night = h >= 21 || h < 1;
  if (
    (morning || night) &&
    s.teethAt !== (morning ? "am" : "pm") + Math.floor(G.clock / DAY)
  )
    add("teeth", 0.8);
  // a body outside: only grown-ups who have the stomach for it
  const body = bodyNear(l);
  if (body && !kid && !scared && (s.bravery ?? 5) >= R.bodyBravery)
    opts.push({
      kind: "chore",
      job: "body",
      corpse: body,
      tile: Math.floor(body.y) * W + Math.floor(body.x),
      home: l,
      v: R.weight * R.bodyNeed * mul,
    });
}

// when they set off to do it
function choreChosen(s, o) {
  const l = o.b || o.home;
  l.choreBy = l.choreBy || {};
  l.choreBy[o.job] = s;
  s.status = JOBS[o.job].txt;
}

// there: do it (it takes a little while, shown as their status)
function choreArrive(s, g) {
  const job = g.job,
    J = JOBS[job],
    l = g.b || g.home;
  s.actT = J.for[0] + random() * (J.for[1] - J.for[0]);
  s.status = J.txt;
  const c = placeState(l);
  s.choreN = (s.choreN || 0) + 1;
  s.choreLast = G.clock;
  if (job === "washup") c.dishes = 0;
  else if (job === "bins") c.bins = 0;
  else if (job === "spoiled") c.rot = 0;
  else if (job === "clean") c.mess = Math.max(0, c.mess - R.cleanDoes);
  else if (job === "wash") {
    s.grime = 0;
    s.choreN -= 1; // looking after yourself isn't a household chore
  } else if (job === "teeth") {
    s.teethAt = (hour() < 12 ? "am" : "pm") + Math.floor(G.clock / DAY);
    s.choreN -= 1;
  } else if (job === "body") {
    const i = G.corpses.indexOf(g.corpse);
    if (i >= 0) G.corpses.splice(i, 1);
    G.corpseSeq = (G.corpseSeq || 0) + 1; // the screen redraws the bodies
    s.grime = Math.min(100, (s.grime || 0) + R.bodyGrime);
    s.dread = Math.min(RULES.dread.most, (s.dread || 0) + R.bodyDread);
    log(
      s,
      `${s.first} dragged ${g.corpse.who ? `what was left of ${g.corpse.who}` : "a body"} away from ${l.name}. ${pick(["Nobody else would.", "They had to stop twice to be sick.", "They didn't look at the face."])}`,
      1,
      "chore",
    );
    for (const o of housemates(s, l))
      if (o !== s && los(o, s)) trust(o, s, R.bodyThanks);
    s.goal = null;
    s.path = null;
    return;
  }
  if (J.line && random() < R.logChance)
    log(s, `${s.first} ${J.line} at ${l.name}.`, 0, "chore");
}

// for the survivor file: how clean they and their home are
function hygieneLine(s) {
  const g = s.grime || 0;
  const me =
    g < 25
      ? "clean"
      : g < 50
        ? "a bit grubby"
        : g < R.filthyAt
          ? "grubby"
          : "filthy";
  const l = s.haven || s.home;
  const q = l ? squalor(l) : 0;
  const place =
    q < 20
      ? "tidy"
      : q < 45
        ? "a bit of a mess"
        : q < R.squalidAt
          ? "messy"
          : "squalid";
  return `${me[0].toUpperCase() + me.slice(1)}; ${l ? l.name : "home"} is ${place}. Chores done: ${s.choreN || 0}.`;
}

export {
  JOBS,
  ateAt,
  rotted,
  choresHour,
  choreOptions,
  choreChosen,
  choreArrive,
  hygieneLine,
};
