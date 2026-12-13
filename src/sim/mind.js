// Utility AI: how a survivor scores options and picks a goal, and what happens on arrival.
import { JOBS, choreArrive, choreChosen, choreOptions } from "./chores.js";
import { rumourArrive, rumourMul, rumourOption } from "./rumours.js";
import { bodyNear, bodyWeight, searchBody } from "./dead.js";
import { andList, listOf, searchFor, toOpen } from "./items.js";
import { bedtimeNow } from "./sleep.js";
import { LABEL, recordChoices } from "./choices.js";
import {
  helpBravery,
  inCircle,
  panicMuddle,
  pressureMul,
  practise,
  skillMul,
} from "./character.js";
import { regroup, sound } from "./sounds.js";
import { G } from "../state.js";
import { H, W, clamp, dist, pick, rnd, ti } from "../core.js";
import { P } from "../settings.js";
import { KNOW, learn, report } from "./awareness.js";
import {
  ACT,
  ACTH,
  ACTXT,
  furnSpot,
  sleepSpot,
  spotPath,
  windowSpot,
} from "./home-life.js";
import {
  farFrom,
  farSpotPath,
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
import { darkness, dayNo, hour, log, say } from "./time.js";
import { note } from "./journal.js";
import { pickCar } from "./vehicles.js";
import { arrivedOut, fleeOption, walkedIn } from "./fleeing.js";
import {
  pickupArrive,
  pickupChosen,
  pickupHome,
  pickupOptions,
} from "./pickup.js";
import { besideWindow, curtainsToDo, noise } from "./windows.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import {
  diaryArrive,
  diaryDecide,
  diaryNoWay,
  diaryPickedClean,
  diaryRan,
} from "./diary.js";
import { believes } from "./knowledge.js";
import { actedOn, remembers } from "./memories.js";
import {
  caution,
  haven,
  hereL,
  holeUp,
  spooked,
  tripRisk,
} from "./holing-up.js";
import { grudge, knock, leaveBehind, tookLast } from "./grudges.js";
import { persuade } from "./sickness.js";
import { canTake, capacity, isChild, load, tooFar } from "./body.js";
import { boatAt, boathouse, hut, islandCrowd, knowsIsland } from "./boats.js";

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
  body: ["Maybe they had something on them.", "They won't be needing it now."],
  check: [
    "That person looks really unwell. I should help.",
    "Hey! Are you alright?",
    "Someone needs to calm them down.",
  ],
  care: [
    "{p} looks terrible. I'm taking care of them.",
    "Hold on, {p}. I've got you.",
  ],
  rumour: ["Everyone says {p}. We have to try.", "If it's true about {p}…"],
  pickup: ["I'm getting the kids.", "They're still at school!"],
  chore: [
    "Someone has to do it.",
    "I'll do it, then.",
    "This place won't clean itself.",
  ],
  welfare: [
    "Not like them to go quiet. Popping round to {p}.",
    "No answer all day. I'm going to {p}.",
  ],
  island: [
    "The island. They can't swim. {p}, now.",
    "There's boats at {p}. Out to the island.",
  ],
  ashore: ["Can't stay out here for ever.", "We need things. Back across."],
  shelter: [
    "Inside. Now. {p}, anywhere.",
    "Not going back out there. {p} will have to do.",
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
  fortify: "Boarding up",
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
  body: "Searching a body",
  curtains: "Drawing the curtains at",
  check: "Checking on a sick-looking stranger",
  care: "Going to look after",
  carry: "Helping",
  shelter: "Taking shelter",
  island: "Making for the boats",
  welfare: "Checking on someone",
  pickup: "Fetching a child",
  chore: "Doing chores",
  rumour: "Following a rumour",
  ashore: "Rowing back from the island",
};
const LOOT = ["food", "water", "meds", "arm", "planks"];
const canUse = (s, l) =>
  RESK.has(l.kind)
    ? !!access(s, l)
    : !l.owner ||
      l === s.home ||
      !alive(l.owner) ||
      rel(l.owner, s).t >= RULES.trust.letIn;
const overrun = (l) =>
  zInside(l) > 0 || (l.bar === 0 && zNear(l.cx, l.cy, 5) > 3);
