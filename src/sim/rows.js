// Rows (everyday drama before the outbreak): ordinary people get on each other's nerves.
//
// Once an hour, while the town is still in its "Before" or "Strange days" stage, two named
// survivors who are in the right place for it may start a row:
//   - at home together (same household): the chores, money, the little things, or a teenager
//     who stayed out late;
//   - next door (neighbours, both at home in the day or evening): noise, parking, the hedge, bins;
//   - anywhere they run into each other (rivals): whatever it was that started it years ago.
// How likely depends on temper, how little they trust each other, and fuel (a filthy house, a
// housemate who never lifts a finger, a teenager in late).
//
// A row is a back-and-forth you can watch: every few minutes one of them says something (speech
// bubble and the event log). Each line makes it hotter or, if the speaker is calm and persuasive,
// cools it down. It ends one of three ways: they sort it out (trust up), it fizzles into a sulk
// (trust down a little), or it blows up and someone storms off (trust down, and both remember
// "fell out with me" as a grudge for a week). That grudge carries into the outbreak: someone you
// fell out with may not be let in when they knock (grudges.js).
//
// Light-detail townsfolk: not affected (named survivors only).
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { random } from "../rng.js";
import { clamp, dist, pick, rnd } from "../core.js";
import { alive, rel, trust } from "./people.js";
import { inL, los } from "./movement.js";
import { remember } from "./memories.js";
import { note } from "./journal.js";
import { dayNo, hour, log, say, stamp } from "./time.js";

const R = RULES.rows;

// what each row is about. a = who started it, b = the other. hit: a's grievances, back: b's
// retorts, hot: either side once it's heated, calm: someone trying to cool it.
const TOPICS = {
  chores: {
    what: "the housework",
    open: (b) => [
      `${b}, the sink's full again.`,
      `Do you ever lift a finger, ${b}?`,
    ],
    hit: [
      "I'm not your cleaner.",
      "Who do you think empties the bins? Fairies?",
      "Every night I'm the one washing up.",
    ],
    back: [
      "I did it Tuesday!",
      "I've been at work all day.",
      "You never asked.",
      "Oh here we go.",
    ],
  },
  money: {
    what: "money",
    open: (b) => [
      `${b}, have you seen this bank statement?`,
      "We need to talk about money.",
    ],
    hit: [
      "Where's it all going?",
      "We can't keep doing this every month.",
      "You said you'd cut back.",
    ],
    back: [
      "It's not just me spending it.",
      "Don't start that again.",
      "What do you want me to do, work nights?",
    ],
  },
  little: {
    what: "nothing at all",
    open: (b) => [
      `Who left the milk out?`,
      `${b}, the telly's been on all day.`,
    ],
    hit: [
      "You always do this.",
      "Wet towels on the bed, again.",
      "Is it so hard?",
    ],
    back: ["It's milk. Calm down.", "Not this again.", "Fine. Whatever."],
  },
  late: {
    what: "staying out late",
    open: (b) => [
      `Where've you been, ${b}? Do you know what time it is?`,
      `${b}! It's gone eleven!`,
    ],
    hit: [
      "You had your phone. You could have rung.",
      "I was worried sick.",
      "You're grounded. I mean it.",
    ],
    back: [
      "I was only at a mate's.",
      "Everyone else is allowed out.",
      "You treat me like a kid.",
      "Unbelievable.",
    ],
  },
  noise: {
    what: "the noise",
    open: (b) => [
      `${b}, some of us have work in the morning.`,
      `Turn it down, ${b}!`,
    ],
    hit: [
      "Every night it's the same.",
      "The walls are paper thin, you know.",
      "I'll ring the council.",
    ],
    back: [
      "It's not even late.",
      "You're one to talk.",
      "Go on then, ring them.",
    ],
  },
  parking: {
    what: "parking",
    open: (b) => [
      `${b}, you're across my drive again.`,
      `Can you move your car, ${b}?`,
    ],
    hit: [
      "I couldn't get out this morning.",
      "It's not a public car park.",
      "Third time this week.",
    ],
    back: [
      "It's a public road.",
      "I was only there five minutes.",
      "Where else am I meant to park?",
    ],
  },
  hedge: {
    what: "the hedge",
    open: (b) => [
      `${b}, that hedge is blocking all my light.`,
      `When are you cutting that hedge back, ${b}?`,
    ],
    hit: [
      "It's half over my side.",
      "I've asked you nicely twice.",
      "I'll cut it myself if I have to.",
    ],
    back: [
      "Touch my hedge and see.",
      "It's been there longer than you.",
      "It's on my side.",
    ],
  },
  bins: {
    what: "the bins",
    open: (b) => [
      `${b}, your bins are on my bit again.`,
      `There's rubbish all over the path, ${b}.`,
    ],
    hit: [
      "The foxes had the lot out.",
      "It stinks, honestly.",
      "Put the lid on properly.",
    ],
    back: [
      "That's not my rubbish.",
      "Blame the foxes, not me.",
      "Oh, get a life.",
    ],
  },
  old: {
    what: "old history",
    open: (b) => [
      `Well, look who it is.`,
      `${b}. Still showing your face round here?`,
    ],
    hit: [
      "You know exactly what you did.",
      "I haven't forgotten.",
      "People round here know what you're like.",
    ],
    back: [
      "That was years ago. Let it go.",
      "You've never been able to let it go.",
      "Says you.",
    ],
  },
};
const HOT = [
  "Don't you dare talk to me like that.",
  "You're unbelievable, you know that?",
  "I've had it with you.",
  "Oh, grow up.",
  "Say that again.",
];
const CALM = [
  "Look, let's not shout about it.",
  "Fair enough. I hear you.",
  "Can we talk about this properly?",
  "Alright. Sorry. I'm just tired.",
];
const HOUSE = ["chores", "money", "little"];
const NEXT_DOOR = ["noise", "parking", "hedge", "bins"];

