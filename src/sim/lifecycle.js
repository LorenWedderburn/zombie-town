// The zombie lifecycle: how the dead change after they get back up, and who they still are.
//
// Fresh: for the first day or so a newly turned zombie can run (RULES.lifecycle.runFor). It's
// stiff with nothing yet, so it's also hard to put down. That's why a turning inside a house is
// so deadly: whoever is in the next room has seconds, not minutes.
//
// Decay: after that it slows to the usual pace, then keeps slowing over the following weeks
// (decayDays) until it's a slow, weak shambler (minSpeed), easier to drop. Cold will speed this
// up once there are seasons; for now it runs on time alone.
//
// Who they were: a zombie keeps what it was wearing and its size. An officer's stab vest takes
// blows that would stop anyone else, heavy work clothes help a little, and a child is small and
// easy to miss with a shot or not notice until it's close.
//
// Zombies that weren't seen turning (dropped in by you, or from outside town) count as having
// been dead for unknownDays.
//
// Light-detail people: nothing here runs per tick. It is worked out from turnedAt and a few
// flags whenever a zombie moves or is fought, so being light makes no difference.
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { DAY } from "../core.js";

const R = RULES.lifecycle;

// days since this zombie got back up
function deadFor(z, clock = G.clock) {
  return z.turnedAt == null ? R.unknownDays : (clock - z.turnedAt) / DAY;
}
// 0 at runFor + easeFor, 1 by the end of decayDays: how far gone it is
function rot(d) {
  return Math.min(1, Math.max(0, (d - R.runFor - R.easeFor) / R.decayDays));
}
// how fast it moves when it's after someone, against a zombie that's a few days dead (1)
function speedOf(d) {
  if (d < R.runFor) return R.runSpeed;
  if (d < R.runFor + R.easeFor)
    return R.runSpeed + ((1 - R.runSpeed) * (d - R.runFor)) / R.easeFor;
  return 1 - (1 - R.minSpeed) * rot(d);
}
// chasing pace; wandering, a fresh one still only shuffles
function zSpeed(z, chasing) {
  const m = speedOf(deadFor(z));
  return chasing ? m : Math.min(1, m);
}
// how much easier (> 1) or harder (< 1) it is to put down than usual
function downMul(z, melee) {
  const d = deadFor(z);
  let m =
    d < R.runFor + R.easeFor ? R.freshDown : 1 + (R.rottenDown - 1) * rot(d);
  if (melee && z.vest) m *= R.vestMelee;
  if (melee && z.workwear) m *= R.workwearMelee;
  if (!melee && z.small) m *= R.childShot;
  return m;
}
// how hard it hits: weaker as it rots
function hitMul(z) {
  return 1 - (1 - R.rottenHit) * rot(deadFor(z));
}
// note what they had on and how big they are, as they turn
function rememberWho(a) {
  if (a.wasCop) a.vest = true;
  const job = a.job && a.job !== a.home ? a.job.kind : null;
  if (job && R.workwear.includes(job)) a.workwear = true;
  if (a.home && a.home.kind === "farmhouse" && a.job === a.home)
    a.workwear = true;
  if (a.ageGroup === "child") a.small = true;
}

// The run's virulence (0 slow to 1 fast): every bite's time to turning is scaled by this.
function biteMul() {
  const I = RULES.infection,
    v = G.vir ?? 0.5;
  return I.biteSlow + (I.biteFast - I.biteSlow) * v;
}
// hours from the start (6am) until patient zero turns
function pzHours(r) {
  const I = RULES.infection,
    v = G.vir ?? 0.5,
    h = I.pzSlowest + (I.pzFastest - I.pzSlowest) * v;
  return Math.min(
    I.pzSlowest,
    Math.max(I.pzFastest, h * (1 + (r * 2 - 1) * I.pzSpread)),
  );
}

// a line for the who-box: how long dead and how it moves (shared with the screen)
function freshLine(turnedAt, clock) {
  const d = turnedAt == null ? R.unknownDays : (clock - turnedAt) / DAY;
  if (turnedAt == null) return "Been dead a while: slow and stiff";
  if (d < R.runFor)
    return `Freshly turned (${d < 1 / 24 ? "minutes" : Math.max(1, Math.round(d * 24)) + "h"} ago): fast, it can run`;
  if (d < R.runFor + R.easeFor) return "Turned a day or two ago: still quick";
  const days = Math.round(d),
    m = speedOf(d);
  return `Dead ${days} days: ${m > 0.85 ? "steady pace" : m > 0.65 ? "slowing down" : "a slow, rotting shambler"}`;
}

export {
  deadFor,
  zSpeed,
  downMul,
  hitMul,
  rememberWho,
  freshLine,
  biteMul,
  pzHours,
};
