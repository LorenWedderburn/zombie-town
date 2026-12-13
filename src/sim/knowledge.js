// Knowledge: what each survivor believes about the outbreak, one fact at a time.
//
// Nobody learns "the truth" in one go. There are a handful of facts (RULES.knowledge.facts): the sick
// are attacking people, a bite makes you sick, they don't feel pain, only a blow to the head stops
// them, the dead get back up. Each survivor holds a belief in each, from 0 (never heard of it) to 100
// (certain). From RULES.knowledge.believeAt they act on it. Their overall understanding (`s.aw`, which
// the rest of the sim reads as Unaware, Uneasy or Knows the truth) is worked out from these beliefs,
// each fact counting for its weight, on top of a little background unease they start with.
//
// Facts arrive in two ways:
// - Seeing it (`learn(s, facts, { how })` from witnessing, being bitten, the radio, a ward alarm...).
//   Seeing something with your own eyes also wipes out any garbled version of it you'd picked up, and
//   if you'd already heard the stories, seeing it tips you straight over into belief.
// - Being told (`talk(s, o)`, called when two survivors chat). The teller only passes on what they
//   believe, and only if they speak up, which depends on trust, nerve and how frightened they are.
//   How it lands depends on the listener: how much they trust the teller, whether the teller is a
//   professional (a medic, an ex-copper, a police officer), whether the teller saw it themselves, and
//   how sceptical the listener is (professionals don't take an ordinary person's word for it easily).
//   Several different people saying the same thing adds up: each new voice counts for more.
//
// Messages can get garbled. A frightened, rattled teller may pass on a wrong version of a fact
// (RULES.knowledge.wrong: "it's just a nasty fever", "a few good blows anywhere will do it", "it's
// some bad drug going round"). Wrong ideas spread exactly like true ones and change what people do,
// until someone who knows better and is trusted sets them straight, or they see the truth themselves.
// This is the foundation for rumours (Session 13): a rumour is a wrong fact with a place attached.
//
// Every belief remembers who convinced them (`s.knowFrom`), so the report can trace the chain.
import { G } from "../state.js";
import { clamp, pick } from "../core.js";
import { each, los } from "./movement.js";
import { has, rel } from "./people.js";
import { log, say, stamp } from "./time.js";
import { note } from "./journal.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { remember } from "./memories.js";
import { learn } from "./awareness.js";

const K = RULES.knowledge;
const FACTS = Object.keys(K.facts);
const WRONG = Object.keys(K.wrong);
const textOf = (f) => (K.facts[f] || K.wrong[f]).txt;

function init(s) {
  s.know = s.know || {};
  s.seen = s.seen || {};
  s.heard = s.heard || {};
  s.knowFrom = s.knowFrom || {};
}

const belief = (s, f) => (s.know && s.know[f]) || 0;
const believes = (s, f) => belief(s, f) >= K.believeAt;

// professionals: their word carries more weight, and they're harder to convince by ordinary people
const pro = (a) =>
  a.type === "p" || (a.traits && (has(a, "Medic") || has(a, "Ex-cop")));

// Overall understanding from beliefs in the true facts (wrong ideas don't count).
function recompute(s) {
  let a = s.awBase || 0;
  for (const f of FACTS) a += (K.facts[f].weight * belief(s, f)) / 100;
  s.aw = clamp(a, 0, 100);
}

// s gains belief in some facts. `facts` maps fact to amount (0-100). `src.how` is "saw", "told",
// "radio" or another short word; `src.by` is the person who told them, if any.
// Returns the facts that tipped into belief.
function gain(s, facts, src = {}) {
  init(s);
  const tipped = [];
  for (const f in facts) {
    let amt = facts[f];
    if (!(amt > 0)) continue;
    const was = belief(s, f),
      first = src.how !== "told";
    if (first && K.facts[f]) {
      // seeing it for yourself: hearing the stories first makes it land harder
      if (src.how !== "radio") {
        if ((s.heard[f] || []).length) amt *= K.tipAfterStories;
        s.seen[f] = true;
      }
      // ...and it wipes out the garbled version
      for (const w of WRONG)
        if (K.wrong[w].of === f && belief(s, w) > 0) {
          const fell = believes(s, w);
          s.know[w] = Math.max(0, belief(s, w) - amt * K.evidenceClears);
          if (fell && !believes(s, w) && s.wrongAt?.[w])
            s.wrongAt[w].fixedBy = "seeing the truth";
        }
    }
    s.know[f] = Math.min(100, was + amt);
    if (was < K.believeAt && believes(s, f)) {
      s.knowFrom[f] = {
        how: src.how || "saw",
        by: src.by ? (src.by.id ?? null) : null,
        byName: src.by ? src.by.first || src.by.pname || "" : "",
        at: stamp(),
      };
      tipped.push(f);
      if (K.wrong[f]) (s.wrongAt = s.wrongAt || {})[f] = { at: stamp() };
    }
  }
  recompute(s);
  return tipped;
}

