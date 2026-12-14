// Townsfolk who get bitten and get away. A bite usually happens in a scuffle, not a mauling: most
// people shove the thing off and run, and then they have hours (the incubation, RULES.infection)
// before they turn. While they still have the strength to run, the dead lose them; once they're
// clear, they make their own call (sickness.js choosePlan: go to bed, see the GP, A&E, report the
// attack to the police, or carry on with the day), and the first time they're home with the
// family they tell them what happened, in their own words: before anyone knows what's going on,
// "some lunatic bit me". Once people know what a bite means, some lie and hide it instead.
//
// Only full-detail townsfolk can be bitten (nobody bites a timetable), so light-detail people never
// meet this; bitten townsfolk stay in full detail until they turn (detail.js).
import { G } from "../state.js";
import { DT, pick, ri, rnd } from "../core.js";
import { RULES } from "../rules.js";
import { random } from "../rng.js";
import { inL, steer } from "./movement.js";
import { housemates, story, whereAt } from "./story.js";
import { nameOf } from "./looks.js";

const R = RULES.bitten;

// v (a townsperson or officer) has just been bitten by zombie z.
function bitten(v, z) {
  v.bitAt = G.clock;
  // nobody knows what's going on yet: it was a madman, a drunk, a junkie
  v.bitUnaware = (G.stage || 0) < 2 && !v.aw;
  story(
    v,
    v.bitUnaware
      ? `Bitten ${whereAt(v)} by ${pick(R.whoUnaware)}.`
      : `Bitten by one of the dead ${whereAt(v)}.`,
  );
  // once people know what a bite means, some keep it to themselves: no telling the family, no
  // police, no doctors, they just go home or carry on and hope (sickness.js leaves those out)
  // Who hides it comes down to character: the less honest and the more they put themselves first,
  // the likelier; children nearly always tell. Townsfolk have no character sheet, so a bitten one
  // gets these two traits rolled now (named survivors already have theirs: secrets.js).
  if (v.honesty == null) v.honesty = ri(...RULES.character.honesty);
  if (v.selfPreservation == null)
    v.selfPreservation = ri(...RULES.character.selfPreservation);
  const H = R.hide,
    hideChance =
      v.ageGroup === "child"
        ? H.child
        : H.base +
          ((10 - v.honesty) / 10) * H.dishonest +
          (v.selfPreservation / 10) * H.selfish;
  v.bitHidden = !v.bitUnaware && random() < hideChance;
  if (random() < R.breakAway) {
    // shoved it off and ran: the dead lose them while they get clear
    v.freeUntil = G.clock + R.grace;
    v.runT = R.runFor;
    v.runA = Math.atan2(v.y - z.y, v.x - z.x);
    z.cd = Math.max(z.cd || 0, R.shove);
    story(v, "Shoved them off and ran.");
  }
}

// does the dead's sense skip this person? (just broken away, still clear of them)
const shaken = (b) => b.type === "i" && b.freeUntil > G.clock;

// a bitten townsperson each tick: running clear first, then telling the family once home.
// Returns true if it moved them (their routine waits).
function bittenTick(a) {
  if (a.runT > 0) {
    a.runT -= DT;
    a.a = a.runA + rnd(-0.3, 0.3);
    steer(a, R.runSpeed);
    return true;
  }
  if (a.bitAt != null && !a.told && a.home && inL(a, a.home)) {
    a.told = true;
    if (a.bitHidden) {
      story(a, "Came home and said nothing about the bite.");
      return false;
    }
    const mates = housemates(a).filter(
      (m) => !m.dead && m.type !== "z" && inL(m, a.home),
    );
    if (!mates.length) return false; // nobody home to tell (the plan already says what they did)
    const said = a.bitUnaware ? pick(R.saysUnaware) : pick(R.saysAware),
      who = nameOf(a) || "One of them";
    for (const m of mates) story(m, `${who} came home with a bite: "${said}"`);
    story(a, `Told the family: "${said}"`);
  }
  return false;
}

export { bitten, bittenTick, shaken };
