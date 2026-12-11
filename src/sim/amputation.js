// Amputation: taking off a bitten arm or leg to stop the fever, if anyone thinks of it in time.
//
// A bite on an arm or a leg can be cut away. It only works within a short window after the bite
// (RULES.amputation.windowHours, about two in-game hours), so a hidden bite is usually too late.
// Nobody knows it works at first, so it is a fact like any other (knowledge.js, "cut"): it spreads
// by word of mouth from people who saw it work, and late on the radio may say it. A false remedy
// ("burn the wound clean", knowledge.js "burn") can spread first: a rattled teller garbles "cut it
// off" into it, and frightened people who know a bite makes you sick may come up with it themselves.
//
// When a survivor is close to a bitten friend or family member (consider(), called from social()):
//   - they only act if they believe it (or are a Medic who works it out, or think of burning it);
//   - they may freeze when it comes to it (more likely if Cowardly), which the patient remembers;
//   - the patient has to agree: easy if they believe it too, otherwise the carer's persuasion has to
//     beat their stubbornness;
//   - success depends on who does it (Medics best), bandages to hand, and being at the hospital or
//     the GP surgery. Failure means bleeding to death and rising again. Done too late, they live
//     through the cut and turn anyway, and the carer stops believing in it.
// At the hour they would have turned, the people around them see it worked, and believe it.
// Survivors who make it keep it: a lost leg means slow walking and no running, a lost arm means
// poor shooting and no driving. Each attempt is recorded in G.amps for the report.
//
// Light detail (once Session 7 exists): only named survivors bite, care and amputate; townsfolk
// never do.
import { G } from "../state.js";
import { DAY, bid, clamp, dist, ti } from "../core.js";
import { witness, learn } from "./awareness.js";
import { believes, belief } from "./knowledge.js";
import { FAMILY, alive, has, rel, trust } from "./people.js";
import { dayNo, log, say, stamp } from "./time.js";
import { BOOK, note } from "./journal.js";
import { remember } from "./memories.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { turn } from "./social.js";

const R = RULES.amputation;
const HOUR = DAY / 24;

const where = (a) => {
  const b = bid[ti(a)];
  return b >= 0 ? G.L[b] : null;
};
const medic = (s) => has(s, "Medic");

// What `s` would do for bitten `o` right now: "cut", "burn" or nothing.
function idea(s, o) {
  if (believes(s, "cut")) return "cut";
  if (believes(s, "burn")) return "burn";
  // the rest needs them to believe a bite is what makes you sick, and not think it's just a fever
  if (!believes(s, "bite") || believes(s, "fever")) return null;
  const memo = (s.ampThought = s.ampThought || {});
  if (memo[o.id]) return null;
  memo[o.id] = true;
  if (medic(s) && random() < R.medicIdea) {
    learn(s, { cut: R.ideaBelief }, { how: "thought" });
    log(
      s,
      `${s.first} looked at the bite on ${o.first}'s ${o.biteSpot} and thought the unthinkable: take it off before it spreads.`,
      1,
      "amp",
    );
    return believes(s, "cut") ? "cut" : null;
  }
  if (random() < R.burnIdea * (1 + (s.fear || 0) / 100)) {
    learn(s, { burn: R.ideaBelief }, { how: "thought" });
    log(
      s,
      `${s.first} got it into their head that burning the bite on ${o.first}'s ${o.biteSpot} would stop the fever.`,
      1,
      "amp",
    );
    return believes(s, "burn") ? "burn" : null;
  }
  return null;
}

// Will `o` let `s` do it?
function consent(s, o, kind) {
  if (believes(o, kind)) return true;
  const chance = clamp(
    R.consentBase +
      ((s.persuasion ?? 5) - (o.stubbornness ?? 5)) * R.consentStep +
      (FAMILY.includes(rel(o, s).k) ? R.consentFamily : 0) +
      (rel(o, s).t / 100) * R.consentTrust,
    0,
    1,
  );
  return random() < chance;
}

function record(s, o, kind, outcome, extra = {}) {
  const r = {
    by: s.id,
    byName: `${s.first} ${s.sur}`,
    who: o.id,
    whoName: `${o.first} ${o.sur}`,
    spot: o.biteSpot,
    kind,
    outcome,
    day: dayNo(),
    at: stamp(),
    place: where(o)?.name || "outside",
    hesitated: [],
    ...extra,
  };
  (G.amps = G.amps || []).push(r);
  return r;
}

