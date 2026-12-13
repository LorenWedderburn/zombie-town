// Memories that linger (Session 13b, after Dwarf Fortress): the big moments stay with people,
// come back to them, and can change who they are.
//
// 1. Big moments (RULES.linger.kinds: watching someone torn apart, losing family, being pinned
//    down, failing to save someone, being saved, finding a body...) become lingering memories, each
//    with a feeling (grief, horror, guilt, relief, gratitude) and a strength. Character shapes how
//    hard it lands: bravery softens it, low nerve sharpens it, and losses within their circle of
//    care hit the caring harder. Each survivor holds a few (RULES.linger.slots); a new one pushes
//    out the weakest, and they fade a little every day.
// 2. Reliving: every so often a memory comes back, likelier the stronger it is, at night, and when
//    alone; seeing a body brings back the worst one. Bad memories raise dread, good ones ease it;
//    it goes in the personal log, and sometimes they say something.
// 3. Changed for good: each time a strong memory is relived there is a small chance it becomes part
//    of them, shifting one of their traits for good (RULES.linger.kinds[...].shift). It leaves the
//    lingering list (it's who they are now), shows in the survivor file and the report.
//
// Light-detail townsfolk: not affected (named survivors only).
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { DAY, DT, clamp, pick } from "../core.js";
import { note, noteHooks } from "./journal.js";
import { alive } from "./people.js";
import { inCircle } from "./character.js";
import { darkness, dayNo, log, say } from "./time.js";

const R = RULES.linger;

// how hard a moment lands for this person
function strength(s, k, o) {
  let v =
    k.str *
    (1 - ((s.bravery ?? 5) - 5) * R.perBravery) *
    (1 + (5 - (s.nerve ?? 5.5)) * R.perNerve);
  if (o && (k.feel === "grief" || k.feel === "guilt") && inCircle(s, o))
    v *= 1 + (s.care || 0) * R.perCare;
  return clamp(v, 0, 10);
}

// called from journal.js note(): a big moment becomes a lingering memory
function lingerNote(s, kind, x, entry) {
  const k = R.kinds[kind];
  if (!k || !s || s.type !== "s" || s.gone) return;
  if (k.onlyFirst && x.n !== 1) return;
  if (k.onlyFamily && x.b !== "family") return;
  const str = strength(s, k, x.o);
  if (str < R.minStr) return;
  const m = {
    kind,
    feel: k.feel,
    str,
    txt: entry.txt,
    who: x.o && x.o.first ? x.o.first : null,
    day: dayNo(),
    relived: 0,
  };
  const L = (s.linger = s.linger || []);
  // the same kind of thing again (another body, the same person lost) deepens
  // the memory already there instead of taking a new slot
  const same = L.find((o) => o.kind === kind && o.who === m.who);
  if (same) {
    same.str = Math.min(10, Math.max(same.str, str) + R.deepen);
    same.txt = m.txt;
    return;
  }
  if (L.length >= R.slots) {
    let w = 0;
    for (let i = 1; i < L.length; i++) if (L[i].str < L[w].str) w = i;
    if (L[w].str > str) return; // a smaller thing, crowded out by worse
    L.splice(w, 1);
  }
  L.push(m);
}

// a body in sight brings back the worst horror or grief (dead.js)
function brought(s) {
  const L = s.linger;
  if (!L || !L.length) return;
  let best = null;
  for (const m of L)
    if (
      (m.feel === "horror" || m.feel === "grief") &&
      (!best || m.str > best.str)
    )
      best = m;
  if (best) relive(s, best, "body");
}

const BAD = new Set(["grief", "horror", "guilt"]);
const THOUGHT = {
  grief: (m) =>
    m.who
      ? pick([
          `Couldn't stop thinking about ${m.who}.`,
          `Kept expecting ${m.who} to walk in.`,
        ])
      : "It hit me all over again.",
  horror: () =>
    pick([
      "Kept seeing it again. Every time I closed my eyes.",
      "My hands won't stop shaking.",
    ]),
  guilt: () =>
    pick([
      "Should have done something. It keeps going round and round.",
      "I could have. I didn't.",
    ]),
  relief: () =>
    pick([
      "Thought about how close it was. Still here.",
      "Still here. Somehow.",
    ]),
  gratitude: (m) =>
    m.who
      ? `Thought about ${m.who} getting me out of there.`
      : "Someone was there when it counted.",
};

