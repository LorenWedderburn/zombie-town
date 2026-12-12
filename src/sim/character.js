// Character (Session 9, part 2): the full set of attributes, the circle of care, and skills.
//
// Attributes run 1 to 10 and barely change. The physical ones live in body.js; the rest are here.
// Some already drive decisions (honesty, self-preservation, perception, stubbornness, persuasion,
// temper, circle of care, nerve, bravery); the others (wits, resolve, leadership) are stored and
// shown, ready for the sessions that use them (wits already shapes the strange days' morning choices).
//
// Nerve is how steady someone stays: fear and dread build faster in the jumpy, they can freeze when
// the dead get close, their aim and blows suffer, they fumble work under pressure (first aid,
// barricades, searching) and their choices go wild when they're frightened. Bravery is how willing they are to walk towards
// danger: the brave stand their ground longer and go to help others; the timid run sooner.
//
// The circle of care says whose survival someone counts alongside their own: just themselves,
// family, friends too, anyone they know, or everyone. With self-preservation it replaces the old
// Generous and Selfish traits: sharing, stealing, caring for a bitten housemate, rushing to help
// and opening the door all ask "are they inside my circle?" and "how much do I put myself first?".
//
// Skills run 0 to 10 and grow a little each time they're used successfully, with a log line at
// milestones ("Theo is getting good at first aid"). Jobs and traits give a head start, and the
// elderly bring a lifetime of some of them.
//
// Light-detail townsfolk: none of this applies to them; only named survivors have a character.
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { clamp, ri, rnd } from "../core.js";
import { log } from "./time.js";

const C = RULES.character,
  K = RULES.skills;
const ATTRS = [
  "perception",
  "nerve",
  "bravery",
  "wits",
  "resolve",
  "leadership",
  "persuasion",
  "honesty",
  "temper",
  "selfPreservation",
  "stubbornness",
];
const SKILLS = [
  "sneaking",
  "melee",
  "firearms",
  "medicine",
  "mechanics",
  "carpentry",
  "farming",
  "cooking",
  "scavenging",
  "driving",
  "rowing",
];
const SKILLWORD = {
  sneaking: "sneaking about",
  melee: "fighting hand to hand",
  firearms: "shooting",
  medicine: "first aid",
  mechanics: "fixing engines",
  carpentry: "carpentry",
  farming: "farming",
  cooking: "cooking",
  scavenging: "scavenging",
  driving: "driving",
  rowing: "rowing",
};
const CIRCLES = [
  "Themselves",
  "Family",
  "Friends",
  "Anyone they know",
  "Everyone",
];
// jobs and traits that give a head start in a skill
const JOBSKILL = [
  [/Nurse|Doctor|Pharmacist|Care worker/, "medicine"],
  [/Mechanic|Lorry driver|Forklift/, "mechanics"],
  [/Lorry driver|Forklift|Petrol/, "driving"],
  [/Timber|DIY|caretaker/, "carpentry"],
  [/Farm|Greengrocer/, "farming"],
  [/Chip shop|Café|Bar manager/, "cooking"],
  [/police|Security/, "melee"],
];
const TRAITSKILL = {
  Medic: ["medicine"],
  "Ex-cop": ["firearms", "melee", "driving"],
  Farmer: ["farming"],
  Scavenger: ["scavenging", "sneaking"],
  Athlete: ["melee", "rowing"],
  Brave: ["melee"],
};

// the attributes not already rolled in setup, plus age nudges, circle and skills; after jobs are known
function giveCharacter(s) {
  const sh = C.ageShift[s.ageGroup] || {};
  for (const k of ATTRS) {
    if (s[k] == null) s[k] = ri(...C[k]);
    s[k] = clamp(s[k] + (sh[k] || 0), 1, 10);
  }
  // the Brave and Cowardly traits tip bravery their way
  const tr = s.traits || [];
  if (tr.includes("Brave"))
    s.bravery = clamp(s.bravery + C.braveryFx.trait, 1, 10);
  if (tr.includes("Cowardly"))
    s.bravery = clamp(s.bravery - C.braveryFx.trait, 1, 10);
  let r = random(),
    c = 0;
  while (c < 4 && (r -= C.circleWeights[c]) >= 0) c++;
  s.care = c;
  const child = s.ageGroup === "child";
  s.skills = {};
  for (const k of SKILLS)
    s.skills[k] =
      child && ["melee", "firearms", "driving", "mechanics"].includes(k)
        ? 0
        : ri(...K.start);
  if (!child) s.skills.driving += ri(1, 4);
  // some have rowed before: holidays, a club, a dad with a boat
  if (random() < K.rowedChance) s.skills.rowing += ri(...K.rowedBoost);
  const boost = (k) =>
    (s.skills[k] = Math.min(10, s.skills[k] + K.jobBoost + ri(-1, 1)));
  for (const [re, k] of JOBSKILL) if (re.test(s.jobTitle || "")) boost(k);
  for (const t of s.traits) for (const k of TRAITSKILL[t] || []) boost(k);
  if (s.ageGroup === "elderly") {
    const pool = ["cooking", "carpentry", "farming", "medicine", "mechanics"];
    for (let i = 0; i < 2; i++) {
      const k = pool.splice(Math.floor(random() * pool.length), 1)[0];
      s.skills[k] = Math.min(10, s.skills[k] + ri(...K.elderlyBoost));
    }
  }
}

