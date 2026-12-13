// Tender moments: the counterweight to the doom and gloom.
//
// Once an hour, in any stage, named survivors who are together and not in danger may share a
// tender moment:
//   - comfort: someone is low (dread, a recent loss or a bad row) and someone who cares about them
//     notices. Partners hold each other, parents hug their children (and children cuddle up to a
//     parent), friends and siblings have a heart-to-heart, and anyone trusted enough puts a hand
//     on their shoulder. It plays out as a few lines in speech bubbles and the event log. The low
//     one's dread and fear ease, trust grows both ways, and being comforted becomes a lingering
//     good memory (lingering.js) that can ease them again later.
//   - making up: two people who rowed (rows.js) and have calmed down for a while; the kinder or
//     more persuasive one says sorry. A hug clears the "fell out" grudge.
//   - affection: no reason at all. Partners at home in the evening share a kiss or a cuddle on the
//     sofa; parents tuck the children in at bedtime.
// Caring people (circle of care) notice and act more; nobody does it with the dead about.
//
// Light-detail townsfolk: not affected (named survivors only).
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { DAY, bid, clamp, dist, pick, ti } from "../core.js";
import { alive, rel, trust } from "./people.js";
import { inCircle } from "./character.js";
import { los } from "./movement.js";
import { note } from "./journal.js";
import { dayNo, hour, log, say } from "./time.js";

const R = RULES.tender;
const HOUR = DAY / 24;

// together: in the same building (any room), or close and in sight outdoors
const together = (a, b) => {
  const x = bid[ti(a)];
  if (x >= 0 && x === bid[ti(b)]) return dist(a, b) <= R.sameBuilding;
  return dist(a, b) <= R.near && los(a, b);
};
const busy = (s) =>
  (G.tender && G.tender.some((w) => w.a === s || w.b === s)) ||
  (G.rows && G.rows.some((w) => w.a === s || w.b === s));
const free = (s, fear = R.calmFear) =>
  alive(s) && !s.sleeping && (s.fear || 0) < fear && !busy(s);
const kind = (a, b) => rel(a, b).k;

// how low someone is: dread, fear and how bad their last half day has been
function lowness(s) {
  let recent = 0;
  const since = G.clock - R.recentHours * HOUR;
  for (let i = (s.journal || []).length - 1; i >= 0; i--) {
    const e = s.journal[i];
    if (e.c < since) break;
    if (e.weight < 0) recent -= e.weight;
  }
  return (s.dread || 0) + (s.fear || 0) * R.fearPart + recent * R.perBadNote;
}

// why they're low, for what they say
function trouble(s) {
  const since = G.clock - R.recentHours * HOUR;
  const j = s.journal || [];
  for (let i = j.length - 1; i >= 0 && j[i].c >= since; i--) {
    const e = j[i];
    if (e.feel === "grief" && e.about != null) {
      const o = G.S[e.about];
      if (o) return { why: "grief", who: o.first };
    }
    if (e.kind === "rowBlew" || e.kind === "rowSulk") {
      const o = G.S[e.about];
      if (o) return { why: "row", who: o.first };
    }
  }
  return { why: (G.stage || 0) >= 1 ? "scared" : "down" };
}
const LOW = {
  grief: (t) => [
    `I keep thinking about ${t.who}.`,
    `I can't believe ${t.who}'s gone.`,
  ],
  row: (t) => [
    `Me and ${t.who} had words again.`,
    `I don't know why I let ${t.who} get to me.`,
  ],
  scared: () => [
    "I'm scared. What is happening out there?",
    "I can't stop shaking.",
    "What if it gets in here?",
  ],
  down: () => [
    "I'm just tired of it all.",
    "Everything's getting on top of me.",
    "I feel like I'm failing at everything.",
  ],
};
const SOOTHE = {
  grief: () => [
    "They'd want you to keep going.",
    "Cry if you need to. I've got you.",
  ],
  row: () => [
    "You'll sort it. You always do.",
    "Give it a day. It'll blow over.",
  ],
  scared: () => [
    "We're safe in here. I'm not going anywhere.",
    "We'll get through this. Together.",
  ],
  down: () => [
    "You're doing better than you think.",
    "Hey. You're not on your own.",
  ],
};
const THANKS = [
  "Thanks. I needed that.",
  "I don't know what I'd do without you.",
  "Yeah. Okay.",
  "Love you.",
];
const HEART = [
  "Remember when life was simple?",
  "Can I tell you something I've never told anyone?",
  "You were always the strong one.",
];
// what the comforter does, by who they are to the low one
function gesture(a, b) {
  const k = kind(a, b);
  if (k === "partner")
    return pick(["held", "kissed", "wrapped their arms round"]);
  if (k === "child") return "hugged"; // b is a's child
  if (k === "parent") return "cuddled up to"; // a child comforting a parent
  if (k === "sibling" || k === "friend") return "sat up talking with";
  return "put a hand on the shoulder of";
}