// a memory comes back
function relive(s, m, why) {
  if (G.clock - (s.relivedAt ?? -1e9) < R.gap) return; // not again so soon
  s.relivedAt = G.clock;
  m.relived++;
  s.relivedN = (s.relivedN || 0) + 1;
  G.relived = (G.relived || 0) + 1;
  const d = m.str * (BAD.has(m.feel) ? R.dreadPer : -R.easePer);
  s.dread = clamp((s.dread || 0) + d, 0, RULES.dread.most);
  const thought = THOUGHT[m.feel](m);
  note(s, "relived", {
    key: false,
    txt:
      why === "night"
        ? `Woke in the night. ${m.txt}`
        : why === "body"
          ? `Seeing that brought it all back. ${m.txt}`
          : `It came back again. ${m.txt}`,
    thought,
    feel:
      m.feel === "gratitude" ? "hope" : m.feel === "horror" ? "fear" : m.feel,
    weight: BAD.has(m.feel) ? -Math.round(m.str / 3) : Math.round(m.str / 4),
  });
  if (!s.sleeping && random() < R.sayChance) say(s, thought);
  // changed for good?
  const k = R.kinds[m.kind];
  if (k.shift && m.str >= R.coreMin && random() < R.coreChance) change(s, m, k);
}

const ATTRW = {
  nerve: ["steadier", "jumpier"],
  bravery: ["braver", "more fearful"],
  resolve: ["harder to break", "easier to break"],
  selfPreservation: ["more out for themselves", "less careful of themselves"],
  care: ["more caring of others", "more closed off"],
  temper: ["quicker to anger", "calmer"],
};

// a memory becomes part of them: one trait shifts for good
function change(s, m, k) {
  const opts = k.shift.filter(([a, by]) => {
    const v = s[a] ?? 5;
    return a === "care"
      ? v + by >= 0 && v + by <= 4
      : v + by >= 1 && v + by <= 10;
  });
  if (!opts.length) return;
  const [a, by] = opts[Math.floor(random() * opts.length)];
  s[a] = (s[a] ?? 5) + by;
  const word = ATTRW[a][by > 0 ? 0 : 1];
  const what = m.txt.replace(/\.$/, "");
  (s.changed = s.changed || []).push({ day: dayNo(), attr: a, by, word, what });
  (G.changes = G.changes || []).push({
    who: s.first,
    day: dayNo(),
    word,
    what,
  });
  s.linger.splice(s.linger.indexOf(m), 1);
  log(
    s,
    `${s.first} has been changed by it: ${what.charAt(0).toLowerCase() + what.slice(1)}. ${s.first} is ${word} now.`,
    1,
    "changed",
  );
}

// every tick for each awake (or sleeping) named survivor: memories fade, and come back
function lingerTick(s) {
  const L = s.linger;
  if (!L || !L.length || !alive(s)) return;
  s.lingerT = (s.lingerT || 0) - DT;
  if (s.lingerT > 0) return;
  s.lingerT = R.checkEvery;
  // fading: a little each check, so about R.fadePerDay a day
  const f = (R.fadePerDay * R.checkEvery) / DAY;
  for (let i = L.length - 1; i >= 0; i--) {
    L[i].str -= f;
    if (L[i].str < R.minStr) L.splice(i, 1);
  }
  const night = darkness() > 0.5;
  const alone = !G.S.some(
    (o) =>
      o !== s && alive(o) && Math.hypot(o.x - s.x, o.y - s.y) < R.aloneWithin,
  );
  for (const m of L) {
    const p =
      R.relive *
      (m.str / 10) *
      (night ? R.nightMul : 1) *
      (alone ? R.aloneMul : 1);
    if (random() < p) {
      relive(s, m, s.sleeping ? "night" : "");
      if (s.sleeping && random() < R.wakeChance) s.sleeping = false;
      return; // one at a time
    }
  }
}

// for the survivor file: what's on their mind, and how they've changed
function lingerFile(s) {
  return {
    on: (s.linger || [])
      .slice()
      .sort((a, b) => b.str - a.str)
      .slice(0, R.fileShows)
      .map((m) => ({
        feel: m.feel,
        txt: m.txt,
        day: m.day,
        relived: m.relived,
      })),
    changed: (s.changed || []).map(
      (c) => `Day ${c.day}: ${c.word}, after "${c.what}"`,
    ),
  };
}

// for the report
function changeRows() {
  return (G.changes || []).map(
    (c) => `${c.who} (day ${c.day}): ${c.word} now, after "${c.what}"`,
  );
}

noteHooks.push(lingerNote);

export { lingerNote, lingerTick, brought, lingerFile, changeRows };
