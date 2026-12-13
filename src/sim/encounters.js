// First encounters: the moment someone sees one of the dead and doesn't yet understand what it is.
//
// A freshly dead person still looks like a person. Before anyone knows the truth, a lone figure
// swaying in the street looks drunk or ill, and someone you love standing at the foot of the bed
// looks like someone who needs help. So instead of running at first sight, a survivor may be
// *confused*: they call out, stare, or walk up to help, until they realise what they're looking at
// (or it gets hold of them). A crowd of them shuffling closer is different, and raises the alarm.
//
// How likely confusion is, when a survivor first sets eyes on a particular zombie:
//   how alive it still looks (fresh and unmarked, or mauled, or days dead: see `looks`)
//   × how much they understand (unaware, uneasy, or knowing the truth)
//   × who it was to them (family most of all, then friends, people they know, strangers)
//   × how many of the dead are in sight (a group is alarming, not confusing)
//   − their perception (sharp-eyed people see what's wrong sooner)
// While confused they realise a little more each second, faster the closer they get, the worse it
// looks and the sharper their eyes, and all at once if it hurts them. Realising teaches them a lot,
// and for family it's when the grief arrives: nobody grieves someone they haven't yet seen turned.
//
// Session 12 (zombie lifecycle) will give zombies real decay; `looks` is the hook for it.
// Townsfolk (civilians) are untouched for now: they already just stare until grabbed or warned.
import { knowGone } from "./mourning.js";
import { G } from "../state.js";
import { DAY, DT, clamp, dist, pick } from "../core.js";
import { KNOW, learn, report } from "./awareness.js";
import { infect } from "./social.js";
import { bid, ti } from "../core.js";
import { dropGoal } from "./mind.js";
import { each, los, slide } from "./movement.js";
import { FAMILY, alive, has, rel } from "./people.js";
import { log, say } from "./time.js";
import { BOOK, note } from "./journal.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";

const E = RULES.encounters;
const HOUR = DAY / 24;

// How alive a zombie still looks, from 1 (could pass for someone unwell) down to 0 (clearly dead).
// Zombies that weren't seen turning in town (hordes, ones you drop in) count as long dead.
function looks(z) {
  if (z.turnedAt == null) return 0;
  const days = (G.clock - z.turnedAt) / DAY;
  return (
    clamp(1 - days / E.freshForDays, 0, 1) * (z.mauled ? E.mauledLooks : 1)
  );
}

// Who the zombie was to this survivor: family, friend, known, rival or stranger.
function bond(s, z) {
  const r = z.first && G.R[s.id] && G.R[s.id][z.id];
  if (!r) return "stranger";
  if (FAMILY.includes(r.k)) return "family";
  if (r.k === "friend") return "friend";
  if (r.k === "rival") return "rival";
  if (r.k === "neighbour" || r.k === "met") return "known";
  return "stranger";
}

// How many of the dead this survivor can see right now.
function crowd(s, r) {
  let n = 0;
  each(s.x, s.y, r, (b) => {
    if (
      b.type === "z" &&
      !b.dead &&
      (b.x - s.x) ** 2 + (b.y - s.y) ** 2 < r * r &&
      los(s, b)
    )
      n++;
  });
  return n;
}

// How fast fear rises with zombies in sight: slowly at a lone figure before anyone knows, at full
// speed once they know, or when a group is coming.
function fearRate(s, kn, count) {
  if (s.conf) return E.fearWhileConfused;
  if (kn === 2 || count >= E.groupAlarm) return 1;
  return kn === 1 ? E.fearUneasyAlone : E.fearUnawareAlone;
}

// Running distance for someone who doesn't know the truth yet: a group closes it up.
function fleeAt(kn, count) {
  if (count >= E.groupAlarm) return RULES.combat.fleeUneasy;
  return kn === 1 ? RULES.combat.fleeUneasy : RULES.combat.fleeUnaware;
}

function chance(s, z, kn, b, count) {
  if (count >= E.groupAlarm) return 0;
  if (kn === 2 && (b === "stranger" || b === "rival")) return 0;
  const aw = kn === 0 ? E.unaware : kn === 1 ? E.uneasy : E.knows;
  const c =
    looks(z) * aw * E.bond[b] * (count > 1 ? E.pairDoubt : 1) -
    ((s.perception ?? 5) - 5) * E.perPerception;
  return clamp(c, 0, E.most);
}

// Does a confused survivor walk up to them, or hang back and call out?
function goesToHelp(s, b) {
  if (has(s, "Cowardly")) return b === "family";
  if (b === "family" || b === "friend") return true;
  const careful = (s.selfPreservation ?? 5) >= E.carefulAt;
  if (b === "known") return !careful || has(s, "Medic");
  return !careful && (has(s, "Medic") || has(s, "Brave"));
}

const nameOf = (z) => (z.first ? z.first : null);