// A wrong idea losing its grip after someone sets them straight.
function doubt(s, w, amt) {
  init(s);
  const was = believes(s, w);
  s.know[w] = Math.max(0, belief(s, w) - amt);
  return was && !believes(s, w);
}

// How readily `o` takes `s`'s word: trust, professional standing, and o's own scepticism.
function credibility(s, o) {
  let c =
    K.credBase +
    (K.credTrust * (s.type === "p" ? K.officerTrust : rel(o, s).t)) / 100;
  if (pro(s)) c += K.proBonus;
  if (pro(o) && !pro(s)) c *= K.proSceptic;
  if (has(o, "Cowardly")) c *= RULES.traits.Cowardly.warnedBelief;
  if ((o.perception ?? 5) >= K.sharpEyed) c *= K.sharpEyedSceptic;
  return c;
}

// How steady the teller is: calm, brave people pass things on clearly; frightened ones garble them.
function composure(s) {
  let c = 1 - ((s.fear || 0) / 100) * K.fearGarbles;
  if (s.traits) {
    if (has(s, "Brave") || has(s, "Ex-cop") || has(s, "Medic"))
      c += K.steadyBonus;
    if (has(s, "Cowardly")) c -= K.steadyBonus;
  }
  return clamp(c, K.leastComposure, 1);
}

// What the teller would pass on: true facts they believe, plus any wrong idea they've fallen for.
function tellable(s) {
  if (s.type === "p") {
    const out = ["violent", "bite", "nopain", "head"];
    if (G.bcI >= RULES.radio.broadcasts.length) out.push("rise");
    return out;
  }
  return [...FACTS, ...WRONG].filter((f) => believes(s, f));
}

