// What the screen needs to know about the simulation, as plain data (Session 7). The simulation runs
// in a Web Worker and the screen can't reach into it, so after each batch of ticks the worker sends a
// snapshot: positions every frame, slower-changing things (windows, the selected survivor's file)
// less often, and the town itself once per run. Nothing here changes the simulation or draws on its
// random numbers, so taking snapshots never affects a run.
import { lingerFile } from "./lingering.js";
import { hygieneLine } from "./chores.js";
import { rowLines } from "./rows.js";
import { arcReport, STAGES } from "./arc.js";
import { intentOf } from "./choices.js";
import { bagItems, listOf, weapon } from "./items.js";
import { weaponWear } from "./weapons.js";
import { ATTRS, CIRCLES, characterLine, topSkills } from "./character.js";
import { bodyLine, load, room, stat } from "./body.js";
import { G } from "../state.js";
import { DAY, bid, map, zone } from "../core.js";
import { KNOW, KNOWL } from "./awareness.js";
import { beliefLine } from "./knowledge.js";
import { alive, rel } from "./people.js";
import { covered } from "./secrets.js";
import { GRUDGES, MEMTXT } from "./memories.js";
import { RULES } from "../rules.js";

const TYPE = { c: 0, p: 1, i: 2, z: 3 };
// the kinds of thing a cupboard or shelf can hold, one bit each, for the icons on furniture
// (src/render/furniture.js)
const CATS = [
  "food",
  "drink",
  "medical",
  "weapon",
  "tools",
  "ammo",
  "clothing",
  "comfort",
  "fuel",
];
const CATBIT = Object.fromEntries(CATS.map((c, i) => [c, 1 << i]));
// every container that is a piece of furniture, in a fixed order: [building, furniture index, ...]
function boxRefs() {
  const r = [];
  for (const l of G.L)
    if (l.store)
      for (const b of l.store.boxes) if (b.f != null) r.push(l.id, b.f);
  return r;
}
// what each of those holds now, as bits (same order as boxRefs)
function boxMasks() {
  const out = [];
  for (const l of G.L)
    if (l.store)
      for (const b of l.store.boxes)
        if (b.f != null) {
          let m = 0;
          for (const id in b.items) m |= CATBIT[RULES.items[id].cat] || 0;
          out.push(m);
        }
  return Uint16Array.from(out);
}
// a label for each person, so the screen can follow the same dot from one snapshot to the next
// (only the screen uses it; the simulation never sees it)
const ids = new WeakMap();
let nextId = 1;
const uid = (a) => {
  let i = ids.get(a);
  if (!i) ids.set(a, (i = nextId++));
  return i;
};
// what the screen needs to draw and name someone who isn't a named survivor (looks.js); sent once
// per person, the first time they show up
let arcSent = -1,
  corpseSent = -1;
let sentFolk = new WeakSet(),
  sentZ = new WeakSet(),
  sentStory = new WeakMap(); // how many story lines each townsperson had when last sent (story.js)
// sent again once they turn: when, and what they had on (lifecycle.js)
const folkView = (a) => {
  sentFolk.add(a);
  if (a.storyN) sentStory.set(a, a.storyN);
  const z = a.type === "z";
  if (z) sentZ.add(a);
  return {
    id: uid(a),
    look: a.look || null,
    home: a.home ? a.home.id : -1,
    job: a.job && a.job !== a.home ? a.job.id : -1,
    turnedAt: z ? (a.turnedAt ?? null) : undefined,
    story: a.story ? a.story.slice(-RULES.story.shows) : null, // their life story (story.js)
    vest: z && !!a.vest,
    workwear: z && !!a.workwear,
  };
};
const plain = (o) => {
  const r = {};
  for (const k in o) {
    const v = o[k];
    if (v == null || typeof v !== "object") r[k] = v;
  }
  return r;
};

