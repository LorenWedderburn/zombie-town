// Side panel, survivor file, households roster, event log and controls.
// It reads only V, the screen's picture of the run (see client.js); the simulation itself runs in a
// Web Worker, so everything you do is sent there as a message.
import {
  W,
  clamp,
  esc,
  map,
  bid,
  ROAD,
  GRASS,
  TREE,
  HEDGE,
  FENCE,
  WATER,
  CROP,
  RAIL,
  PAVE,
  WALL,
  WINDOW,
  DOOR,
} from "../core.js";
import { CATS } from "../sim/snapshot.js";
import { KIND } from "../world/locations.js";
import { cam, cv, folkName, view } from "../render/renderer.js";
import { FIGURES_FROM, FOOT_DROP } from "../render/figures.js";
import { solid } from "../sim/movement.js";
import { KL, SPEEDS, TRAITDESC } from "../sim/people.js";
import { reportText } from "../sim/report.js";
import { darkAt, dayAt, stampAt } from "../sim/time.js";
import { freshLine } from "../sim/lifecycle.js";
import { newSeed } from "../rng.js";
import { V, act, askReport, newRun, select } from "./client.js";

const $ = (id) => document.getElementById(id);
const status = (s) =>
  s.gone
    ? "Put down"
    : s.type === "z"
      ? "Turned. " + freshLine(s.turnedAt, V.clock)
      : s.status;
const tcol = (t) => (t >= 60 ? "#50dcc8" : t >= 35 ? "#e0a94a" : "#e8584a");
const barHTML = (l, v, c) =>
  `<div class="bar"><span>${l}</span><i><b style="width:${Math.round(v)}%;background:${c}"></b></i><em>${Math.round(v)}</em></div>`;
// the three character attributes in plain words (1 to 10 underneath)
const word = (v, lo, mid, hi) => (v <= 3 ? lo : v <= 7 ? mid : hi);
const character = (s) =>
  s.honesty == null
    ? ""
    : [
        word(s.honesty, "Lies easily", "Honest enough", "Painfully honest"),
        word(
          s.selfPreservation,
          "Puts others first",
          "Looks out for themselves",
          "Survival comes first",
        ),
        word(s.perception, "Misses things", "Fairly observant", "Sharp-eyed"),
      ].join(" · ");
// The five most recent things others did to them, newest first.
function memoriesHTML(f) {
  const m = f.memories;
  if (!m.length) return `<p class="empty">Nothing yet.</p>`;
  return `<ol class="journal mems">${m
    .map(
      (x) =>
        `<li class="f-${x.grudge ? "anger" : "warmth"}"><time>Day ${x.day}</time><span>${esc(x.txt)}.</span></li>`,
    )
    .join("")}</ol>`;
}
// The personal log, newest first: what happened, then how they felt about it.
const entryHTML = (e) =>
  `<li class="f-${e.feel}"><time>${esc(e.t)}</time><span>${esc(e.txt)}${e.thought ? `<em>“${esc(e.thought)}”</em>` : ""}</span></li>`;
// The survivor file is redrawn several times a second, but the personal log isn't: rebuilding it
// under the mouse broke scrolling on a PC (the wheel and the scrollbar kept being reset). It lives
// in its own box, rebuilt only when you pick someone else, and new entries are added at the top
// without moving what you're reading.
let jFor = null,
  jGen = -1,
  jLast = null;