// The person or officer `s` passes one thing they believe on to survivor `o`, if they speak up.
// Returns true if they did.
function talk(s, o) {
  init(o);
  const memo = (s.toldWhat = s.toldWhat || {}),
    have = tellable(s).filter((f) => !memo[o.id + ":" + f] && !believes(o, f));
  if (!have.length) {
    // nothing new to pass on; maybe set them straight about something they've got wrong
    return correct(s, o);
  }
  // the most important thing first: the true fact with the biggest weight, wrong ideas last
  have.sort((a, b) => (K.facts[b]?.weight || 1) - (K.facts[a]?.weight || 1));
  let f = have[0];
  const r = s.type === "p" ? K.officerTrust : rel(s, o).t,
    speak =
      K.speakBase +
      (K.speakTrust * r) / 100 +
      (s.traits && has(s, "Brave") ? K.speakBold : 0) +
      ((s.fear || 0) / 100) * K.speakScared;
  if (random() >= speak) return false;
  memo[o.id + ":" + f] = G.clock;
  // a rattled teller may get it wrong (more likely if they only heard it from someone else)
  let garbled = null;
  const wrongs = WRONG.filter((w) => K.wrong[w].of === f);
  if (
    wrongs.length &&
    s.type !== "p" &&
    random() >
      composure(s) + K.garbleBase - (s.seen?.[f] ? 0 : K.hearsayGarbles)
  ) {
    garbled = f;
    f = pick(wrongs);
  }
  const who = s.type === "p" ? "p" + s.pname : s.id;
  const heard = (o.heard[f] = o.heard[f] || []),
    newVoice = !heard.includes(who);
  if (newVoice) heard.push(who);
  const voices = heard.length,
    sure = s.type === "p" ? 1 : belief(s, garbled || f) / 100,
    firsthand = s.type === "p" || s.seen?.[garbled || f],
    amt =
      K.talkGain *
      sure *
      (firsthand ? K.sawItBonus : 1) *
      credibility(s, o) *
      (K.wrong[f]?.appeal || 1) *
      (newVoice ? 1 + K.moreVoices * (voices - 1) : K.sameVoiceAgain) *
      // wrong ideas get in the way of the truth they garble
      (WRONG.some((w) => K.wrong[w].of === f && believes(o, w))
        ? K.wrongBlocks
        : 1);
  const before = belief(o, f),
    tipped =
      believes(o, f) === false &&
      (learn(o, { [f]: amt }, { how: "told", by: s }), believes(o, f));
  const nm = s.first || s.pname || "An officer",
    outcome = tipped
      ? `${o.first} believes it.`
      : before + amt >= K.believeAt * K.wonderAt
        ? `${o.first} is starting to wonder.`
        : `${o.first} isn't convinced.`;
  if (s.st) s.st.warned++;
  if (garbled)
    (s.garbled = s.garbled || []).push({
      f,
      of: garbled,
      to: o.id,
      at: stamp(),
    });
  log(
    s.type === "p" ? o : s,
    `${nm} told ${o.first} that ${textOf(f)}. ${outcome}`,
    1,
    "warn",
  );
  if (s.type !== "p") {
    note(s, "warned", { o, bel: tipped, fact: textOf(f) });
    remember(o, s, "warned");
  }
  note(o, "warnedBy", {
    o: s.first ? s : { first: nm },
    bel: tipped,
    fact: textOf(f),
  });
  say(s, pick(K.lines[f]));
  say(o, tipped ? "God help us." : pick(["You sound crazy.", "Are you sure?"]));
  if (tipped) {
    log(
      o,
      `${o.first} now believes ${textOf(f)}${K.wrong[f] ? " (it isn't true)" : ""}, from ${nm}.`,
      1,
      "fact",
    );
  }
  return true;
}

// Someone who knows better sets `o` straight about a wrong idea they've fallen for.
function correct(s, o) {
  if (s.type === "p") return false;
  for (const w of WRONG) {
    const f = K.wrong[w].of,
      k = o.id + ":fix:" + w;
    if (
      !believes(o, w) ||
      !believes(s, f) ||
      (s.toldWhat[k] || -1e9) > G.clock - K.fixAgain
    )
      continue;
    s.toldWhat[k] = G.clock;
    const amt =
      K.correctGain * credibility(s, o) * (s.seen?.[f] ? K.sawItBonus : 1);
    const fixed = doubt(o, w, amt);
    learn(o, { [f]: amt * K.correctTeaches }, { how: "told", by: s });
    if (fixed && o.wrongAt?.[w]) o.wrongAt[w].fixedBy = s.first;
    log(
      s,
      fixed
        ? `${s.first} set ${o.first} straight: it isn't that ${textOf(w)}. ${o.first} listens.`
        : `${s.first} told ${o.first} it isn't that ${textOf(w)}. ${o.first} isn't having it.`,
      1,
      "warn",
    );
    say(s, "No. Listen to me. That's not how it works.");
    return true;
  }
  return false;
}

// Police officers who know the truth pass it on to survivors they come across.
function officersTalk(s) {
  each(s.x, s.y, RULES.social.range * 2, (p) => {
    if (p.type !== "p" || p.dead || !p.aware || p.jail) return;
    if (los(p, s)) talk(p, s);
  });
}

// Putting one of the dead down, or seeing it done: after enough, the pattern shows.
function sawKill(x, y) {
  each(x, y, RULES.awareness.witnessRange, (b) => {
    if (b.type !== "s" || b.sleeping) return;
    if ((b.x - x) ** 2 + (b.y - y) ** 2 > RULES.awareness.witnessRange ** 2)
      return;
    if (!los(b, { x, y })) return;
    gain(b, K.seeKill, { how: "saw" });
  });
}

// One line for the survivor file: what they believe, and what they've heard but doubt.
function beliefLine(s) {
  const all = [...FACTS, ...WRONG],
    yes = all.filter((f) => believes(s, f)).map(textOf),
    maybe = all
      .filter(
        (f) => !believes(s, f) && belief(s, f) >= K.believeAt * K.wonderAt,
      )
      .map(textOf);
  return (
    (yes.length
      ? `Believes ${yes.join("; ")}.`
      : "Doesn't believe anything strange is going on.") +
    (maybe.length ? ` Wonders if ${maybe.join("; ")}.` : "")
  );
}

