// Builds the end-of-run report: outcome, timeline, fates, awards, bonds and notable moments.
import { changeRows } from "./lingering.js";
import { rowReport } from "./rows.js";
import { householdReport } from "./households.js";
import { tenderReport } from "./tender.js";
import { arcReport } from "./arc.js";
import { ATTRS, CIRCLES, SKILLS } from "./character.js";
import { capacity } from "./body.js";
import { knowledgeReport, knowledgeRows } from "./knowledge.js";
import { rumourReport, rumourRows } from "./rumours.js";
import { ampReport } from "./amputation.js";
import { maulingReport } from "./mauling.js";
import { G } from "../state.js";
import { FAMILY, KL, alive, rel } from "./people.js";
import { actionText } from "./actions.js";
import { dayNo } from "./time.js";
import { GRUDGES, MEMTXT } from "./memories.js";
import { RULES } from "../rules.js";
import { pzHours } from "./lifecycle.js";

// Builds a summary of the run from the event history, survivor stats and the trust matrix.
const firstOf = (k) => G.events.find((e) => e.kind === k),
  cap = (t) => t[0].toUpperCase() + t.slice(1);
function buildReport() {
  const day = dayNo(),
    al = G.S.filter(alive),
    cnt = (t) => G.ag.filter((a) => a.type === t).length;
  const civStart = G.hist.length ? G.hist[0].civ : 0,
    civNow = cnt("c") + cnt("p"),
    zNow = cnt("z");
  const outcome =
    al.length === 0
      ? `Every survivor was lost by day ${day}.`
      : zNow + cnt("i") === 0
        ? `The town was cleared on day ${day} with ${al.length} of ${G.S.length} survivors alive.`
        : `Day ${day}: ${al.length} of ${G.S.length} survivors are still holding on.`;
  const tl = [],
    push = (e, label) => {
      if (e)
        tl.push({ t: e.t, c: e.c, txt: label ? label + " " + e.txt : e.txt });
    };
  push(firstOf("bite"), "First bite:");
  push(firstOf("death"), "First survivor lost:");
  push(firstOf("arrest"), "First arrest:");
  push(firstOf("care"), "First patient:");
  push(firstOf("uneasy"), "First doubts:");
  push(firstOf("learn"), "First to understand:");
  push(firstOf("warn"), "First warning:");
  push(firstOf("fortify"), "First barricade:");
  push(firstOf("evacuate"), "First evacuation:");
  push(firstOf("hide"), "First hidden bite:");
  push(firstOf("discover"), "First secret found out:");
  for (const e of G.events)
    if (e.kind === "radio" || e.kind === "breach" || e.kind === "horde")
      push(e);
  const deaths = G.events.filter((e) => e.kind === "death");
  if (G.S.length && deaths.length >= Math.ceil(G.S.length / 2))
    push(deaths[Math.ceil(G.S.length / 2) - 1], "Half the survivors gone:");
  if (!al.length && deaths.length)
    push(deaths[deaths.length - 1], "The last survivor:");
  tl.sort((a, b) => a.c - b.c);
  const fates = G.S.map((s) => ({
    name: `${s.name}, ${s.age}`,
    character: s.skills
      ? `Circle of care: ${CIRCLES[s.care].toLowerCase()}. ` +
        ATTRS.map((k) => `${k} ${s[k]}`).join(", ") +
        ". Skills: " +
        SKILLS.map((k) => `${k} ${Math.floor(s.skills[k])}`).join(", ")
      : "",
    body: s.body
      ? `${s.ageGroup}: speed ${s.body.speed}, strength ${s.body.strength}, stamina ${s.body.stamina}, health ${s.body.health}, carries ${capacity(s).toFixed(1)} kg`
      : "",
    col: s.col,
    alive: alive(s) || (s.type === "i" && !s.gone),
    fate:
      alive(s) || (s.type === "i" && !s.gone)
        ? s.type === "i"
          ? "Alive, but bitten"
          : s.hidBite
            ? "Alive, but hiding a bite"
            : "Alive"
        : `${cap(s.fate || "lost")}, day ${s.fateDay || "?"}` +
          (s.gone ? ", later put down" : ""),
    kills: s.kills,
    helped: s.st.shared + s.st.healed,
    saved: s.st.saved,
    knew: s.learnedAt ? s.learnedAt.replace(/^D(\d+)/, "Day $1") : "Never",
  }));
  const top = (f) => {
    let b = null,
      bv = 0;
    for (const s of G.S) {
      const v = f(s);
      if (v > bv) {
        bv = v;
        b = s;
      }
    }
    return b ? { s: b, v: bv } : null;
  };
  const avgIn = (s) => {
    const o = G.S.filter((x) => x !== s);
    return o.reduce((t, x) => t + rel(x, s).t, 0) / Math.max(1, o.length);
  };
  const aw = [],
    A = (title, r, f) => {
      if (r) aw.push({ title, name: r.s.name, why: f(r.v) });
    };
  A(
    "Deadliest shot",
    top((s) => s.kills),
    (v) => `${v} zombies put down`,
  );
  A(
    "Most generous",
    top((s) => s.st.shared + s.st.healed),
    (v) => `shared supplies or bandaged wounds ${v} times`,
  );
  A(
    "Life-saver",
    top((s) => s.st.saved),
    (v) => `saved someone from a zombie ${v} time${v > 1 ? "s" : ""}`,
  );
  A(
    "Night watch",
    top((s) => s.st.watch),
    (v) => `kept watch over sleepers ${v} night${v > 1 ? "s" : ""}`,
  );
  A(
    "Town crier",
    top((s) => s.st.warned),
    (v) => `passed on ${v} warnings about the dead`,
  );
  const fl = firstOf("learn");
  if (fl && fl.who != null)
    aw.push({
      title: "First to understand",
      name: G.S[fl.who].name,
      why: `saw the truth on ${fl.t.replace(/^D(\d+)/, "day $1 at")}`,
    });
  A(
    "Light fingers",
    top((s) => s.st.stole),
    (v) => `stole from others ${v} time${v > 1 ? "s" : ""}`,
  );
  if (G.S.length > 2) {
    const lt = G.S.slice().sort((a, b) => avgIn(a) - avgIn(b))[0];
    aw.push({
      title: "Least trusted",
      name: lt.name,
      why: `others' trust in them averages ${Math.round(avgIn(lt))} out of 100`,
    });
  }
  const pairs = [];
  for (const a of G.S)
    for (const b of G.S)
      if (a.id < b.id) {
        const d =
          rel(a, b).t - G.R0[a.id][b.id] + (rel(b, a).t - G.R0[b.id][a.id]);
        pairs.push({
          a,
          b,
          d,
          k: FAMILY.includes(rel(a, b).k) ? "Family" : KL[rel(a, b).k],
        });
      }
  pairs.sort((x, y) => y.d - x.d);
  const bonds = pairs
    .filter((p) => p.d >= 10)
    .slice(0, 4)
    .map((p) => ({
      txt: `${p.a.first} and ${p.b.first}`,
      k: p.k,
      d: Math.round(p.d),
    }));
  const rifts = pairs
    .slice()
    .reverse()
    .filter((p) => p.d <= -10)
    .slice(0, 4)
    .map((p) => ({
      txt: `${p.a.first} and ${p.b.first}`,
      k: p.k,
      d: Math.round(p.d),
    }));
  const pool = G.events.filter(
    (e) =>
      [
        "care",
        "betrayal",
        "rescue",
        "alarm",
        "movein",
        "check",
        "grief",
        "escort",
        "evacuate",
        "crash",
        "fuel",
        "hide",
        "discover",
        "secret",
        "confused",
        "recognise",
      ].includes(e.kind) ||
      (e.kind === "death" && /bed|hospital|starved/.test(e.txt)),
  );
  const gap = Math.max(1, pool.length / 10),
    stories = [];
  for (let i = 0; i < pool.length && stories.length < 10; i += gap)
    stories.push(pool[Math.floor(i)]);
  const n = (k) => G.events.filter((e) => e.kind === k).length;
  const stats = [
    ["Day reached", day],
    [
      "Strain",
      `${(G.vir ?? 0.5) > 0.66 ? "fast" : (G.vir ?? 0.5) < 0.33 ? "slow" : "middling"} (patient zero turned within ${Math.round(pzHours(0.5))}h)`,
    ],
    ["Survivors alive", `${al.length} of ${G.S.length}`],
    ["Townsfolk left", `${civNow} of ${civStart}`],
    ["Peak zombies", G.peakZ],
    ["Zombies put down", G.kills],
    [
      "  by survivors hand to hand / with guns",
      `${G.killsMelee} / ${G.killsGun}`,
    ],
    ["Bites", n("bite") + n("hide")],
    ["Acts of kindness", n("share") + n("heal")],
    ["Refusals", n("refuse")],
    ["Thefts", n("betrayal")],
    ["Rescues", n("rescue")],
    ["Arrests", n("arrest")],
    [
      "Households evacuated",
      G.events.filter((e) => e.kind === "evacuate" && /reached/.test(e.txt))
        .length,
    ],
    ["Vehicles wrecked", n("crash")],
    ["Windows smashed", n("window")],
    ["Warnings passed on", n("warn")],
    ["Went to help someone they knew, not understanding", n("confused")],
    ["Town seed", G.townSeed],
    ["Run seed", G.runSeed],
  ];
  // secrets: every bite someone tried to keep to themselves, and how it ended
  const secrets = G.S.filter((s) => s.secret).map((s) => {
    const sc = s.secret,
      how =
        sc.outcome ||
        (alive(s) && s.hidBite
          ? "still hiding it at the end"
          : "nobody found out"),
      end =
        alive(s) || (s.type === "i" && !s.gone)
          ? s.type === "i"
            ? "Still alive, feverish."
            : "Still on their feet."
          : `${cap(s.fate || "lost")}, day ${s.fateDay || "?"}.`;
    return `${s.name} hid a bite on the ${sc.spot} (${sc.at}): ${how}. ${end}`;
  });
  const told = G.events.filter(
    (e) => e.kind === "bite" && e.who != null,
  ).length;
  return {
    town: G.townName,
    outcome,
    arc: arcReport(),
    leftTown: G.leftTown || 0,
    secrets,
    told,
    ...grudgesAndDebts(),
    beliefRows: knowledgeRows(),
    beliefs: knowledgeReport(),
    rumourRows: rumourRows(),
    changes: changeRows(), // memories that changed people for good (lingering.js)
    relived: G.relived || 0,
    rows: rowReport(), // everyday rows before the outbreak (rows.js)
    households: householdReport(), // townsfolk households' decisions (households.js)
    tender: tenderReport(), // comfort, making up and affection (tender.js)
    deeds: (G.deeds || []).slice(0, RULES.rumours.reportDeeds),
    rumours: rumourReport(),
    amps: ampReport(),
    maulings: maulingReport(),
    stats,
    timeline: tl.slice(0, 18),
    fates,
    awards: aw,
    bonds,
    rifts,
    stories,
    hist: G.hist,
    // what you did during the run, by tick, so it can be replayed with the seeds
    actions: G.actions.map(
      (a) => `Tick ${a.tick} (${a.at}): you ${actionText(a)}`,
    ),
  };
}
// Grudges and debts: for each pair, what one remembers the other doing to them.
function grudgesAndDebts() {
  const grudges = [],
    debts = [];
  for (const s of G.S) {
    const by = {};
    for (const m of s.memories || []) (by[m.who] = by[m.who] || []).push(m);
    for (const [who, ms] of Object.entries(by)) {
      const o = G.S[who],
        W = RULES.memories.weight,
        times = ["", "", " twice", " three times"],
        list = (kinds) => {
          const c = {};
          let n = 0;
          for (const m of ms)
            if (kinds.includes(m.kind)) {
              (c[m.kind] = c[m.kind] || []).push(m.day);
              n += W[m.kind] || 1;
            }
          const txt = Object.entries(c)
            .sort(([a], [b]) => (W[b] || 1) - (W[a] || 1))
            .map(([k, days]) => {
              const u = [...new Set(days)];
              return `${MEMTXT[k]}${days.length < times.length ? times[days.length] : ` ${days.length} times`} (day${u.length > 1 ? "s" : ""} ${u.join(", ")})`;
            });
          return { n, txt };
        },
        g = list(GRUDGES),
        d = list(Object.keys(MEMTXT).filter((k) => !GRUDGES.includes(k)));
      if (g.n)
        grudges.push({
          n: g.n,
          txt: `${s.first} against ${o.first}: ${g.txt.join("; ")}`,
        });
      if (d.n)
        debts.push({
          n: d.n,
          txt: `${s.first} owes ${o.first}: ${d.txt.join("; ")}`,
        });
    }
  }
  const top = (l) =>
    l
      .sort((a, b) => b.n - a.n)
      .slice(0, RULES.memories.reportPairs)
      .map((x) => x.txt);
  return {
    grudges: top(grudges).map((t) => "Grudge: " + t),
    debts: top(debts).map((t) => "Debt: " + t),
    memActs: G.events
      .filter((e) => e.kind === "memory")
      .slice(0, RULES.memories.reportPairs)
      .map((e) => `${e.t}  ${e.txt}`),
  };
}
function reportText(r) {
  return [
    `ZOMBIE TOWN: RUN REPORT, ${(r.town || "").toUpperCase()}`,
    r.outcome,
    "",
    ...r.stats.map(([k, v]) => `${k}: ${v}`),
    "",
    "HOW THE OUTBREAK UNFOLDED",
    ...r.arc.map((x) => `${x.t}  ${x.name}`),
    ...(r.leftTown ? [`${r.leftTown} townsfolk left town on the train.`] : []),
    "",
    "TIMELINE",
    ...r.timeline.map((e) => `${e.t}  ${e.txt}`),
    "",
    "WHAT HAPPENED TO EVERYONE",
    ...r.fates.map(
      (f) =>
        `${f.name}: ${f.fate}. Kills ${f.kills}, helped others ${f.helped} times, saved ${f.saved}. Understood: ${f.knew}. Body: ${f.body}. ${f.character}`,
    ),
    "",
    "AWARDS",
    ...r.awards.map((a) => `${a.title}: ${a.name}, ${a.why}`),
    "",
    "STRONGEST BONDS",
    ...(r.bonds.length
      ? r.bonds.map((b) => `${b.txt} (${b.k}), trust +${b.d}`)
      : ["None yet"]),
    "",
    "WORST FALLINGS-OUT",
    ...(r.rifts.length
      ? r.rifts.map((b) => `${b.txt} (${b.k}), trust ${b.d}`)
      : ["None yet"]),
    "",
    "GRUDGES AND DEBTS",
    ...(r.grudges.length ? r.grudges : ["No grudges"]),
    ...(r.debts.length ? r.debts : ["No debts"]),
    ...(r.memActs.length
      ? ["Decisions memories changed:", ...r.memActs]
      : ["No decisions changed by a memory yet"]),
    "",
    "WHAT PEOPLE CAME TO BELIEVE",
    ...r.beliefs,
    "",
    "RUMOURS",
    ...(r.rumours || []),
    "",
    "ROWS BEFORE THE OUTBREAK",
    ...(r.rows ? r.rows.lines : ["No rows."]),
    "",
    "TOWNSFOLK HOUSEHOLDS",
    r.households || "None.",
    "",
    "TENDER MOMENTS",
    r.tender || "None.",
    "",
    "HOW PEOPLE WERE CHANGED",
    `Memories came back ${r.relived} times.`,
    ...(r.changes.length ? r.changes : ["Nobody was changed for good yet"]),
    "",
    "DRAGGED DOWN",
    ...(r.maulings.length
      ? r.maulings
      : ["Nobody was dragged down by the dead"]),
    "",
    "AMPUTATIONS",
    ...(r.amps.length
      ? r.amps
      : [
          "Nobody tried to save a bitten survivor by cutting or burning the bite",
        ]),
    "",
    "SECRETS",
    `Bites owned up to straight away: ${r.told}. Bites kept secret: ${r.secrets.length}.`,
    ...r.secrets,
    "",
    "NOTABLE MOMENTS",
    ...r.stories.map((e) => `${e.t}  ${e.txt}`),
    "",
    "YOUR INTERVENTIONS",
    ...(r.actions.length ? r.actions : ["None"]),
  ].join("\n");
}

export { firstOf, cap, buildReport, reportText };