function journalUI(s) {
  const box = $("fLog");
  if (!box) return;
  const j = (s && s.journal) || [];
  if (s !== jFor || s.jGen !== jGen) {
    jFor = s;
    jGen = s.jGen;
    box.innerHTML = j.length
      ? `<ol class="journal">${j.slice().reverse().map(entryHTML).join("")}</ol>`
      : `<p class="empty">Nothing worth writing down yet.</p>`;
    jLast = j[j.length - 1] || null;
    return;
  }
  const last = j[j.length - 1] || null;
  if (last === jLast) return;
  let ol = box.querySelector("ol.journal");
  if (!ol) {
    box.innerHTML = `<ol class="journal"></ol>`;
    ol = box.querySelector("ol.journal");
  }
  // the entries added since last time: everything after the one we last showed
  const from = jLast ? j.lastIndexOf(jLast) + 1 : 0,
    fresh = j.slice(from > 0 ? from : 0);
  const before = ol.scrollHeight,
    top = ol.scrollTop;
  ol.insertAdjacentHTML("afterbegin", fresh.reverse().map(entryHTML).join(""));
  // old entries that dropped off the end of their log
  while (ol.children.length > j.length) ol.lastElementChild.remove();
  // reading further down? stay on the same entries
  if (top > 0) ol.scrollTop = top + (ol.scrollHeight - before);
  jLast = last;
}
function fileUI() {
  const s = V.S[V.sel],
    f = s && s.file;
  if (!s) {
    jFor = null;
    $("file").innerHTML =
      '<p class="empty">Tap a survivor on the map or in the list below.</p>';
    return;
  }
  if (!f) {
    jFor = null;
    $("file").innerHTML = '<p class="empty">Opening their file…</p>';
    return;
  }
  if (!$("fTop")) {
    $("file").innerHTML =
      `<div id="fTop"></div><h3>Personal log</h3><div id="fLog"></div><div id="fRel"></div>`;
    jFor = null;
  }
  const inv = f.inv,
    others = f.rels
      .slice()
      .sort((a, b) => b.t - a.t)
      .slice(0, 8);
  $("fTop").innerHTML =
    `<h2><span class="dot" style="--k:${s.col}"></span>${s.type === "z" && !s.gone ? "What was once " + esc(s.first) : esc(s.name)}</h2>
  <div class="who">${s.age} (${f.ageGroup || "adult"}) · ${esc(f.jobTitle || "")}</div>
  <p class="bio">${esc(f.bio || "")}</p>
  <div class="fam">${esc(s.sur)} household · home: ${esc(f.home.name)} (barricade ${Math.round(f.home.bar)}%)</div>
  <div class="traits">${f.traits.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}${f.gun ? '<span class="tag">Armed</span>' : ""}</div>
  <div class="tdesc">${f.traits.map((t) => `<div><b>${esc(t)}:</b> ${esc(TRAITDESC[t] || "")}</div>`).join("")}</div>
  <div class="goal">${esc(status(s))}</div><div class="fam">Understanding: ${f.know}${s.type === "i" ? " · bitten" : ""}${f.hidBite ? " · hiding a bite" : ""}${f.amp ? ` · lost ${f.amp === "arm" ? "an arm" : "a leg"} (amputated day ${f.ampDay})` : ""}${f.haven ? ` · holed up at ${esc(f.haven)}` : ""}</div><div class="fam">${esc(f.belief)}</div>
  <div class="fam">${character(f)}</div>
  ${bodyHTML(f)}
  ${f.clothes ? `<div class="fam">Wearing ${f.clothes.sleeves === "long" ? "long sleeves" : "short sleeves"} and ${f.clothes.legs}${f.hidBite ? ` · bite on the ${f.biteSpot}, ${f.biteCovered ? "covered" : "on show"}` : ""}</div>` : ""}
  ${s.th && s.type === "s" ? `<div class="thought">“${esc(s.th)}”</div>` : '<div style="height:10px"></div>'}
  <div class="bars">${barHTML("Knows", f.aw, "#ffd34d").replace(`<em>${Math.round(f.aw)}</em>`, `<em></em>`)}${barHTML("Health", Math.max(0, s.hp), "#e8584a")}${barHTML("Hunger", s.hunger, "#e0a94a")}${barHTML("Thirst", s.thirst, "#5aa9e6")}${barHTML("Tiredness", f.fatigue, "#9b8be0")}${barHTML("Fear", f.fear, "#d46fb0")}${barHTML("Dread", f.dread, "#8a5f9e")}</div>
  <div class="inv"><span class="tag">Food ${inv.food}</span><span class="tag">Water ${inv.water}</span><span class="tag">Bandages ${inv.meds}</span><span class="tag">Ammo ${inv.ammo}</span><span class="tag">Planks ${inv.planks}</span><span class="tag">Kills ${f.kills}</span></div>
  ${carryHTML(f)}
  ${whyHTML(f)}
  <h3>Memories</h3>${memoriesHTML(f)}`;
  $("fRel").innerHTML = `<h3>Relationships</h3><div class="rels">${others
    .map((r) => {
      const o = V.S[r.id];
      return `<div class="rel${r.alive ? "" : " dead"}"><span>${esc(o.name)}</span><em>${KL[r.k]}</em><i><b style="width:${Math.round(r.t)}%;background:${tcol(r.t)}"></b></i></div>`;
    })
    .join("")}</div>
  <p class="note">Bars show how much ${esc(s.first)} trusts each person.</p>`;
  journalUI(s);
}
// age group, body in words, and every stat as a small bar behind a toggle
function bodyHTML(f) {
  if (!f.body) return "";
  const bar = ([k, v]) =>
      barHTML(
        k[0].toUpperCase() +
          k
            .slice(1)
            .replace(/([A-Z])/g, " $1")
            .toLowerCase(),
        v * 10,
        "#7fbf7f",
      ).replace(`<em>${v * 10}</em>`, `<em>${Math.floor(v)}</em>`),
    sk = f.skills
      ? `<h4>Skills</h4>` +
        Object.entries(f.skills)
          .map((e) => bar(e).replace("#7fbf7f", "#e0b25a"))
          .join("")
      : "",
    at = f.attrs
      ? `<h4>Character</h4>` + Object.entries(f.attrs).map(bar).join("")
      : "";
  const bars0 = `<h4>Body</h4>` + Object.entries(f.body).map(bar).join("");
  const bars = bars0 + at + sk;
  return `${f.charLine ? `<div class="fam">${esc(f.charLine)}${f.topSkills.length ? ` Good at ${esc(f.topSkills.join(", "))}.` : ""}</div>` : ""}<div class="fam">${esc(f.bodyLine || "Nothing unusual about their health.")} <a href="#" class="statsTog" onclick="this.parentNode.nextElementSibling.hidden=!(window.__ztStats=!window.__ztStats);return false">stats</a></div><div class="bars"${window.__ztStats ? "" : " hidden"}>${bars}</div>${f.hygiene ? `<div class="fam">${esc(f.hygiene)}</div>` : ""}${f.rows && f.rows.length ? `<div class="fam">Rows: ${f.rows.map(esc).join(" ")}</div>` : ""}${f.linger && f.linger.on.length ? `<div class="fam">On their mind: ${f.linger.on.map((m) => `${esc(m.feel)}, "${esc(m.txt)}" (day ${m.day}${m.relived ? `, came back ${m.relived}×` : ""})`).join("; ")}</div>` : ""}${f.linger && f.linger.changed.length ? `<div class="fam changed">Changed: ${f.linger.changed.map(esc).join("; ")}</div>` : ""}`;
}
// the last decision: what they weighed up, the chosen one marked, the ruled-out ones greyed
function whyHTML(f) {
  const w = f.why;
  if (!w) return "";
  return `<h3>Why they did it <small>${esc(w.at)}</small></h3><ol class="why">${w.top
    .map(
      (o) =>
        `<li class="${o.chosen ? "chosen" : ""}"><b>${esc(o.what)}</b> <em>${o.v}</em><span>${esc(o.why)}</span></li>`,
    )
    .join(
      "",
    )}${w.ruled.map((o) => `<li class="out"><b>${esc(o.what)}</b><span>${esc(o.why)}</span></li>`).join("")}</ol>${w.fear ? `<div class="fam">${esc(w.fear)}</div>` : ""}`;
}
function carryHTML(f) {
  if (!f.room) return "";
  const r = f.room,
    cap = r.pockets + r.backpack + r.arms,
    parts = ["pockets", f.backpack ? "backpack" : "", "arms"]
      .filter(Boolean)
      .join(", ");
  return `<div class="fam">Carrying ${f.load.toFixed(1)} of ${cap.toFixed(1)} kg (${parts}${f.backpack ? "" : "; no backpack"})${f.bag ? `: ${esc(f.bag)}` : ""}</div>${f.weapon ? `<div class="fam">Weapon: ${esc(f.weapon)}${f.wear > 0.75 ? " (nearly broken)" : f.wear > 0.4 ? " (worn)" : ""}</div>` : ""}${f.keys && f.keys.length ? `<div class="fam">Keys to ${esc(f.keys.join(", "))}</div>` : ""}`;
}
// The event log: new lines go on top without rebuilding the rest, so you can scroll back and
// read older entries while the run carries on (rebuilding it every line made that impossible).
const logLine = (l) =>
  `<li><time>${esc(l.t)}</time><span class="${l.soc === "radio" ? "radio-l" : l.soc ? "soc" : ""}" style="color:${l.c}">${esc(l.txt)}</span></li>`;
