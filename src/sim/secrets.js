// Hidden bites: deciding to keep a bite secret, others noticing, and what happens when they find out.
//
// A bitten survivor may keep quiet about it, depending on their honesty, self-preservation, fear and
// how much they trust their household. Nobody can hide a bite another survivor saw happen. While it's
// hidden they carry on as normal and look normal to everyone else. Each in-game hour, people close
// enough to notice (Medics, close family, and anyone sharp-eyed) have a chance to spot it, and that
// chance grows as the fever starts to show. If it's found, the finder either looks after them, locks
// them in at home, or throws them out, and everyone's trust shifts. If it's never found, the bitten
// person lies down at home near the end, saying it's just a cold, and turns there.
import { G } from "../state.js";
import { DT, TS, bid, clamp, dist, pick, ti } from "../core.js";
import { RULES } from "../rules.js";
import { remember } from "./memories.js";
import { random } from "../rng.js";
import { KNOW, learn, report } from "./awareness.js";
import { dropGoal } from "./mind.js";
import { inL, los, zInside } from "./movement.js";
import { FAMILY, alive, has, rel, trust } from "./people.js";
import { turn } from "./social.js";
import { dayNo, log, say, stamp } from "./time.js";
import { note } from "./journal.js";

// Where a bite lands, picked by each spot's share in RULES.biteSpots.
function biteSpot() {
  const spots = Object.entries(RULES.biteSpots);
  let x = random() * spots.reduce((t, [, w]) => t + w, 0);
  for (const [k, w] of spots) {
    if (x < w) return k;
    x -= w;
  }
  return spots[0][0];
}
// Do their clothes hide this spot? (The neck is always on show.)
const covered = (s, spot) =>
  spot === "torso" ||
  (spot === "arm" && s.clothes.sleeves === "long") ||
  (spot === "leg" && s.clothes.legs === "trousers");

const household = (s) =>
  G.S.filter((o) => o !== s && alive(o) && o.home === s.home);

// Called when a named survivor is bitten: true if they decide to keep it to themselves.
function willHide(v) {
  const S = RULES.secrets;
  for (const o of G.S)
    if (
      o !== v &&
      alive(o) &&
      !o.sleeping &&
      dist(o, v) < RULES.awareness.witnessRange &&
      los(o, v)
    )
      return false;
  const hh = household(v),
    tr = hh.length ? hh.reduce((t, o) => t + rel(v, o).t, 0) / hh.length : 0;
  const chance = clamp(
    S.hideBase +
      (10 - v.honesty) * S.hidePerDishonesty +
      v.selfPreservation * S.hidePerSelfPreservation +
      (v.fear / 100) * S.hideFear -
      (tr / 100) * S.hideTrust +
      (covered(v, v.biteSpot) ? S.hideCovered : 0) -
      (v.biteSpot === "neck" ? S.hideNeck : 0),
    0,
    1,
  );
  return random() < chance;
}

// They stay a survivor on the outside, with the infection quietly counting down.
function hideBite(v, t) {
  v.hidBite = true;
  v.t = t;
  v.t0 = t;
  v.secret = { at: stamp(), day: dayNo(), outcome: null, spot: v.biteSpot };
  learn(v, RULES.awareness.bitten, { how: "bitten" });
  log(
    v,
    `${v.first} was bitten on the ${v.biteSpot}, and decided to tell no one.`,
    1,
    "hide",
  );
  note(v, "hidBite", { spot: v.biteSpot });
  // an arm or leg bite on show gets covered up: on with a jumper, or into trousers
  if (!covered(v, v.biteSpot) && v.biteSpot !== "neck") {
    if (v.biteSpot === "arm") v.clothes.sleeves = "long";
    else v.clothes.legs = "trousers";
    v.coveredUp = true; // weather, later: covering up on a hot day can look suspicious
    log(
      v,
      `${v.first} quietly changed into ${v.biteSpot === "arm" ? "a long-sleeved top" : "trousers"}.`,
      1,
      "secret",
    );
    note(v, "coveredUp", {
      what: v.biteSpot === "arm" ? "long sleeves" : "trousers",
    });
    say(v, v.biteSpot === "arm" ? "Bit chilly, isn't it?" : "Getting cold.");
  } else
    say(
      v,
      pick([
        "It's nothing. Just a scratch.",
        "Nobody needs to know.",
        "I'll be fine. I have to be.",
      ]),
    );
}

