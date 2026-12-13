// Rumours: stories about places that spread by word of mouth, and may not be true.
//
// A rumour is a claim about a place: that it's safe ("the army is evacuating people from the
// school"), that there's food there, or that it's overrun ("the Timber yard is full of them").
// The simulation starts them two ways (RULES.rumours):
// - from something seen: a survivor who sees a crowd of the dead round a building starts a true
//   "overrun" rumour about it;
// - from hearsay: now and then, once things turn strange, a survivor picks something up from a
//   neighbour or someone at the shop. Nobody checks; whether it's true is down to the town.
//
// Rumours spread like knowledge does (knowledge.js): when two survivors chat, one may pass on a
// rumour they believe. How well it lands depends on trust, professional standing and the listener's
// scepticism. A rattled or not very honest teller may garble it: a different place, or a bigger
// claim ("there's food at the farm" becomes "the farm is safe and full of food"). A garbled
// rumour is a new rumour of its own, with its parent remembered.
//
// Believers act on rumours (mind.js): a frightened believer heads for the promised safety, a hungry
// one for the promised food, and everyone steers clear of a place they believe is overrun. Whether
// it's true is found out on the spot: anyone who believes it and gets close sees for themselves.
// Then trust in whoever told them goes up or down, and someone who has seen the truth can set
// others straight (leaders do it best).
//
// News of the dead (trust that outlives people): what a survivor did, remembered by the people they
// did it to (memories.js), keeps travelling after they die. Someone who knew them can learn it days
// later, and how they feel about the dead person, and that person's family, shifts.
//
// Light-detail people: only named survivors hold, pass on and act on rumours and news, so being
// light makes no difference. Townsfolk are only ever the unnamed "someone at the shop".
import { G } from "../state.js";
import { DAY, pick } from "../core.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { alive, rel, trust } from "./people.js";
import { inL, los, zInside, zNear } from "./movement.js";
import { log, say, stamp } from "./time.js";
import { note } from "./journal.js";
import { credibility, composure } from "./knowledge.js";
import { MEMTXT } from "./memories.js";

const R = RULES.rumours;
const HOUR = DAY / 24;

// what the claim says, filled with the place's name
const TXT = {
  safe: [
    "the army is evacuating people from {p}",
    "{p} is safe: they've locked it down",
    "there are police guarding {p}",
    "people are holed up safe at {p}",
  ],
  food: ["there's food at {p}", "{p} is still full of food"],
  overrun: ["{p} is full of them", "{p} is crawling with them"],
};
const KINDS = {
  safe: R.safeKinds,
  food: R.foodKinds,
  overrun: R.safeKinds.concat(R.foodKinds),
};

function rumourReset() {
  G.rum = [];
  G.rumT = 0;
  G.deeds = [];
}

const bel = (s, r) => (s.rum && s.rum[r.id]) || 0;
const believesR = (s, r) => bel(s, r) >= R.believeAt && !knows(s, r);
// what they saw for themselves; a good report goes stale after a while (things change), a bad one doesn't
const knows = (s, r) =>
  s.rumKnow &&
  s.rumKnow[r.id] != null &&
  (s.rumKnow[r.id] === false || G.clock - s.rumKnowAt[r.id] < R.knowFor * DAY);

// how close the dead are to a place
const dzAt = (l) => zInside(l) + zNear(l.cx, l.cy, R.nearPlace);
// is the claim true right now?
function truth(r) {
  const l = G.L[r.l];
  if (r.claim === "safe") {
    if (dzAt(l) > R.safeMax) return false;
    // there is no army; "police guarding it" needs an officer there; "holed up safe" needs people
    if (r.v === 0) return false;
    if (r.v === 2)
      return G.ag.some(
        (a) =>
          a.type === "p" &&
          !a.dead &&
          Math.hypot(a.x - l.cx, a.y - l.cy) < R.nearPlace + 4,
      );
    return G.ag.some(
      (a) => !a.dead && (a.type === "c" || a.type === "s") && inL(a, l),
    );
  }
  if (r.claim === "food") return (l.stock.food || 0) >= R.foodEnough;
  return dzAt(l) >= R.overrunMin;
}

