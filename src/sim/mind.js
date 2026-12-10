// Utility AI: how a survivor scores options and picks a goal, and what happens on arrival.
import { G } from "../state.js";
import { H, W, clamp, dist, pick, rnd, ti } from "../core.js";
import { P } from "../settings.js";
import { KNOW, learn, report } from "./awareness.js";
import {
  ACT,
  ACTH,
  ACTXT,
  furnSpot,
  spotPath,
  windowSpot,
} from "./home-life.js";
import {
  RESK,
  access,
  bfs,
  inL,
  nearest,
  pathTo,
  pathToP,
  zInside,
  zNear,
} from "./movement.js";
import { FAMILY, alive, has, rel, trust } from "./people.js";
import { bandage, infect, offer } from "./social.js";
import { darkness, hour, log, say } from "./time.js";
import { pickCar } from "./vehicles.js";
import { noise, setCurtains } from "./windows.js";
import { random } from "../rng.js";

const TH = {
  food: [
    "I'm starving. {p} might still have something.",
    "Need to eat. Trying {p}.",
    "Stomach's growling. {p}, then.",
  ],
  water: [
    "Mouth's like sandpaper. {p} should have water.",
    "Need water, now. Heading to {p}.",
  ],
  meds: [
    "This wound needs cleaning. Off to {p}.",
    "I'm bleeding. {p} should have bandages.",
  ],
  arm: [
    "I'm not facing them empty-handed. {p}.",
    "Need more rounds. {p} it is.",
  ],
  planks: [
    "If we board up the house we'll sleep easier.",
    "Need planks from {p}.",
  ],
  fortify: [
    "Time to nail these doors shut.",
    "Planks over the doors. That'll hold them.",
  ],
  rest: [
    "Can barely keep my eyes open.",
    "Getting dark. Back to {p}.",
    "Need to lie down somewhere safe.",
  ],
  movein: ["Can't go home. {p} will take me in."],
  guard: ["I'll keep watch. Get some sleep.", "My turn on watch."],
  help: ["{p} is in trouble! Hang on!", "Not leaving {p} to them."],
  heal: ["{p} looked hurt. I've got bandages."],
  ask: [
    "I'm desperate. Maybe {p} will share.",
    "{p} won't let me starve. I'll ask.",
  ],
  escort: ["Sticking with {p}. Safer in pairs."],
  work: [
    "Off to work. Can't afford to miss a shift.",
    "Work's work, whatever's going on.",
  ],
  home: ["Home, at last."],
  evacuate: [
    "It's not safe in town any more. {p}.",
    "We're leaving. {p} is far from all this.",
  ],
  visit: [
    "Might pop round to {p}.",
    "Need to get out of the house. {p}, maybe.",
    "Life goes on. Heading to {p}.",
  ],
  check: [
    "That person looks really unwell. I should help.",
    "Hey! Are you alright?",
    "Someone needs to calm them down.",
  ],
  care: [
    "{p} looks terrible. I'm taking care of them.",
    "Hold on, {p}. I've got you.",
  ],
  patrol: [
    "Quiet. Too quiet.",
    "Keeping an eye on the street.",
    "Wonder if anyone else made it.",
    "Thinking about the old days.",
  ],
};
const GL = {
  food: "Getting food",
  water: "Getting water",
  meds: "Fetching medicine",
  arm: "Arming up",
  planks: "Collecting planks",
  fortify: "Boarding up home",
  rest: "Heading to rest",
  movein: "Moving in",
  guard: "Going on watch",
  help: "Rushing to help",
  heal: "Bringing bandages to",
  ask: "Asking for food from",
  escort: "Covering",
  work: "Going to work",
  home: "At home",
  evacuate: "Evacuating",
  patrol: "Keeping watch",
  visit: "Visiting",
  check: "Checking on a sick-looking stranger",
  care: "Going to look after",
  carry: "Helping",
};
const LOOT = ["food", "water", "meds", "arm", "planks"];
const canUse = (s, l) =>
  RESK.has(l.kind)
    ? !!access(s, l)
    : !l.owner || l === s.home || !alive(l.owner) || rel(l.owner, s).t >= 65;
const overrun = (l) =>
  zInside(l) > 0 || (l.bar === 0 && zNear(l.cx, l.cy, 5) > 3);
