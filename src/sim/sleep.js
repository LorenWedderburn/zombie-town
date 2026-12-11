// Sleep: how hard it is to wake someone.
//
// Sleepers don't wake just because one of the dead is in the room. Each second it's close by there
// is a small chance they stir (RULES.sleep): bigger the closer it is, much bigger for a Light sleeper,
// much smaller for a Heavy sleeper, smaller when they're worn out and bigger when they've already
// slept enough, and a little bigger for anyone who knows what's out there. Being bitten or grabbed
// always wakes them, and so does a scream, a gunshot, breaking glass or someone breaking in close
// by (sounds.js).
//
// Light detail (once Session 7 exists): townsfolk sleep on the clock and only these sounds and
// attacks wake them.
import { has } from "./people.js";
import { KNOW } from "./awareness.js";
import { hour, log, say } from "./time.js";
import { BOOK, note } from "./journal.js";
import { DAY, pick } from "../core.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";

const R = RULES.sleep;

// Chance per second that `s`, asleep, wakes with one of the dead `d` tiles away.
function wakeRate(s, d) {
  if (d > R.range) return 0;
  let p = R.perSecond * (1 + R.closeBoost * (1 - d / R.range));
  if (has(s, "Light sleeper")) p *= R.light;
  if (has(s, "Heavy sleeper")) p *= R.heavy;
  if (s.fatigue >= R.exhaustedAt) p *= R.exhausted;
  else if (s.fatigue <= R.restedAt) p *= R.rested;
  if (KNOW(s) === 2) p *= R.knows;
  return p;
}

// Called each tick while asleep with one of the dead in sight `d` tiles away. True if they woke.
function stirs(s, d, dt) {
  if (random() >= wakeRate(s, d) * dt) return false;
  wake(s, "something");
  return true;
}

// Wake `s` now. why: "something" (a noise in the dark), "bitten", or a sound kind.
function wake(s, why) {
  if (!s.sleeping) return;
  s.sleeping = false;
  s.goal = null;
  s.path = null;
  const txt = R.wokeBy[why] || R.wokeBy.something;
  log(s, `${s.first} woke ${txt}.`, 1, "wake");
  note(s, "woke", { why: txt });
  if (s.thT <= 0)
    say(s, pick(["What was that?", "Hello? Who's there?", "Wha…?"]));
}

Object.assign(BOOK, {
  upNight: () => [
    "Up in the night again.",
    "warmth",
    1,
    [
      "Cold floor.",
      "The house is so quiet at this hour.",
      "Stood at the window a while.",
    ],
  ],
  earlyUp: () => [
    "Up before everyone, as usual.",
    "warmth",
    1,
    ["Kettle on.", "Watched the light come up."],
  ],
  woke: (s, t, { why }) => [
    `Woke ${why}.`,
    "fear",
    2,
    [
      "Heart going like a drum.",
      "Lay there listening.",
      "Couldn't get back to sleep.",
    ],
  ],
});

// Each tick while asleep: habits that get people up whatever is going on.
function sleepTick(s, dt) {
  if (!s.sleeping) return;
  const h = hour();
  if (
    has(s, "Up in the night") &&
    h < 5 &&
    random() < (R.upInTheNight * dt) / (DAY / 24)
  ) {
    s.sleeping = false;
    s.goal = null;
    s.status = "Up for the loo";
    note(s, "upNight");
  } else if (
    has(s, "Early riser") &&
    h >= R.earlyRiserAt &&
    h < R.earlyRiserAt + 1 &&
    s.fatigue < R.earlyRiserTired
  ) {
    s.sleeping = false;
    s.goal = null;
    note(s, "earlyUp");
  }
}

export { wakeRate, stirs, wake, sleepTick };