// Every tick for someone hiding a bite who is still up and about.
function hiddenTick(s) {
  s.t -= DT;
  if (s.t <= 0) {
    turn(s, secretTurn(s));
    return;
  }
  if (!s.inCar && s.t < RULES.secrets.lieDownFor * TS) lieDown(s);
}

// Near the end they can't keep going: they head home to bed, saying it's nothing.
function lieDown(s) {
  becomeSick(s);
  s.cared = true; // nobody comes to nurse an illness they don't know about
  s.status = "Feverish, says it's just a cold";
  log(
    s,
    `${s.first} said they were coming down with something and went to lie down.`,
    1,
    "secret",
  );
  note(s, "lieDown");
  say(s, "Just a cold. I need to lie down.");
}

// From walking about to being openly sick (or sick in bed): the infection carries on as before.
function becomeSick(s) {
  if (s.type !== "s") return;
  dropGoal(s);
  if (s.lead) {
    s.lead.esc = null;
    s.lead = null;
  }
  s.type = "i";
  s.sleeping = false;
  s.guarding = false;
  s.drive = null;
  s.path = null;
  s.bedL = null;
  s.bedT = -1;
  s.carer = null;
  s.repT = 0;
}

// Checked every in-game hour: does anyone close by notice? People only spend a few hours a day
// together, so the daily chance is spread over RULES.secrets.noticeHours hours of company.
function secretsHour() {
  const S = RULES.secrets;
  for (const h of G.S) {
    if (!h.hidBite || h.gone || h.type === "z") continue;
    const worse = 1 + clamp(1 - h.t / h.t0, 0, 1) * S.noticeWorsening;
    for (const o of G.S) {
      if (o === h || !alive(o) || o.sleeping || o.inCar) continue;
      // together: close by and in sight, or under the same roof
      const b = bid[ti(o)];
      if (
        !(dist(o, h) <= S.noticeRange && los(o, h)) &&
        !(b >= 0 && b === bid[ti(h)])
      )
        continue;
      const r = rel(o, h),
        fam = FAMILY.includes(r.k) && r.t >= S.noticeFamilyTrust,
        med = has(o, "Medic");
      if (!fam && !med && o.perception < S.perceptiveAt) continue;
      const daily =
        S.noticePerDay +
        o.perception * S.noticePerPerception +
        (med ? S.noticeMedic : 0) +
        (fam ? S.noticeFamily : 0);
      const hid = covered(h, h.biteSpot)
        ? S.noticeCovered
        : h.biteSpot === "neck"
          ? S.noticeNeck
          : 1;
      if (random() < (daily * worse * hid) / S.noticeHours) {
        discover(h, o);
        break;
      }
    }
  }
}

// The nearest empty building some way from home, for someone being thrown out.
function exileSpot(h) {
  let best = null,
    bd = 1e9;
  for (const l of G.L) {
    if (["field", "park", "place"].includes(l.kind) || l === h.home) continue;
    if ((l.owner && alive(l.owner)) || zInside(l) > 0) continue;
    const dh = Math.hypot(l.cx - h.home.cx, l.cy - h.home.cy);
    if (dh < RULES.secrets.exileDistance) continue;
    const d = Math.hypot(l.cx - h.x, l.cy - h.y);
    if (d < bd) {
      bd = d;
      best = l;
    }
  }
  return best;
}

