// What people understand about the outbreak, witnessing, and radio broadcasts.
import { G } from "../state.js";
import { CROP, DAY, DT, bid, map, rnd, ti } from "../core.js";
import { each, los } from "./movement.js";
import { alive } from "./people.js";
import { hour, log, say, stamp } from "./time.js";
import { note } from "./journal.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { radioJolt } from "./dread.js";

// 0 = unaware (thinks they're sick or violent people), 1 = uneasy, 2 = knows the truth
const KNOW = (s) =>
  s.aw < RULES.awareness.uneasy ? 0 : s.aw < RULES.awareness.knows ? 1 : 2;
const KNOWL = ["Unaware", "Uneasy", "Knows the truth"];
function learn(s, amt) {
  const b = KNOW(s);
  s.aw = Math.min(100, s.aw + amt);
  const a = KNOW(s);
  if (a > b) {
    if (a === 1) s.uneasyAt = s.uneasyAt || stamp();
    else s.learnedAt = s.learnedAt || stamp();
    if (a === 1) {
      log(
        s,
        `${s.first} is starting to think something is very wrong.`,
        1,
        "uneasy",
      );
      note(s, "uneasy");
      say(s, "That wasn't normal. None of this is normal.");
    } else {
      log(s, `${s.first} now understands: the dead are walking.`, 1, "learn");
      note(s, "learn");
      say(s, "They're not sick. They're dead. They're all dead.");
    }
  }
}
function witness(x, y, amt) {
  const r = RULES.awareness.witnessRange;
  each(x, y, r, (b) => {
    if (b.dead || (b.x - x) ** 2 + (b.y - y) ** 2 > r * r) return;
    if (b.type === "c") {
      if (random() < RULES.awareness.civilianWitness) b.aw = true;
    } else if (b.type === "p") {
      if (random() < RULES.awareness.officerWitness) b.aware = true;
    } else if (b.type === "s" && !b.sleeping && los(b, { x, y })) learn(b, amt);
  });
}
const at = (d, h) => (((d - 1) * 24 + h - 6) / 24) * DAY;
// The authorities only learn what gets reported to them. Bites, turnings, hospital admissions, arrests and
// officers being bitten each add reports, with a roll for whether anyone actually calls it in. A broadcast goes
// out once enough reports pile up, after a random delay while officials dither, at the next news slot. A quiet
// outbreak means a quiet radio, and people have to work it out for themselves.
// The broadcasts and the news hours live in rules.js (RULES.radio).
const BC = RULES.radio.broadcasts;
const NEWS = RULES.radio.newsHours;
function report(n, chance = RULES.radio.reportChance) {
  if (random() < chance) G.official += n * rnd(...RULES.radio.reportSpread);
}
function radioTick() {
  if (G.bcI >= BC.length) return;
  if (G.bcPend < 0 && G.official >= BC[G.bcI].need)
    G.bcPend =
      G.clock +
      ((rnd(...RULES.radio.delayHours) * DAY) / 24) *
        (1 + G.bcI * RULES.radio.delayGrowth);
  if (G.bcPend >= 0 && G.clock >= G.bcPend) {
    const h = Math.floor(hour());
    if (NEWS.includes(h) && Math.floor(hour() - (DT * 24) / DAY) !== h) {
      broadcast(BC[G.bcI++]);
      G.bcPend = -1;
    }
  }
}

function broadcast(b) {
  G.radio = b.txt;
  G.radioT = 25;
  log(null, "Radio: " + b.txt, "radio", "radio");
  for (const s of G.S)
    if (alive(s)) {
      const c = ti(s);
      if (bid[c] >= 0 && map[c] !== CROP) {
        note(s, "radio", { txt: b.txt, key: false });
        learn(s, b.learn);
        radioJolt(s);
        if (s.thT <= 0) say(s, "Did you hear the radio?");
      }
    }
  for (const a of G.ag) {
    if (a.type === "c" && random() < b.civilians) a.aw = true;
    if (a.type === "p" && b.police) a.aware = true;
  }
}

export {
  KNOW,
  KNOWL,
  learn,
  witness,
  at,
  BC,
  NEWS,
  report,
  radioTick,
  broadcast,
};
