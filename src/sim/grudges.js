// Grudges: scarcity, the moments people don't forgive, and what they do about them.
//
// Once people know things are badly wrong, food matters more: frightened, hungry people are slower to
// share and quicker to steal. That makes new moments to remember, on top of the ones in memories.js:
// - "shut the door on me": caught outside, someone knocks at a survivor's home and they won't open up;
// - "took the last of the food": someone empties the shared stores while others there are hungry.
// And grudges now show:
// - won't let them in: nobody opens the door to someone they hold a grudge against;
// - warn others off them: they tell people who trust them what that person did, and trust in them drops;
// - leave them behind: they won't run to help, or cover a supply run for, someone they hold a grudge against;
// - remember out loud: when they come face to face again, the log says what they remember.
// All the numbers are in RULES.grudges (and the grudge memories in RULES.memories).
import { inCircle } from "./character.js";
import { G } from "../state.js";
import { RULES } from "../rules.js";
import { random } from "../rng.js";
import { MEMTXT, GRUDGES, actedOn, remember, remembers } from "./memories.js";
import { alive, has, rel, trust } from "./people.js";
import { inL, zNear } from "./movement.js";
import { dayNo, log, say } from "./time.js";
import { note } from "./journal.js";
import { KNOW } from "./awareness.js";

// Hard times: once someone knows things are badly wrong, food matters more.
const hard = (s) => KNOW(s) >= 1;

const R = RULES.grudges;
// the grudges serious enough to bring up out loud and warn others about (a refusal isn't)
const SERIOUS = ["stole", "abandoned", "shutOut", "tookLast"];

// The worst thing s remembers o doing to them lately, if anything.
function grudge(s, o, kinds = GRUDGES) {
  let worst = null;
  for (const k of kinds)
    if (
      remembers(s, o, k) &&
      (!worst || RULES.memories.weight[k] > RULES.memories.weight[worst])
    )
      worst = k;
  return worst;
}

// How a memory reads in the third person: "Tom shutting the door on her".
const RECALL = {
  refused: "refusing to share with them",
  stole: "stealing from them",
  abandoned: "leaving them out there alone",
  shutOut: "shutting the door on them",
  tookLast: "taking the last of the food",
  fellOut: "that row",
};

// How much less willing someone is to share when things are bad: fear and hunger make people hoard.
function hoarding(s) {
  if (!hard(s)) return 0;
  return R.scaredHoard + ((s.fear || 0) / 100) * R.fearHoard;
}

// Is s hungry and desperate enough to steal? Lower bar once things are bad and going out is risky.
function stealHunger(s) {
  return hard(s) ? R.stealHungerScared : RULES.social.stealHunger;
}
function stealFromTrust(s) {
  return hard(s) ? R.stealFromTrustScared : RULES.social.stealFromTrust;
}
function stealChance(s) {
  return (
    RULES.social.stealChance *
    ((s.selfPreservation ?? 5) / R.selfPreservationScale) *
    (hard(s) ? R.stealScared : 1)
  );
}