// Everyone close by who cares about `o` reacts to what `s` did. d: trust change.
function reactions(s, o, d) {
  for (const f of G.S) {
    if (f === s || f === o || !alive(f) || dist(f, o) > R.reactRange) continue;
    if (FAMILY.includes(rel(f, o).k) || rel(f, o).t >= R.closeTrust)
      trust(f, s, d);
  }
}

// Survivor `s` is close to bitten survivor `o`. Maybe they try to save them.
function consider(s, o) {
  if (
    !o.name ||
    o.gone ||
    o.type !== "i" ||
    o.hidBite ||
    s.sleeping ||
    !(o.biteSpot === "arm" || o.biteSpot === "leg")
  )
    return;
  const close =
    FAMILY.includes(rel(s, o).k) || rel(s, o).t >= R.closeTrust || medic(s);
  if (!close) return;
  const kind = idea(s, o);
  if (!kind) return;
  const tried = (o.ampTried = o.ampTried || {});
  if (tried[kind] || tried[kind + ":" + s.id]) return;
  if (kind === "cut" && o.amp) return;
  // freezing when it comes to it
  if (kind === "cut") {
    const balk =
      R.hesitate +
      (has(s, "Cowardly") ? R.hesitateCowardly : 0) -
      (has(s, "Brave") || medic(s) ? R.hesitateBrave : 0);
    if (random() < balk) {
      tried["cut:" + s.id] = true;
      trust(o, s, R.hesitateTrust);
      reactions(s, o, R.hesitateTrust / 2);
      (o.ampBalked = o.ampBalked || []).push(s.id);
      log(
        s,
        `${s.first} had the knife in hand to take off ${o.first}'s ${o.biteSpot}, and couldn't do it.`,
        1,
        "amp",
      );
      say(s, "I can't. I'm sorry, I can't.");
      note(s, "ampBalked", { o });
      note(o, "ampBalkedMe", { o: s });
      return;
    }
  }
  if (!consent(s, o, kind)) {
    tried[kind + ":" + s.id] = true;
    log(
      s,
      kind === "cut"
        ? `${s.first} begged ${o.first} to let them take the ${o.biteSpot} off. ${o.first} wouldn't hear of it.`
        : `${s.first} wanted to burn ${o.first}'s bite clean. ${o.first} wouldn't let them near it.`,
      1,
      "amp",
    );
    say(
      o,
      kind === "cut"
        ? "You're not cutting anything off me!"
        : "Get that away from me!",
    );
    note(o, "ampRefused", { o: s, kind });
    record(s, o, kind, "refused", { hesitated: [...(o.ampBalked || [])] });
    return;
  }
  tried[kind] = true;
  if (kind === "burn") return burn(s, o);
  cut(s, o);
}

// The false remedy: it hurts and does nothing.
function burn(s, o) {
  o.hp = Math.max(R.burnLeaves, o.hp - R.burnHurt);
  o.burnt = s.id;
  say(o, "Aaagh!");
  log(
    s,
    `${s.first} burned the bite on ${o.first}'s ${o.biteSpot} with a hot blade, sure it would stop the fever.`,
    1,
    "amp",
  );
  note(s, "burnDid", { o });
  note(o, "burnGot", { o: s });
  o.ampRec = record(s, o, "burn", "no use");
  o.ampRec.pending = true;
}