function think(s) {
  const night = darkness() > 0.5,
    fk = has(s, "Cowardly") ? 1.3 : has(s, "Brave") ? 0.3 : 0.7,
    sc = has(s, "Scavenger") ? 1.25 : 1,
    opts = [];
  const best = (key, w) => {
    let bb = null,
      bs = 0;
    for (const l of G.L) {
      if (
        !(l.stock[key] > 0) ||
        !canUse(s, l) ||
        (s.noPath && s.noPath[l.id] > G.clock)
      )
        continue;
      const d = Math.hypot(l.cx - s.x, l.cy - s.y),
        dz = zNear(l.cx, l.cy, 7),
        v =
          (w *
            (l.kind === "field" && has(s, "Farmer") ? 1.4 : 1) *
            (l === s.home ? 1.5 : 1) *
            (avoided(s, l.cx, l.cy) ? 0.15 : 1)) /
          (1 + d / 30) /
          (1 + dz * fk);
      if (v > bs) {
        bs = v;
        bb = l;
      }
    }
    return bb ? [bb, bs] : null;
  };
  const add = (kind, r) => {
    if (r) opts.push({ kind, b: r[0], v: r[1] });
  };
  if (s.inv.food < 2)
    add("food", best("food", (s.hunger / 100) ** 1.4 * 1.3 * sc));
  if (s.inv.water < 2)
    add("water", best("water", (s.thirst / 100) ** 1.4 * 1.4 * sc));
  if (s.hp < 70 && !s.inv.meds)
    add("meds", best("meds", (1 - s.hp / 100) * 1.6));
  const kn = KNOW(s),
    bold = has(s, "Brave") || has(s, "Ex-cop");
  if (kn === 2 || (kn === 1 && bold)) {
    if (!s.gun && !has(s, "Cowardly"))
      add(
        "arm",
        best("guns", (has(s, "Brave") ? 0.55 : 0.3) * (kn === 2 ? 1 : 0.6)),
      );
    else if (s.gun && s.inv.ammo < 6) add("arm", best("ammo", 0.6));
  }
  const winsToBoard =
    s.home.win && s.home.win.some((i) => G.WIN.get(i).planks < 2);
  if (
    kn > 0 &&
    (s.home.bar < 100 || (kn === 2 && winsToBoard)) &&
    s.inv.planks < 2
  )
    add(
      "planks",
      best("planks", (night ? 0.15 : 0.35) * sc * (kn === 2 ? 1 : 0.5)),
    );
  if (
    kn > 0 &&
    s.inv.planks >= 2 &&
    (s.home.bar < 100 || (kn === 2 && winsToBoard))
  )
    opts.push({ kind: "fortify", b: s.home, v: 0.6 });
  // before they understand: check on 'sick' strangers, carry on with normal life, care for bitten loved ones
  if (kn === 0 && (bold || has(s, "Medic"))) {
    const z = nearest(s, 7, (b) => b.type === "z" && !b.jail && !b.held);
    if (z) opts.push({ kind: "check", p: z[0], v: 0.7 });
  }
  if (s.job && s.job !== s.home && kn === 0 && !night) {
    const h = hour();
    if (h >= 9 && h < 17) opts.push({ kind: "work", b: s.job, v: 0.24 });
  }
  if (kn < 2 && !night) {
    const fr = G.S.filter(
      (o) => alive(o) && o !== s && o.home !== s.home && rel(s, o).t >= 55,
    );
    const dest =
      fr.length && random() < 0.7
        ? pick(fr).home
        : G.L.find((l) => l.kind === "concourse");
    if (dest) opts.push({ kind: "visit", b: dest, v: 0.14 });
  }
  if (kn < 2)
    for (const o of G.S) {
      if (
        o.type !== "i" ||
        o.gone ||
        o.carer ||
        o.cared ||
        (o.bedL && o.bedL.kind === "hospital") ||
        o === s
      )
        continue;
      const r = rel(s, o).t;
      if (r >= 60 && dist(s, o) < 25 && zNear(o.x, o.y, 5) === 0)
        opts.push({
          kind: "care",
          p: o,
          v: FAMILY.includes(rel(s, o).k) ? 0.95 : 0.65,
        });
    }
  // people: help, heal, ask
  for (const o of G.S) {
    if (o === s || !alive(o)) continue;
    const r = rel(s, o).t,
      d = dist(s, o);
    if (
      d < 16 &&
      r >= 55 &&
      ((s.gun && s.inv.ammo > 0) || has(s, "Brave")) &&
      zNear(o.x, o.y, 4) > 0
    )
      opts.push({
        kind: "help",
        p: o,
        v: (r / 100) * 1.2 * (has(s, "Cowardly") ? 0.3 : 1),
      });
    if (d < 25 && o.hp < 60 && s.inv.meds > 0 && (r >= 45 || has(s, "Medic")))
      opts.push({
        kind: "heal",
        p: o,
        v: (1 - o.hp / 100) * (r / 100) * 1.4 + (has(s, "Medic") ? 0.3 : 0),
      });
    if (
      s.askCD <= 0 &&
      d < 30 &&
      s.inv.food === 0 &&
      s.hunger > 70 &&
      o.inv.food > 0 &&
      r >= 35
    )
      opts.push({ kind: "ask", p: o, v: (s.hunger / 100) * 0.9 * (r / 100) });
  }
  // shelter: home, or a trusted survivor's home if ours is overrun
  let shelter = s.home,
    mv = null;
  if (overrun(s.home) || avoided(s, s.home.cx, s.home.cy)) {
    let bt = 54;
    for (const o of G.S)
      if (
        alive(o) &&
        o !== s &&
        o.home !== s.home &&
        rel(s, o).t > bt &&
        !overrun(o.home)
      ) {
        bt = rel(s, o).t;
        mv = o;
      }
    if (mv) shelter = mv.home;
    else {
      let bd = 1e9;
      for (const l of G.L) {
        if (l.kind === "field") continue;
        const d =
          Math.hypot(l.cx - s.x, l.cy - s.y) + zNear(l.cx, l.cy, 6) * 20;
        if (d < bd) {
          bd = d;
          shelter = l;
        }
      }
    }
  }
  const fat = has(s, "Night owl") ? 0.8 : 1,
    restV =
      ((s.fatigue / 100) ** 2 * 1.3 * fat + (night ? 0.45 : 0)) *
      (s.hunger > 80 || s.thirst > 80 ? 0.15 : 1);
  const sleeper = G.S.find(
      (o) =>
        alive(o) &&
        o !== s &&
        o.sleeping &&
        inL(o, shelter) &&
        rel(s, o).t >= 50,
    ),
    guarded = G.S.some((o) => alive(o) && o.guarding && inL(o, shelter));
  if (kn === 2 && night && sleeper && !guarded && s.fatigue < 60)
    opts.push({
      kind: "guard",
      b: shelter,
      v: 0.75 + (has(s, "Night owl") ? 0.2 : 0),
    });
  opts.push({ kind: mv ? "movein" : "rest", b: shelter, v: restV, mv });
  if (
    kn === 2 &&
    !s.evac &&
    s.home.kind !== "farmhouse" &&
    (zNear(s.home.cx, s.home.cy, 10) >= 4 || overrun(s.home))
  ) {
    let f = null,
      bd = 1e9;
    for (const l of G.L)
      if (l.kind === "farmhouse" && !overrun(l) && zNear(l.cx, l.cy, 10) < 2) {
        const d = Math.hypot(l.cx - s.x, l.cy - s.y);
        if (d < bd) {
          bd = d;
          f = l;
        }
      }
    if (f && bd > 25 && pickCar(s))
      opts.push({ kind: "evacuate", b: f, v: 0.95 });
  }
  if (
    Math.hypot(s.home.cx - s.x, s.home.cy - s.y) < 10 &&
    s.home.furn &&
    s.home.furn.length
  ) {
    const h = hour();
    opts.push({
      kind: "home",
      b: s.home,
      act:
        h >= 19 || h < 7
          ? pick(["lounge", "lounge", "sit", "window", "read"])
          : pick(["sit", "cook", "lounge", "window", "wash", "read"]),
      v: h >= 17 && h < 22 ? 0.32 : 0.2,
    });
  }
  opts.push({ kind: "patrol", v: 0.12 });
  opts.sort((a, b) => b.v - a.v);
  const o = opts[0];
  if (s.goal && s.goal.kind === "carry") return;
  const same =
    s.goal && s.goal.kind === o.kind && s.goal.b === o.b && s.goal.p === o.p;
  if (same && s.path && !o.p) return;
  s.goal = o;
  s.sleeping = false;
  s.drive = null;
  if (o.b) {
    const t =
      o.kind === "home"
        ? o.act === "window"
          ? windowSpot(o.b)
          : furnSpot(o.b, ACT[o.act])
        : o.kind === "work"
          ? furnSpot(o.b, ACT.work)
          : o.kind === "rest" || o.kind === "movein"
            ? furnSpot(o.b, ACT.sleep)
            : o.kind === "guard"
              ? windowSpot(o.b)
              : -1;
    s.path = spotPath(s, t) || pathTo(s, o.b);
  } else if (o.p) s.path = pathToP(s, o.p);
  else {
    const gx = clamp(Math.floor(s.x + rnd(-8, 8)), 1, W - 2),
      gy = clamp(Math.floor(s.y + rnd(-8, 8)), 1, H - 2),
      gi = gy * W + gx;
    s.path = bfs(s.x, s.y, (c) => c === gi) || [];
  }
  if (!s.path) {
    if (o.b) (s.noPath = s.noPath || {})[o.b.id] = G.clock + 30;
    s.goal = null;
    s.thinkT = 0.5;
    return;
  }
  if (
    o.b &&
    o.kind !== "carry" &&
    Math.hypot(o.b.cx - s.x, o.b.cy - s.y) > 22 &&
    o.b.park >= 0
  ) {
    const car = pickCar(s);
    if (car) {
      const vt = ti(car),
        pp = bfs(s.x, s.y, (c) => c === vt);
      if (pp) {
        s.drive = { v: car };
        s.path = pp;
      }
    }
  }
  const tgt = o.b ? o.b.name : o.p ? o.p.first : "";
  s.status =
    o.kind === "evacuate"
      ? "Evacuating to " + o.b.name
      : GL[o.kind] +
        (o.p
          ? o.p.first
            ? " " + o.p.first
            : ""
          : o.b && o.kind !== "fortify"
            ? " at " + o.b.name
            : "");
  if (!same && o.kind !== "home" && random() < 0.8)
    say(
      s,
      pick(TH[o.kind]).replace(
        "{p}",
        o.kind === "movein" ? o.mv.first : o.p && !o.p.first ? "them" : tgt,
      ),
    );
  if (!same && o.p && o.kind === "help" && G.clock - (s.helpT || -99) > 25) {
    s.helpT = G.clock;
    log(s, `${s.first} ran to help ${o.p.first}.`, 1);
  }
  // recruit an escort for risky supply runs
  if (
    !same &&
    LOOT.includes(o.kind) &&
    !s.esc &&
    zNear(o.b.cx, o.b.cy, 9) >= 1
  ) {
    let bt = 54,
      c = null;
    for (const q of G.S)
      if (
        alive(q) &&
        q !== s &&
        !q.sleeping &&
        !q.guarding &&
        !q.busy &&
        (!q.goal || ["patrol", "rest"].includes(q.goal.kind)) &&
        q.fatigue < 70 &&
        dist(q, s) < 20 &&
        rel(q, s).t > bt
      ) {
        bt = rel(q, s).t;
        c = q;
      }
    if (c) {
      c.goal = { kind: "escort", p: s };
      c.lead = s;
      s.esc = c;
      c.path = pathToP(c, s);
      c.status = "Covering " + s.first;
      say(c, pick(TH.escort).replace("{p}", s.first));
      log(
        s,
        `${s.first} asked ${c.first} to cover them on a run to ${o.b.name}.`,
        1,
      );
    }
  }
}
function fled(s, z) {
  const near =
    s.dz && G.clock - s.dz.t < 25 && Math.hypot(s.dz.x - z.x, s.dz.y - z.y) < 8;
  s.dz = { x: z.x, y: z.y, t: G.clock, n: near ? s.dz.n + 1 : 1 };
  s.fleeT = 1.2;
  if (
    s.dz.n === 3 &&
    Math.hypot(s.home.cx - z.x, s.home.cy - z.y) < 10 &&
    G.clock - (s.gaveLog || -999) > 120
  ) {
    s.gaveLog = G.clock;
    log(
      s,
      `${s.first} gave up trying to get back to ${s.home.name} for now.`,
      1,
      "avoid",
    );
    say(s, "I can't get back in. Not with them there.");
  }
}
const avoided = (s, x, y) =>
  s.dz &&
  s.dz.n >= 2 &&
  G.clock - s.dz.t < 25 &&
  Math.hypot(s.dz.x - x, s.dz.y - y) < 10;
