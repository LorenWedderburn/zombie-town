// The ward alarm: hospital staff on shift noticing a patient who has got back up.
//
// When someone dies in the hospital and rises, the nearest member of staff on shift sees a patient
// sitting up and goes over, thinking they've come round ("Easy, love, lie back down"). That's the
// same confusion first encounters give survivors. It sinks in after a short while (slower at night,
// in the dark, on a thin night shift), or at once if the patient lunges while they're close. Then
// they raise the alarm:
//   - every townsperson in the building understands and gets out (they go home and hide)
//   - named survivors in the building or near enough to hear the shouting learn something is badly
//     wrong, get a fright (which feeds their dread) and write it in their log
//   - the staff phone it in, so the authorities hear about it far more reliably than a rumour
// If the nurse is bitten before it sinks in, their scream raises the alarm instead.
// If nobody is on shift, nobody notices: the risen patient walks the empty ward.
//
// Light-detail people: the staff are unnamed townsfolk with a shift (see shifts.js), so the
// nurse has no log of their own; only named survivors who hear the alarm write about it.
import { G } from "../state.js";
import { dist, pick, rnd } from "../core.js";
import { learn, report } from "./awareness.js";
import { note } from "./journal.js";
import { inL, pathToP } from "./movement.js";
import { darkness, log, say } from "./time.js";
import { RULES } from "../rules.js";

const R = RULES.wards;

// Called once when someone turns. Starts a nurse's confused walk over, if anyone is on shift.
function patientRose(z) {
  const hosp = G.L.find((l) => l.kind === "hospital");
  if (!hosp || !inL(z, hosp)) return;
  const staff = G.ag.filter(
    (a) =>
      a.type === "c" &&
      a.shift &&
      a.onDuty &&
      !(a.ward && !a.ward.done) &&
      inL(a, hosp),
  );
  if (!staff.length) return;
  const nurse = staff.reduce((p, q) => (dist(q, z) < dist(p, z) ? q : p));
  const slow = 1 + darkness() * (R.nightSlower - 1);
  nurse.ward = { z, hosp, at: G.clock + rnd(...R.realiseAfter) * slow };
  if (nurse.aw) return raise(nurse, false); // already knows what this means
  nurse.goL = null;
  nurse.path = pathToP(nurse, z) || [];
  nurse.wait = R.realiseAfter[1] * R.nightSlower;
  say(
    nurse,
    pick(["Easy, love, lie back down.", "You're awake? Let me help you."]),
  );
}

// Every tick: has it sunk in for any nurse who went over?
function wardsTick() {
  for (const a of G.ag) {
    const w = a.ward;
    if (!w || w.done) continue;
    if (a.dead || a.type === "z") {
      w.done = true;
      continue;
    }
    if (a.type === "i")
      raise(a, true); // bitten: the scream says it all
    else if (
      G.clock >= w.at ||
      (w.z.cd <= 0 && dist(a, w.z) < R.closeUp) ||
      a.aw
    )
      raise(a, false);
  }
}

function raise(nurse, bitten) {
  const w = nurse.ward,
    z = w.z,
    hosp = w.hosp,
    who = z.first ? z.first : "a patient";
  w.done = true;
  say(
    nurse,
    bitten
      ? "It bit me! Get out, all of you!"
      : pick(["Get away from the beds!", "Everyone out! Now!"]),
  );
  log(
    null,
    bitten
      ? `At the hospital, a nurse who went to help ${who} was bitten. Their screams raised the alarm.`
      : `At the hospital, ${nurse.nightShift ? "a nurse on the night shift" : "a nurse"} raised the alarm: ${who} had died and got back up.`,
    0,
    "alarm",
  );
  // townsfolk in the building get out and go home to hide
  for (const a of G.ag)
    if (a.type === "c" && inL(a, hosp)) {
      a.aw = true;
      a.hide = true;
      a.path = null;
      a.goL = null;
      a.wait = 0;
    }
  // named survivors in the building, or close enough to hear it
  for (const s of G.S) {
    // patients in the other beds hear it too
    if (s === z || s.gone || (s.type !== "s" && s.type !== "i")) continue;
    if (!inL(s, hosp) && dist(s, z) > R.heardWithin) continue;
    learn(s, R.learn);
    s.fear = Math.max(s.fear || 0, R.fright);
    note(s, "wardAlarm", { o: z.first ? z : null, bitten, key: "wardAlarm" });
  }
  report(R.report.weight, R.report.chance);
}

export { patientRose, wardsTick };