// Once per run: the town (tiles, buildings, roads) and who the survivors are.
function townView() {
  litSent = -1;
  return {
    townSeed: G.townSeed,
    runSeed: G.runSeed,
    townName: G.townName,
    map: map.slice(),
    bid: bid.slice(),
    zone: zone.slice(),
    L: G.L.map((l) => ({
      ...plain(l),
      doors: l.doors,
      furn: l.furn ? l.furn.map(plain) : null,
    })),
    roads: G.roads,
    crossings: G.crossings || [],
    lamps: G.lamps || [], // street lights, as tile numbers (lights.js)
    MR: G.MR,
    MR2: G.MR2 || null,
    mallBox: G.mallBox,
    selId: G.sel ? G.sel.id : -1,
    S: G.S.map((s) => ({
      id: s.id,
      name: s.name,
      first: s.first,
      sur: s.sur,
      hh: s.hh,
      col: s.col,
      age: s.age,
      home: s.home.id,
      look: s.look || null,
    })),
    folk: G.ag.filter((a) => !a.name).map(folkView),
    // a townsperson who's patient zero: their temporary roster card (setup.js)
    pz: G.pzCard && G.pzA ? { ...G.pzCard, id: uid(G.pzA) } : null,
    stageNames: STAGES.map((x) => x[0]),
    boxRefs: boxRefs(),
  };
}

let litSent = -1; // which version of the lit windows the screen has (lights.js)
let logRun = null,
  logSent = 0,
  winTick = -1,
  jFor = null,
  jLast = null;

// After each batch of ticks: what moved, and anything new in the event log.
function frameView(selId, wantSlow) {
  let c = 0,
    i = 0,
    z = 0,
    n = 0;
  const dots = new Float32Array(G.ag.length * 4),
    folk = [];
  for (const a of G.ag) {
    if (a.dead) continue;
    if (a.type === "c" || a.type === "p") c++;
    else if (a.type === "i") i++;
    else if (a.type === "z") z++;
    if (a.name || a.inCar || TYPE[a.type] === undefined) continue;
    dots[n * 4] = a.x;
    dots[n * 4 + 1] = a.y;
    dots[n * 4 + 2] = TYPE[a.type];
    dots[n * 4 + 3] = uid(a);
    if (
      !sentFolk.has(a) ||
      (a.type === "z" && !sentZ.has(a)) ||
      (a.storyN || 0) !== (sentStory.get(a) || 0)
    )
      folk.push(folkView(a));
    n++;
  }
  // the event log: only lines added since the last snapshot (all of them for a new run)
  const seq = G.logSeq || 0;
  let logs = null,
    fresh = false;
  if (logRun !== G.logs || seq < logSent) {
    logRun = G.logs;
    logs = G.logs.slice();
    fresh = true;
  } else if (seq > logSent)
    logs = G.logs.slice(0, Math.min(seq - logSent, G.logs.length));
  logSent = seq;
  const f = {
    clock: G.clock,
    tick: G.tick,
    kills: G.kills,
    radio: G.radio,
    radioT: G.radioT,
    counts: { c, i, z, al: G.S.filter(alive).length },
    // where the town is in the outbreak's arc (arc.js): 0 to 4, and each stage reached
    arc: { p: G.arcPos || 0, st: G.stage || 0, n: (G.stages || []).length },
    // the torn apart, lying where they fell (sent only when it changes)
    corpses:
      (G.corpseSeq || 0) !== corpseSent
        ? ((corpseSent = G.corpseSeq || 0), (G.corpses || []).map(plain))
        : null,
    arcStages:
      (G.stages || []).length !== arcSent
        ? ((arcSent = G.stages.length), arcReport())
        : null,
    pz:
      G.pzCard && G.pzA && !G.pzA.dead
        ? {
            x: G.pzA.x,
            y: G.pzA.y,
            type: G.pzA.type,
            inCar: !!G.pzA.inCar,
            turnedAt: G.pzA.turnedAt ?? null,
          }
        : null,
    dots: dots.subarray(0, n * 4),
    folk: folk.length ? folk : null,
    V: G.V.map((v) => ({
      kind: v.kind,
      x: v.x,
      y: v.y,
      a: v.a,
      col: v.col,
      wreck: v.wreck,
      driver: !!v.driver,
    })),
    shots: G.shots.map(plain),
    boats: (G.boats || []).map((b) => ({ x: b.x, y: b.y, rowing: !!b.user })),
    bars: G.L.map((l) => l.bar || 0),
    S: G.S.map((s) => ({
      x: s.x,
      y: s.y,
      type: s.type,
      gone: !!s.gone,
      inCar: !!s.inCar,
      sleeping: !!s.sleeping,
      guarding: !!s.guarding,
      status: s.status,
      th: s.th,
      thT: s.thT,
      hp: s.hp,
      hunger: s.hunger,
      thirst: s.thirst,
      turnedAt: s.type === "z" ? s.turnedAt : null,
      intent: intentOf(s), // what they're doing and why (choices.js)
      // trust towards everyone else, for the lines drawn from whoever is selected
      t: s.id === selId ? G.S.map((o) => rel(s, o).t) : null,
    })),
    logs,
    logsFresh: fresh,
    logSeq: seq,
  };
  f.lampsOn = !!G.lampsOn;
  if (G.litVer !== litSent) {
    litSent = G.litVer;
    f.lit = G.litWin || []; // lit windows: tile number x 2, plus 1 if curtained or boarded
  }
  if (wantSlow || winTick < 0) {
    winTick = G.tick;
    f.WIN = [...G.WIN.values()].map(plain);
    f.boxes = boxMasks();
  }
  const s = G.S[selId];
  if (s && wantSlow) f.file = fileView(s);
  return f;
}

