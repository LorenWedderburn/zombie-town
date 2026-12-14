// Falling ill: what someone with the fever decides to do about it, before anyone knows what it is.
//
// Not everyone with a fever takes to their bed. When a named survivor first falls ill, they pick a
// plan that fits who they are (RULES.sickness):
//   home      go to bed and sleep it off. Stubborn people mostly do this.
//   gp        walk to the GP surgery and wait to be seen (only while it's open). The GP may send them
//             on to the hospital, which a stubborn patient may refuse, and may report it: a sharp GP is
//             one way a town catches on early.
//   hospital  take themselves to A&E. More likely for people who put their own survival first.
// Family and friends who come to look after them may want to take them to hospital instead. A
// stubborn patient only agrees if the person asking is persuasive enough (persuade() below).
//
// Feverish townsfolk pick a plan the same way, by chance alone, and their routine takes them there.
// Light detail (once Session 7 exists): townsfolk just pick a plan and jump to the place on the clock.
import { story } from "./story.js";
import { G } from "../state.js";
import { DAY, clamp } from "../core.js";
import { report } from "./awareness.js";
import { inL } from "./movement.js";
import { hour, log, say } from "./time.js";
import { note } from "./journal.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";

const R = RULES.sickness;
const HOUR = DAY / 24;

const gpOpen = () => hour() >= R.gpOpens && hour() < R.gpCloses;
const place = (kind) => G.L.find((l) => l.kind === kind);

// Pick what someone newly feverish does. Named survivors weigh it by character; townsfolk by chance.
function choosePlan(a) {
  const st = a.stubbornness ?? 5,
    sp = a.selfPreservation ?? 5,
    stam = a.body ? (a.body.stamina ?? 5) : 5,
    res = a.resolve ?? 5,
    w = {
      home: R.home + (st / 10) * R.homeStubborn,
      // carrying on as if it's nothing: the stubborn, the tough, the determined, and those with
      // people depending on them; not those who put their own survival first
      push: Math.max(
        0,
        R.push +
          (st / 10) * R.pushStubborn +
          (stam / 10) * R.pushStamina +
          (res / 10) * R.pushResolve +
          ((a.care ?? 0) >= 1 ? R.pushProvider : 0) -
          (sp / 10) * R.pushSelfPreservation,
      ),
      gp:
        !a.bitHidden &&
        hour() >= R.gpFrom &&
        hour() < R.gpCloses &&
        place("surgery")
          ? R.gp + ((10 - st) / 10) * R.gpNotStubborn
          : 0,
      hospital:
        !a.bitHidden && place("hospital")
          ? R.hospital + (sp / 10) * R.hospitalSelfPreservation
          : 0,
      // a townsperson someone bit can go and report the attack (bitten.js)
      police:
        !a.name && a.bitAt != null && !a.bitHidden && place("police")
          ? RULES.bitten.police
          : 0,
    };
  let r = random() * (w.home + w.push + w.gp + w.hospital + w.police);
  for (const k of ["home", "push", "gp", "hospital", "police"]) {
    r -= w[k];
    if (r < 0) return k;
  }
  return "home";
}

// Where a feverish person is heading right now, given their plan.
function sickTarget(a) {
  if (a.bedL) return a.bedL;
  if (!a.sickPlan) {
    a.sickPlan = choosePlan(a);
    if (a.sickPlan === "push")
      a.pushUntil =
        G.clock +
        (R.pushFor[0] + random() * (R.pushFor[1] - R.pushFor[0])) * HOUR;
    if (!a.name)
      story(
        a,
        (a.bitAt != null
          ? {
              home: a.bitHidden
                ? "Covered the bite up and went home."
                : "Shaken up; went home to rest.",
              gp: "Went to the GP to get the bite looked at.",
              hospital: "Went to A&E to get the bite seen to.",
              push: "Stuck a plaster on it and carried on with the day.",
              police: "Went to the police station to report the attack.",
            }
          : {
              home: "Felt terrible and took to bed.",
              gp: "Felt feverish and went to see the GP.",
              hospital: "Felt awful and took themselves to A&E.",
              push: "Felt rotten, but went in to work anyway.",
            })[a.sickPlan],
      ); // story.js
    if (a.name) {
      const txt = {
        home: `${a.first} feels terrible and wants nothing but their own bed.`,
        gp: `${a.first} feels terrible and is going to see the GP.`,
        hospital: `${a.first} feels terrible and is taking themselves to A&E.`,
        push: `${a.first} feels awful, but is determined to get through the day.`,
      }[a.sickPlan];
      log(a, txt, 0, "care");
      note(a, "sickPlan", { plan: a.sickPlan });
    }
  }
  if (a.sickPlan === "push") {
    // close to the end, or just worn down: give up and go home to bed
    if (a.t < R.giveUpHours * HOUR || G.clock > (a.pushUntil ?? Infinity)) {
      a.sickPlan = "home";
      if (a.name) {
        log(
          a,
          `${a.first} couldn't push through any more, and headed home.`,
          0,
          "care",
        );
        say(a, "I can't… I need to lie down.");
      }
      return a.home;
    }
    // named survivors: work in working hours, home otherwise (townsfolk keep their routine: civilians.js)
    const h = hour();
    return a.job &&
      a.job !== a.home &&
      h >= R.pushWorkFrom &&
      h < RULES.civilians.workUntil
      ? a.job
      : a.home;
  }
  if (a.sickPlan === "police") {
    // reporting the attack at the front desk, then home to rest (bitten.js)
    const st = place("police");
    if (st && !inL(a, st)) return st;
    if (st) {
      const rp = RULES.radio.civilianBitten;
      report(rp.weight * RULES.bitten.reportWeight, 1);
      story(a, "Gave a statement at the police station, then went home.");
    }
    a.sickPlan = "home";
    return a.home;
  }
  if (a.sickPlan === "gp") {
    const gp = place("surgery");
    if (gp && (gpOpen() || inL(a, gp))) return gp;
    // too early: stay in until it opens
    if (gp && hour() >= R.gpFrom && hour() < R.gpOpens) return a.home;
    a.sickPlan = "home";
    if (a.name)
      log(
        a,
        `The GP surgery had shut by the time ${a.first} got there. They went home to bed.`,
        0,
        "care",
      );
  }
  if (a.sickPlan === "hospital") return place("hospital") || a.home;
  return a.home;
}

