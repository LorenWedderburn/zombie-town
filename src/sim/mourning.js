// Mourning: finding out that someone is gone.
//
// When a named survivor dies or turns, whoever is close enough to see it knows straight away. The
// rest find out later: by coming across what's left of them (dead.js, encounters.js), or by being
// told, face to face, by someone who knows (called from social.js when two people talk). Family,
// friends and anyone who trusted them a lot grieve when the news reaches them: a journal entry,
// dread, and a line in the log. People who barely knew them just take the news in.
//
// Light-detail townsfolk: not affected (named survivors only).
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { clamp, dist } from "../core.js";
import { FAMILY, alive, rel } from "./people.js";
import { los } from "./movement.js";
import { note } from "./journal.js";
import { log, say } from "./time.js";

const R = RULES.mourning;

const close = (o, d) => {
  const r = rel(o, d);
  return FAMILY.includes(r.k) || r.k === "friend" || r.t >= R.closeTrust;
};

// o now knows d is gone (quietly: whatever told them already wrote it up)
function knowGone(o, d) {
  (o.knowGone = o.knowGone || new Set()).add(d.id);
  if (o.lost) o.lost = o.lost.filter((x) => x.id !== d.id);
}
const knows = (o, d) => !!(o.knowGone && o.knowGone.has(d.id));

// d just died or turned: anyone who saw it knows
function markGone(d) {
  for (const o of G.S)
    if (o !== d && alive(o) && dist(o, d) <= R.sawWithin && los(o, d))
      knowGone(o, d);
}

// the news reaches o; grief if they were close
function learnGone(o, d, from) {
  if (knows(o, d)) return;
  knowGone(o, d);
  if (!close(o, d)) return;
  o.dread = clamp((o.dread || 0) + R.griefDread, 0, RULES.dread.most);
  note(o, "grief", { o: d });
  log(
    o,
    from
      ? `${from.first} told ${o.first} that ${d.first} is gone.`
      : `${o.first} found out that ${d.first} is gone.`,
    1,
    "grief",
  );
  say(o, `No. Not ${d.first}.`);
}

// s and o are talking: s may pass on that someone o knew is gone (one piece of news at a time)
function newsTalk(s, o) {
  if (!s.knowGone || !s.knowGone.size) return;
  for (const id of s.knowGone) {
    const d = G.S[id];
    if (!d || d === o || knows(o, d) || rel(o, d).k === "stranger") continue;
    if (random() >= R.tellChance) return;
    if (close(o, d)) say(s, `I'm so sorry. It's ${d.first}.`);
    learnGone(o, d, s);
    return;
  }
}

export { markGone, knowGone, learnGone, newsTalk };