// Someone finds out. They pick how to react, weighted by who they are and how they feel.
function discover(h, o) {
  const S = RULES.secrets,
    r = rel(o, h).t / 100,
    kn = KNOW(o),
    shares = o.home === h.home || inL(h, o.home);
  const opts = [
    [
      "care",
      S.care +
        r +
        (has(o, "Medic") ? S.careMedic : 0) +
        (o.selfPreservation <= RULES.character.careSoftAt
          ? S.careGenerous
          : 0) +
        (kn < 2 ? S.careUnaware : 0),
    ],
    ["quarantine", S.quarantine + (kn === 2 ? S.quarantineKnows : 0)],
    [
      "out",
      shares
        ? S.throwOut * (1 - r) +
          (o.selfPreservation >= RULES.character.throwOutHardAt
            ? S.throwOutSelfish
            : 0) +
          (has(o, "Cowardly") ? S.throwOutCowardly : 0) +
          (kn === 2 ? S.throwOutKnows : 0)
        : 0,
    ],
  ];
  let x = random() * opts.reduce((t, [, w]) => t + w, 0),
    how = opts[0][0];
  for (const [k, w] of opts) {
    if (x < w) {
      how = k;
      break;
    }
    x -= w;
  }
  const exile = how === "out" ? exileSpot(h) : null;
  if (how === "out" && !exile) how = "quarantine";

  // the lie itself: everyone at home, and the finder, trust them less
  for (const m of household(h)) trust(m, h, S.liedTo);
  if (o.home !== h.home) trust(o, h, S.liedTo);
  h.hidBite = false;
  report(RULES.radio.namedBitten.weight);
  learn(o, RULES.awareness.seeBite);
  becomeSick(h);
  const day = dayNo();

  if (how === "care") {
    h.cared = false; // family and friends can come and look after them now
    trust(h, o, S.caredFor);
    h.secret.outcome = `found out by ${o.first} on day ${day}, who looked after them anyway`;
    log(
      o,
      `${o.first} found the bite ${h.first} had been hiding. No shouting: ${o.first} sat ${h.first} down and promised to look after them.`,
      1,
      "discover",
    );
    say(o, "Why didn't you tell me? Never mind. I've got you.");
    say(h, "I'm sorry. I was scared.");
  } else if (how === "quarantine") {
    h.cared = true;
    h.quarantined = true;
    h.bedL = h.home;
    trust(h, o, S.quarantined);
    h.secret.outcome = `found out by ${o.first} on day ${day}, who locked them in at ${h.home.name}`;
    log(
      o,
      `${o.first} found the bite ${h.first} had been hiding, and locked them in a room at ${h.home.name}.`,
      1,
      "discover",
    );
    say(o, "I'm sorry. I can't risk the others.");
    say(h, "Please don't lock me in!");
  } else {
    h.cared = true;
    h.exiled = true;
    h.bedL = exile;
    trust(h, o, S.thrownOut);
    remember(h, o, "abandoned");
    for (const f of G.S)
      if (f !== o && f !== h && alive(f) && FAMILY.includes(rel(f, h).k))
        trust(f, o, S.familyThrownOut);
    h.secret.outcome = `found out by ${o.first} on day ${day}, who threw them out; they went to ${exile.name}`;
    log(
      o,
      `${o.first} found the bite ${h.first} had been hiding and threw them out. ${h.first} stumbled off towards ${exile.name}.`,
      1,
      "discover",
    );
    say(o, "Get out. Now. You're not bringing that in here.");
    say(h, "Where am I supposed to go?");
  }
  h.status = "Bitten, and everyone knows";
  // the personal logs: the bitten person, the finder, the rest of the household, and family
  note(h, "foundOut", { o, how });
  note(o, "foundIt", { o: h, how, place: h.home.name });
  for (const m of household(h)) if (m !== o) note(m, "liedTo", { o: h });
  if (how === "out")
    for (const f of G.S)
      if (f !== o && f !== h && alive(f) && FAMILY.includes(rel(f, h).k))
        note(f, "familyThrownOut", { o: h, by: o });
}

// What the log says when a bitten survivor turns; for secrets, it also records how it ended.
function secretTurn(a) {
  const inBed = a.bedL && inL(a, a.bedL);
  if (a.hidBite) {
    a.hidBite = false;
    a.secret.outcome = "nobody found out";
    return inBed
      ? `turned in bed at ${a.bedL.name}, and nobody knew about the bite`
      : "turned, and nobody knew about the bite";
  }
  if (a.quarantined && inBed)
    return `turned behind a locked door at ${a.bedL.name}`;
  if (a.exiled && inBed) return `turned alone at ${a.bedL.name}`;
  return inBed
    ? `died in ${a.bedL.kind === "hospital" ? "a hospital bed" : "bed"} and got back up`
    : "has turned";
}

export {
  biteSpot,
  covered,
  willHide,
  hideBite,
  hiddenTick,
  secretsHour,
  discover,
  secretTurn,
};