function make(claim, l, by, how, parent = null) {
  const r = {
    id: G.rum.length,
    claim,
    l: l.id,
    v: 0, // which wording (truth depends on it for "safe")
    txt: "",
    by: by.id,
    how, // "saw", a hearsay source, or "garbled"
    parent,
    at: stamp(),
    found: null, // what the first person to check found: true or false
    believed: 0,
    victims: [],
  };
  r.v = Math.floor(random() * TXT[claim].length);
  r.txt = TXT[claim][r.v].replace("{p}", l.name);
  G.rum.push(r);
  return r;
}
function hold(s, r, amt, from) {
  s.rum = s.rum || {};
  s.rumFrom = s.rumFrom || {};
  const was = bel(s, r) >= R.believeAt;
  s.rum[r.id] = Math.min(100, bel(s, r) + amt);
  if (!was && s.rum[r.id] >= R.believeAt) {
    r.believed++;
    s.rumFrom[r.id] = from;
    return true;
  }
  return false;
}

// Once a step: maybe start a rumour (throttled to R.every seconds).
function rumourTick() {
  if (G.rum == null) rumourReset();
  if (G.clock - G.rumT < R.every) return;
  G.rumT = G.clock;
  if (G.rum.length >= R.max) return;
  const awake = G.S.filter((s) => alive(s) && !s.sleeping && !s.gone);
  if (!awake.length) return;
  // seen: a crowd of the dead round a building
  for (const s of awake) {
    for (const l of G.L) {
      if (!KINDS.overrun.includes(l.kind)) continue;
      if (Math.hypot(l.cx - s.x, l.cy - s.y) > R.seeWithin) continue;
      if (G.rum.some((r) => r.l === l.id && r.claim === "overrun")) continue;
      if (dzAt(l) < R.overrunSeen || !los(s, { x: l.cx, y: l.cy })) continue;
      const r = make("overrun", l, s, "saw");
      hold(s, r, 100, null);
      log(
        s,
        `${s.first} saw what's at ${l.name}, and won't stop talking about it: ${r.txt}.`,
        1,
        "rumour",
      );
      note(s, "rumourSaw", { txt: r.txt });
      return;
    }
  }
  // hearsay: once things turn strange, now and then
  if ((G.stage || 0) < 1 || random() >= R.hearsayChance) return;
  const s = pick(awake),
    claim = pickClaim(),
    near = G.L.filter(
      (l) =>
        KINDS[claim].includes(l.kind) &&
        Math.hypot(l.cx - s.home.cx, l.cy - s.home.cy) < R.reach,
    );
  if (!near.length) return;
  const l = pick(near);
  if (G.rum.some((x) => x.l === l.id && x.claim === claim)) return;
  const src = pick(R.sources),
    r = make(claim, l, s, src);
  hold(s, r, R.hearsayBelief, null);
  log(s, `${s.first} heard from ${src} that ${r.txt}.`, 1, "rumour");
  note(s, "rumourHeard", { txt: r.txt, src });
}
function pickClaim() {
  let x = random() * (R.claims.safe + R.claims.food + R.claims.overrun);
  for (const k of ["safe", "food", "overrun"]) {
    x -= R.claims[k];
    if (x < 0) return k;
  }
  return "safe";
}