function dropGoal(s) {
  s.actT = 0;
  if (s.goal && s.goal.kind === "carry" && s.goal.p2) s.goal.p2.carer = null;
  release(s);
  s.goal = null;
  s.path = null;
}
function release(s) {
  if (s.esc) {
    const e = s.esc;
    if (e.lead === s) {
      e.lead = null;
      if (e.goal && e.goal.kind === "escort") e.goal = null;
    }
    s.esc = null;
  }
}
function arrive(s) {
  const g = s.goal,
    b = g.b;
  if (g.kind === "rest" || g.kind === "movein") {
    if (g.kind === "movein" && g.mv && alive(g.mv)) {
      s.home = b;
      trust(g.mv, s, 5);
      log(
        s,
        `${s.first} moved in with ${g.mv.first} at ${b.name}.`,
        1,
        "movein",
      );
    }
    if (b === s.home) {
      const df = Math.max(0, s.inv.food - 2),
        dw = Math.max(0, s.inv.water - 2);
      if (df + dw >= 2) {
        s.inv.food -= df;
        s.inv.water -= dw;
        b.stock.food += df;
        b.stock.water += dw;
        log(
          s,
          `${s.first} added ${df + dw} supplies to the stores at ${b.name}.`,
        );
      }
    }
    if (KNOW(s) >= 1 || darkness() > 0.5) setCurtains(b, true);
    s.sleeping = true;
    s.status = "Asleep at " + b.name;
    say(s, "Zzz…");
    return;
  }
  if (g.kind === "guard") {
    setCurtains(b, true);
    s.guarding = true;
    s.status = "On watch at " + b.name;
    return;
  }
  if (g.kind === "evacuate") {
    s.home = b;
    s.evac = true;
    if (!b.owner) b.owner = s;
    log(s, `The ${s.sur} household reached ${b.name}.`, 1, "evacuate");
    s.goal = null;
    s.path = null;
    return;
  }
  if (g.kind === "work") {
    s.actT = rnd(12, 24);
    s.status = "Working at " + b.name;
    return;
  }
  if (g.kind === "home") {
    s.actT = rnd(6, 14);
    s.status = ACTXT[g.act] || "At home";
    if (random() < 0.35) say(s, pick(ACTH[g.act] || ["Home."]));
    return;
  }
  if (g.kind === "visit") {
    s.goal = null;
    s.thinkT = rnd(4, 8);
    s.status = "Spending time at " + b.name;
    return;
  }
  if (g.kind === "carry") {
    const p = g.p2;
    if (p && p.type === "i" && !p.gone && dist(p, s) < 4) {
      p.bedL = b;
      p.carer = null;
      p.cared = true;
      if (b.kind === "hospital") {
        report(3, 1);
        log(
          s,
          `${s.first} took ${p.first} to the hospital. The staff admitted them for observation.`,
          1,
          "care",
        );
        say(s, "They'll look after you here.");
      } else {
        log(s, `${s.first} put ${p.first} to bed at ${b.name}.`, 1, "care");
        say(s, "Get some rest. You'll feel better in the morning.");
      }
    }
    s.goal = null;
    s.path = null;
    return;
  }
  if (g.kind === "patrol") {
    s.goal = null;
    return;
  }
  s.busy = g.kind === "fortify" ? 3 : 1.5;
  s.status =
    g.kind === "fortify" ? "Boarding up the doors" : "Searching " + b.name;
}
function finish(s) {
  const g = s.goal,
    b = g.b,
    st = b.stock,
    m =
      has(s, "Scavenger") || (b.kind === "field" && has(s, "Farmer")) ? 1.5 : 1;
  let got = "",
    item = null;
  const take = (k, n) => {
    const q = Math.min(st[k], Math.round(n * m));
    st[k] -= q;
    s.inv[k] += q;
    if (q) item = item || k;
    return q;
  };
  if (
    RESK.has(b.kind) &&
    b !== s.home &&
    !b.broken &&
    access(s, b) === "break"
  ) {
    b.broken = true;
    noise(s.x, s.y, 12);
    log(s, `${s.first} broke into ${b.name}.`, 0, "breakin");
    say(
      s,
      pick([
        "Sorry. We need this more than they do.",
        "Nobody's coming back for this.",
        "Mind the glass.",
      ]),
    );
  }
  if (g.kind === "food") {
    const q = take("food", 3),
      w = take("water", 1);
    got = q ? `${q} food` + (w ? ` and ${w} water` : "") : "";
  }
  if (g.kind === "water") {
    const q = take("water", 3);
    got = q ? `${q} water` : "";
  }
  if (g.kind === "meds") {
    const q = take("meds", 2);
    got = q ? `${q} bandages` : "";
  }
  if (g.kind === "planks") {
    const q = take("planks", 4);
    got = q ? `${q} planks` : "";
  }
  if (g.kind === "arm") {
    if (!s.gun && st.guns > 0) {
      st.guns--;
      s.gun = true;
      got = "a gun";
    }
    const q = take("ammo", 15);
    if (q) got += (got ? " and " : "") + `${q} rounds`;
  }
  if (g.kind === "fortify") {
    s.inv.planks -= 2;
    if (b.bar < 100) {
      b.bar = Math.min(100, b.bar + 50);
      log(s, `${s.first} boarded up the doors at ${b.name}.`, 0, "fortify");
      say(s, "That should hold them.");
    } else {
      const w = (b.win || [])
        .map((i) => G.WIN.get(i))
        .sort((p, q) => q.broken - p.broken || p.planks - q.planks)[0];
      if (w) {
        w.planks = Math.min(3, w.planks + 2);
        w.hp = w.planks * 34;
        w.shards = false;
        log(
          s,
          `${s.first} boarded up a ${w.broken ? "broken " : ""}window at ${b.name}.`,
          0,
          "fortify",
        );
        say(s, "One less way in.");
      }
    }
  } else if (got) {
    log(
      s,
      `${s.first} ${b.kind === "field" ? "harvested" : "found"} ${got} at ${b.name}.`,
    );
    say(s, `Got ${got}.`);
  } else {
    say(s, `Nothing left at ${b.name}.`);
    log(s, `${s.first} found ${b.name} picked clean.`);
  }
  const e = s.esc;
  if (e && alive(e) && dist(e, s) < 6 && item && s.inv[item] > 0) {
    s.inv[item]--;
    e.inv[item]++;
    trust(e, s, 10);
    trust(s, e, 8);
    log(
      s,
      `${s.first} split the haul with ${e.first} for covering them.`,
      1,
      "escort",
    );
    say(e, "Thanks. Anytime.");
  }
  release(s);
  s.goal = null;
  s.path = null;
  s.thinkT = 0.5;
  s.busy = 0;
}
function arrivePerson(s) {
  const g = s.goal,
    o = g.p;
  if (g.kind === "heal" && s.inv.meds > 0 && o.hp < 100) {
    bandage(s, o);
  }
  if (g.kind === "ask") {
    s.askCD = 30;
    offer(o, s, "food", true);
  }
  if (g.kind === "check" && o.type === "z" && !o.dead) {
    say(s, "Sir? Can you hear me?");
    learn(s, 45);
    if (random() < P.bite / 100) {
      infect(s);
      log(
        s,
        `${s.first} tried to help a sick-looking stranger and was bitten.`,
        1,
        "check",
      );
    } else {
      s.hp -= 20;
      log(
        s,
        `${s.first} tried to help a sick-looking stranger. It went for their throat. ${s.first} got away.`,
        1,
        "check",
      );
      say(s, "It tried to bite me! What the hell?!");
    }
  }
  if (g.kind === "care" && o.type === "i" && !o.gone && !o.carer) {
    const hosp = G.L.find((l) => l.kind === "hospital"),
      fam = FAMILY.includes(rel(s, o).k);
    const home = o.bedL || s.home,
      dest = (fam && random() < 0.6) || !hosp || overrun(hosp) ? home : hosp;
    if (dest === o.bedL && inL(o, dest)) {
      o.cared = true;
      log(
        s,
        `${s.first} found ${o.first} feverish in bed at ${dest.name} and sat with them.`,
        1,
        "care",
      );
      say(s, "You'll feel better in the morning. I'm right here.");
      s.goal = null;
      s.path = null;
      return;
    }
    o.carer = s;
    o.bedL = null;
    s.goal = { kind: "carry", b: dest, p2: o };
    s.path = pathTo(s, dest);
    log(
      s,
      dest === hosp
        ? `${s.first} is taking ${o.first} to the hospital.`
        : `${s.first} is helping ${o.first} home to bed.`,
      1,
      "care",
    );
    s.status =
      dest === hosp
        ? `Taking ${o.first} to the hospital`
        : `Taking ${o.first} home to bed`;
    say(
      o,
      pick([
        "I feel awful…",
        "It was just a bite… I'll be fine.",
        "So cold. Why am I so cold?",
      ]),
    );
    return;
  }
  s.goal = null;
  s.path = null;
  s.thinkT = 0.3;
}

export {
  TH,
  GL,
  LOOT,
  canUse,
  overrun,
  think,
  fled,
  avoided,
  dropGoal,
  release,
  arrive,
  finish,
  arrivePerson,
};