function cut(s, o) {
  const l = where(o),
    clinic = l && (l.kind === "hospital" || l.kind === "surgery"),
    meds = s.inv && s.inv.meds > 0;
  if (meds) s.inv.meds--;
  const chance = clamp(
    R.success +
      (medic(s) ? R.medicBonus : 0) +
      (meds ? R.bandageBonus : 0) +
      (clinic ? R.clinicBonus : 0),
    0,
    R.bestChance,
  );
  const inTime = G.clock - (o.bitAt ?? -1e9) <= R.windowHours * HOUR;
  witness(o.x, o.y, { cut: R.sawAttempt });
  if (random() >= chance) {
    // bled to death
    const rec = record(s, o, "cut", "bled to death", {
      medic: medic(s),
      clinic,
      inTime,
      hesitated: [...(o.ampBalked || [])],
    });
    rec.died = true;
    reactions(s, o, R.failTrust);
    s.fear = Math.min(100, (s.fear || 0) + R.failFear);
    note(s, "ampFailed", { o });
    for (const f of G.S)
      if (f !== s && alive(f) && FAMILY.includes(rel(f, o).k))
        note(f, "ampFailedKin", { o, by: s });
    turn(
      o,
      `bled to death after ${s.first} took off their ${o.biteSpot}, and rose again`,
    );
    return;
  }
  o.amp = o.biteSpot;
  o.ampBy = s.id;
  o.ampDay = dayNo();
  o.hp = Math.min(o.hp, R.hpAfter);
  o.ampRec = record(s, o, "cut", inTime ? "saved" : "too late", {
    medic: medic(s),
    clinic,
    inTime,
    hesitated: [...(o.ampBalked || [])],
  });
  o.ampRec.pending = true;
  log(
    s,
    `${s.first} took off ${o.first}'s ${o.biteSpot}${clinic ? ` at ${l.name}` : ""}. ${o.first} lived through it.`,
    1,
    "amp",
  );
  say(s, "Stay with me. Stay with me.");
  note(s, "ampDid", { o });
  note(o, "ampGot", { o: s });
  trust(o, s, R.didTrust);
  reactions(s, o, R.didTrust / 2);
  remember(o, s, "saved");
  if (inTime) cure(o);
}

// Caught in time: the fever never takes hold. They'll find out for sure when the hour passes.
function cure(o) {
  o.ampDue = G.clock + Math.max(o.t, 0);
  o.type = "s";
  o.t = 0;
  o.status = "Recovering";
  o.sickPlan = null;
  o.bedL = null;
  o.bedT = -1;
  o.carer = null;
  o.goal = null;
  o.path = null;
  o.cared = false;
}

// Checked every in-game hour: the amputated who were caught in time pass the hour they'd have
// turned, and everyone around them sees that it worked.
function ampHour() {
  for (const o of G.S) {
    if (o.ampDue == null || G.clock < o.ampDue) continue;
    o.ampDue = null;
    if (!alive(o)) continue;
    if (o.ampRec) o.ampRec.pending = false;
    learn(o, { cut: R.confirmed }, { how: "saw" });
    witness(o.x, o.y, { cut: R.confirmed });
    const by = G.S.find((x) => x.id === o.ampBy);
    if (by && alive(by)) learn(by, { cut: R.confirmed }, { how: "saw" });
    log(
      o,
      `The fever never came for ${o.first}. Losing the ${o.amp} saved them.`,
      0,
      "amp",
    );
    note(o, "ampWorked", { o: by || o });
  }
}

// A bitten survivor who was cut too late, or burned, turns anyway. Called from turn().
function turnedAnyway(o, why) {
  const rec = o.ampRec;
  if (rec) {
    if (rec.outcome === "saved" && o.ampDue != null) rec.outcome = "cut short";
    else if (rec.outcome === "saved") rec.later = `${why}, day ${dayNo()}`;
    rec.pending = false;
  }
  o.ampDue = null;
  if (o.amp) {
    const by = G.S.find((x) => x.id === o.ampBy);
    if (by && alive(by) && by.know) {
      by.know.cut = Math.max(0, belief(by, "cut") - R.lateDoubt);
      note(by, "ampTooLate", { o });
    }
  }
  if (o.burnt != null) {
    const by = G.S.find((x) => x.id === o.burnt);
    if (by && alive(by) && by.know) {
      by.know.burn = Math.max(0, belief(by, "burn") - R.burnDoubt);
    }
  }
}

// Lasting effects of a lost limb.
const walkMul = (s) => (s.amp === "leg" ? R.legWalk : 1);
const fleeMul = (s) => (s.amp === "leg" ? R.legFlee : 1);
const shotMul = (s) => (s.amp === "arm" ? R.armShot : 1);
const canDrive = (s) => s.amp !== "arm";