// is o inside s's circle of care?
function inCircle(s, o) {
  if (s.care == null || !G.R) return false;
  const k = G.R[s.id][o.id].k,
    need = ["partner", "sibling", "parent", "child"].includes(k)
      ? 1
      : k === "friend"
        ? 2
        : k === "met" || k === "neighbour"
          ? 3
          : 4;
  return s.care >= need;
}

// how much a skill helps: 1 at skill 3, a few per cent per point either side
const skillMul = (s, k) => (s.skills ? 1 + (s.skills[k] - 3) * K.effect[k] : 1);

// used a skill successfully: it grows a little, with a log line at milestones
function practise(s, k, times = 1) {
  if (!s.skills) return;
  const was = s.skills[k];
  s.skills[k] = Math.min(10, was + K.gain * times);
  for (const m of K.milestones)
    if (was < m && s.skills[k] >= m)
      log(
        s,
        `${s.first} ${m >= 8 ? "has become an expert at" : m >= 6 ? "is getting good at" : "is getting the hang of"} ${SKILLWORD[k]}.`,
        0,
        "skill",
      );
}

// plain words for the survivor file
const w = (v, lo, hi) => (v <= 3 ? lo : v >= 8 ? hi : "");
function characterLine(s) {
  if (s.care == null) return "";
  return [
    [
      "Puts no one before themselves.",
      "Puts family first.",
      "Looks after family and friends.",
      "Looks out for anyone they know.",
      "Would help anyone.",
    ][s.care],
    w(s.nerve, "Jumpy.", "Keeps a cool head."),
    w(s.bravery, "Avoids danger.", "Walks towards trouble."),
    w(s.wits, "Slow to catch on.", "Quick-witted."),
    w(s.resolve, "Gives up easily.", "Doesn't give up."),
    w(s.leadership, "A follower.", "A natural leader."),
    w(s.temper, "Slow to anger.", "Has a temper."),
  ]
    .filter(Boolean)
    .join(" ");
}
const topSkills = (s) =>
  s.skills
    ? SKILLS.filter((k) => s.skills[k] >= 5)
        .sort((a, b) => s.skills[b] - s.skills[a])
        .slice(0, 3)
        .map((k) => SKILLWORD[k])
    : [];

// how much more (above 1) or less a frightened moment gets to them, by nerve
const fearMul = (s) =>
  Math.max(0.3, 1 + (5.5 - (s.nerve ?? 5.5)) * C.nerveFx.fearPer);
// steadiness of hand: aim and blows, by nerve
const steadyMul = (s) =>
  Math.max(0.5, 1 + ((s.nerve ?? 5.5) - 5.5) * C.nerveFx.steadyPer);
// how much sooner (above 1) or later they run from the dead, by bravery
const fleeBravery = (s) =>
  Math.max(0.5, 1 + (5.5 - (s.bravery ?? 5.5)) * C.braveryFx.fleePer);
// how much likelier (above 1) they are to go towards danger to help someone, by bravery
const helpBravery = (s) =>
  Math.max(0.2, 1 + ((s.bravery ?? 5.5) - 5.5) * C.braveryFx.helpPer);
// working under pressure (first aid, barricading, searching): frightened people with little nerve
// fumble; steady ones keep their hands working, even a little sharper
const pressureMul = (s) =>
  clamp(
    1 -
      ((s.fear || 0) / 100) * (5.5 - (s.nerve ?? 5.5)) * C.nerveFx.pressurePer,
    0.4,
    1.15,
  );
// how wild their choices go when frightened: 0 for the steady
const panicMuddle = (s) =>
  Math.max(
    0,
    ((s.fear || 0) / 100) * (5.5 - (s.nerve ?? 5.5)) * C.nerveFx.muddlePer,
  );
// the jumpy can freeze when the dead come close: true if they do now
function freezes(s) {
  const N = C.nerveFx,
    nv = s.nerve ?? 5.5;
  if (nv >= N.freezeBelow || G.clock < (s.frozeAt ?? -1e9) + N.freezeGap)
    return false;
  if (random() >= (N.freezeBelow - nv) * N.freezePer * (0.5 + s.fear / 100))
    return false;
  s.frozeAt = G.clock;
  s.frozen = rnd(...N.freezeFor);
  log(s, `${s.first} froze, unable to move.`, 0, "froze");
  return true;
}

export {
  ATTRS,
  fearMul,
  steadyMul,
  fleeBravery,
  helpBravery,
  freezes,
  pressureMul,
  panicMuddle,
  SKILLS,
  SKILLWORD,
  CIRCLES,
  giveCharacter,
  inCircle,
  skillMul,
  practise,
  characterLine,
  topSkills,
};
