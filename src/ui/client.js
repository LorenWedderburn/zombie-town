// The screen's side of the conversation with the simulation (Session 7). The simulation runs in a
// Web Worker (src/host/worker.js); the screen keeps V, its own picture of the run built from the
// snapshots the worker sends back (src/sim/snapshot.js), and never touches the simulation's state.
// Anything you do (a dropped zombie, a horde, a new town) goes to the worker as a message.
// If the browser can't start the worker, the same sim host runs here on the main thread instead.
import { bid, map, zone } from "../core.js";
import { P } from "../settings.js";
import { drawTown } from "../render/town.js";

// The screen's picture of the run. The renderer and side panel read only this.
const V = {
  ready: false,
  townSeed: 0,
  runSeed: 0,
  L: [],
  roads: [],
  crossings: [],
  MR: null,
  MR2: null,
  mallBox: null,
  S: [],
  sel: -1,
  dots: new Float32Array(0),
  boxRefs: [], // every container on the map: [building, furniture index, ...] (snapshot.js)
  boxes: new Uint16Array(0), // what kinds of thing each one still holds, as bits
  folk: new Map(), // everyone who isn't a named survivor, by dot label: looks, name, home, job (looks.js)
  was: new Map(),
  carsWas: [],
  at: 0,
  gap: 16,
  cars: [],
  boats: [], // rowing boats on the lake (boats.js)
  shots: [],
  WIN: [],
  lamps: [], // street lights (lights.js)
  lit: [], // lit windows: tile x 2, +1 if dimmed by curtains or boards
  lampsOn: false,
  clock: 0,
  tick: 0,
  kills: 0,
  radio: "",
  radioT: 0,
  counts: { c: 0, i: 0, z: 0, al: 0 },
  logs: [],
  logSeq: 0,
  logDirty: true,
  running: true,
  ended: false,
  spIdx: 1, // opens at 2x: a day takes about 8 minutes
  dropMode: false,
  onReset: null,
  onFrame: null,
  worker: false,
};

let worker = null,
  host = null,
  busy = false,
  lastReset = null,
  heard = false,
  wantSlow = true,
  reportWait = null;
const actions = [];