// When two survivors chat: pass on a rumour, or set someone straight about one.
function rumourTalk(s, o) {
  if (!G.rum || !G.rum.length) return;
  const memo = (s.rumTold = s.rumTold || {});
  // setting them straight: s saw it was false, o still believes it
  for (const r of G.rum) {
    if (s.rumKnow?.[r.id] !== false || !believesR(o, r)) continue;
    const k = o.id + ":fix:" + r.id;
    if (memo[k]) continue;
    memo[k] = G.clock;
    const lead = ((s.leadership ?? 5) - 5) / 5,
      amt = R.correctGain * credibility(s, o) * (1 + R.leaderFix * lead);
    o.rum[r.id] = Math.max(0, bel(o, r) - amt);
    const fixed = bel(o, r) < R.believeAt;
    log(
      s,
      fixed
        ? `${s.first} set ${o.first} straight: it isn't true that ${r.txt}. ${s.first} went and saw.`
        : `${s.first} told ${o.first} it isn't true that ${r.txt}. ${o.first} isn't having it.`,
      1,
      "rumour",
    );
    if (fixed) r.fixed = (r.fixed || []).concat(`${o.first} by ${s.first}`);
    say(s, "Don't. I've been. It's not like they say.");
    return;
  }
  // passing one on
  const have = G.rum.filter(
    (r) =>
      (believesR(s, r) || s.rumKnow?.[r.id] === true) &&
      !memo[o.id + ":" + r.id] &&
      !believesR(o, r) &&
      !knows(o, r),
  );
  if (!have.length) return;
  let r = have[0];
  const sure0 = s.rumKnow?.[r.id] === true ? 1 : bel(s, r) / 100;
  const t = rel(s, o).t;
  if (random() >= R.speakBase + (R.speakTrust * t) / 100) return;
  memo[o.id + ":" + r.id] = G.clock;
  // a rattled or loose-tongued teller garbles it into a new rumour
  const loose =
    (1 - composure(s)) * R.garbleRattled +
    ((s.honesty ?? 5) <= R.looseHonesty ? R.garbleLoose : 0);
  if (random() < loose) {
    const g = garble(r, s);
    if (g) {
      r = g;
      hold(s, g, bel(s, have[0]), null); // the teller now believes their own version
      memo[o.id + ":" + g.id] = G.clock;
    }
  }
  const sure = sure0,
    amt =
      R.talkGain *
      sure *
      (r.how === "saw" && r.by === s.id ? R.sawItBonus : 1) *
      credibility(s, o);
  const tipped = hold(o, r, amt, s.id);
  log(
    s,
    `${s.first} told ${o.first} that ${r.txt}. ${tipped ? `${o.first} believes it.` : `${o.first} isn't sure.`}`,
    1,
    "rumour",
  );
  say(
    s,
    pick([
      "You heard about " + G.L[r.l].name + "?",
      "Word is…",
      "Someone told me…",
    ]),
  );
}
function garble(r, s) {
  const l = G.L[r.l];
  let claim = r.claim,
    to = l;
  if (r.claim === "food" && random() < 0.5) claim = "safe";
  else {
    const alt = G.L.filter(
      (x) =>
        x !== l &&
        KINDS[r.claim].includes(x.kind) &&
        Math.hypot(x.cx - l.cx, x.cy - l.cy) < R.garbleNear,
    );
    if (!alt.length) return null;
    to = pick(alt);
  }
  // the same story already going round: it's that one now
  const same = G.rum.find((x) => x.l === to.id && x.claim === claim);
  if (same) return same === r ? null : same;
  if (G.rum.length >= R.max * 2) return null;
  const g = make(claim, to, s, "garbled", r.id);
  return g;
}