function start(s, z, kn, b) {
  const help = goesToHelp(s, b);
  const close = b === "family" || b === "friend";
  s.conf = {
    z,
    b,
    help,
    // family and friends take far longer to accept it
    t: kn === 2 ? E.knowsLongest : close ? E.familyLongest : E.longest,
    hp: s.hp,
    act: close && kn < 2 ? tryWhat(s, z) : null,
  };
  if (s.sleeping) s.sleeping = false;
  dropGoal(s);
  const nm = nameOf(z);
  if (b === "stranger" || !nm) {
    note(s, "confusedStranger", { help, key: "confusedStranger" });
    say(
      s,
      help
        ? pick([
            "Are you all right? Do you need help?",
            "Hello? Sir? Madam?",
            "You're hurt. Let me look.",
          ])
        : pick([
            "Hello? Are you all right?",
            "Is someone with you?",
            "Have you had a drink, love?",
          ]),
    );
  } else {
    note(s, "confused", { o: z, b, kn, help });
    log(
      s,
      kn === 2
        ? `${s.first} knew what ${nm} had become, and still couldn't run from them.`
        : help
          ? `${s.first} saw ${nm} on their feet and went to help, not understanding.`
          : `${s.first} saw ${nm} and called out to them, not understanding.`,
      1,
      "confused",
    );
    say(
      s,
      kn === 2
        ? `${nm}… I know. I know. But it's you.`
        : pick([
            `${nm}? It's me. Are you OK?`,
            `${nm}! You're up! Thank God—`,
            `${nm}? Can you hear me?`,
          ]),
    );
  }
}

// The moment it lands. `how` is "saw" (worked it out), "hurt" (it attacked them) or "first"
// (no confusion at all: they saw what someone they knew had become straight away).
function realise(s, z, b, how) {
  const c = s.conf;
  s.conf = null;
  letGo(s);
  // they meant to shut them in: get out and wedge the door behind them
  if (c && c.act === "lock" && how !== "hurt" && z.type === "z" && !z.jail) {
    const l = G.L[bid[ti(z)]];
    if (l && l.kind !== "field" && bid[ti(s)] === l.id) {
      z.jail = l;
      log(
        s,
        `${s.first} got out of ${l.name} and wedged the door shut on ${nameOf(z) || "it"}.`,
        1,
        "shutIn",
      );
      note(s, "shutIn", { o: z, place: l.name });
      say(s, "Stay in there. I'm sorry. I'm so sorry.");
    }
  }
  const nm = nameOf(z);
  learn(s, E.learn[b]);
  s.fear = Math.max(s.fear, E.fearOnRealising[b]);
  if (s.lost) s.lost = s.lost.filter((x) => x.id !== z.id);
  if (z.first && G.S[z.id] === z) knowGone(s, z); // face to face: now they know (mourning.js)
  if (b === "stranger" || !nm) {
    if (how !== "first")
      note(s, "realisedStranger", { how, key: "realisedStranger" });
    if (how !== "first")
      say(
        s,
        pick([
          "That's not… that's not a person.",
          "Oh God. Its eyes.",
          "Get back! Get back!",
        ]),
      );
    return;
  }
  note(s, "realised", { o: z, b, how });
  log(
    s,
    b === "family"
      ? `${s.first} realised ${nm} is gone, whatever is wearing their face.`
      : `${s.first} realised ${nm} is one of the dead now.`,
    1,
    b === "family" ? "grief" : "recognise",
  );
  say(
    s,
    b === "family"
      ? `No… not ${nm}… That's not ${nm} any more.`
      : `${nm}… oh no. Not you.`,
  );
}

// Called each tick for a survivor with a zombie in sight (`n` is [zombie, distance]).
// Returns true when confusion is steering them this tick, so the usual fight-or-flight is skipped.
function firstLook(s, n, kn) {
  const z = n[0],
    d = n[1];
  // already confused about someone: carry on with that
  if (s.conf) {
    const c = s.conf;
    if (
      c.z.type !== "z" ||
      c.z.dead ||
      c.z.gone ||
      (c.z !== z && dist(s, c.z) > RULES.combat.sightDay)
    ) {
      s.conf = null; // lost sight of them, or they're gone
    } else if (c.z === z) return confusedTick(s, z, d);
  }
  if (
    s.sleeping &&
    d >=
      (kn === 2 ? RULES.combat.wakeAwareWithin : RULES.combat.wakeUnawareWithin)
  )
    return false;
  z.metBy = z.metBy || [];
  if (z.metBy.includes(s.id)) return false;
  z.metBy.push(s.id);
  const b = bond(s, z);
  const count = crowd(s, RULES.combat.sightDay);
  if (random() < chance(s, z, kn, b, count)) {
    start(s, z, kn, b);
    return confusedTick(s, z, d);
  }
  if (b !== "stranger") realise(s, z, b, "first");
  return false;
}

