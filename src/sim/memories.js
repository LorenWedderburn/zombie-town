// Memories: what each survivor remembers others doing to them, and how it changes what they do.
//
// Every survivor keeps a `memories` list of notable things other people did to them, with the
// day: shared with me, refused me, stole from me, saved my life, kept watch over me, warned me,
// patched me up, abandoned me. They're recorded at the same moments the personal log notes them.
//
// Memories matter (numbers in RULES.memories):
// - someone who refused you: you won't go and ask them for food again (for a while);
// - someone who saved your life: you'll rush to help them, even without a gun;
// - someone who stole from you: you get wary when they come close, won't share with them, and
//   they can't catch you out the same way twice.
// When a memory changes a decision, the event log and their personal log both say so.
import { G } from "../state.js";
import { RULES } from "../rules.js";
import { note } from "./journal.js";
import { dayNo, log, stamp } from "./time.js";

// how each kind of memory reads, from the point of view of the person who remembers it
const MEMTXT = {
  shared: "shared with me",
  refused: "refused me",
  stole: "stole from me",
  saved: "saved my life",
  watched: "kept watch over me",
  warned: "warned me",
  patched: "patched me up",
  abandoned: "abandoned me",
  shutOut: "shut the door on me",
  tookLast: "took the last of the food",
  letIn: "let me in",
  fellOut: "fell out with me",
};
const GRUDGES = [
  "refused",
  "stole",
  "abandoned",
  "shutOut",
  "tookLast",
  "fellOut",
];

// s remembers that o did something to them today.
function remember(s, o, kind) {
  if (!s || !o || s === o || o.id == null) return;
  (s.memories = s.memories || []).push({
    kind,
    who: o.id,
    day: dayNo(),
    at: stamp(),
  });
}

// Does s remember o doing this? Grudges fade after RULES.memories.grudgeDays; good turns don't.
function remembers(s, o, kind) {
  if (!s.memories) return false;
  const since = GRUDGES.includes(kind)
    ? dayNo() - RULES.memories.grudgeDays
    : -Infinity;
  return s.memories.some(
    (m) => m.who === o.id && m.kind === kind && m.day >= since,
  );
}

// A memory just changed what someone does: say so in the event log and in their personal log,
// at most once a day for each person and reason, so it isn't repeated every time they rethink.
function actedOn(s, o, why, txt, mine, feel = "anger") {
  const k = o.id + ":" + why,
    d = dayNo();
  s.memActed = s.memActed || {};
  if (s.memActed[k] === d) return;
  s.memActed[k] = d;
  log(s, txt, 1, "memory");
  note(s, "memory", { o, txt: mine, feel, key: false });
}

export { MEMTXT, GRUDGES, remember, remembers, actedOn };
