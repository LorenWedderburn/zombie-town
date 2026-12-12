// Mauling: when several of the dead reach someone at once, they can get hold of them.
//
// Not every attack is a single bite. When two or more of the dead are on someone together
// (RULES.mauling), they may pin them: the more of them, the likelier. Someone pinned can't move and
// screams (sounds.js), which draws more in. Every second held, they may be bitten (and wrench free,
// bitten), torn apart (worse the more there are), or break free (likelier if Brave or an Athlete).
//
// Survivors close by who care about them (family, a close friend, someone whose life they saved)
// may run in to drag them out or fight the dead off. Rescuers risk a bite or being grabbed
// themselves, and may have to give up. Those who could have helped and hung back are remembered for
// it. Every grab is kept in G.maulings for the report.
//
// Light detail (once Session 7 exists): only named survivors are pinned and rescued; townsfolk are
// bitten as before.
import { helpBravery } from "./character.js";
import { G } from "../state.js";
import { DT, dist, pick, ti } from "../core.js";
import { bfs, each, follow, los, slide } from "./movement.js";
import { FAMILY, alive, has, rel, trust } from "./people.js";
import { dayNo, log, say, stamp } from "./time.js";
import { BOOK, note } from "./journal.js";
import { remember, remembers } from "./memories.js";
import { sound } from "./sounds.js";
import { infect, turn, credit } from "./social.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";

const R = RULES.mauling;

// the dead within reach of someone, not counting any already put down
function onThem(v) {
  const out = [];
  each(v.x, v.y, R.packRange, (z) => {
    if (z.type === "z" && !z.dead && !z.jail && dist(z, v) < R.packRange)
      out.push(z);
  });
  return out;
}

// How much each of the dead on them counts for: more for the frail.
function weight(v) {
  return v.age >= R.frailAge || v.age < R.childAge ? R.frailWeight : 1;
}

// Called when one of the dead attacks named survivor `v`. True if they got hold of them instead.
function tryGrab(v) {
  if (v.pinned || v.inCar) return !!v.pinned;
  const pack = onThem(v);
  // A frail old person (or, once there are any, a child) can be held by just one.
  const w = weight(v);
  if (pack.length * w < R.packMin) return false;
  let p = R.grab + R.grabEach * (pack.length * w - R.packMin);
  if (has(v, "Athlete") || has(v, "Brave")) p *= R.agile;
  if (random() >= p) return false;
  v.pinned = { t: G.clock, rescuers: [], hung: [], passed: [], start: stamp() };
  v.goal = null;
  v.path = null;
  v.sleeping = false;
  v.status = "Pinned down!";
  log(
    v,
    pack.length === 1
      ? `One of the dead got hold of ${v.first}, and ${v.first} wasn't strong enough to throw it off.`
      : `${pack.length} of the dead got hold of ${v.first} and dragged them down.`,
    0,
    "pinned",
  );
  say(v, pick(["Get off me! GET OFF!", "Help! HELP ME!", "No no no no—"]));
  note(v, "pinned", { n: pack.length });
  sound(v.x, v.y, "scream", v);
  callForHelp(v);
  return true;
}

// Who sees it, and who runs in.
function callForHelp(v) {
  for (const s of G.S) {
    if (s === v || !alive(s) || s.sleeping || s.pinned || s.inCar) continue;
    if (
      v.pinned.rescuers.includes(s.id) ||
      v.pinned.hung.includes(s.id) ||
      v.pinned.passed.includes(s.id)
    )
      continue;
    const r = rel(s, v),
      d = dist(s, v),
      kin = FAMILY.includes(r.k);
    // family know the voice and come at a scream they can't see; others have to see it
    if (!(kin ? d <= R.rescueHear : d <= R.rescueSight && los(s, v))) continue;
    const close = kin || r.t >= R.rescueTrust || remembers(s, v, "saved");
    let go =
      (close ? R.rescue : R.rescueStranger) +
      (FAMILY.includes(r.k) ? R.rescueFamily : 0) +
      (has(s, "Brave") ? R.rescueBrave : 0) +
      (s.gun && s.inv.ammo > 0 ? R.rescueArmed : 0);
    if (has(s, "Cowardly")) go *= R.rescueCowardly;
    go *= helpBravery(s);
    if (random() < go) {
      s.rescuing = v;
      s.goal = null;
      s.path = null;
      v.pinned.rescuers.push(s.id);
      log(s, `${s.first} ran in to pull ${v.first} out.`, 1, "rescueTry");
      say(s, `Hold on, ${v.first}! I'm coming!`);
    } else if (!close) {
      v.pinned.passed.push(s.id); // a stranger who didn't go in: no grudge
    } else {
      v.pinned.hung.push(s.id);
      log(
        s,
        `${s.first} saw the dead drag ${v.first} down, and couldn't make themselves go.`,
        1,
        "hungBack",
      );
      note(s, "hungBack", { o: v });
    }
  }
}

