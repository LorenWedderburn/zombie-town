// Bodies (Session 9): everyone's age group, their physical stats and how much they can carry.
//
// Age sets the range each stat is rolled from: children are quick but weak, adults vary the most,
// the elderly are slower and tire sooner. Each stat runs 1 to 10 and nudges something a few per cent
// a point: speed for walking and running, strength for fighting and carrying, stamina for running
// and tiredness, health for recovering from wounds and holding out when starving.
//
// Carrying: food, water, bandages, ammo and planks all weigh something (RULES.carry.weight). Room
// comes from pockets, a backpack if they own one, and their arms. A search takes only what fits.
// Children never go on dangerous chores, and a parent or carer with a child or elderly person at
// home won't walk far for supplies unless desperate.
//
// Light-detail townsfolk: their age group and pace are set once at the start and never change, so
// being light makes no difference.
import { bagKg } from "./items.js";
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { ri } from "../core.js";

const R = RULES.body,
  C = RULES.carry;
const STATS = ["speed", "strength", "stamina", "health"];
const group = (age) =>
  age < R.childUnder ? "child" : age >= R.elderlyFrom ? "elderly" : "adult";

// a named survivor's body, once their age is known
function giveBody(s) {
  s.ageGroup = group(s.age);
  const r = R.ranges[s.ageGroup];
  s.body = {};
  for (const k of STATS) s.body[k] = ri(...r[k]);
  s.backpack = random() < C.backpackChance[s.ageGroup];
  if (s.ageGroup === "child") {
    // no guns, badges or nursing for a child
    s.traits = s.traits.filter(
      (t) => !["Ex-cop", "Medic", "Farmer"].includes(t),
    );
    s.gun = false;
    s.inv.ammo = 0;
    s.inv.meds = 0;
  }
}

// a townsperson's age group and walking pace
function townBody(c) {
  const w = R.townAges;
  let r = random();
  c.ageGroup =
    r < w.child ? "child" : r < w.child + w.elderly ? "elderly" : "adult";
  c.sp *= R.townPace[c.ageGroup];
}

// How far the sickness has taken hold in someone bitten: 0 just bitten, 1 about to turn.
const sickness = (s) =>
  (s.type === "i" || s.hidBite) && s.t0 > 0
    ? Math.min(1, Math.max(0, 1 - s.t / s.t0))
    : 0;
// a stat as it is now: the bitten get weaker, slower and shorter of breath as the fever takes hold
const stat = (s, k) =>
  s.body ? Math.max(1, s.body[k] - sickness(s) * R.sickLoss) : R.mid;
const mul = (s, k, per) => (s.body ? 1 + (stat(s, k) - R.mid) * per : 1);
const walkPace = (s) => mul(s, "speed", R.walkPer);
const runPace = (s) =>
  mul(s, "speed", R.runPer) * mul(s, "stamina", R.runStaminaPer);
const fightMul = (s) => mul(s, "strength", R.fightPer);
const tireMul = (s) => mul(s, "stamina", -R.tirePer);
const healMul = (s) => mul(s, "health", R.healPer);
const starveMul = (s) => mul(s, "health", -R.starvePer);

// carrying, in kilograms
const room = (s) => {
  const st = s.body ? s.body.strength : 5;
  return {
    pockets: C.pockets,
    backpack: s.backpack ? st * C.backpackPerStrength : 0,
    arms: st * C.armsPerStrength,
  };
};
const capacity = (s) => {
  const r = room(s);
  return r.pockets + r.backpack + r.arms;
};
const load = (s) => {
  if (s.bag) return bagKg(s);
  let w = 0;
  for (const k in C.weight) w += (s.inv[k] || 0) * C.weight[k];
  return w;
};
// how many of something they can still pick up
const canTake = (s, k, n) =>
  Math.max(
    0,
    Math.min(n, Math.floor((capacity(s) - load(s) + 1e-9) / C.weight[k])),
  );

const isChild = (s) => s.ageGroup === "child";
// the child or elderly person at home this survivor is looking after, if any
function dependant(s) {
  if (s.ageGroup !== "adult") return null;
  for (const o of G.S)
    if (
      o !== s &&
      o.hh === s.hh &&
      o.type === "s" &&
      !o.gone &&
      o.ageGroup !== "adult"
    )
      return o;
  return null;
}
// too far to go for supplies with someone to look after at home?
const tooFar = (s, d) =>
  d > R.familyRange &&
  Math.max(s.hunger, s.thirst) < R.desperateAt &&
  dependant(s);

// plain words for the survivor file
const WORDS = {
  speed: ["Slow on their feet.", "", "Quick on their feet."],
  strength: ["Not strong.", "", "Strong."],
  stamina: ["Tires easily.", "", "Has plenty of stamina."],
  health: ["In poor health.", "", "In good health."],
};
const bodyLine = (s) =>
  s.body
    ? STATS.map((k) => WORDS[k][s.body[k] <= 3 ? 0 : s.body[k] >= 8 ? 2 : 1])
        .filter(Boolean)
        .join(" ")
    : "";

export {
  sickness,
  stat,
  giveBody,
  townBody,
  walkPace,
  runPace,
  fightMul,
  tireMul,
  healMul,
  starveMul,
  room,
  capacity,
  load,
  canTake,
  isChild,
  dependant,
  tooFar,
  bodyLine,
};