// For the run report: who came to believe each fact, how, and the longest chain of telling.
function knowledgeRows() {
  const how = (s, f) => {
    const k = s.knowFrom?.[f];
    if (!k) return "";
    return k.how === "told"
      ? k.by == null
        ? `told by ${k.byName}`
        : ""
      : k.how === "radio"
        ? "the radio"
        : k.how === "bitten"
          ? "bitten"
          : k.how === "thought"
            ? "worked it out"
            : "saw it";
  };
  const chainOf = (s, f, seen = new Set()) => {
    const k = s.knowFrom?.[f];
    if (!k || seen.has(s)) return [s.first];
    seen.add(s);
    if (k.how === "told" && k.by != null)
      return [...chainOf(G.S[k.by], f, seen), s.first];
    return [`${s.first} (${how(s, f)})`];
  };
  const rows = [];
  for (const f of FACTS) {
    const who = G.S.filter((s) => believes(s, f) || s.knowFrom?.[f]);
    if (!who.length) {
      rows.push({ fact: cap(textOf(f)), n: 0, of: G.S.length });
      continue;
    }
    const first = who
        .filter((s) => s.knowFrom?.[f])
        .sort((a, b) => cmpStamp(a.knowFrom[f].at, b.knowFrom[f].at))[0],
      chains = who.map((s) => chainOf(s, f)),
      long = chains.sort((a, b) => b.length - a.length)[0];
    rows.push({
      fact: cap(textOf(f)),
      n: who.length,
      of: G.S.length,
      byTalk: who.filter((s) => s.knowFrom?.[f]?.how === "told").length,
      first: first
        ? `${first.first} (${how(first, f) || "told"}, ${first.knowFrom[f].at})`
        : "",
      chain: long && long.length > 2 ? long : null,
    });
  }
  for (const w of WRONG) {
    const fell = G.S.filter((s) => s.wrongAt?.[w]);
    if (!fell.length) continue;
    const fixed = fell.filter((s) => s.wrongAt[w].fixedBy),
      starters = G.S.filter((s) => (s.garbled || []).some((g) => g.f === w));
    rows.push({
      fact: cap(textOf(w)),
      wrong: true,
      n: fell.length,
      of: G.S.length,
      started: starters.map((s) => s.first),
      fixed: fixed.map((s) => `${s.first} by ${s.wrongAt[w].fixedBy}`),
    });
  }
  return rows;
}
// the same, as lines of text (for the copied report and the headless run)
function knowledgeReport(rows = knowledgeRows()) {
  return rows.map((r) =>
    r.wrong
      ? `Wrong idea, "${r.fact}": ${r.n} fell for it` +
        (r.started.length
          ? `, after ${r.started.join(" and ")} got the story muddled`
          : "") +
        `. ${r.fixed.length ? `${r.fixed.length} set straight (${r.fixed.join(", ")}).` : "Nobody set them straight."}`
      : !r.n
        ? `${r.fact}: nobody came to believe it.`
        : `${r.fact}: ${r.n} of ${r.of} came to believe it, ${r.byTalk} of them by word of mouth.` +
          (r.first ? ` First: ${r.first}.` : "") +
          (r.chain ? ` Longest chain: ${r.chain.join(" → ")}.` : ""),
  );
}
const cap = (t) => t[0].toUpperCase() + t.slice(1);
// "D3 07:01" style stamps, compared in time order
const cmpStamp = (a, b) => {
  const n = (t) => {
    const m = /D(\d+) (\d+):(\d+)/.exec(t || "");
    return m ? +m[1] * 1440 + +m[2] * 60 + +m[3] : 1e9;
  };
  return n(a) - n(b);
};

export {
  knowledgeRows,
  credibility,
  composure,
  beliefLine,
  knowledgeReport,
  FACTS,
  WRONG,
  textOf,
  belief,
  believes,
  gain,
  recompute,
  talk,
  officersTalk,
  sawKill,
  init as initKnowledge,
};