// Every couple of seconds for each survivor: anyone close to a rumoured place sees how things are.
function rumourCheck(s) {
  if (!G.rum || !G.rum.length || s.sleeping) return;
  if (G.clock - (s.rumChk || -99) < R.checkGap) return;
  s.rumChk = G.clock;
  for (const r of G.rum) {
    if (!s.rum || !(s.rum[r.id] > 0) || knows(s, r)) continue;
    const l = G.L[r.l],
      inside = inL(s, l);
    if (!inside && Math.hypot(l.cx - s.x, l.cy - s.y) > R.checkWithin) continue;
    // from outside you only see the street: the dead inside, the food on the shelves and who's
    // holed up there only show once you go in
    if (!inside) {
      const out = zNear(l.cx, l.cy, R.nearPlace);
      if (r.claim === "food") continue;
      if (r.claim === "safe" && out <= R.safeMax) continue;
      if (r.claim === "overrun" && out < R.overrunMin) continue;
    }
    const ok = truth(r);
    (s.rumKnow = s.rumKnow || {})[r.id] = ok;
    (s.rumKnowAt = s.rumKnowAt || {})[r.id] = G.clock;
    if (r.found == null || !ok) r.found = ok;
    if (ok) r.wasTrue = true;
    const fromId = s.rumFrom && s.rumFrom[r.id],
      from = fromId != null ? G.S[fromId] : null;
    if (from && from !== s) trust(s, from, ok ? R.trustRight : -R.trustWrong);
    if (!ok) (r.wrongFor = r.wrongFor || []).push(s.first);
    log(
      s,
      ok
        ? `${s.first} reached ${l.name}. It's true: ${r.txt}.`
        : `${s.first} reached ${l.name}. ${r.wasTrue ? "Not any more:" : "It isn't true that"} ${r.txt}.${from && from !== s ? ` ${s.first} won't take ${from.first}'s word so easily again.` : ""}`,
      1,
      "rumour",
    );
    note(s, "rumourFound", { txt: r.txt, ok, from: from ? from.first : "" });
    if (!ok)
      say(
        s,
        pick([
          "Liars. All of them.",
          "Nothing here. Nothing.",
          "So much for that.",
        ]),
      );
  }
}
// believers who were caught while following a rumour (for the report)
function rumourFate(s) {
  const g = s.rumGo;
  if (g == null) return;
  s.rumGo = null;
  const r = G.rum[g];
  if (!r) return;
  const at = Math.hypot(G.L[r.l].cx - s.x, G.L[r.l].cy - s.y) < R.diedNear;
  r.victims.push(`${s.first} (${at ? "there" : "on the way"})`);
  log(
    s,
    `${s.first} only went out because ${r.txt}.${r.found === false ? " It wasn't true." : ""}`,
    1,
    "rumour",
  );
}
// For think() in mind.js: the pull of a rumour they believe. Returns an option or null.
function rumourOption(s, scared, hungry, stockLow) {
  if (!s.rum) return null;
  let best = null;
  for (const r of G.rum) {
    if (!believesR(s, r) || r.claim === "overrun") continue;
    const l = G.L[r.l];
    if (inL(s, l)) continue;
    const d = Math.hypot(l.cx - s.x, l.cy - s.y);
    if (d > R.reach) continue;
    let v = 0;
    if (r.claim === "safe" && scared)
      v = R.safePull * (0.5 + (s.fear || 0) / 100);
    else if (r.claim === "food" && stockLow) v = R.foodPull * hungry;
    v /= 1 + d / RULES.decisions.distanceScale;
    if (v > (best ? best.v : 0)) best = { kind: "rumour", b: l, v, rid: r.id };
  }
  return best;
}
// supply runs steer clear of places they believe are overrun
function rumourMul(s, l) {
  if (!s.rum) return 1;
  for (const r of G.rum)
    if (r.l === l.id && r.claim === "overrun" && believesR(s, r))
      return R.avoidPull;
  return 1;
}
// arriving at a rumoured place (from mind.js arrive): true if handled here
function rumourArrive(s, g) {
  const r = G.rum[g.rid];
  s.rumGo = null;
  s.rumChk = -99;
  rumourCheck(s);
  if (!r) return false;
  if (r.claim === "food") {
    g.kind = "food"; // search the place like any supply run
    return false;
  }
  s.goal = null;
  s.thinkT = 0;
  if (s.rumKnow?.[r.id] && g.b !== s.home) {
    s.haven = g.b;
    s.holedAt = G.clock;
  }
  return true;
}