function confusedTick(s, z, d) {
  const c = s.conf;
  c.t -= DT;
  const per = 1 + ((s.perception ?? 5) - 5) * E.perceptionSpeedsUp;
  const rate =
    (c.b === "family" || c.b === "friend" ? E.denial : 1) *
    E.realisePerSecond *
    (1 + (1 - looks(z)) * E.rotSpeedsUp) *
    (d < E.closeUp ? E.closeUpBoost : 1) *
    Math.max(0.2, per);
  if (s.hp < c.hp || s.type !== "s") {
    realise(s, z, c.b, "hurt");
    return false;
  }
  if (c.act && act(s, z, d, c)) return true;
  if (c.t <= 0 || random() < rate * DT) {
    realise(s, z, c.b, "saw");
    return false;
  }
  const nm = nameOf(z);
  if (c.help && d > E.reachOutAt && !s.busy) {
    s.a = Math.atan2(z.y - s.y, z.x - s.x);
    slide(s, E.approachSpeed);
    s.status = nm ? `Going to ${nm}` : "Going to help a stranger";
  } else s.status = nm ? `Calling out to ${nm}` : "Staring at a stranger";
  if (s.thT <= 0 && random() < E.callOutChance)
    say(
      s,
      nm
        ? pick([
            `${nm}? Say something.`,
            `${nm}, it's me!`,
            `What's wrong? ${nm}?`,
            `Talk to me, ${nm}.`,
          ])
        : pick(["Can you hear me?", "Do you need an ambulance?", "Hello?"]),
    );
  return true;
}

// When a named survivor turns somewhere their family can't see, the family don't know yet. They
// find out when they come face to face with what's left, or, after a while, they note that the
// person hasn't come back. Called when someone turns.
function turnedAway(z) {
  for (const o of G.S) {
    if (!alive(o) || !G.R[o.id] || !FAMILY.includes(rel(o, z).k)) continue;
    o.lost = o.lost || [];
    o.lost.push({ id: z.id, z, at: G.clock, noted: false });
  }
}

// Checked each tick for each survivor: family who've been missing too long get a line, once.
function missingTick(s) {
  if (!s.lost || !s.lost.length) return;
  for (const x of s.lost)
    if (!x.noted && G.clock - x.at > E.missingAfterHours * HOUR) {
      x.noted = true;
      note(s, "missing", { o: x.z });
    }
}

// What a confused family member or friend tries, by who they are: hold them down (the brave and the
// trained), shut them in (anyone indoors with them), ring 999 (the frightened most of all), or just
// plead with them. Returns "hold", "lock", "call" or "plead".
function tryWhat(s, z) {
  const T = E.tries,
    indoors = bid[ti(z)] >= 0 && bid[ti(z)] === bid[ti(s)];
  const w = {
    hold: has(s, "Cowardly")
      ? 0
      : T.hold +
        (has(s, "Brave") ? T.holdBrave : 0) +
        (has(s, "Ex-cop") || has(s, "Medic") ? T.holdTrained : 0),
    lock: indoors ? T.lock : 0,
    call: T.call + (has(s, "Cowardly") ? T.callCowardly : 0),
    plead: T.plead,
  };
  let r = random() * (w.hold + w.lock + w.call + w.plead);
  for (const k of ["hold", "lock", "call", "plead"]) {
    r -= w[k];
    if (r < 0) return k;
  }
  return "plead";
}

// Doing it, each tick while confused. Returns true if it steered them this tick.
function act(s, z, d, c) {
  const nm = nameOf(z) || "them";
  if (c.act === "call" && !c.done) {
    c.done = true;
    report(E.callReport.weight, E.callReport.chance);
    log(
      s,
      `${s.first} rang 999: "It's ${nm}. Something's wrong, they're not themselves. Please hurry."`,
      1,
      "call999",
    );
    note(s, "rang999", { o: z });
    say(s, "Ambulance, please. Please hurry.");
    return false;
  }
  if (c.act === "hold") {
    if (s.holding !== z) {
      if (d > E.reachOutAt || z.held || z.jail) return false; // walk up first (the usual approach)
      s.holding = z;
      z.held = s;
      log(
        s,
        `${s.first} got hold of ${nm} and held them down, begging them to stop.`,
        1,
        "hold",
      );
      note(s, "heldDown", { o: z });
      say(s, `${nm}! Stop it! It's me!`);
    }
    s.status = `Holding ${nm} down`;
    if (random() < E.holdBite * DT) {
      letGo(s);
      log(s, `${nm} bit ${s.first} through their arm.`, 0, "bite");
      infect(s);
    }
    return true;
  }
  return false;
}
Object.assign(BOOK, {
  shutIn: (s, t, { o, place }) => [
    `Shut ${o.first || "it"} in at ${place}. Wedged the door.`,
    "despair",
    4,
    ["I can hear them in there.", "What else could I do?"],
  ],
  rang999: (s, t, { o }) => [
    `Rang 999 about ${o.first || "them"}.`,
    "fear",
    3,
    ["They said someone would come.", "Nobody's coming, are they?"],
  ],
  heldDown: (s, t, { o }) => [
    `Held ${o.first || "them"} down. They wouldn't stop.`,
    "fear",
    4,
    ["They didn't know me.", "Their skin was so cold."],
  ],
});
function letGo(s) {
  if (s.holding) {
    if (s.holding.held === s) s.holding.held = null;
    s.holding = null;
  }
}

export {
  looks,
  bond,
  crowd,
  fearRate,
  fleeAt,
  firstLook,
  turnedAway,
  missingTick,
};