// once an hour (step.js)
function tenderHour() {
  G.tender = G.tender || [];
  const h = Math.floor(hour());
  for (const b of G.S) {
    if (!free(b, R.lowFear)) continue;
    // making up after a row
    for (const a of G.S)
      if (a !== b && free(a) && free(b) && together(a, b) && makeUp(a, b))
        break;
    if (!free(b, R.lowFear)) continue;
    // comfort
    const lo = lowness(b);
    if (lo >= R.lowAt) {
      if (G.clock - (b.comfortedAt ?? -1e9) < R.lowGap * HOUR) continue; // comforted lately

      for (const a of G.S) {
        if (a === b || !free(a) || !together(a, b)) continue;
        if (lowness(a) >= R.tooLowToHelp) continue;
        const k = kind(a, b),
          t = rel(a, b).t;
        const close = [
          "partner",
          "parent",
          "child",
          "sibling",
          "friend",
        ].includes(k);
        if (!close && t < R.trustMin) continue;
        if (G.clock - ((a.tendAt || {})[b.id] ?? -1e9) < R.gap * HOUR) continue;
        const p =
          R.comfort *
          (1 + (lo - R.lowAt) / R.lowAt) *
          (1 + (a.care ?? 2) * R.perCare) *
          (inCircle(a, b) ? 1 : R.outsideCircle) *
          (t / 100);
        if (random() < p) {
          comfort(a, b);
          break;
        }
      }
      continue;
    }
    // affection, for no reason at all
    for (const a of G.S) {
      if (a === b || a.id > b.id || !free(a) || !free(b) || !together(a, b))
        continue;
      const k = kind(a, b);
      if (G.clock - ((a.tendAt || {})[b.id] ?? -1e9) < R.gap * HOUR) continue;
      if (
        k === "partner" &&
        h >= R.eveningFrom &&
        random() < R.affection * (rel(a, b).t / 100)
      ) {
        fond(a, b, pick(["kiss", "cuddle"]));
        break;
      }
      if ((k === "child" || k === "parent") && h === R.bedtime) {
        const [p, c] = k === "child" ? [a, b] : [b, a];
        if (c.ageGroup === "child" && random() < R.tuckIn) {
          fond(p, c, "tuck");
          break;
        }
      }
    }
  }
}

function mark(a, b) {
  (a.tendAt = a.tendAt || {})[b.id] = G.clock;
  (b.tendAt = b.tendAt || {})[a.id] = G.clock;
}
function stat(k) {
  const st = (G.tenderStats = G.tenderStats || {
    comfort: 0,
    heart: 0,
    made: 0,
    kiss: 0,
    cuddle: 0,
    tuck: 0,
  });
  st[k]++;
}

// a few lines, a line at a time (tenderTick), then what it did
function play(a, b, lines, done) {
  G.tender.push({ a, b, lines, i: 0, next: G.clock, done });
}

function comfort(a, b) {
  mark(a, b);
  b.comfortedAt = G.clock;
  const t = trouble(b),
    heart = ["friend", "sibling"].includes(kind(a, b)),
    g = gesture(a, b);
  const lines = [
    [b, pick(LOW[t.why](t))],
    [a, pick(SOOTHE[t.why]())],
  ];
  if (heart) lines.push([b, pick(HEART)], [a, "Always. Whatever happens."]);
  lines.push([b, pick(THANKS)]);
  stat(heart ? "heart" : "comfort");
  play(a, b, lines, () => {
    b.dread = clamp((b.dread || 0) - R.ease * (heart ? R.heartMul : 1), 0, 100);
    b.fear = clamp((b.fear || 0) - R.easeFear, 0, 100);
    trust(a, b, R.trustUp);
    trust(b, a, R.trustUp);
    log(
      a,
      heart
        ? `${a.first} and ${b.first} had a heart-to-heart.`
        : `${a.first} ${g} ${b.first} when ${b.first} was low.`,
      1,
      "tender",
    );
    note(b, "comforted", { o: a, heart });
    note(a, "comfortedThem", { o: b, heart });
  });
}