// News of the dead: s tells o what someone now dead once did to s.
const DEED = {
  saved: "saved {s}'s life",
  abandoned: "left {s} behind",
  shutOut: "shut the door on {s}",
  stole: "stole from {s}",
  tookLast: "took the last of {s}'s food",
  letIn: "let {s} in when it mattered",
  patched: "patched {s} up",
};
const GOOD = new Set(["saved", "letIn", "patched"]);
function deedTalk(s, o) {
  if (!s.memories || !s.memories.length) return;
  for (const m of s.memories) {
    if (!DEED[m.kind]) continue;
    const d = G.S[m.who];
    if (!d || alive(d) || d === o) continue;
    const ro = rel(o, d);
    if (!ro || ro.k === "stranger") continue;
    const k = m.who + ":" + m.kind + ":" + s.id;
    o.deedsHeard = o.deedsHeard || {};
    if (o.deedsHeard[k]) continue;
    if (random() >= R.newsChance) return;
    o.deedsHeard[k] = G.clock;
    const good = GOOD.has(m.kind),
      dt = (good ? 1 : -1) * R.newsTrust * (MEMW[m.kind] || 1);
    trust(o, d, dt);
    // and towards the people they left behind
    for (const f of G.S)
      if (f !== o && f !== d && alive(f) && f.hh === d.hh)
        trust(o, f, dt * R.newsFamily);
    const what = DEED[m.kind].replace("{s}", s.first),
      txt = `Only found out today what ${d.first} did: ${d.first} ${what}.`;
    log(
      o,
      `${o.first} heard from ${s.first} that ${d.first}, now gone, ${what}.`,
      1,
      "memory",
    );
    note(o, "memory", {
      o: d,
      txt: good ? `${txt} I wish I'd known.` : `${txt} And I mourned them.`,
      feel: good ? "grief" : "anger",
      key: "deed:" + k,
    });
    G.deeds.push(
      `${o.first} learned from ${s.first} that ${d.first} ${what} (${stamp()}).`,
    );
    say(
      s,
      `You know what ${d.first} did? ${what[0].toUpperCase() + what.slice(1)}.`,
    );
    return;
  }
}
const MEMW = RULES.memories.weight;

// For the run report: every rumour, true or not, who started it and how far it went.
function rumourRows() {
  return (G.rum || []).map((r) => {
    const holders = G.S.filter((s) => s.rumFrom && r.id in s.rumFrom),
      chainOf = (s, seen = new Set()) => {
        const f = s.rumFrom?.[r.id];
        if (f == null || seen.has(s)) return [s.first];
        seen.add(s);
        return [...chainOf(G.S[f], seen), s.first];
      },
      long = holders
        .map((s) => chainOf(s))
        .sort((a, b) => b.length - a.length)[0];
    return {
      txt: cap(r.txt),
      verdict:
        r.found == null
          ? "never checked"
          : r.found
            ? "true"
            : r.wasTrue
              ? "true at first, then not"
              : "false",
      start:
        r.how === "saw"
          ? `${G.S[r.by].first} saw it`
          : r.how === "garbled"
            ? `${G.S[r.by].first} garbled "${G.rum[r.parent].txt}"`
            : `${G.S[r.by].first} heard it from ${r.how}`,
      at: r.at,
      believed: r.believed,
      chain: long && long.length > 1 ? long : null,
      wrongFor: r.wrongFor || [],
      fixed: r.fixed || [],
      victims: r.victims,
    };
  });
}
function rumourReport(rows = rumourRows()) {
  if (!rows.length) return ["No rumours went round."];
  const out = rows.map(
    (r) =>
      `"${r.txt}" (${r.verdict}): ${r.start}, ${r.at}. ${r.believed} believed it.` +
      (r.chain ? ` Passed on: ${r.chain.join(" → ")}.` : "") +
      (r.wrongFor.length
        ? ` Found to be wrong by ${r.wrongFor.join(", ")}.`
        : "") +
      (r.fixed.length ? ` Set straight: ${r.fixed.join(", ")}.` : "") +
      (r.victims.length
        ? ` Caught following it: ${r.victims.join(", ")}.`
        : ""),
  );
  if (G.deeds.length)
    out.push("News of the dead:", ...G.deeds.slice(0, R.reportDeeds));
  return out;
}
const cap = (t) => t[0].toUpperCase() + t.slice(1);

export {
  rumourReset,
  rumourTick,
  rumourTalk,
  rumourCheck,
  rumourFate,
  rumourOption,
  rumourMul,
  rumourArrive,
  deedTalk,
  rumourReport,
  rumourRows,
};