const tem = (s) => s.temper ?? 5.5;
const teen = (s) => s.age >= R.teenFrom && s.age < 18;
const adult = (s) => s.ageGroup !== "child";
const busy = (s) => G.rows && G.rows.some((w) => w.a === s || w.b === s);
const calmEnough = (s) => (s.fear || 0) < R.calmFear && !s.goal?.danger;
function free(s, d) {
  return (
    alive(s) &&
    !s.sleeping &&
    calmEnough(s) &&
    (s.rowDay !== d || (s.rowsToday || 0) < R.perDay) &&
    !busy(s)
  );
}

// what s and o might row about right now, and who starts it, or null
function topicFor(s, o, h, d) {
  const k = rel(s, o).k;
  if (s.hh === o.hh && s.home === o.home && inL(s, s.home) && inL(o, o.home)) {
    // a parent and a teenager who came in late
    for (const [p, c] of [
      [s, o],
      [o, s],
    ])
      if (rel(p, c).k === "child" && teen(c) && c.outLate === d && adult(p))
        return { topic: "late", a: p, b: c, fuel: R.lateFuel };
    if (!adult(s) && !teen(s)) return null;
    if (!adult(o) && !teen(o)) return null;
    const l = s.home,
      mess = l.chore ? l.chore.mess : 0;
    const both = adult(s) && adult(o);
    const opts = HOUSE.filter((t) => t !== "money" || both);
    const t = pick(opts);
    if (t === "chores") {
      // the one who does more starts on the one who does less
      const [a, b] = (s.choreN || 0) >= (o.choreN || 0) ? [s, o] : [o, s];
      const gap = (a.choreN || 0) - (b.choreN || 0);
      return {
        topic: t,
        a,
        b,
        fuel: 1 + mess / R.messFuel + Math.max(0, gap) * R.slackFuel,
      };
    }
    const [a, b] = tem(s) >= tem(o) ? [s, o] : [o, s];
    return { topic: t, a, b, fuel: t === "money" ? R.moneyFuel : 1 };
  }
  if (
    k === "neighbour" &&
    h >= R.nextDoorFrom &&
    inL(s, s.home) &&
    inL(o, o.home)
  ) {
    let t = pick(NEXT_DOOR);
    if (t === "noise" && h < R.noiseFrom) t = "hedge";
    const [a, b] = tem(s) >= tem(o) ? [s, o] : [o, s];
    return { topic: t, a, b, fuel: 1 };
  }
  if (k === "rival" && dist(s, o) <= RULES.social.range && los(s, o)) {
    const [a, b] = tem(s) >= tem(o) ? [s, o] : [o, s];
    return { topic: "old", a, b, fuel: R.rivalFuel };
  }
  return null;
}