// The survivor file for the selected survivor: everything the side panel shows, already worked out.
function fileView(s) {
  const j = s.journal || [];
  let journal, journalFull;
  if (s !== jFor) {
    jFor = s;
    journal = j.slice();
    journalFull = true;
  } else {
    const from = jLast ? j.lastIndexOf(jLast) + 1 : 0;
    journal = j.slice(from > 0 ? from : 0);
    journalFull = !jLast || from <= 0;
    if (journalFull) journal = j.slice();
  }
  jLast = j[j.length - 1] || null;
  return {
    id: s.id,
    jobTitle: s.jobTitle,
    bio: s.bio,
    home: { name: s.home.name, bar: s.home.bar },
    traits: s.traits.slice(),
    gun: !!s.gun,
    know: KNOWL[KNOW(s)],
    belief: beliefLine(s),
    hidBite: !!s.hidBite,
    biteSpot: s.biteSpot,
    biteCovered: s.hidBite ? covered(s, s.biteSpot) : false,
    amp: s.amp,
    ampDay: s.ampDay,
    haven: s.haven ? s.haven.name : null,
    honesty: s.honesty,
    selfPreservation: s.selfPreservation,
    perception: s.perception,
    clothes: s.clothes ? { ...s.clothes } : null,
    aw: s.aw,
    fear: s.fear,
    fatigue: s.fatigue,
    dread: s.dread || 0,
    inv: { ...s.inv },
    ageGroup: s.ageGroup,
    // as they are now: lower while a bite takes hold (body.js)
    body: s.body
      ? Object.fromEntries(Object.keys(s.body).map((k) => [k, stat(s, k)]))
      : null,
    bodyLine: bodyLine(s),
    hygiene: hygieneLine(s), // how clean they and their home are (chores.js)
    rows: rowLines(s), // their recent rows (rows.js)
    linger: lingerFile(s), // what's on their mind, and how it changed them (lingering.js)
    attrs:
      s.care == null ? null : Object.fromEntries(ATTRS.map((k) => [k, s[k]])),
    circle: s.care == null ? null : CIRCLES[s.care],
    charLine: characterLine(s),
    skills: s.skills ? { ...s.skills } : null,
    topSkills: topSkills(s),
    backpack: !!s.backpack,
    why: s.why || null,
    plans: (s.plans || []).slice().reverse(),
    weapon: weapon(s) ? RULES.items[weapon(s)].one : s.gun ? "shotgun" : "",
    wear: weaponWear(s),
    load: load(s),
    bag: listOf(bagItems(s)),
    keys: (s.keys || []).map((id) => G.L[id].name),
    room: room(s),
    kills: s.kills,
    memories: (s.memories || [])
      .slice(-RULES.memories.fileShows)
      .reverse()
      .map((x) => ({
        day: x.day,
        grudge: GRUDGES.includes(x.kind),
        txt: `${G.S[x.who].first} ${MEMTXT[x.kind]}`,
      })),
    rels: G.S.filter((o) => o !== s).map((o) => {
      const r = rel(s, o);
      return { id: o.id, k: r.k, t: r.t, alive: alive(o) };
    }),
    journal: journal.map((e) => ({
      t: e.t,
      txt: e.txt,
      thought: e.thought,
      feel: e.feel,
    })),
    journalFull,
  };
}

// a new run: the next snapshots start the log, windows and journal afresh
function resetViews() {
  sentFolk = new WeakSet();
  sentZ = new WeakSet();
  sentStory = new WeakMap();
  logRun = null;
  logSent = 0;
  winTick = -1;
  jFor = null;
  jLast = null;
  arcSent = -1;
  corpseSent = -1;
}

export { townView, frameView, resetViews, DAY, CATS };