// Caught outside while things are bad: knock at a nearby survivor home with someone in.
// Returns the home if they were let in, null if not (or nobody to ask).
function knock(s) {
  s.knocked = s.knocked || {};
  let best = null,
    bd = R.knockRange;
  for (const o of G.S) {
    if (o === s || !alive(o) || o.sleeping || o.home === s.home) continue;
    const l = o.home;
    if (!inL(o, l) || (s.knocked[l.id] || -1e9) > G.clock - R.knockAgain)
      continue;
    const d = Math.hypot(l.cx - s.x, l.cy - s.y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  if (!best) return null;
  const l = best.home;
  s.knocked[l.id] = G.clock;
  // whoever answers: the resident inside who trusts the knocker most
  const inside = G.S.filter(
    (o) => alive(o) && o !== s && o.home === l && inL(o, l) && !o.sleeping,
  ).sort((a, b) => rel(b, s).t - rel(a, s).t);
  const o = inside[0],
    g = grudge(o, s),
    t = rel(o, s).t,
    open =
      !g &&
      (t >= RULES.trust.letIn ||
        random() <
          R.openBase +
            (R.openTrust * t) / 100 -
            ((o.fear || 0) / 100) * R.openFear -
            (l.stock.food < R.openLowFood ? R.openShortOfFood : 0) -
            ((o.selfPreservation ?? 5) / 10) * R.openSelfPreservation +
            (inCircle(o, s) ? RULES.character.letInCircle : 0));
  if (open) {
    s.guestAt = l;
    trust(s, o, R.letInTrust);
    remember(s, o, "letIn");
    log(
      o,
      `${s.first} hammered on the door of ${l.name}, and ${o.first} let them in.`,
      1,
      "letin",
    );
    note(o, "letThemIn", { o: s });
    note(s, "wasLetIn", { o: o, place: l.name });
    say(o, "Quick, inside!");
    return l;
  }
  remember(s, o, "shutOut");
  trust(s, o, R.shutOutTrust);
  if (g)
    actedOn(
      o,
      s,
      "noDoor",
      `${o.first} wouldn't open the door to ${s.first}. ${o.first} remembers ${s.first} ${RECALL[g]}.`,
      `${s.first} was at the door. I didn't open it. Not after last time.`,
    );
  else
    log(
      o,
      `${s.first} hammered on the door of ${l.name}, but ${o.first} wouldn't open it.`,
      1,
      "shutout",
    );
  note(o, "keptShut", { o: s });
  note(s, "shutOut", { o, place: l.name });
  say(o, g ? "Go away. You know why." : "Sorry. We can't. Go!");
  say(s, "Please! Open the door!");
  // the people inside who heard it: some think less of the one who kept it shut
  for (const q of inside)
    if (q !== o && rel(q, s).t >= R.witnessCaresAt)
      trust(q, o, R.shutOutTrust / 2);
  return null;
}

// Someone took the last of the food from a place others are sheltering in, while they're hungry.
function tookLast(s, l) {
  const saw = G.S.filter(
    (o) =>
      o !== s &&
      alive(o) &&
      !o.sleeping &&
      inL(o, l) &&
      o.hunger >= R.lastHunger &&
      o.inv.food < RULES.decisions.restockBelow,
  );
  if (!saw.length) return;
  for (const o of saw) {
    remember(o, s, "tookLast");
    trust(o, s, R.tookLastTrust);
    note(o, "tookLastMe", { o: s, place: l.name });
  }
  log(
    s,
    `${s.first} took the last of the food at ${l.name}, with ${saw.map((o) => o.first).join(" and ")} watching.`,
    1,
    "betrayal",
  );
  say(saw[0], "That was the last of it!");
  say(
    s,
    s.selfPreservation >= RULES.character.lastFoodSelfPres
      ? "First come, first served."
      : "I'm sorry. I'm so hungry.",
  );
}

// When s and o are together: a grudge is remembered out loud, or passed on as a warning to a third.
function grudgeTalk(s, o) {
  const d = dayNo();
  s.recalled = s.recalled || {};
  // face to face with someone who wronged them: remembered in the log once a day
  const g = grudge(s, o, SERIOUS);
  if (g && s.recalled[o.id] !== d) {
    s.recalled[o.id] = d;
    log(s, `${s.first} remembers ${o.first} ${RECALL[g]}.`, 1, "recall");
    note(s, "recall", { o, what: MEMTXT[g], key: false });
    say(s, "I haven't forgotten.");
  }
  // warning o off someone else s holds a grudge against
  if (rel(o, s).t < R.warnOffTrust) return;
  s.warnedOff = s.warnedOff || {};
  for (const m of s.memories || []) {
    if (!SERIOUS.includes(m.kind) || m.who === o.id) continue;
    const x = G.S[m.who],
      k = o.id + ":" + x.id;
    if (!x || !alive(x) || s.warnedOff[k] || !remembers(s, x, m.kind)) continue;
    const tem = 1 + ((s.temper ?? 5.5) - 5.5) * RULES.character.temperGrudge;
    if (random() >= R.warnOffChance * tem) return;
    s.warnedOff[k] = d;
    const drop = R.warnOffDrop * (rel(o, s).t / 100) * tem;
    trust(o, x, -drop);
    log(
      s,
      `${s.first} warned ${o.first} about ${x.first}: "${x.first} ${MEMTXT[m.kind]}."`,
      1,
      "gossip",
    );
    note(o, "warnedOff", { o: s, x });
    say(s, `Watch ${x.first}. I mean it.`);
    return;
  }
}

// Would s leave o to it? Someone holding a grudge won't run to help or cover them.
function leaveBehind(s, o, why) {
  const g = grudge(s, o);
  if (!g || zNear(o.x, o.y, 4) === 0) return !!g;
  actedOn(
    s,
    o,
    "leave:" + why,
    `${s.first} saw ${o.first} in trouble and didn't go to help. ${s.first} remembers ${o.first} ${RECALL[g]}.`,
    `Saw ${o.first} in trouble. Stayed where I was. They made their choice.`,
  );
  return true;
}

export {
  grudge,
  hoarding,
  stealHunger,
  stealFromTrust,
  stealChance,
  knock,
  tookLast,
  grudgeTalk,
  leaveBehind,
  RECALL,
};