// Each tick for a pinned survivor. True while they're pinned (they do nothing else).
function pinnedTick(v) {
  const p = v.pinned;
  if (!p) return false;
  const pack = onThem(v);
  v.status = "Pinned down!";
  if (!pack.length)
    return free(v, "got loose as the dead around them fell away");
  if (random() < R.screamEvery * DT) {
    sound(v.x, v.y, "scream", v);
    say(v, pick(["HELP!", "Please!", "Somebody!"]));
    callForHelp(v); // anyone new who hears it and comes in sight
  }
  const n = pack.length * weight(v);
  if (random() < R.tearEach * (n - 1) * DT) {
    record(v, "torn apart");
    for (const id of p.hung) {
      const s = G.S[id];
      if (s && alive(s)) note(s, "watchedDie", { o: v });
    }
    turn(v, "was dragged down and torn apart, and rose again");
    return true;
  }
  if (random() < R.biteEach * n * DT) {
    record(v, "bitten, and wrenched free");
    v.pinned = null;
    log(
      v,
      `${v.first} wrenched free of the dead, but not before they bit.`,
      0,
      "bite",
    );
    infect(v);
    return false;
  }
  const breakP =
    (R.breakFree *
      (has(v, "Brave") || has(v, "Athlete") ? R.breakFreeAgile : 1)) /
    n;
  if (random() < breakP * DT) return free(v, "fought their way free");
  return true;
}

function free(v, how) {
  const p = v.pinned;
  v.pinned = null;
  record(v, how, p);
  log(v, `${v.first} ${how}.`, 0, "freed");
  note(v, "freedPin", { how });
  // whoever hung back is remembered for it
  for (const id of p.hung) {
    const s = G.S[id];
    if (s && alive(s) && alive(v)) {
      remember(v, s, "abandoned");
      trust(v, s, R.hungBackTrust);
    }
  }
  return false;
}

function record(v, outcome, p = v.pinned) {
  if (!p) return;
  (G.maulings = G.maulings || []).push({
    who: v.id,
    at: p.start,
    day: dayNo(),
    outcome,
    rescuers: [...p.rescuers],
    hung: [...p.hung],
    savedBy: p.savedBy ?? null,
  });
}

// Each tick for a survivor running in to help. True while they're at it.
function rescueTick(s) {
  const v = s.rescuing;
  if (!v) return false;
  if (!v.pinned || v.type !== "s" || v.gone) {
    s.rescuing = null;
    s.path = null;
    return false;
  }
  if (dist(s, v) > R.reachThem) {
    if (los(s, v)) {
      s.a = Math.atan2(v.y - s.y, v.x - s.x);
      slide(s, R.runIn);
      s.path = null;
    } else {
      // round walls and through doors towards the screaming
      if (!s.path || !s.path.length) {
        const vt = ti(v);
        s.path = bfs(s.x, s.y, (c) => c === vt) || [];
        if (!s.path.length) {
          s.rescuing = null; // no way through to them
          return false;
        }
      }
      follow(s, R.runIn);
    }
    s.status = `Running to ${v.first}`;
    return true;
  }
  s.status = `Fighting to free ${v.first}`;
  const pack = onThem(v);
  if (
    random() <
    (s.gun && s.inv.ammo > 0 ? R.rescueKillArmed : R.rescueKill) * DT
  ) {
    const z = pick(pack);
    if (z) {
      if (s.gun && s.inv.ammo > 0) {
        s.inv.ammo--;
        sound(s.x, s.y, "gun", s);
      }
      z.dead = true;
      G.kills++;
      s.kills++;
      credit(s, z);
      if (pack.length === 1) {
        v.pinned.savedBy = s.id;
        log(s, `${s.first} dragged ${v.first} clear of the dead.`, 1, "rescue");
        note(v, "savedMe", { o: s });
        remember(v, s, "saved");
        trust(v, s, RULES.trust.saved);
        s.rescuing = null;
        free(v, `was dragged clear by ${s.first}`);
        return false;
      }
    }
  }
  if (random() < R.rescuerBite * DT) {
    s.rescuing = null;
    log(s, `${s.first} was bitten trying to free ${v.first}.`, 0, "bite");
    infect(s);
    return false;
  }
  if (random() < R.giveUp * DT) {
    s.rescuing = null;
    log(
      s,
      `${s.first} couldn't get ${v.first} free, and had to leave them.`,
      1,
      "gaveUp",
    );
    note(s, "couldntSave", { o: v });
    return false;
  }
  return true;
}

// For the report.
function maulingReport() {
  const nm = (id) => (G.S[id] ? G.S[id].first : "?");
  return (G.maulings || []).map((m) => {
    const who = G.S[m.who];
    const helped = m.rescuers.length
      ? ` ${m.rescuers.map(nm).join(" and ")} ran in to help.`
      : "";
    const hung = m.hung.length
      ? ` ${m.hung.map(nm).join(" and ")} hung back.`
      : "";
    return `  ${m.at}: ${who ? who.name : "?"} was dragged down by the dead: ${m.outcome}.${helped}${hung}`;
  });
}

Object.assign(BOOK, {
  pinned: (s, t, { n }) => [
    n === 1
      ? `One of them got hold of me, and I couldn't throw it off.`
      : `They got hold of me. ${n} of them.`,
    "fear",
    4,
    ["Hands everywhere.", "I couldn't get up."],
  ],
  freedPin: (s, t, { how }) => [
    "Got away from them. Somehow.",
    "relief",
    4,
    ["I can still feel their hands.", "I shouldn't be alive."],
  ],
  hungBack: (s, t, { o }) => [
    `They dragged ${o.first} down and I just stood there.`,
    "despair",
    4,
    ["My legs wouldn't move.", "I'll hear it forever."],
  ],
  watchedDie: (s, t, { o }) => [
    `I watched them tear ${o.first} apart.`,
    "grief",
    4,
    ["I could have gone. I didn't."],
  ],
  couldntSave: (s, t, { o }) => [
    `I couldn't get ${o.first} out.`,
    "despair",
    4,
    ["There were too many.", "I had to let go of their hand."],
  ],
});

export { tryGrab, pinnedTick, rescueTick, maulingReport };