function ampReport() {
  const A = G.amps || [];
  if (!A.length) return [];
  const out = [];
  for (const a of A) {
    const what =
      a.kind === "burn" && a.outcome === "refused"
        ? `wanted to burn the bite on ${a.whoName}'s ${a.spot}`
        : a.kind === "burn"
          ? `burned the bite on ${a.whoName}'s ${a.spot}`
          : a.outcome === "refused"
            ? `wanted to take off ${a.whoName}'s ${a.spot}`
            : `took off ${a.whoName}'s ${a.spot}`;
    const end =
      a.outcome === "refused"
        ? `${a.whoName.split(" ")[0]} refused`
        : a.kind === "burn"
          ? a.pending
            ? "It does nothing, though they don't know it yet"
            : "It did nothing"
          : a.outcome === "bled to death"
            ? "They bled to death and rose again"
            : a.outcome === "cut short"
              ? "Done in time, but they were killed before anyone could tell if it had worked"
              : a.outcome === "saved"
                ? a.pending
                  ? "Done in time; too soon to tell"
                  : a.later
                    ? `It worked. Later they ${a.later}`
                    : "It worked: they lived"
                : a.pending
                  ? "Done too late, though nobody knows it yet"
                  : "Done too late: they turned anyway";
    const extra = [];
    if (a.medic) extra.push("a Medic");
    if (a.clinic) extra.push(`at ${a.place}`);
    const hes = a.hesitated
      .map((id) => G.S.find((x) => x.id === id))
      .filter(Boolean)
      .map((x) => x.first);
    out.push(
      `  ${a.at}: ${a.byName}${extra.length ? ` (${extra.join(", ")})` : ""} ${what}. ${end}.` +
        (hes.length
          ? ` ${hes.join(" and ")} couldn't bring themselves to do it.`
          : ""),
    );
  }
  return out;
}

// ---- personal log entries
Object.assign(BOOK, {
  ampBalked: (s, t, { o }) => [
    `I couldn't do it. I couldn't cut ${o.first}'s ${o.biteSpot} off.`,
    "despair",
    3,
    ["My hands wouldn't move.", "What if it was the only way?"],
  ],
  ampBalkedMe: (s, t, { o }) => [
    `${o.first} was going to take my ${s.biteSpot} off. Then they just froze.`,
    "hurt",
    3,
    ["Maybe it's for the best. Maybe it isn't."],
  ],
  ampRefused: (s, t, { o, kind }) => [
    kind === "cut"
      ? `${o.first} wanted to cut my ${s.biteSpot} off. Not a chance.`
      : `${o.first} wanted to burn my bite. I said no.`,
    "anger",
    3,
    ["It's a bite. It'll heal.", "Have they all gone mad?"],
  ],
  burnDid: (s, t, { o }) => [
    `Burned ${o.first}'s bite clean. It has to stop the fever.`,
    "hope",
    3,
    ["The smell. God, the smell.", "Please let that be enough."],
  ],
  burnGot: (s, t, { o }) => [
    `${o.first} burned my bite with a hot blade.`,
    "hurt",
    3,
    ["Hope it was worth it.", "I've never felt pain like it."],
  ],
  ampDid: (s, t, { o }) => [
    `I took ${o.first}'s ${o.biteSpot} off.`,
    "resolve",
    4,
    [
      "There was so much blood.",
      "I'll never forget the sound.",
      "Please let it be enough.",
    ],
  ],
  ampGot: (s, t, { o }) => [
    `${o.first} took my ${s.biteSpot} off.`,
    "hurt",
    4,
    ["I keep reaching for it.", "Better that than the fever. I hope."],
  ],
  ampFailed: (s, t, { o }) => [
    `${o.first} bled out under my hands.`,
    "despair",
    4,
    [
      "I killed them. I tried to save them and I killed them.",
      "Then they got back up.",
    ],
  ],
  ampFailedKin: (s, t, { o, by }) => [
    `${by.first} cut ${o.first} and they bled to death.`,
    "grief",
    4,
    [`I don't know if I can ever look at ${by.first} again.`],
  ],
  ampWorked: (s, t, { o }) => [
    o === s
      ? "The fever never came. Losing it saved me."
      : `The fever never came. ${o.first} was right to take it off.`,
    "relief",
    4,
    [`I owe ${o.first} my life.`, "One arm or leg less, but still me."],
  ],
  ampTooLate: (s, t, { o }) => [
    `${o.first} turned anyway. I cut too late, or it never works.`,
    "despair",
    3,
    ["All that, for nothing."],
  ],
});

export {
  consider,
  ampHour,
  turnedAnyway,
  walkMul,
  fleeMul,
  shotMul,
  canDrive,
  ampReport,
};