// once an hour (step.js): teenagers out late get noted, and new rows may start
function rowsHour() {
  if ((G.stage ?? 0) > R.lastStage) return;
  const h = Math.floor(hour()),
    d = dayNo();
  G.rows = G.rows || [];
  if (h >= R.lateHour || h < 3)
    for (const s of G.S)
      if (alive(s) && teen(s) && !s.sleeping && !inL(s, s.home)) s.outLate = d;
  if (h < R.from || h >= R.until) return;
  for (const s of G.S) {
    if (!free(s, d)) continue;
    for (const o of G.S) {
      if (o === s || o.id < s.id || !free(o, d) || !free(s, d)) continue;
      const f = topicFor(s, o, h, d);
      if (!f) continue;
      const tr = (rel(f.a, f.b).t + rel(f.b, f.a).t) / 2;
      const p =
        R.base *
        f.fuel *
        (1 + ((tem(f.a) + tem(f.b)) / 2 - 5.5) * R.perTemper) *
        (1 + (R.trustMid - tr) / 100);
      if (random() < p) start(f, d);
    }
  }
}

function start({ topic, a, b }, d) {
  for (const s of [a, b]) {
    if (s.rowDay !== d) s.rowsToday = 0;
    s.rowDay = d;
    s.rowsToday++;
  }
  const w = {
    a,
    b,
    topic,
    heat: R.startHeat + (tem(a) - 5.5) * R.temperHeat,
    turn: 0,
    next: G.clock + R.turnGap,
    t: stamp(),
    said: [],
  };
  G.rows.push(w);
  line(w, a, pick(TOPICS[topic].open(b.first)));
}

// a line nobody has said yet in this row, if there is one
function fresh(w, list) {
  const left = list.filter((x) => !w.said.includes(x));
  const txt = pick(left.length ? left : list);
  w.said.push(txt);
  return txt;
}

function line(w, s, txt) {
  say(s, txt);
  s.thT = R.bubble;
  log(s, `${s.first}: "${txt}"`, 1, "row");
}

// a row ends: sorted, sulk or blow-up
function end(w, how) {
  G.rows.splice(G.rows.indexOf(w), 1);
  const { a, b, topic } = w,
    what = TOPICS[topic].what;
  const st = (G.rowStats = G.rowStats || {
    n: 0,
    sorted: 0,
    sulk: 0,
    blew: 0,
    cut: 0,
    topics: {},
  });
  st.n++;
  st[how]++;
  st.topics[topic] = (st.topics[topic] || 0) + 1;
  if (how === "cut") return;
  const rec = { day: dayNo(), c: G.clock, what, how };
  for (const [s, o] of [
    [a, b],
    [b, a],
  ]) {
    (s.rowLog = s.rowLog || []).push({ ...rec, o: o.first });
    if (s.rowLog.length > 6) s.rowLog.shift();
  }
  if (how === "sorted") {
    trust(a, b, R.sortTrust);
    trust(b, a, R.sortTrust);
    log(a, `${a.first} and ${b.first} sorted it out (${what}).`, 1, "row");
    note(a, "rowSorted", { o: b, what });
    note(b, "rowSorted", { o: a, what });
    return;
  }
  if (how === "sulk") {
    trust(a, b, -R.sulkTrust);
    trust(b, a, -R.sulkTrust);
    log(a, `${a.first} and ${b.first} stopped speaking (${what}).`, 1, "row");
    note(a, "rowSulk", { o: b, what });
    note(b, "rowSulk", { o: a, what });
    return;
  }
  // blew up: the hotter-tempered one storms off
  const off = tem(a) >= tem(b) ? a : b,
    other = off === a ? b : a;
  trust(a, b, -R.blowTrust);
  trust(b, a, -R.blowTrust);
  remember(a, b, "fellOut");
  remember(b, a, "fellOut");
  for (const s of [a, b])
    s.dread = clamp((s.dread || 0) + R.blowDread, 0, RULES.dread.most);
  line(
    w,
    off,
    pick(["I'm done with this.", "Forget it!", "Don't speak to me."]),
  );
  log(
    off,
    `${off.first} stormed off after a blazing row with ${other.first} about ${what}.`,
    1,
    "row",
  );
  note(a, "rowBlew", { o: b, what });
  note(b, "rowBlew", { o: a, what });
}