// Once they reach where they were heading. Returns true if they stay there (in a bed).
function arrived(a, l) {
  // at home, waiting for the GP to open: don't go to bed yet
  if (l === a.home && a.sickPlan === "gp") {
    a.status = "Waiting for the GP surgery to open";
    return false;
  }
  if (l.kind === "surgery") {
    if (a.gpT == null) {
      a.gpT = G.clock + R.gpWaitHours * HOUR;
      a.status = "Waiting to be seen at the GP surgery";
      return false;
    }
    if (G.clock < a.gpT) return false;
    seenByGP(a);
    return false;
  }
  if (l.kind === "hospital") {
    report(RULES.radio.admitted.weight, RULES.radio.admitted.chance);
    if (a.name) {
      log(
        a,
        `${a.first} turned up at A&E with a fever. The staff admitted them.`,
        1,
        "care",
      );
      note(a, "admitted", { o: { first: "the staff" } });
    }
  }
  return true;
}

// The GP sees them: maybe a referral to the hospital, maybe a call to the authorities.
function seenByGP(a) {
  a.gpT = null;
  const refer = random() < R.gpRefers,
    stubborn = (a.stubbornness ?? 5) >= R.refusesReferralAt;
  if (random() < R.gpReports) report(R.gpReportWeight, 1);
  if (refer && !stubborn && place("hospital")) {
    a.sickPlan = "hospital";
    if (a.name)
      log(
        a,
        `The GP took one look at ${a.first} and sent them straight to the hospital.`,
        1,
        "care",
      );
  } else {
    a.sickPlan = "home";
    if (a.name)
      log(
        a,
        refer
          ? `The GP wanted ${a.first} in hospital. ${a.first} refused and went home to bed.`
          : `The GP told ${a.first} it was probably a virus: rest and fluids. ${a.first} went home.`,
        1,
        "care",
      );
    if (a.name && refer)
      say(a, "I'm not going to any hospital. I just need sleep.");
  }
}

// Can carer c talk patient p into going to hospital? Stubborn people take a very persuasive person.
function persuade(c, p) {
  if ((p.stubbornness ?? 5) < R.stubbornFrom) return true;
  const chance = clamp(
    R.persuadeBase +
      ((c.persuasion ?? 5) - (p.stubbornness ?? 5)) * R.persuadeStep,
    0,
    1,
  );
  const ok = random() < chance;
  log(
    c,
    ok
      ? `${p.first} didn't want to go to hospital, but ${c.first} talked them round.`
      : `${c.first} tried to get ${p.first} to go to hospital. ${p.first} wouldn't hear of it.`,
    1,
    "care",
  );
  say(
    p,
    ok
      ? "Fine. Fine! If it'll stop you nagging."
      : "No. No hospitals. I'll be fine.",
  );
  return ok;
}

// Feverish townsfolk: their routine heads for the plan's place, and waits at the GP to be seen.
function civSick(a) {
  const t = sickTarget(a);
  if (t.kind === "surgery" && inL(a, t)) {
    if (a.gpT == null) a.gpT = G.clock + R.gpWaitHours * HOUR;
    else if (G.clock >= a.gpT) seenByGP(a);
  }
  return t;
}

export { sickTarget, arrived, persuade, civSick, choosePlan };