function start() {
  try {
    worker = new Worker(new URL("../host/worker.js", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (e) => {
      heard = true;
      receive(e.data);
    };
    worker.onerror = () => fallback();
    V.worker = true;
    // a worker that never answers (blocked by the page it's in) counts as no worker
    setTimeout(() => {
      if (!heard) fallback();
    }, 4000);
  } catch {
    fallback();
  }
}

// no worker: run the sim host here, and resend whatever was waiting for an answer
async function fallback() {
  if (host) return;
  if (worker) worker.terminate();
  worker = null;
  V.worker = false;
  host = await import("../host/simhost.js");
  busy = false;
  if (lastReset) send(lastReset);
}

function send(msg) {
  if (worker) worker.postMessage(msg);
  else if (host) {
    const r = host.handle(msg);
    if (r) receive(r);
  }
}

function receive(r) {
  if (r.type === "town") {
    applyTown(r.town);
    applyFrame(r.frame);
    busy = false;
    V.ready = true;
    if (V.onReset) V.onReset();
  } else if (r.type === "frame") {
    busy = false;
    applyFrame(r.frame);
    if (V.onFrame) V.onFrame();
  } else if (r.type === "report" && reportWait) {
    reportWait(r.report);
    reportWait = null;
  }
}

function applyTown(t) {
  if (map !== t.map) map.set(t.map);
  if (bid !== t.bid) bid.set(t.bid);
  if (zone !== t.zone) zone.set(t.zone);
  V.townSeed = t.townSeed;
  V.runSeed = t.runSeed;
  V.townName = t.townName;
  V.L = t.L;
  V.roads = t.roads;
  V.crossings = t.crossings;
  V.lamps = t.lamps || [];
  V.lit = [];
  V.MR = t.MR;
  V.MR2 = t.MR2;
  V.mallBox = t.mallBox;
  V.S = t.S.map((s) => ({ ...s, file: null, journal: [], jGen: 0 }));
  V.sel = t.selId;
  V.folk = new Map(t.folk.map((f) => [f.id, f]));
  V.pzCard = t.pz;
  V.stageNames = t.stageNames;
  V.arcStages = [];
  V.corpses = [];
  V.pz = null;
  V.followPz = false;
  V.boxRefs = t.boxRefs;
  V.boxes = new Uint16Array(0);
  V.logs = [];
  V.logSeq = 0;
  V.ended = false;
  V.running = true;
  V.WIN = [];
  wantSlow = true;
  drawTown();
}

// Smooth movement: the screen remembers where everyone was in the last snapshot and glides them
// to where they are in this one over about as long as snapshots take to arrive (lerp below).
let lastAt = 0;
function applyFrame(f) {
  const now = performance.now();
  if (lastAt) V.gap = Math.min(250, V.gap * 0.8 + (now - lastAt) * 0.2);
  lastAt = now;
  V.at = now;
  const was = new Map(),
    d0 = V.dots;
  for (let n = 0; n < d0.length; n += 4) was.set(d0[n + 3], [d0[n], d0[n + 1]]);
  V.was = was;
  for (const s of V.S) {
    s.px = s.x;
    s.py = s.y;
  }
  V.carsWas = V.cars;
  V.clock = f.clock;
  V.tick = f.tick;
  V.kills = f.kills;
  V.radio = f.radio;
  V.radioT = f.radioT;
  V.counts = f.counts;
  V.pz = f.pz;
  V.arc = f.arc;
  if (f.arcStages) V.arcStages = f.arcStages;
  if (f.corpses) V.corpses = f.corpses;
  V.dots = f.dots;
  if (f.folk) for (const p of f.folk) V.folk.set(p.id, p);
  V.cars = f.V;
  V.boats = f.boats || [];
  V.shots = f.shots;
  f.bars.forEach((b, i) => {
    if (V.L[i]) V.L[i].bar = b;
  });
  f.S.forEach((d, i) => {
    if (V.S[i]) Object.assign(V.S[i], d);
  });
  if (f.WIN) V.WIN = f.WIN;
  if (f.lit) V.lit = f.lit;
  V.lampsOn = !!f.lampsOn;
  if (f.boxes) V.boxes = f.boxes;
  if (f.logs) {
    if (f.logsFresh) V.logs = f.logs;
    else {
      V.logs.unshift(...f.logs);
      if (V.logs.length > 1000) V.logs.length = 1000;
    }
    V.logSeq = f.logSeq;
    V.logDirty = true;
  }
  if (f.file) {
    const s = V.S[f.file.id];
    if (s) {
      s.file = f.file;
      if (f.file.journalFull) {
        s.journal = f.file.journal;
        s.jGen++;
      } else if (f.file.journal.length) {
        s.journal.push(...f.file.journal);
        const over = s.journal.length - 600;
        if (over > 0) s.journal.splice(0, over);
      }
    }
  }
}

// Called every animation frame: ask for the next batch of ticks once the last one has come back.
function pump(steps, slowNow) {
  if (slowNow) wantSlow = true;
  if (busy || !V.ready || !(worker || host)) return;
  if (steps <= 0 && !actions.length && !wantSlow) return;
  busy = true;
  const slow = wantSlow;
  wantSlow = false;
  send({
    type: "frame",
    n: steps,
    sel: V.sel,
    slow,
    actions: actions.splice(0),
    P: { ...P },
  });
}

function newRun(town, run) {
  V.ready = false;
  lastReset = { type: "reset", town, run, P: { ...P } };
  busy = true;
  send(lastReset);
}

// something you did, applied by the simulation on its next tick (and recorded there)
function act(kind, data) {
  actions.push({ kind, data });
}

function select(id) {
  V.sel = id;
  V.followPz = false;
  wantSlow = true;
}

function askReport() {
  return new Promise((res) => {
    reportWait = res;
    send({ type: "report" });
  });
}

// where to draw something that was at (px,py) last snapshot and is at (x,y) now
function lerp(px, py, x, y) {
  if (px == null || Math.abs(px - x) + Math.abs(py - y) > 10) return [x, y];
  const f = Math.min(1, (performance.now() - V.at) / V.gap);
  return [px + (x - px) * f, py + (y - py) * f];
}

export { V, start, pump, newRun, act, select, askReport, lerp };