// still able to carry on? (both awake, unafraid, and still where it started)
function still(w) {
  const { a, b, topic } = w;
  if (!alive(a) || !alive(b) || a.sleeping || b.sleeping) return false;
  if (!calmEnough(a) || !calmEnough(b)) return false;
  if (topic === "old") return dist(a, b) <= RULES.social.range * 1.5;
  return inL(a, a.home) && inL(b, b.home);
}

// every tick (step.js): rows move on a line at a time
function rowsTick() {
  if (!G.rows || !G.rows.length) return;
  for (const w of [...G.rows]) {
    if (G.clock < w.next) continue;
    if (!still(w)) {
      end(w, "cut");
      continue;
    }
    w.turn++;
    w.next = G.clock + R.turnGap;
    const s = w.turn % 2 ? w.b : w.a,
      o = s === w.a ? w.b : w.a,
      T = TOPICS[w.topic];
    // cooling it down: calm, persuasive people who trust the other try to
    const pCalm =
      R.calmBase +
      ((s.persuasion ?? 5.5) - 5.5) * R.persuasionCalm +
      (5.5 - tem(s)) * R.temperCalm +
      (rel(s, o).t / 100) * R.trustCalm -
      ((s.stubbornness ?? 5.5) - 5.5) * R.stubbornCalm;
    if (random() < pCalm) {
      w.heat -= R.calmBy;
      line(w, s, fresh(w, CALM));
    } else {
      w.heat +=
        R.climb +
        (tem(s) - 5.5) * R.temperHeat +
        ((s.stubbornness ?? 5.5) - 5.5) * R.stubbornHeat +
        rnd(-R.jitter, R.jitter);
      line(w, s, fresh(w, w.heat >= R.hot ? HOT : s === w.a ? T.hit : T.back));
    }
    if (w.heat <= 0) end(w, "sorted");
    else if (w.heat >= R.blow) end(w, "blew");
    else if (w.turn >= R.most) end(w, "sulk");
  }
}

// survivor file: their recent rows
function rowLines(s) {
  return (s.rowLog || [])
    .slice(-R.fileShows)
    .reverse()
    .map(
      (r) =>
        `D${r.day}: ${r.how === "blew" ? "Fell out with" : r.how === "sulk" ? "Not speaking to" : "Had words with"} ${r.o} over ${r.what}${r.how === "sorted" ? ", sorted now" : ""}.`,
    );
}

// report: how many rows, how they ended, what about
function rowReport() {
  const st = G.rowStats;
  if (!st || !st.n) return null;
  const top = Object.entries(st.topics)
    .sort((x, y) => y[1] - x[1])
    .map(([k, n]) => `${TOPICS[k].what} ${n}`)
    .join(", ");
  return {
    n: st.n - st.cut,
    sorted: st.sorted,
    sulk: st.sulk,
    blew: st.blew,
    top,
    lines: [
      `${st.n - st.cut} rows before the outbreak: ${st.sorted} sorted out, ${st.sulk} ended in a sulk, ${st.blew} blew up.`,
      `About: ${top}.`,
    ],
  };
}

export { rowsHour, rowsTick, rowLines, rowReport };