// two who rowed make up, if they've had time to cool off
function makeUp(a, b) {
  const row = (a.rowLog || [])
    .filter((r) => r.o === b.first && r.how !== "sorted" && !r.mended)
    .pop();
  if (!row || G.clock - row.c < R.coolOff * HOUR) return false;
  const [sorry, other] =
    (a.care ?? 2) + (a.persuasion ?? 5.5) / 3 >=
    (b.care ?? 2) + (b.persuasion ?? 5.5) / 3
      ? [a, b]
      : [b, a];
  const p =
    R.makeUp *
    (1 + (sorry.care ?? 2) * R.perCare) *
    (1 - ((other.stubbornness ?? 5.5) - 5.5) * R.stubborn);
  if (random() >= p) return false;
  for (const r of [...(a.rowLog || []), ...(b.rowLog || [])])
    if (r.o === a.first || r.o === b.first) r.mended = true;
  mark(a, b);
  stat("made");
  play(
    sorry,
    other,
    [
      [
        sorry,
        pick([
          "I'm sorry about earlier.",
          "I didn't mean what I said.",
          "Truce?",
        ]),
      ],
      [
        other,
        pick([
          "Me too. Come here.",
          "I know. I was out of order too.",
          "Truce.",
        ]),
      ],
    ],
    () => {
      for (const [s, o] of [
        [a, b],
        [b, a],
      ]) {
        if (s.memories)
          s.memories = s.memories.filter(
            (m) => !(m.kind === "fellOut" && m.who === o.id),
          );
        trust(s, o, R.makeUpTrust);
      }
      log(
        sorry,
        `${sorry.first} and ${other.first} made up with a hug.`,
        1,
        "tender",
      );
      note(a, "madeUp", { o: b });
      note(b, "madeUp", { o: a });
    },
  );
  return true;
}

function fond(a, b, how) {
  mark(a, b);
  stat(how);
  const lines =
    how === "tuck"
      ? [
          [
            a,
            pick([
              "Night night, sleep tight.",
              "Love you to the moon and back.",
            ]),
          ],
          [b, "Night."],
        ]
      : how === "kiss"
        ? [
            [a, pick(["Come here, you.", "Have I told you lately?"])],
            [b, pick(["Soppy.", "Love you too."])],
          ]
        : [
            [a, pick(["Budge up.", "Telly and a cuddle?"])],
            [b, "Go on then."],
          ];
  play(a, b, lines, () => {
    for (const s of [a, b])
      s.dread = clamp((s.dread || 0) - R.fondEase, 0, 100);
    trust(a, b, R.fondTrust);
    trust(b, a, R.fondTrust);
    log(
      a,
      how === "tuck"
        ? `${a.first} tucked ${b.first} in.`
        : how === "kiss"
          ? `${a.first} and ${b.first} shared a kiss.`
          : `${a.first} and ${b.first} cuddled up on the sofa.`,
      1,
      "tender",
    );
    if (how !== "tuck") note(a, "fond", { o: b, how });
    if (how !== "tuck") note(b, "fond", { o: a, how });
  });
}

// every tick (step.js)
function tenderTick() {
  if (!G.tender || !G.tender.length) return;
  for (const w of [...G.tender]) {
    if (G.clock < w.next) continue;
    if (
      !alive(w.a) ||
      !alive(w.b) ||
      w.a.sleeping ||
      w.b.sleeping ||
      !together(w.a, w.b) ||
      (w.a.fear || 0) >= R.calmFear * 1.5
    ) {
      G.tender.splice(G.tender.indexOf(w), 1); // interrupted
      continue;
    }
    if (w.i < w.lines.length) {
      const [s, txt] = w.lines[w.i++];
      say(s, txt);
      s.thT = R.bubble;
      log(s, `${s.first}: "${txt}"`, 1, "tender");
      w.next = G.clock + R.lineGap;
      continue;
    }
    G.tender.splice(G.tender.indexOf(w), 1);
    w.done();
  }
}

function tenderReport() {
  const st = G.tenderStats;
  if (!st) return null;
  const parts = [
    [st.comfort, "times someone comforted someone who was low"],
    [st.heart, "heart-to-hearts"],
    [st.made, "made up after a row"],
    [st.kiss, "kisses"],
    [st.cuddle, "cuddles"],
    [st.tuck, "children tucked in"],
  ].filter(([n]) => n);
  return parts.map(([n, t]) => `${n} ${t}`).join(", ") + ".";
}

export { tenderHour, tenderTick, tenderReport, lowness };