const SUPPLY = new Set(["food", "water", "meds", "planks", "arm", "petfood"]);
function think(s) {
  const night = darkness() > 0.5,
    fk = has(s, "Cowardly")
      ? RULES.traits.Cowardly.zombieFear
      : has(s, "Brave")
        ? RULES.traits.Brave.zombieFear
        : RULES.decisions.zombieFear,
    sc = has(s, "Scavenger") ? RULES.traits.Scavenger.search : 1,
    opts = [],
    ruled = []; // places they thought of and ruled out, for the survivor file (choices.js)
  holeUp(s);
  const hv = haven(s),
    scared = spooked(s),
    child = isChild(s);
  let far = null; // the best place they didn't go, because it's too far from someone they look after
  const best = (key, w) => {
    if (key !== "guns" && !canTake(s, key, 1)) return null; // no room to carry any
    let bb = null,
      bs = 0,
      alt = null; // the best place had they not been afraid
    for (const l of G.L) {
      if (
        !(l.stock[key] > 0) ||
        !canUse(s, l) ||
        (s.noPath && s.noPath[l.id] > G.clock) ||
        (child && l !== hv && l !== s.home) // children only fetch from home
      )
        continue;
      const d = Math.hypot(l.cx - s.x, l.cy - s.y);
      // nobody walks across the county for supplies (the map is big now)
      if (d > RULES.decisions.supplyReach && l !== hv && l !== s.home) continue;
      if (l !== hv && l !== s.home) {
        const dep = tooFar(s, d);
        if (dep) {
          if (!far || d < far.d) far = { l, d, dep };
          continue;
        }
      }
      const dz = zNear(l.cx, l.cy, RULES.decisions.zombiesNearPlace),
        cu = caution(s, l, key),
        av = avoided(s, l.cx, l.cy),
        bare =
          (w *
            (l.kind === "field" && has(s, "Farmer")
              ? RULES.traits.Farmer.field
              : 1) *
            (l === hv ? RULES.decisions.homeBonus : 1)) /
          (1 + d / RULES.decisions.distanceScale),
        v =
          (w *
            (l.kind === "field" && has(s, "Farmer")
              ? RULES.traits.Farmer.field
              : 1) *
            (l === hv ? RULES.decisions.homeBonus : 1) *
            cu *
            rumourMul(s, l) *
            (av ? RULES.decisions.avoidedPenalty : 1)) /
          (1 + d / RULES.decisions.distanceScale) /
          (1 + dz * fk);
      if (v > bs) {
        bs = v;
        bb = l;
      }
      if (!alt || bare > alt.v) alt = { l, v: bare, dz, cu, av };
    }
    if (alt && alt.l !== bb) {
      const what = `${LABEL[key === "guns" ? "arm" : key]} at ${alt.l.name}`;
      if (alt.cu === 0)
        ruled.push({ what, why: "making do with what they have", fear: false });
      else if (alt.av)
        ruled.push({ what, why: "not after last time", fear: true });
      else if (alt.dz)
        ruled.push({
          what,
          why: `too risky, ${alt.dz} of them about`,
          fear: true,
        });
      else if (alt.cu < 1)
        ruled.push({ what, why: "too far to risk the trip", fear: true });
    }
    return bb ? [bb, bs] : null;
  };
  const add = (kind, r) => {
    if (r) opts.push({ kind, b: r[0], v: r[1] });
  };
  const stock =
    RULES.decisions.restockBelow +
    (s.stockUp === dayNo() ? RULES.arc.stockUpExtra : 0);
  if (s.inv.food < stock)
    add(
      "food",
      best(
        "food",
        (s.hunger / 100) ** RULES.decisions.curve * RULES.decisions.food * sc,
      ),
    );
  // a body close by, with something on it (dead.js)
  if (KNOW(s) > 0 && !child) {
    const bd = bodyNear(s);
    if (bd) opts.push({ kind: "body", p: bd, v: bodyWeight(s, bd) });
  }
  // desperate, and no food anywhere they'd look: pet food
  if (s.hunger > RULES.petFoodHunger && s.inv.food === 0 && !s.inv.petfood)
    add(
      "petfood",
      best(
        "petfood",
        (s.hunger / 100) ** RULES.decisions.curve * RULES.decisions.food * sc,
      ),
    );
  if (s.inv.water < stock)
    add(
      "water",
      best(
        "water",
        (s.thirst / 100) ** RULES.decisions.curve * RULES.decisions.water * sc,
      ),
    );
  if (s.hp < RULES.decisions.medsBelow && !s.inv.meds)
    add("meds", best("meds", (1 - s.hp / 100) * RULES.decisions.meds));
  const kn = KNOW(s),
    bold = has(s, "Brave") || has(s, "Ex-cop");
  if (!child && (kn === 2 || (kn === 1 && bold))) {
    if (!s.gun && !has(s, "Cowardly"))
      add(
        "arm",
        best(
          "guns",
          (has(s, "Brave") ? RULES.traits.Brave.gun : RULES.decisions.gun) *
            (kn === 2 ? 1 : RULES.decisions.gunWhileUneasy),
        ),
      );
    else if (s.gun && s.inv.ammo < RULES.decisions.ammoBelow)
      add("arm", best("ammo", RULES.decisions.ammo));
  }
  const winsToBoard =
    hv.win &&
    hv.win.some((i) => G.WIN.get(i).planks < RULES.searching.planksPerJob);
  if (
    !child &&
    kn > 0 &&
    (hv.bar < 100 || (kn === 2 && winsToBoard)) &&
    s.inv.planks < RULES.decisions.planksBelow
  )
    add(
      "planks",
      best(
        "planks",
        (night ? RULES.decisions.planksNight : RULES.decisions.planksDay) *
          sc *
          (kn === 2 ? 1 : RULES.decisions.planksWhileUneasy),
      ),
    );
  if (
    !child &&
    kn > 0 &&
    s.inv.planks >= RULES.searching.planksPerJob &&
    (hv.bar < 100 || (kn === 2 && winsToBoard))
  )
    opts.push({ kind: "fortify", b: hv, v: RULES.decisions.fortify });
  // before they understand: check on 'sick' strangers, carry on with normal life, care for bitten loved ones
  if (!child && kn === 0 && (bold || has(s, "Medic")) && !believes(s, "bite")) {
    const z = nearest(
      s,
      RULES.decisions.checkRange,
      (b) => b.type === "z" && !b.jail && !b.held,
    );
    if (z)
      opts.push({ kind: "check", p: z[0], v: RULES.decisions.checkOnSick });
  }
  if (
    s.job &&
    s.job !== s.home &&
    kn === 0 &&
    !night &&
    s.keptHome !== dayNo() &&
    !s.noSchool
  ) {
    const h = hour();
    if (
      h >= RULES.decisions.workStart - RULES.decisions.workSetOff &&
      h < RULES.decisions.workEnd
    )
      opts.push({
        kind: "work",
        b: s.job,
        v: inL(s, s.job) ? RULES.decisions.workStay : RULES.decisions.work,
      });
  }
  if (kn < 2 && !night && !scared) {
    const fr = G.S.filter(
      (o) =>
        alive(o) &&
        o !== s &&
        o.home !== s.home &&
        rel(s, o).t >= RULES.decisions.visitFriendTrust,
    );
    // one plan for the day, so they don't change their mind every few minutes
    if (!s.visitPlan || s.visitPlan.day !== dayNo())
      s.visitPlan = {
        day: dayNo(),
        b:
          fr.length && random() < RULES.decisions.visitFriendChance
            ? pick(fr).home
            : G.L.find((l) => l.kind === "concourse"),
      };
    const dest = s.visitPlan.b;
    if (dest) opts.push({ kind: "visit", b: dest, v: RULES.decisions.visit });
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
      if (
        r >= RULES.decisions.careTrust &&
        dist(s, o) < RULES.decisions.careRange &&
        zNear(o.x, o.y, 5) === 0
      )
        opts.push({
          kind: "care",
          p: o,
          v:
            (FAMILY.includes(rel(s, o).k)
              ? RULES.decisions.careFamily
              : RULES.decisions.careFriend) *
            (believes(s, "fever") && !believes(s, "bite")
              ? RULES.knowledge.feverCare
              : 1),
        });
    }
  // people: help, heal, ask
  for (const o of G.S) {
    if (o === s || !alive(o)) continue;
    const r = rel(s, o).t,
      d = dist(s, o);
    if (
      d < RULES.decisions.helpRange &&
      (r >= RULES.decisions.helpTrust ||
        remembers(s, o, "saved") ||
        (inCircle(s, o) &&
          s.selfPreservation <= RULES.character.helpCircleSelfPres)) &&
      !leaveBehind(s, o, "help") &&
      ((s.gun && s.inv.ammo > 0) ||
        has(s, "Brave") ||
        (s.bravery ?? 5) >= RULES.character.braveryFx.helpUnarmedFrom ||
        remembers(s, o, "saved")) &&
      zNear(o.x, o.y, 4) > 0
    )
      opts.push({
        kind: "help",
        p: o,
        v:
          (remembers(s, o, "saved") ? RULES.memories.savedHelp : 1) *
          (r / 100) *
          RULES.decisions.help *
          (has(s, "Cowardly") ? RULES.traits.Cowardly.help : 1) *
          helpBravery(s),
      });
    if (
      d < RULES.decisions.healRange &&
      o.hp < RULES.decisions.healBelow &&
      s.inv.meds > 0 &&
      (r >= RULES.decisions.healTrust || has(s, "Medic"))
    )
      opts.push({
        kind: "heal",
        p: o,
        v:
          (1 - o.hp / 100) * (r / 100) * RULES.decisions.heal +
          (has(s, "Medic") ? RULES.traits.Medic.heal : 0),
      });
    if (
      s.askCD <= 0 &&
      d < RULES.decisions.askRange &&
      s.inv.food === 0 &&
      s.hunger > RULES.decisions.askHunger &&
      o.inv.food > 0 &&
      r >= RULES.decisions.askTrust
    ) {
      if (remembers(s, o, "refused")) {
        actedOn(
          s,
          o,
          "noAsk",
          `${s.first} was hungry, but wouldn't ask ${o.first} for food. Not after last time.`,
          `Didn't ask ${o.first}. Not after last time.`,
        );
        continue;
      }
      opts.push({
        kind: "ask",
        p: o,
        v: (s.hunger / 100) * RULES.decisions.ask * (r / 100),
      });
    }
  }
  // shelter: home, or a trusted survivor's home if ours is overrun
  let shelter = hv,
    mv = null;
  // a child with no grown-up left in the family goes to the grown-up they trust most
  const orphan =
    child &&
    !G.S.some((o) => alive(o) && o.hh === s.hh && o.ageGroup !== "child");
  if (overrun(hv) || avoided(s, hv.cx, hv.cy) || orphan) {
    let bt = orphan ? RULES.body.orphanTrust : RULES.decisions.moveInTrust;
    for (const o of G.S)
      if (
        alive(o) &&
        o !== s &&
        o.home !== s.home &&
        !isChild(o) && // nobody moves in with a child; a child needs a grown-up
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
          Math.hypot(l.cx - s.x, l.cy - s.y) +
          zNear(l.cx, l.cy, 6) * RULES.decisions.shelterDanger;
        if (d < bd) {
          bd = d;
          shelter = l;
        }
      }
    }
  }
  // out in the open while things are bad, and the way back looks risky: get indoors nearby
  if (
    scared &&
    !mv &&
    !hereL(s) &&
    tripRisk(s, shelter) >= RULES.holeUp.stayRisk
  ) {
    let bd = 1e9,
      near = knock(s);
    if (near) bd = -1; // let in at a door: go there
    for (const l of G.L) {
      if (bd < 0) break;
      if (["field", "park", "place"].includes(l.kind) || !canUse(s, l))
        continue;
      if (s.noPath && s.noPath[l.id] > G.clock) continue;
      const d =
        Math.hypot(l.cx - s.x, l.cy - s.y) +
        (zInside(l) + zNear(l.cx, l.cy, 6)) * RULES.decisions.shelterDanger;
      if (d < bd) {
        bd = d;
        near = l;
      }
    }
    if (near && near !== shelter)
      opts.push({ kind: "shelter", b: near, v: RULES.holeUp.seekShelter });
  }
  // alone, and heard other survivors somewhere close: go and find them (sounds.js)
  const heardL = regroup(s);
  if (heardL && canUse(s, heardL))
    opts.push({ kind: "shelter", b: heardL, v: RULES.sounds.regroup });
  const fat = has(s, "Night owl") ? RULES.traits["Night owl"].rest : 1,
    restV =
      ((s.fatigue / 100) ** 2 * RULES.decisions.rest * fat +
        (bedtimeNow(s) ? RULES.decisions.restAtNight : 0)) *
      (s.hunger > RULES.decisions.starvingAt ||
      s.thirst > RULES.decisions.starvingAt
        ? RULES.decisions.restWhenStarving
        : 1);
  const sleeper = G.S.find(
      (o) =>
        alive(o) &&
        o !== s &&
        o.sleeping &&
        inL(o, shelter) &&
        rel(s, o).t >= RULES.decisions.guardTrust,
    ),
    guarded = G.S.some((o) => alive(o) && o.guarding && inL(o, shelter));
  if (
    kn === 2 &&
    night &&
    sleeper &&
    !guarded &&
    s.fatigue < RULES.decisions.guardTired
  )
    opts.push({
      kind: "guard",
      b: shelter,
      v:
        RULES.decisions.guard +
        (has(s, "Night owl") ? RULES.traits["Night owl"].guard : 0),
    });
  opts.push({ kind: mv ? "movein" : "rest", b: shelter, v: restV, mv });
  if (
    kn === 2 &&
    !s.evac &&
    s.home.kind !== "farmhouse" &&
    (zNear(s.home.cx, s.home.cy, 10) >= RULES.decisions.evacuateZombies ||
      overrun(s.home))
  ) {
    let f = null,
      bd = 1e9;
    for (const l of G.L)
      if (
        l.kind === "farmhouse" &&
        !overrun(l) &&
        zNear(l.cx, l.cy, 10) < RULES.decisions.evacuateFarmSafe
      ) {
        const d = Math.hypot(l.cx - s.x, l.cy - s.y);
        if (d < bd) {
          bd = d;
          f = l;
        }
      }
    if (f && bd > RULES.decisions.evacuateMinDistance && pickCar(s))
      opts.push({ kind: "evacuate", b: f, v: RULES.decisions.evacuate });
  }
  if (
    Math.hypot(hv.cx - s.x, hv.cy - s.y) < RULES.decisions.homeNear &&
    hv.furn &&
    hv.furn.length
  ) {
    const h = hour();
    opts.push({
      kind: "home",
      b: hv,
      act:
        h >= 19 || h < 7
          ? pick(["lounge", "lounge", "sit", "window", "read"])
          : pick(["sit", "cook", "lounge", "window", "wash", "read"]),
      v:
        h >= 17 && h < 22
          ? RULES.decisions.homeEvening
          : RULES.decisions.homeDay,
    });
  }
  // the fallback: wander about, or, while things are bad, keep an eye out from inside the haven
  if (scared && hereL(s) === hv)
    opts.push({ kind: "patrol", b: hv, v: RULES.decisions.patrol });
  else opts.push({ kind: "patrol", v: RULES.decisions.patrol });
  // going round to check on someone nobody has heard from (welfare.js)
  if (s.welfare) {
    const z = s.welfare;
    if (z.dead || z.type !== "z" || !z.home || kn === 2) s.welfare = null;
    else opts.push({ kind: "welfare", b: z.home, v: RULES.welfare.weight });
  }
  // the island in the lake (boats.js): a refuge the dead can't reach, for those who know of it and
  // can get a boat; once there, they can only leave if a boat is moored at the island
  if (G.LAKE) {
    const isle = hut();
    if (
      !s.isle &&
      scared &&
      kn >= 1 &&
      knowsIsland(s) &&
      boatAt("jetty") &&
      islandCrowd() < RULES.boats.room &&
      Math.hypot(boathouse().cx - s.x, boathouse().cy - s.y) <
        RULES.boats.considerWithin
    )
      opts.push({
        kind: "island",
        b: boathouse(),
        v:
          (RULES.boats.choose -
            Math.hypot(boathouse().cx - s.x, boathouse().cy - s.y) *
              RULES.boats.perTile) *
          (kn === 2 ? 1 : 0.6),
      });
    if (s.isle) {
      const here = (o) => (o.b ? o.b === isle : !o.p);
      opts.sort((a, b) => b.v - a.v);
      if (!here(opts[0])) {
        if (boatAt("island") && opts[0].v >= RULES.boats.leaveFor)
          opts.unshift({ kind: "ashore", v: opts[0].v });
        else {
          const i = opts.findIndex(here);
          if (i > 0) opts.unshift(opts.splice(i, 1)[0]);
        }
      }
    }
  }
  // everyday chores, at home or wherever they're holed up (chores.js)
  choreOptions(s, scared, opts);
  // fetching children from school, then getting them home (pickup.js)
  if (!child) {
    pickupOptions(s, scared, opts);
    pickupHome(s, hv, opts);
  }
  // leaving town early with the household (fleeing.js)
  const fo = fleeOption(s);
  if (fo === "follow") return;
  if (fo) opts.push(fo);
  // a rumour they believe: safety for the frightened, food for the hungry (rumours.js)
  if (!child) {
    const ro = rumourOption(
      s,
      scared,
      (s.hunger / 100) ** RULES.decisions.curve * RULES.decisions.food,
      s.inv.food < stock,
    );
    if (ro) opts.push(ro);
  }
  // under pressure the jumpy don't think straight: their choices go a bit wild (nerve)
  const muddle = panicMuddle(s);
  if (muddle > 0) for (const p of opts) p.v *= 1 + (random() * 2 - 1) * muddle;
  if (!s.isle) opts.sort((a, b) => b.v - a.v);
  const o = opts[0];
  if (far)
    ruled.push({
      what: `Go to ${far.l.name}`,
      why: `too far from ${far.dep.first}`,
      fear: false,
    });
  recordChoices(s, opts, ruled, scared, hv);
  // a family decision shaped by a child or elderly relative: not going that far from them
  if (
    far &&
    !SUPPLY.has(o.kind) &&
    !(dayNo() < (s.farDay ?? -99) + RULES.body.farLogDays)
  ) {
    s.farDay = dayNo();
    log(
      s,
      `${s.first} won't walk all the way to ${far.l.name}, not with ${far.dep.first} at home.`,
      0,
      "family",
    );
  }
  if (s.goal && (s.goal.kind === "carry" || busyWithCurtains(s))) return;
  const same =
    s.goal && s.goal.kind === o.kind && s.goal.b === o.b && s.goal.p === o.p;
  if (same && s.path && !o.p) return;
  s.goal = o;
  s.sleeping = false;
  s.drive = null;
  if (o.kind === "ashore") {
    const t = G.LAKE.isle[0];
    s.path =
      bfs(s.x, s.y, (c) => c === t, undefined, RULES.boats.walkReach) || [];
    s.status = "Heading down to the boat";
    return;
  }
  if (o.b) {
    const t =
      o.kind === "chore"
        ? furnSpot(o.b, ACT[o.act])
        : o.kind === "home"
          ? o.act === "window"
            ? windowSpot(o.b)
            : furnSpot(o.b, ACT[o.act])
          : o.kind === "work"
            ? furnSpot(o.b, ACT.work)
            : o.kind === "rest" || o.kind === "movein"
              ? sleepSpot(s, o.b)
              : o.kind === "guard" || o.kind === "patrol"
                ? windowSpot(o.b)
                : -1;
    s.path = farFrom(s, o.b)
      ? farSpotPath(s, o.b, t) || pathTo(s, o.b)
      : spotPath(s, t) || pathTo(s, o.b);
  } else if (o.p) s.path = pathToP(s, o.p);
  else if (o.tile != null)
    s.path = bfs(s.x, s.y, (c) => c === o.tile, undefined, 60); // a body outside (chores.js)
  else {
    const pr = RULES.decisions.patrolRange,
      gx = clamp(Math.floor(s.x + rnd(-pr, pr)), 1, W - 2),
      gy = clamp(Math.floor(s.y + rnd(-pr, pr)), 1, H - 2),
      gi = gy * W + gx;
    s.path = bfs(s.x, s.y, (c) => c === gi, undefined, pr * 2) || [];
  }
  if (!s.path) {
    if (o.b) {
      (s.noPath = s.noPath || {})[o.b.id] =
        G.clock + RULES.decisions.noPathRetry;
      diaryNoWay(s, o.b);
    }
    s.goal = null;
    s.thinkT = 0.5;
    return;
  }
  if (
    o.b &&
    o.kind !== "carry" &&
    Math.hypot(o.b.cx - s.x, o.b.cy - s.y) > RULES.decisions.driveOver &&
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
  s.rumGo = o.kind === "rumour" ? o.rid : null;
  if (o.kind === "pickup") pickupChosen(s, o);
  if (o.kind === "chore") choreChosen(s, o);
  s.status =
    o.kind === "evacuate"
      ? (s.fleeWith ? "Leaving town for " : "Evacuating to ") + o.b.name
      : o.kind === "rumour"
        ? `Making for ${o.b.name}, on the strength of a rumour`
        : o.kind === "pickup"
          ? `Fetching ${o.p2.first} from ${o.b.name}`
          : o.kind === "chore"
            ? JOBS[o.job].txt
            : GL[o.kind] +
              (o.p
                ? o.p.first
                  ? " " + o.p.first
                  : ""
                : o.b && o.kind !== "patrol"
                  ? " at " + o.b.name
                  : "");
  if (!same) diaryDecide(s, o);
  if (!same && o.kind !== "home" && random() < RULES.decisions.speakChance)
    say(
      s,
      pick(TH[o.kind]).replace(
        "{p}",
        o.kind === "movein" ? o.mv.first : o.p && !o.p.first ? "them" : tgt,
      ),
    );
  if (!same && o.p && o.kind === "help" && G.clock - (s.helpT || -99) > 25) {
    s.helpT = G.clock;
    if (remembers(s, o.p, "saved"))
      actedOn(
        s,
        o.p,
        "repay",
        `${s.first} ran to help ${o.p.first}, who once saved their life.`,
        `${o.p.first} saved me once. My turn.`,
        "resolve",
      );
    else log(s, `${s.first} ran to help ${o.p.first}.`, 1);
  }
  // recruit an escort for risky supply runs
  if (
    !same &&
    LOOT.includes(o.kind) &&
    !s.esc &&
    zNear(o.b.cx, o.b.cy, 9) >= RULES.decisions.escortWhenZombies
  ) {
    let bt = RULES.decisions.escortTrust,
      c = null;
    for (const q of G.S)
      if (
        alive(q) &&
        q !== s &&
        !q.sleeping &&
        !q.guarding &&
        !q.busy &&
        (!q.goal || ["patrol", "rest"].includes(q.goal.kind)) &&
        !grudge(q, s) &&
        q.fatigue < RULES.decisions.escortTired &&
        dist(q, s) < RULES.decisions.escortRange &&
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
      note(s, "escortAsked", { o: c, place: o.b.name });
      note(c, "escorting", { o: s, place: o.b.name });
    }
  }
}
function fled(s, z) {
  const near =
    s.dz &&
    G.clock - s.dz.t < RULES.decisions.fleeMemory &&
    Math.hypot(s.dz.x - z.x, s.dz.y - z.y) < RULES.decisions.fleeSameSpot;
  s.dz = { x: z.x, y: z.y, t: G.clock, n: near ? s.dz.n + 1 : 1 };
  s.fleeT = RULES.combat.keepRunningFor;
  diaryRan(s);
  // running for your life is loud (sounds.js)
  if (G.clock - (s.screamT || -99) > RULES.sounds.screamGap) {
    s.screamT = G.clock;
    sound(s.x, s.y, "scream", s);
  }
  if (
    s.dz.n === RULES.decisions.giveUpAfter &&
    Math.hypot(s.home.cx - z.x, s.home.cy - z.y) <
      RULES.decisions.avoidRadius &&
    G.clock - (s.gaveLog || -999) > 120
  ) {
    s.gaveLog = G.clock;
    log(
      s,
      `${s.first} gave up trying to get back to ${s.home.name} for now.`,
      1,
      "avoid",
    );
    note(s, "gaveUp", { place: s.home.name });
    say(s, "I can't get back in. Not with them there.");
  }
}
const avoided = (s, x, y) =>
  s.dz &&
  s.dz.n >= RULES.decisions.avoidAfter &&
  G.clock - s.dz.t < RULES.decisions.fleeMemory &&
  Math.hypot(s.dz.x - x, s.dz.y - y) < RULES.decisions.avoidRadius;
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
// Drawing the curtains is a job, not a switch: they walk to each window in turn (nearest first) and
// open or shut it, a moment at each. Then they get on with what they were doing.
function curtainJob(s, b, closed) {
  const left = curtainsToDo(b, closed);
  if (!left.length) return false;
  s.goal = {
    kind: "curtains",
    b,
    closed,
    left,
    until: G.clock + RULES.curtains.giveUpAfter,
  };
  const was = s.status,
    wasGoal = s.goal,
    wasPath = s.path,
    wasThink = s.thinkT;
  s.status = `${closed ? "Drawing" : "Opening"} the curtains at ${b.name}`;
  nextCurtain(s);
  // none of them could be reached: get on with whatever they were doing
  if (!s.goal) {
    s.status = was;
    s.goal = wasGoal;
    s.path = wasPath;
    s.thinkT = wasThink;
    return false;
  }
  return true;
}
function nextCurtain(s) {
  const g = s.goal;
  while (g.left.length) {
    g.left.sort(
      (a, c) =>
        Math.hypot((a % W) - s.x, Math.floor(a / W) - s.y) -
        Math.hypot((c % W) - s.x, Math.floor(c / W) - s.y),
    );
    const p = spotPath(s, besideWindow(g.b, g.left[0]));
    if (p) {
      s.path = p;
      return;
    }
    // can't get to that one: leave it be for a while rather than keep trying
    const w = G.WIN.get(g.left.shift());
    if (w) w.noReach = G.clock + RULES.curtains.retryAfter;
  }
  s.goal = null;
  s.path = null;
  s.thinkT = 0;
}
const busyWithCurtains = (s) =>
  s.goal && s.goal.kind === "curtains" && G.clock < s.goal.until;