let logSeen = 0,
  logRun = null;
function logUI() {
  const ul = $("log"),
    seq = V.logSeq || 0;
  if (logRun !== V.logs || seq < logSeen) {
    // a new run: start again
    logRun = V.logs;
    ul.innerHTML = V.logs.map(logLine).join("");
    logSeen = seq;
    return;
  }
  const n = Math.min(seq - logSeen, V.logs.length);
  if (n <= 0) return;
  const before = ul.scrollHeight,
    top = ul.scrollTop;
  ul.insertAdjacentHTML("afterbegin", V.logs.slice(0, n).map(logLine).join(""));
  while (ul.children.length > V.logs.length) ul.lastElementChild.remove();
  if (top > 0) ul.scrollTop = top + (ul.scrollHeight - before);
  logSeen = seq;
}
// The roster's buttons are built once per run and then updated in place. Rebuilding them
// several times a second meant a click often landed on a button that had already been
// replaced, so the browser dropped it and the old survivor stayed selected.
let rosterFor = null;
function rosterUI() {
  const el = $("roster");
  if (
    rosterFor !== V.S ||
    el.querySelectorAll(".card").length !== V.S.length + (V.pzCard ? 1 : 0)
  ) {
    const groups = {};
    for (const s of V.S) (groups[s.hh] = groups[s.hh] || []).push(s);
    const pz = V.pzCard
      ? `<div class="hh"><h3>Patient zero</h3><div class="roster"><button class="card" data-pz="1"><h4>${esc(V.pzCard.name)}${V.pzCard.age ? ", " + V.pzCard.age : ""}</h4><p></p><div class="fam">${esc(V.pzCard.bio)}</div></button></div></div>`
      : "";
    el.innerHTML =
      pz +
      Object.values(groups)
        .map(
          (g) =>
            `<div class="hh"><h3>${esc(g[0].sur)} household</h3><div class="roster">${g
              .map(
                (s) =>
                  `<button class="card" data-id="${s.id}"><h4><span class="dot" style="--k:${s.col}"></span>${esc(s.first)}, ${s.age}</h4><p></p>
  <div class="mini"><i><b style="background:#e8584a"></b></i><i><b style="background:#e0a94a"></b></i><i><b style="background:#5aa9e6"></b></i></div></button>`,
              )
              .join("")}</div></div>`,
        )
        .join("");
    rosterFor = V.S;
  }
  for (const c of el.querySelectorAll(".card")) {
    if (c.dataset.pz) {
      // the townsperson patient zero: just where they are with it
      const z = V.pz,
        st = !z
          ? "Put down"
          : z.type === "z"
            ? "One of the dead now. " + freshLine(z.turnedAt, V.clock)
            : "Feverish";
      c.classList.toggle("sel", !!V.followPz);
      c.classList.toggle("gone", !z || z.type === "z");
      const p = c.querySelector("p");
      if (p.textContent !== st) p.textContent = st;
      continue;
    }
    const s = V.S[+c.dataset.id];
    c.classList.toggle("sel", s.id === V.sel);
    c.classList.toggle("gone", s.type !== "s");
    const p = c.querySelector("p"),
      st = status(s);
    if (p.textContent !== st) p.textContent = st;
    const [hp, hu, th] = c.querySelectorAll(".mini b");
    hp.style.width = Math.max(0, s.hp) + "%";
    hu.style.width = 100 - s.hunger + "%";
    th.style.width = 100 - s.thirst + "%";
  }
}
// Under the map: what the selected survivor is doing right now and why, what else they weighed,
// and their last few changes of plan, so what's on screen makes sense as it happens.
let stripKey = "";
function stripUI() {
  const el = $("whyStrip"),
    s = V.S[V.sel];
  if (!s) {
    if (stripKey !== "none") {
      stripKey = "none";
      el.innerHTML =
        '<p class="empty">Tap a survivor to see what they are doing and why.</p>';
    }
    return;
  }
  const f = s.file,
    w = f && f.why,
    now = s.gone
      ? "Put down"
      : s.type === "z"
        ? "One of the dead now"
        : s.intent || s.status || "",
    key = [
      s.id,
      now,
      s.th,
      w && w.at,
      f && f.plans && f.plans.length && f.plans[0].at,
    ].join("|");
  if (key === stripKey) return;
  stripKey = key;
  const [doing, because] = now.split(/: (.+)/);
  const others = w
    ? w.top
        .filter((o) => !o.chosen)
        .slice(0, 2)
        .map((o) => `${esc(o.what)} <span>(${esc(o.why)})</span>`)
    : [];
  const ruled = w
    ? w.ruled
        .slice(0, 2)
        .map((o) => `${esc(o.what)} <span>(${esc(o.why)})</span>`)
    : [];
  el.innerHTML = `<div class="ws-now"><span class="dot" style="--k:${s.col}"></span><b>${esc(s.first)}</b> <strong>${esc(doing || "")}</strong>${because ? ` <em>because ${esc(because)}</em>` : ""}${s.th && s.thT > -20 ? ` <q>${esc(s.th)}</q>` : ""}</div>
  ${others.length ? `<div class="ws-row"><i>Also weighed</i> ${others.join(" · ")}</div>` : ""}
  ${ruled.length ? `<div class="ws-row"><i>Ruled out</i> ${ruled.join(" · ")}</div>` : ""}
  ${w && w.fear ? `<div class="ws-row fear">${esc(w.fear)}</div>` : ""}
  ${
    f && f.plans && f.plans.length
      ? `<div class="ws-row"><i>Plan changes</i> ${f.plans
          .slice(0, 3)
          .map((p) => `<span class="t">${esc(p.at)}</span> ${esc(p.txt)}`)
          .join(" · ")}</div>`
      : ""
  }`;
}
// Above the map: where the town is in the outbreak arc, as a marker on a calm-to-dark gradient.
// Hovering shows when each stage began and what tipped it (sim/arc.js).
let arcKey = "";
function arcUI() {
  const a = V.arc;
  if (!a) return;
  const names = V.stageNames || [];
  const st = V.arcStages || [];
  const key = a.p.toFixed(3) + "|" + st.length;
  if (key === arcKey) return;
  arcKey = key;
  $("arcMark").style.left = (Math.min(3.999, a.p) / 4) * 100 + "%";
  $("arcName").textContent = names[a.st] || "";
  const spans = $("arcBar").querySelectorAll(".arc-labels span");
  spans.forEach((sp, i) => sp.classList.toggle("on", i === a.st));
  $("arcBar").title = st
    .map((x) => x.name + ": from " + x.t + (x.why ? ", when " + x.why : ""))
    .join("\n");
}
function ui() {
  if (!V.ready) return;
  stripUI();
  arcUI();
  const { c, i, z, al } = V.counts;
  $("sS").textContent = al;
  $("sC").textContent = c;
  $("sI").textContent = i;
  $("sZ").textContent = z;
  $("hudDay").textContent = stampAt(V.clock).replace(/^D(\d+) /, "Day $1 · ");
  const d = darkAt(V.clock);
  $("hudN").textContent =
    d > 0.5 ? "Night: zombies faster" : d > 0 ? "Dusk" : "Daytime";
  const hr = $("hudR");
  if (V.radioT > 0) {
    hr.hidden = false;
    hr.innerHTML = "<b>Radio:</b> " + esc(V.radio);
  } else hr.hidden = true;
  fileUI();
  rosterUI();
  if (V.logDirty) {
    logUI();
    V.logDirty = false;
  }
  if (!V.ended && (al === 0 || z + i === 0)) {
    V.ended = true;
    V.running = false;
    play.textContent = "Play";
    $("endT").textContent = al ? "The town is clear" : "Every survivor is gone";
    $("endP").textContent = al
      ? `${al} survivors made it to day ${dayAt(V.clock)}. ${V.kills} zombies were put down.`
      : `The last of them fell on day ${dayAt(V.clock)}.`;
    $("end").classList.add("on");
  }
}
const play = $("play");
// once a new run's town has arrived from the worker
let camAfter = true;
V.onReset = () => {
  $("end").classList.remove("on");
  $("report").hidden = true;
  play.textContent = "Pause";
  $("hudSeed").textContent =
    `${V.townName} · Town ${V.townSeed} · Run ${V.runSeed}`;
  $("townSeed").value = V.townSeed;
  $("runSeed").value = V.runSeed;
  if (camAfter) homeCam();
  camAfter = false;
  ui();
};
play.addEventListener("click", () => {
  if (V.ended) return;
  V.running = !V.running;
  play.textContent = V.running ? "Pause" : "Play";
});
// speed: one place to change it, so director mode can drive it later
function setSpeed(i) {
  V.spIdx = clamp(i, 0, SPEEDS.length - 1);
  for (const b of document.querySelectorAll("#speeds .sp"))
    b.classList.toggle("on", +b.dataset.i === V.spIdx);
}
$("speeds").addEventListener("click", (e) => {
  const b = e.target.closest(".sp");
  if (b) setSpeed(+b.dataset.i);
});
// Restart: same town, a new run in it
$("restart").addEventListener("click", () => {
  newRun(V.townSeed, newSeed());
});
function homeCam() {
  if (!V.MR) return;
  cam.z = 4.2; // about the same view of the centre as before the map grew
  cam.cx = V.MR.cx;
  cam.cy = V.MR.cy;
  cam.follow = false;
  cv.style.touchAction = "none";
}
function newTown() {
  camAfter = true;
  newRun(newSeed(), newSeed());
}
// after a run ends, "again" starts a new run in your home town (or a new town, if that's your setting)
function againRun() {
  firstRun();
}
$("newtown").addEventListener("click", newTown);
// Your home town (Session 8): its town seed is kept in this browser. Runs start there by default
// (in a new run each time); switch to "a new town each run" for the old behaviour.
const HOME_DEFAULT = 3; // the town everyone starts with: the one with the lake and the island hut
const store = {
  get: (k, d) => {
    try {
      return localStorage.getItem(k) ?? d;
    } catch {
      return d;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
const homeTown = () => +store.get("zt.homeTown", HOME_DEFAULT) || HOME_DEFAULT;
const fixedMode = () => store.get("zt.townMode", "fixed") === "fixed";
function townModeUI() {
  $("townmode").textContent = fixedMode()
    ? "Runs start in: my town"
    : "Runs start in: a new town";
}
$("townmode").addEventListener("click", () => {
  store.set("zt.townMode", fixedMode() ? "new" : "fixed");
  townModeUI();
});
$("savetown").addEventListener("click", () => {
  store.set("zt.homeTown", String(V.townSeed));
  store.set("zt.townMode", "fixed");
  townModeUI();
  $("savetown").textContent = `Saved ${V.townName}`;
  setTimeout(() => ($("savetown").textContent = "Save this town"), 2000);
});
townModeUI();
// the first run when the page opens: your home town, or a new one
function firstRun() {
  camAfter = true;
  newRun(fixedMode() ? homeTown() : newSeed(), newSeed());
}
$("again").addEventListener("click", againRun);
// Typing in both seeds rebuilds that exact town and replays that run from the start
$("seeds").addEventListener("submit", (e) => {
  e.preventDefault();
  const town = parseInt($("townSeed").value, 10),
    run = parseInt($("runSeed").value, 10);
  if (!(town > 0) || !(run > 0)) return;
  camAfter = true;
  newRun(town, run);
});
$("drop").addEventListener("click", () => {
  V.dropMode = !V.dropMode;
  $("drop").textContent = "Tap drops zombie: " + (V.dropMode ? "on" : "off");
  $("drop").classList.toggle("on", V.dropMode);
});
// The UI picks the side with its own randomness (never the simulation's); the sim does the rest
// on its next tick and records it
$("horde").addEventListener("click", () => {
  act("horde", { side: Math.floor(Math.random() * 4) });
});
function spark(pts, series, max, days) {
  const n = pts.length;
  if (n < 2) return '<p class="empty">Not enough time has passed yet.</p>';
  const lines = series
    .map(
      ([k, col]) =>
        `<polyline fill="none" stroke="${col}" stroke-width="2.5" vector-effect="non-scaling-stroke" points="${pts.map((p, i) => `${((i / (n - 1)) * 1000).toFixed(1)},${(195 - (p[k] / max) * 185).toFixed(1)}`).join(" ")}"/>`,
    )
    .join("");
  const ax = Array.from(
    { length: Math.min(days, 8) },
    (_, i) =>
      `<span>Day ${Math.round(1 + (i * (days - 1)) / Math.max(1, Math.min(days, 8) - 1))}</span>`,
  ).join("");
  return `<svg viewBox="0 0 1000 200" preserveAspectRatio="none" role="img">${lines}</svg><div class="ax">${ax}</div>`;
}
// one card per fact: how many came to believe it, a bar, then where it came from in small print
function beliefsHTML(rows) {
  if (!rows.length) return '<p class="empty">Nothing yet.</p>';
  return `<div class="facts">${rows
    .map((f) => {
      const pct = Math.round((100 * f.n) / Math.max(1, f.of)),
        bits = f.wrong
          ? [
              f.started.length
                ? `Muddled by ${f.started.join(", ").replace(/, ([^,]*)$/, " and $1")}`
                : "",
              f.fixed.length
                ? `Set straight: ${f.fixed.join(", ")}`
                : "Nobody set them straight",
            ]
          : f.n
            ? [
                `${f.byTalk} by word of mouth`,
                f.first ? `First: ${f.first}` : "",
              ]
            : ["Nobody came to believe it"];
      return `<div class="fact${f.wrong ? " wrong" : ""}"><div class="fhead"><b>${f.wrong ? '<em class="tag">Wrong idea</em> ' : ""}${esc(f.fact)}</b><span>${f.n} of ${f.of}</span></div>
      <i class="fbar"><b style="width:${pct}%"></b></i>
      <p>${bits.filter(Boolean).map(esc).join(" · ")}</p>${f.chain ? `<p class="chain">${f.chain.map(esc).join(" → ")}</p>` : ""}</div>`;
    })
    .join("")}</div>`;
}
function rumoursHTML(rows, deeds) {
  if (!rows.length) return '<p class="empty">No rumours went round.</p>';
  const cls = (v) =>
    v === "true" ? "up" : v === "never checked" ? "mute" : "down";
  return `<div class="facts">${rows
    .map(
      (
        r,
      ) => `<div class="fact"><div class="fhead"><b>${esc(r.txt)}</b><span class="${cls(r.verdict)}">${esc(r.verdict)}</span></div>
      <p>${esc(r.start)} · ${esc(r.at)} · ${r.believed} believed it</p>${r.chain ? `<p class="chain">${r.chain.map(esc).join(" → ")}</p>` : ""}${r.wrongFor.length ? `<p>Found wrong by ${esc(r.wrongFor.join(", "))}</p>` : ""}${r.fixed.length ? `<p>Set straight: ${esc(r.fixed.join(", "))}</p>` : ""}${r.victims.length ? `<p class="down">Caught following it: ${esc(r.victims.join(", "))}</p>` : ""}</div>`,
    )
    .join(
      "",
    )}</div>${deeds.length ? `<h3 style="margin-top:14px">News of the dead</h3><ul class="pairs">${deeds.map((d) => `<li><span>${esc(d)}</span></li>`).join("")}</ul>` : ""}`;
}
async function showReport() {
  const r = await askReport(),
    el = $("report"),
    days = Math.max(1, dayAt(V.clock));
  const maxPop = Math.max(1, ...r.hist.map((h) => Math.max(h.civ, h.z)));
  el.innerHTML = `<div class="rhead"><div><h2>Run report: ${esc(r.town || "")}</h2><p class="outcome">${esc(r.outcome)}</p></div><div class="row" style="margin:0"><button class="btn" id="repCopy">Copy as text</button><button class="btn" id="repClose">Hide</button></div></div>
  <div class="rstats">${r.stats.map(([k, v]) => `<div><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join("")}</div>
  <div class="chart2"><div><h3>Town population</h3><div class="leg"><span style="--k:#8fb3d9"><i></i>Townsfolk and police</span><span style="--k:var(--z)"><i></i>Zombies</span></div>${spark(
    r.hist,
    [
      ["civ", "#8fb3d9"],
      ["z", "#9be04a"],
    ],
    maxPop,
    days,
  )}</div>
    <div><h3>Named survivors alive</h3><div class="leg"><span style="--k:var(--s)"><i></i>Survivors (out of ${V.S.length})</span></div>${spark(r.hist, [["s", "#ffd34d"]], Math.max(1, V.S.length), days)}</div></div>
  <div class="cols"><div><h3>Timeline</h3><ul class="tl">${r.timeline.map((e) => `<li><time>${esc(e.t)}</time><span>${esc(e.txt)}</span></li>`).join("") || '<li class="empty">Nothing yet.</li>'}</ul></div>
    <div><h3>Awards</h3><div class="awards">${r.awards.map((a) => `<div><b>${esc(a.title)}</b>: ${esc(a.name)}<p>${esc(a.why)}</p></div>`).join("") || '<p class="empty">No standouts yet.</p>'}</div></div></div>
  <div class="cols"><div><h3>Strongest bonds</h3><ul class="pairs">${r.bonds.map((b) => `<li><span>${esc(b.txt)} <em>${esc(b.k)}</em></span><b class="up">+${b.d}</b></li>`).join("") || '<li class="empty">None yet.</li>'}</ul></div>
    <div><h3>Worst fallings-out</h3><ul class="pairs">${r.rifts.map((b) => `<li><span>${esc(b.txt)} <em>${esc(b.k)}</em></span><b class="down">${b.d}</b></li>`).join("") || '<li class="empty">None yet.</li>'}</ul></div></div>
  <div><h3>How the outbreak unfolded</h3><ul class="tl">${(r.arc || []).map((x) => `<li><time>${esc(x.t)}</time><span>${esc(x.name)}</span></li>`).join("")}${r.leftTown ? `<li><span>${r.leftTown} townsfolk left town on the train.</span></li>` : ""}</ul></div>
  <div><h3>What people came to believe</h3>${beliefsHTML(r.beliefRows || [])}</div>
  <div><h3>Rumours</h3>${rumoursHTML(r.rumourRows || [], r.deeds || [])}</div>
  <div><h3>Rows before the outbreak</h3>${r.rows ? `<p>${r.rows.lines.map(esc).join("<br>")}</p>` : '<p class="mute">No rows.</p>'}</div>
  <div><h3>Townsfolk households</h3><p>${esc(r.households || "None.")}</p></div>
  <div><h3>Tender moments</h3><p>${esc(r.tender || "None.")}</p></div>
  <div><h3>How people were changed</h3><p class="mute">Memories came back ${r.relived || 0} times.</p><ul class="tl">${(r.changes || []).map((c) => `<li><span>${esc(c)}</span></li>`).join("") || '<li class="empty">Nobody was changed for good yet.</li>'}</ul></div>
  <div><h3>Notable moments</h3><ul class="tl">${r.stories.map((e) => `<li><time>${esc(e.t)}</time><span>${esc(e.txt)}</span></li>`).join("") || '<li class="empty">Nothing yet.</li>'}</ul></div>
  <div><h3>Your interventions</h3><ul class="tl">${r.actions.map((a) => `<li><span>${esc(a)}</span></li>`).join("") || '<li class="empty">None: this run can be replayed from its two seeds alone.</li>'}</ul></div>
  <div><h3>What happened to everyone</h3><div class="scroll"><table class="fates stack"><thead><tr><th>Survivor</th><th>Fate</th><th>Understood</th><th>Kills</th><th>Helped</th><th>Saved</th></tr></thead><tbody>
    ${r.fates.map((f) => `<tr class="${f.alive ? "" : "lost"}"><td><span class="dot" style="--k:${f.col};display:inline-block;width:10px;height:10px;margin-right:6px"></span>${esc(f.name)}</td><td>${esc(f.fate)}</td><td>${esc(f.knew)}</td><td class="n" data-l="Kills">${f.kills}</td><td class="n" data-l="Helped">${f.helped}</td><td class="n" data-l="Saved">${f.saved}</td></tr>`).join("")}</tbody></table></div></div>`;
  el.hidden = false;
  $("repClose").addEventListener("click", () => {
    el.hidden = true;
  });
  $("repCopy").addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(reportText(r));
      e.target.textContent = "Copied";
    } catch {
      e.target.textContent = "Copy blocked";
    }
  });
  el.scrollIntoView({ behavior: "smooth", block: "start" });
}
$("repBtn").addEventListener("click", showReport);
$("endRep").addEventListener("click", () => {
  $("end").classList.remove("on");
  showReport();
});
$("roster").addEventListener("click", (e) => {
  const c = e.target.closest(".card");
  if (c && c.dataset.pz) {
    // follow the townsperson patient zero (they have no survivor file)
    select(-1);
    V.followPz = true;
    if (V.pz) {
      cam.cx = V.pz.x;
      cam.cy = V.pz.y;
    }
    cam.z = Math.max(cam.z, 6);
    cam.follow = true;
    ui();
  } else if (c) {
    select(+c.dataset.id);
    if (cam.z > 1) cam.follow = true;
    ui();
  }
});
// map: tap to select, drag to pan when zoomed, wheel or +/- to zoom
let drag = null;
const toWorld = (e) => {
  const b = cv.getBoundingClientRect(),
    { ox, oy, vw, vh } = view();
  return [
    ox + ((e.clientX - b.left) / b.width) * vw,
    oy + ((e.clientY - b.top) / b.height) * vh,
  ];
};
// zoomed right in, the view is about 6 tiles across, whatever the map's size: one room and the people in it
const MAXZOOM = W / 6;
function setZoom(z, fx, fy) {
  const [ax, ay] = [fx ?? cam.cx, fy ?? cam.cy],
    old = cam.z;
  cam.z = clamp(z, 1, MAXZOOM);
  cam.cx = ax + ((cam.cx - ax) * old) / cam.z;
  cam.cy = ay + ((cam.cy - ay) * old) / cam.z;
  cv.style.touchAction = cam.z > 1 ? "none" : "pan-y";
  const sel = V.S[V.sel];
  if (sel && !sel.gone && cam.z > 1 && fx == null) {
    cam.follow = true;
  }
}
function tap(e) {
  const [x, y] = toWorld(e);
  if (V.dropMode) {
    if (!solid(x, y)) act("drop", { x, y });
    return;
  }
  let best = null,
    bd = Math.max(1.5, 4 / cam.z);
  for (const s of V.S) {
    if (s.gone) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  // tapping someone who isn't a survivor shows who they are and leaves the selection alone
  if (!best) {
    const p = personAt(x, y);
    if (p && p.f !== undefined) {
      showWho(e, p, true);
      return;
    }
  }
  select(best ? best.id : -1);
  cam.follow = !!best && cam.z > 1;
  ui();
}
// What's this? Holding the mouse still over a piece of furniture, a building or the ground for
// INFO_DELAY ms shows what it is (and, for a cupboard or shelf, what kinds of thing are still in it).
const INFO_DELAY = 750;
let infoTimer = 0,
  boxFor = null,
  boxIdx = new Map();
const FURN_NAME = {
  altar: "Altar",
  armchair: "Armchair",
  bar: "Bar",
  bath: "Bath",
  bed: "Bed",
  bench: "Bench",
  bookshelf: "Bookshelf",
  cabinet: "Cabinet",
  cot: "Cell bunk",
  counter: "Counter",
  desk: "Desk",
  fridge: "Fridge",
  hay: "Hay bales",
  hbed: "Hospital bed",
  keg: "Kegs",
  pallet: "Pallets",
  pew: "Pew",
  pool: "Swimming pool",
  rack: "Clothes rack",
  rug: "Rug",
  shelf: "Shelves",
  sofa: "Sofa",
  table: "Table",
  toilet: "Toilet",
  tv: "Television",
  wardrobe: "Wardrobe",
};
const CAT_NAME = {
  food: "food",
  drink: "drink",
  medical: "medicine",
  weapon: "something to fight with",
  tools: "tools",
  ammo: "ammunition",
  clothing: "clothes",
  comfort: "home comforts",
  fuel: "fuel",
};
const GROUND = {
  [GRASS]: "Grass",
  [TREE]: "A tree",
  [HEDGE]: "A hedge",
  [FENCE]: "A fence",
  [WATER]: "Water",
  [CROP]: "Crops",
  [RAIL]: "The railway line",
  [PAVE]: "Pavement",
};
function streetAt(x, y) {
  let best = null,
    bd = 4;
  for (const rd of V.roads || [])
    for (const [a, b] of rd.pts) {
      const d = Math.hypot(a - x, b - y);
      if (d < bd) [bd, best] = [d, rd];
    }
  return best && best.street;
}
function infoHTML(x, y) {
  const i = Math.floor(y) * W + Math.floor(x),
    t = map[i],
    l = bid[i] >= 0 ? V.L[bid[i]] : null;
  if (l) {
    const what = KIND[l.kind] ? KIND[l.kind].name : "";
    const sub =
      what && what !== l.name && l.kind !== "house" ? ` (${what})` : "";
    const f =
      l.furn &&
      l.furn.findIndex((q) => q.x === Math.floor(x) && q.y === Math.floor(y));
    if (f >= 0 && t !== WALL && t !== WINDOW) {
      if (boxFor !== V.boxRefs) {
        boxFor = V.boxRefs;
        boxIdx = new Map();
        for (let k = 0; k < V.boxRefs.length; k += 2)
          boxIdx.set(V.boxRefs[k] + ":" + V.boxRefs[k + 1], k / 2);
      }
      const fu = l.furn[f],
        k = boxIdx.get(l.id + ":" + f),
        name =
          fu.t === "counter" && ["house", "flats", "farmhouse"].includes(l.kind)
            ? "Kitchen cupboard"
            : FURN_NAME[fu.t] || fu.t;
      let line = "";
      if (k != null) {
        const m = V.boxes[k] || 0,
          cats = CATS.filter((c, j) => m & (1 << j)).map(
            (c) => CAT_NAME[c] || c,
          );
        line = cats.length
          ? `Still has ${cats.join(", ")}`
          : "Nothing useful left in it";
      }
      return `<b>${esc(name)}</b> · ${esc(l.name)}${line ? `<br><span>${esc(line)}</span>` : ""}`;
    }
    const inside =
      t === WALL || t === WINDOW
        ? t === WINDOW
          ? "A window"
          : "A wall"
        : t === DOOR
          ? "The door"
          : null;
    return `<b>${esc(l.name)}</b>${esc(sub)}${inside ? `<br><span>${inside}</span>` : l.bar ? `<br><span>Barricaded ${Math.round(l.bar)}%</span>` : ""}`;
  }
  if (t === ROAD) {
    const st = streetAt(x, y);
    return `<b>${esc(st || "A road")}</b>`;
  }
  return GROUND[t] ? `<b>${GROUND[t]}</b>` : null;
}
function showInfo(e, x, y) {
  const h = infoHTML(x, y);
  if (!h) return;
  const b = cv.getBoundingClientRect();
  whoBox.innerHTML = h;
  whoBox.hidden = false;
  const px = e.clientX - b.left,
    py = e.clientY - b.top,
    w = whoBox.offsetWidth,
    hh = whoBox.offsetHeight;
  whoBox.style.left = clamp(px + 14, 4, b.width - w - 4) + "px";
  whoBox.style.top = (py + 16 + hh > b.height ? py - hh - 10 : py + 16) + "px";
  whoUntil = 0;
}
// Who's this? Hovering over (or tapping) anyone shows their name and a line about them.
const whoBox = $("who");
let whoUntil = 0;
// the nearest person to a point on the map: a named survivor, or anyone else from the dots
function personAt(x, y) {
  const b = cv.getBoundingClientRect(),
    k = (b.width * Math.min(2, devicePixelRatio || 1)) / view().vw,
    figs = k >= FIGURES_FROM,
    // figures stand above their spot, so aim at their middle
    oy = figs ? FOOT_DROP - 0.45 : 0;
  let best = null,
    bd = figs ? 0.6 : Math.max(1.2, 4 / cam.z);
  for (const s of V.S) {
    if (s.gone || s.inCar) continue;
    const d = Math.hypot(s.x - x, s.y + oy - y);
    if (d < bd) [bd, best] = [d, { s }];
  }
  const D = V.dots;
  for (let j = 0; j < D.length; j += 4) {
    const d = Math.hypot(D[j] - x, D[j + 1] + oy - y);
    if (d < bd) [bd, best] = [d, { f: V.folk.get(D[j + 3]), code: D[j + 2] }];
  }
  return best;
}
function whoHTML(p) {
  if (p.s) {
    const s = p.s,
      what =
        s.type === "z"
          ? "One of the dead now"
          : s.type === "i"
            ? "Feverish"
            : "Survivor";
    if (s.type === "z")
      return `<b>What was once ${esc(s.first)}</b><br><span>${esc(freshLine(s.turnedAt, V.clock))} · tap for their file</span>`;
    return `<b>${esc(s.name)}</b>, ${s.age}<br><span>${what} · tap for their file</span>`;
  }
  const l = p.f && p.f.look,
    nm = folkName(p.f, p.code);
  // how long dead, and what they still have on (lifecycle.js)
  const dead =
    p.code === 3
      ? [
          freshLine(p.f && p.f.turnedAt, V.clock),
          p.f && p.f.vest ? "Still in a police stab vest: hard to hurt" : "",
          p.f && p.f.workwear ? "Heavy work clothes" : "",
          l && l.group === "child" ? "Small: easy to miss" : "",
        ]
          .filter(Boolean)
          .join(". ")
      : "";
  if (!nm)
    return `<b>One of the dead</b><br><span>${esc(dead || "Nobody here knows who they were.")}</span>`;
  const place = (id) => (id >= 0 && V.L[id] ? V.L[id].name : null),
    home = place(p.f.home),
    job = place(p.f.job),
    bits = [];
  if (p.code === 3) bits.push("One of the dead");
  else if (p.code === 2) bits.push("Feverish");
  if (home) bits.push(`${p.code === 3 ? "lived" : "lives"} at ${home}`);
  if (job && p.code !== 3)
    bits.push(`${l.group === "child" ? "goes to" : "works at"} ${job}`);
  const line = bits.join(", ");
  // their life story so far (story.js)
  const story = (p.f.story || [])
    .map(
      (x) =>
        `<br><span class="story"><time>${esc(x.t)}</time> ${esc(x.txt)}</span>`,
    )
    .join("");
  const quiet =
    !story && p.code !== 3
      ? `<br><span class="story">Nothing out of the ordinary has happened to them yet.</span>`
      : "";
  return `<b>${p.code === 3 ? "What was once " : ""}${esc(nm)}</b>${l.age ? `, ${l.age}` : ""}${line ? `<br><span>${esc(line[0].toUpperCase() + line.slice(1))}</span>` : ""}${dead ? `<br><span>${esc(dead)}</span>` : ""}${story}${quiet}`;
}
function showWho(e, p, hold) {
  if (!p) {
    if (performance.now() > whoUntil) whoBox.hidden = true;
    return;
  }
  const b = cv.getBoundingClientRect();
  whoBox.innerHTML = whoHTML(p);
  whoBox.hidden = false;
  const x = e.clientX - b.left,
    y = e.clientY - b.top,
    w = whoBox.offsetWidth,
    h = whoBox.offsetHeight;
  whoBox.style.left = clamp(x + 14, 4, b.width - w - 4) + "px";
  whoBox.style.top = (y + 16 + h > b.height ? y - h - 10 : y + 16) + "px";
  whoUntil = hold ? performance.now() + 4000 : 0;
}
cv.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || (drag && drag.moved)) return;
  const [x, y] = toWorld(e);
  const p = personAt(x, y);
  clearTimeout(infoTimer);
  if (p) return showWho(e, p);
  showWho(e, null);
  // hold the mouse still over anything else for a moment and it says what it is
  infoTimer = setTimeout(() => showInfo(e, x, y), INFO_DELAY);
});
cv.addEventListener("pointerleave", () => {
  clearTimeout(infoTimer);
  if (performance.now() > whoUntil) whoBox.hidden = true;
});
cv.addEventListener("pointerdown", (e) => {
  drag = { x: e.clientX, y: e.clientY, moved: false };
  try {
    cv.setPointerCapture(e.pointerId);
  } catch {}
});
cv.addEventListener("pointermove", (e) => {
  if (!drag || cam.z <= 1) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true;
  cam.follow = false;
  const b = cv.getBoundingClientRect(),
    sc = W / cam.z / b.width;
  cam.cx -= dx * sc;
  cam.cy -= dy * sc;
  drag.x = e.clientX;
  drag.y = e.clientY;
  view();
});
cv.addEventListener("pointerup", (e) => {
  if (drag && !drag.moved) tap(e);
  drag = null;
});
cv.addEventListener("pointercancel", () => {
  drag = null;
});
cv.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const [x, y] = toWorld(e);
    cam.follow = false;
    setZoom(cam.z * (e.deltaY < 0 ? 1.25 : 0.8), x, y);
  },
  { passive: false },
);
$("zin").addEventListener("click", () => setZoom(cam.z * 1.5));
$("zout").addEventListener("click", () => setZoom(cam.z / 1.5));

export {
  $,
  firstRun,
  status,
  tcol,
  barHTML,
  fileUI,
  rosterUI,
  ui,
  play,
  setSpeed,
  homeCam,
  spark,
  showReport,
  drag,
  toWorld,
  setZoom,
  tap,
};