function arrive(s) {
  const g = s.goal,
    b = g.b;
  diaryArrive(s, g);
  if (g.kind === "rumour" && rumourArrive(s, g)) return;
  if (g.kind === "pickup") return pickupArrive(s, g);
  if (g.kind === "chore") return choreArrive(s, g);
  if (g.kind === "welfare") {
    const z = s.welfare;
    s.welfare = null;
    s.goal = null;
    s.thinkT = 0;
    if (z)
      log(
        s,
        `${s.first} let themselves into ${b.name} to check on ${z.first}.`,
        1,
        "welfare",
      );
    return;
  }
  if (g.kind === "rest" || g.kind === "movein") {
    if (g.kind === "movein" && g.mv && alive(g.mv)) {
      s.home = b;
      s.haven = null;
      if (!(s.keys = s.keys || []).includes(b.id)) s.keys.push(b.id);
      trust(g.mv, s, RULES.trust.moveIn);
      log(
        s,
        `${s.first} moved in with ${g.mv.first} at ${b.name}.`,
        1,
        "movein",
      );
      note(s, "movedIn", { o: g.mv, place: b.name });
    }
    if (b === haven(s)) {
      const keep = RULES.needs.pocketsKeep,
        df = Math.max(0, s.inv.food - keep),
        dw = Math.max(0, s.inv.water - keep);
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
    // curtains first: they go round the windows before getting into bed
    if ((KNOW(s) >= 1 || darkness() > 0.5) && curtainJob(s, b, true)) return;
    s.sleeping = true;
    s.status = "Asleep at " + b.name;
    say(s, "Zzz…");
    return;
  }
  if (g.kind === "curtains") {
    const w = G.WIN.get(g.left.shift());
    if (w && w.curtain && !w.broken) w.closed = g.closed;
    nextCurtain(s);
    return;
  }
  if (g.kind === "guard") {
    if (curtainJob(s, b, true)) return;
    s.guarding = true;
    s.status = "On watch at " + b.name;
    return;
  }
  if (g.kind === "evacuate") {
    s.home = b;
    s.haven = null;
    s.evac = true;
    walkedIn(s, b);
    arrivedOut(s);
    if (!b.owner) b.owner = s;
    log(s, `The ${s.sur} household reached ${b.name}.`, 1, "evacuate");
    note(s, "evacuated", { place: b.name });
    s.goal = null;
    s.path = null;
    return;
  }
  if (g.kind === "work") {
    s.actT = rnd(...RULES.decisions.workFor);
    s.status = "Working at " + b.name;
    return;
  }
  if (g.kind === "home") {
    s.actT = rnd(...RULES.decisions.homeFor);
    s.status = ACTXT[g.act] || "At home";
    if (random() < RULES.decisions.homeRemarkChance)
      say(s, pick(ACTH[g.act] || ["Home."]));
    return;
  }
  if (g.kind === "visit") {
    s.goal = null;
    s.thinkT = rnd(...RULES.decisions.visitFor);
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
        report(RULES.radio.admitted.weight, RULES.radio.admitted.chance);
        log(
          s,
          `${s.first} took ${p.first} to the hospital. The staff admitted them for observation.`,
          1,
          "care",
        );
        note(s, "tookIn", { o: p, hosp: true });
        note(p, "admitted", { o: s });
        say(s, "They'll look after you here.");
      } else {
        log(s, `${s.first} put ${p.first} to bed at ${b.name}.`, 1, "care");
        note(s, "tookIn", { o: p, place: b.name });
        note(p, "putToBed", { o: s, place: b.name });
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
  if (g.kind === "shelter") {
    s.goal = null;
    s.thinkT = 0;
    return;
  }
  s.busy =
    g.kind === "fortify"
      ? RULES.searching.fortifyTime
      : RULES.searching.searchTime +
        RULES.itemSearch.openTime *
          toOpen(b, g.kind === "arm" ? "ammo" : g.kind) +
        // a locked front door to force first
        (RESK.has(b.kind) && !b.broken && access(s, b) === "break"
          ? RULES.keys.forceFront
          : 0);
  s.status =
    g.kind === "fortify" ? "Boarding up the doors" : "Searching " + b.name;
}
// left something behind because they couldn't carry any more
const LEFTWORD = {
  food: "food",
  water: "water",
  meds: "bandages",
  ammo: "ammunition",
  planks: "planks",
};
function carried(s, b, k) {
  log(
    s,
    `${s.first} had to leave ${LEFTWORD[k]} behind at ${b.name}: couldn't carry any more.`,
    0,
    "carry",
  );
  say(s, pick(["Can't carry any more.", "My arms are full.", "No room left."]));
}
function finish(s) {
  const g = s.goal,
    b = g.b,
    st = b.stock,
    field = b.kind === "field",
    m =
      (has(s, "Scavenger")
        ? RULES.traits.Scavenger.haul
        : field && has(s, "Farmer")
          ? RULES.traits.Farmer.harvest
          : 1) *
      skillMul(s, field ? "farming" : "scavenging") *
      pressureMul(s);
  let got = "",
    item = null,
    left = null;
  const finds = [];
  const take = (k, n) => {
    const want = Math.min(st[k], Math.round(n * m)),
      r = searchFor(s, b, k, want, () => capacity(s) - load(s)),
      q = r.got;
    if (r.left) left = left || k;
    for (const f of r.found) {
      const same = finds.find((x) => x.where === f.where);
      if (same)
        for (const id in f.items)
          same.items[id] = (same.items[id] || 0) + f.items[id];
      else finds.push(f);
    }
    if (q) item = item || k;
    if (q && k === "food" && st.food === 0) tookLast(s, b);
    return q;
  };
  if (
    RESK.has(b.kind) &&
    b !== s.home &&
    !b.broken &&
    access(s, b) === "break"
  ) {
    b.broken = true;
    noise(s.x, s.y, "breakIn", s);
    log(s, `${s.first} broke into ${b.name}.`, 0, "breakin");
    note(s, "brokeIn", { place: b.name });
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
    const q = take("food", RULES.searching.food),
      w = take("water", RULES.searching.foodWater);
    got = q ? `${q} food` + (w ? ` and ${w} water` : "") : "";
  }
  if (g.kind === "petfood") {
    const q = take("petfood", RULES.searching.food);
    got = q ? `${q} tins of dog food` : "";
  }
  if (g.kind === "water") {
    const q = take("water", RULES.searching.water);
    got = q ? `${q} water` : "";
  }
  if (g.kind === "meds") {
    const q = take("meds", RULES.searching.meds);
    got = q ? `${q} bandages` : "";
  }
  if (g.kind === "planks") {
    const q = take("planks", RULES.searching.planks);
    got = q ? `${q} planks` : "";
  }
  if (g.kind === "arm") {
    if (!s.gun && st.guns > 0) {
      st.guns--;
      s.gun = true;
      got = "a shotgun";
      finds.push({
        where: b.kind === "police" ? "in the armoury" : "in a gun cabinet",
        items: { shotgun: 1 },
      });
      note(s, "foundGun", { place: b.name });
    }
    const q = take("ammo", RULES.searching.ammo);
    if (q) got += (got ? " and " : "") + `${q} rounds`;
  }
  if (g.kind === "fortify") {
    s.inv.planks -= RULES.searching.planksPerJob;
    if (b.bar < 100) {
      b.bar = Math.min(
        100,
        b.bar +
          RULES.searching.doorBoard * skillMul(s, "carpentry") * pressureMul(s),
      );
      practise(s, "carpentry");
      log(s, `${s.first} boarded up the doors at ${b.name}.`, 0, "fortify");
      say(s, "That should hold them.");
    } else {
      const w = (b.win || [])
        .map((i) => G.WIN.get(i))
        .sort((p, q) => q.broken - p.broken || p.planks - q.planks)[0];
      if (w) {
        w.planks = Math.min(
          RULES.searching.windowPlanksMax,
          w.planks + RULES.searching.planksPerJob,
        );
        w.hp = w.planks * RULES.searching.windowPlankHp;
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
    practise(s, field ? "farming" : "scavenging");
    log(
      s,
      b.kind === "field"
        ? `${s.first} harvested ${got} at ${b.name}.`
        : `${s.first} found ${andList(
            finds.slice(0, 3).map((f) => `${listOf(f.items)} ${f.where}`),
          )} at ${b.name}.`,
    );
    say(s, `Got ${got}.`);
    if (left) carried(s, b, left);
  } else if (left) carried(s, b, left);
  else {
    say(s, `Nothing left at ${b.name}.`);
    diaryPickedClean(s, b);
    log(s, `${s.first} found ${b.name} picked clean.`);
  }
  const e = s.esc;
  if (
    e &&
    alive(e) &&
    dist(e, s) < RULES.decisions.escortClose &&
    item &&
    s.inv[item] > 0
  ) {
    s.inv[item]--;
    e.inv[item]++;
    trust(e, s, RULES.trust.escortHaulReceiver);
    trust(s, e, RULES.trust.escortHaulGiver);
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
  if (g.kind === "body") {
    searchBody(s, o);
    s.goal = null;
    s.path = null;
    return;
  }
  if (g.kind === "heal" && s.inv.meds > 0 && o.hp < 100) {
    bandage(s, o);
  }
  if (g.kind === "ask") {
    s.askCD = RULES.decisions.askAgainAfter;
    offer(o, s, "food", true);
  }
  if (g.kind === "check" && o.type === "z" && !o.dead) {
    say(s, "Sir? Can you hear me?");
    learn(s, RULES.awareness.checkOnSick);
    if (random() < P.bite / 100) {
      infect(s);
      log(
        s,
        `${s.first} tried to help a sick-looking stranger and was bitten.`,
        1,
        "check",
      );
    } else {
      s.hp -= RULES.zombies.checkOnSickHurt;
      log(
        s,
        `${s.first} tried to help a sick-looking stranger. It went for their throat. ${s.first} got away.`,
        1,
        "check",
      );
      note(s, "attacked");
      say(s, "It tried to bite me! What the hell?!");
    }
  }
  if (g.kind === "care" && o.type === "i" && !o.gone && !o.carer) {
    const hosp = G.L.find((l) => l.kind === "hospital"),
      fam = FAMILY.includes(rel(s, o).k);
    const home = o.bedL && o.bedL.kind !== "hospital" ? o.bedL : s.home;
    let dest =
      (fam && random() < RULES.decisions.careTakeHomeChance) ||
      !hosp ||
      overrun(hosp)
        ? home
        : hosp;
    // a stubborn patient takes some talking round (sickness.js)
    if (dest === hosp && !persuade(s, o)) dest = home;
    if (dest === o.bedL && inL(o, dest)) {
      o.cared = true;
      log(
        s,
        `${s.first} found ${o.first} feverish in bed at ${dest.name} and sat with them.`,
        1,
        "care",
      );
      note(o, "satWith", { o: s });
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
  curtainJob,
};
