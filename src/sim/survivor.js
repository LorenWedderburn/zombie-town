// Per-tick survivor update: needs, combat, fleeing, sleeping, following goals.
import { lingerTick } from "./lingering.js";
import { ateAt, choreArrive } from "./chores.js";
import { corpseSight } from "./dead.js";
import {
  fearMul,
  fleeBravery,
  freezes,
  practise,
  pressureMul,
  skillMul,
  steadyMul,
} from "./character.js";
import { weaponMul, wearWeapon } from "./weapons.js";
import { weapon } from "./items.js";
import { G } from "../state.js";
import { DT, TS, bid, clamp, dist, pick, rnd, ti } from "../core.js";
import { KNOW, learn } from "./awareness.js";
import {
  arrive,
  arrivePerson,
  curtainJob,
  dropGoal,
  finish,
  fled,
  think,
} from "./mind.js";
import {
  bfs,
  follow,
  inL,
  nearest,
  pathToP,
  slide,
  steer,
  zNear,
} from "./movement.js";
import { alive, has, trust } from "./people.js";
import { credit, social, turn } from "./social.js";
import { darkness, log, say } from "./time.js";
import { note } from "./journal.js";
import {
  crowd,
  fearRate,
  firstLook,
  fleeAt,
  missingTick,
} from "./encounters.js";
import { boardS, carFree } from "./vehicles.js";
import { noise } from "./windows.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { downMul } from "./lifecycle.js";
import { diaryEat } from "./diary.js";
import { fleeMul, shotMul, walkMul } from "./amputation.js";
import {
  fightMul,
  healMul,
  runPace,
  starveMul,
  tireMul,
  walkPace,
} from "./body.js";
import { sleepTick, slept, stirs } from "./sleep.js";
import { pinnedTick, rescueTick } from "./mauling.js";
import { believes } from "./knowledge.js";
import { remember } from "./memories.js";
import { boatGoal, rowTick } from "./boats.js";
import { hideNow, hideTick } from "./hiding.js";

// Running away: straight on if they can; with a wall or fence in the way, along it (movement.js
// steer). Boxed in with nowhere to go, they stop running and think again instead of standing there
// "running" on the spot.
function runOn(s, sp) {
  const x = s.x,
    y = s.y;
  slide(s, sp);
  if (Math.abs(s.x - x) + Math.abs(s.y - y) > sp * DT * 0.2) return;
  steer(s, sp);
  if (Math.abs(s.x - x) + Math.abs(s.y - y) > sp * DT * 0.2) return;
  s.fleeT = 0;
  s.status = "Cornered";
}
function survivor(s, night) {
  const dd = DT / TS;
  s.hunger = Math.min(
    100,
    s.hunger +
      dd * (s.sleeping ? RULES.needs.hungerAsleep : RULES.needs.hungerAwake),
  );
  s.thirst = Math.min(
    100,
    s.thirst +
      dd * (s.sleeping ? RULES.needs.thirstAsleep : RULES.needs.thirstAwake),
  );
  s.fatigue = s.sleeping
    ? Math.max(0, s.fatigue - dd * RULES.needs.rest)
    : Math.min(
        100,
        s.fatigue +
          dd *
            (has(s, "Night owl")
              ? RULES.traits["Night owl"].tire
              : s.guarding
                ? RULES.needs.tireOnWatch
                : RULES.needs.tire) *
            tireMul(s),
      );
  if (s.hunger >= 100 || s.thirst >= 100) {
    s.hp -= dd * RULES.needs.starveDamage * starveMul(s);
    if (s.hp <= 0) {
      turn(s, "starved and rose again");
      return;
    }
  }
  if (s.hunger > RULES.needs.eatAt && s.inv.food > 0) {
    s.inv.food--;
    s.hunger = Math.max(0, s.hunger - RULES.needs.eatAmount);
    ateAt(s); // a dirty plate, if they're at home (chores.js)
    diaryEat(s);
    if (s.thT <= 0)
      say(
        s,
        pick([
          "Cold beans. Delicious.",
          "Eating while I can.",
          "That hit the spot.",
        ]),
      );
  }
  // nothing else left: the dog food in the cupboard
  if (s.hunger > RULES.petFoodHunger && s.inv.food === 0 && s.inv.petfood > 0) {
    s.inv.petfood--;
    s.hunger = Math.max(0, s.hunger - RULES.needs.eatAmount);
    log(
      s,
      `${s.first} ate a tin of dog food. It had come to that.`,
      0,
      "petfood",
    );
    say(s, "Don't look at me like that.");
  }
  if (s.thirst > RULES.needs.drinkAt && s.inv.water > 0) {
    s.inv.water--;
    s.thirst = Math.max(0, s.thirst - RULES.needs.drinkAmount);
  }
  if (s.hp < RULES.healing.selfHealBelow && s.inv.meds > 0) {
    s.inv.meds--;
    s.hp = Math.min(
      100,
      s.hp +
        (has(s, "Medic") ? RULES.traits.Medic.bandage : RULES.healing.bandage) *
          healMul(s) *
          skillMul(s, "medicine") *
          pressureMul(s),
    );
    practise(s, "medicine");
    say(s, "Patched myself up.");
  }
  if (s.inCar) {
    if (s.thT > 0) s.thT -= DT;
    const v = s.inCar;
    s.status =
      v.driver === s
        ? "Driving" + (v.dest ? " to " + v.dest.name : "")
        : "Riding with " + v.driver.first;
    return;
  }
  // held down by the dead, or running in to pull someone out (mauling.js)
  if (pinnedTick(s)) return;
  if (s.type !== "s") return;
  // out on the lake in a rowing boat (boats.js)
  if (rowTick(s)) {
    if (s.thT > 0) s.thT -= DT;
    return;
  }
  if (rescueTick(s)) return;
  if (s.thT > 0) s.thT -= DT;
  sleepTick(s, DT); // habits that get them up in the night (sleep.js)
  lingerTick(s); // big moments come back to them (lingering.js)
  s.cd -= DT;
  s.shareCD -= DT;
  s.askCD -= DT;
  s.socT -= DT;
  if (s.socT <= 0 && !s.sleeping) {
    s.socT = RULES.social.checkEvery;
    social(s);
  }
  const sight = night
      ? has(s, "Night owl")
        ? RULES.traits["Night owl"].sightNight
        : s.guarding
          ? RULES.combat.sightOnWatch
          : RULES.combat.sightNight
      : RULES.combat.sightDay,
    seen = nearest(
      s,
      sight,
      // a child is small: they only notice one closer in (lifecycle.js)
      (b) =>
        b.type === "z" &&
        (!b.small ||
          (b.x - s.x) ** 2 + (b.y - s.y) ** 2 <
            (sight * RULES.lifecycle.childSeen) ** 2),
      true, // only the dead: search the zombie grid (movement.js)
    ),
    // asleep, they only notice it if they wake (sleep.js)
    n = seen && s.sleeping && !stirs(s, seen[1], DT) ? null : seen;
  corpseSight(s, sight); // someone torn apart, lying in sight (dead.js)
  const kn = KNOW(s);
  if (n) s.zSeenT = G.clock; // when they last saw one of the dead (see holing-up.js)
  // how many of the dead are in sight: a lone figure is confusing, a group is alarming
  const count = n && kn < 2 ? crowd(s, sight) : 1;
  s.fear = clamp(
    s.fear +
      (n
        ? RULES.fear.rise * fearRate(s, kn, count) * fearMul(s)
        : -RULES.fear.fall) *
        DT,
    0,
    100,
  );
  missingTick(s);
  if (!n) s.conf = null;
  // frozen with fear: rooted to the spot, whatever is coming
  if (s.frozen > 0) {
    s.frozen -= DT;
    s.status = "Frozen";
    if (s.thT <= 0) say(s, pick(["I can't... I can't move.", "No, no, no..."]));
    return;
  }
  // hidden in a wardrobe, under a bed...: keeping still until it's quiet (hiding.js)
  if (s.hiding && hideTick(s, n)) return;
  // the first sight of someone: maybe confusion, not flight (see encounters.js)
  if (n && firstLook(s, n, kn)) return;
  if (n && kn < 2) {
    const z = n[0],
      d = n[1];
    if (s.sleeping && d < RULES.combat.wakeUnawareWithin) {
      s.sleeping = false;
      s.goal = null;
      say(s, "Who are you? Get out of my house!");
    }
    if (
      kn === 1 &&
      s.gun &&
      s.inv.ammo > 0 &&
      d < RULES.combat.panicShotRange &&
      s.cd <= 0
    ) {
      s.cd = RULES.combat.panicShotGap;
      s.inv.ammo--;
      noise(s.x, s.y, "gun", s);
      G.shots.push({ x1: s.x, y1: s.y, x2: z.x, y2: z.y, l: 0.2 });
      if (
        random() <
        RULES.combat.panicShotHit *
          shotMul(s) *
          steadyMul(s) *
          downMul(z, false)
      ) {
        z.dead = true;
        G.kills++;
        G.killsGun++;
        s.kills++;
        credit(s, z);
        learn(s, RULES.combat.panicKillLearn);
      }
    }
    const fl = fleeAt(kn, count) * fleeBravery(s);
    if (d < fl && !s.busy && !(s.goal && s.goal.kind === "check")) {
      if (hideNow(s, z, kn)) return;
      if (freezes(s)) return;
      s.a = Math.atan2(s.y - z.y, s.x - z.x) + rnd(-0.4, 0.4);
      runOn(
        s,
        (has(s, "Athlete")
          ? RULES.traits.Athlete.fleeSpeed
          : RULES.combat.fleeSpeed) *
          fleeMul(s) *
          runPace(s),
      );
      dropGoal(s);
      fled(s, z);
      s.status = "Running!";
      if (s.thT <= 0)
        say(
          s,
          kn
            ? pick(["Something's very wrong with them.", "Stay back!"])
            : pick([
                "Get off me! What's wrong with you?!",
                "Are you drunk?! Back off!",
              ]),
        );
      return;
    }
    if (kn === 0 && s.thT <= 0 && random() < RULES.combat.unawareRemarkChance)
      say(
        s,
        pick([
          "That person looks really sick.",
          "Is that guy drunk?",
          "Someone should call an ambulance.",
        ]),
      );
  }
  if (n && kn === 2) {
    const z = n[0],
      d = n[1];
    if (s.guarding && s.goal && s.goal.b) {
      let woke = 0;
      for (const o of G.S)
        if (alive(o) && o.sleeping && inL(o, s.goal.b)) {
          o.sleeping = false;
          o.goal = null;
          trust(o, s, RULES.trust.alarm);
          woke++;
        }
      if (woke) {
        log(s, `${s.first} raised the alarm at ${s.goal.b.name}.`, 1, "alarm");
        for (const o of G.S)
          if (alive(o) && o !== s && inL(o, s.goal.b) && !o.sleeping)
            note(o, "alarm", { o: s });
        say(s, "Up! Everyone up! They’re here!");
      }
    }
    if (s.sleeping && d < RULES.combat.wakeAwareWithin) {
      s.sleeping = false;
      s.goal = null;
      say(s, "Something woke me. They're here!");
    }
    if (s.gun && s.inv.ammo > 0 && s.cd <= 0) {
      s.cd = has(s, "Brave")
        ? RULES.traits.Brave.shotGap
        : RULES.combat.shotGap;
      s.inv.ammo--;
      noise(s.x, s.y, "gun", s);
      G.shots.push({ x1: s.x, y1: s.y, x2: z.x, y2: z.y, l: 0.2 });
      if (
        random() <
        ((night ? RULES.combat.shotHitNight : RULES.combat.shotHitDay) +
          (has(s, "Ex-cop") ? RULES.traits["Ex-cop"].shotHit : 0) +
          (believes(s, "head") ? RULES.knowledge.headShot : 0)) *
          shotMul(s) *
          steadyMul(s) *
          skillMul(s, "firearms") *
          downMul(z, false)
      ) {
        practise(s, "firearms");
        z.dead = true;
        G.kills++;
        G.killsGun++;
        s.kills++;
        credit(s, z);
      }
      if (!s.inv.ammo) {
        say(s, "I'm out of ammo!");
        log(s, `${s.first} ran out of ammo.`);
        note(s, "outOfAmmo");
      }
    } else if (d < RULES.combat.punchRange && s.cd <= 0) {
      s.cd = RULES.combat.punchGap;
      const armed = weapon(s);
      if (
        random() <
        (has(s, "Brave")
          ? RULES.traits.Brave.punchKill
          : RULES.combat.punchKill) *
          fightMul(s) *
          steadyMul(s) *
          weaponMul(s) *
          skillMul(s, "melee") *
          downMul(z, true) *
          (believes(s, "head")
            ? RULES.knowledge.headPunch
            : believes(s, "body")
              ? RULES.knowledge.bodyPunch
              : 1)
      ) {
        z.dead = true;
        G.kills++;
        s.kills++;
        credit(s, z);
        G.killsMelee++;
        practise(s, "melee", 2);
        say(s, armed ? "Got one!" : "Got one with my bare hands!");
      }
      wearWeapon(s);
    }
    const flee =
      !s.gun || !s.inv.ammo
        ? has(s, "Cowardly")
          ? RULES.traits.Cowardly.fleeUnarmed
          : RULES.combat.fleeUnarmed
        : RULES.combat.fleeArmed;
    if (
      d < flee * fleeBravery(s) &&
      !s.busy &&
      !(s.goal && s.goal.kind === "help" && d > RULES.combat.helpHoldGround)
    ) {
      if (hideNow(s, z, kn)) return;
      if (freezes(s)) return;
      s.a = Math.atan2(s.y - z.y, s.x - z.x) + rnd(-0.4, 0.4);
      runOn(
        s,
        (has(s, "Athlete")
          ? RULES.traits.Athlete.fleeSpeed
          : RULES.combat.fleeSpeed) *
          fleeMul(s) *
          runPace(s),
      );
      fled(s, z);
      if (s.goal && s.goal.kind !== "escort") dropGoal(s);
      s.path = null;
      s.sleeping = false;
      s.guarding = false;
      s.status = "Running!";
      if (s.thT <= 0)
        say(s, pick(["Too close!", "Run, run, run!", "Get away from me!"]));
      return;
    }
  }
  if (s.fleeT > 0) {
    s.fleeT -= DT;
    runOn(
      s,
      (has(s, "Athlete")
        ? RULES.traits.Athlete.keepRunningSpeed
        : RULES.combat.keepRunningSpeed) * runPace(s),
    );
    s.status = "Running!";
    return;
  }
  if (s.sleeping) {
    if (
      (s.fatigue < RULES.needs.wakeRested && slept(s)) ||
      s.hunger > RULES.needs.wakeDesperate ||
      s.thirst > RULES.needs.wakeDesperate
    ) {
      s.sleeping = false;
      s.goal = null;
      say(s, "Morning. Or close enough.");
      if (
        KNOW(s) < 2 &&
        darkness() < 0.3 &&
        random() < RULES.needs.openCurtainsChance
      ) {
        const l = G.L[bid[ti(s)]];
        if (l) curtainJob(s, l, false);
      }
    }
    return;
  }
  if (s.guarding) {
    if (s.fatigue > RULES.decisions.guardUntilTired || darkness() < 0.3) {
      s.guarding = false;
      // their goal may have been dropped during the night; then there's no house to credit the watch to
      const b = s.goal && s.goal.b;
      let n2 = 0;
      if (b)
        for (const o of G.S)
          if (alive(o) && o.sleeping && inL(o, b)) {
            trust(o, s, RULES.trust.watch);
            remember(o, s, "watched");
            n2++;
          }
      if (n2) s.st.watch++;
      if (n2) note(s, "watch", { place: b.name });
      if (n2)
        log(
          s,
          `${s.first} kept watch over ${b.name} through the night.`,
          1,
          "watch",
        );
      s.goal = null;
    }
    return;
  }
  if (s.busy > 0) {
    s.busy -= DT;
    // the goal can be dropped mid-task (fear, a rescue, a memory), in which case there's nothing to finish
    if (s.busy <= 0 && s.goal) finish(s);
    return;
  }
  if (s.goal && s.goal.kind === "escort") {
    const l = s.lead;
    if (
      !l ||
      !alive(l) ||
      (!l.goal &&
        !l.busy &&
        l.fetched !== s &&
        !(s.fleeWith === l && l.fleeTo)) ||
      s.hunger > RULES.decisions.escortGiveUpHunger ||
      s.thirst > RULES.decisions.escortGiveUpHunger ||
      s.hp < RULES.decisions.escortGiveUpHealth
    ) {
      if (l && l.esc === s) l.esc = null;
      // walking off while the person you're covering is still out there among the dead
      if (l && alive(l) && (l.goal || l.busy) && zNear(l.x, l.y, 6) > 0) {
        remember(l, s, "abandoned");
        log(
          s,
          `${s.first} left ${l.first} to finish the run alone.`,
          1,
          "abandon",
        );
      }
      s.lead = null;
      s.goal = null;
    } else {
      s.repT -= DT;
      if (s.repT <= 0) {
        s.repT = 1.2;
        s.path = pathToP(s, l);
      }
      if (dist(s, l) > 1.8)
        follow(
          s,
          l.busy ? RULES.walking.escortWaitingBusy : RULES.walking.escortKeepUp,
        );
      return;
    }
  }
  if (s.drive) {
    const v = s.drive.v;
    if (!carFree(v) || !s.goal || !s.goal.b) s.drive = null;
    else if (dist(s, v) < 1.4) {
      if (boardS(s, v)) return;
      s.drive = null;
    } else {
      if (!s.path || !s.path.length) {
        const vt = ti(v);
        s.path = bfs(s.x, s.y, (c) => c === vt);
      }
      if (s.path) {
        s.status =
          "Heading to a " + (v.kind === "police" ? "police car" : v.kind);
        follow(s, RULES.walking.toCar);
        return;
      }
      s.drive = null;
    }
  }
  if (s.actT > 0) {
    s.actT -= DT;
    if (s.goal && s.goal.act === "lounge")
      s.fear = Math.max(0, s.fear - DT * RULES.fear.loungeCalm);
    if (s.actT <= 0) {
      s.goal = null;
      s.thinkT = 0;
    }
    return;
  }
  s.thinkT -= DT;
  if (
    (s.thinkT <= 0 || !s.goal) &&
    !(s.goal && s.goal.kind === "carry") &&
    !(s.goal && s.goal.kind === "curtains" && G.clock < s.goal.until)
  ) {
    s.thinkT = RULES.decisions.thinkEvery;
    think(s);
  }
  if (s.goal) {
    const gp = s.goal.p,
      ok =
        !gp ||
        (s.goal.kind === "body"
          ? !gp.empty
          : s.goal.kind === "check"
            ? gp.type === "z" && !gp.dead
            : s.goal.kind === "care"
              ? gp.type === "i" && !gp.gone && !gp.carer
              : alive(gp));
    if (!ok) {
      s.goal = null;
      return;
    }
    if (s.goal.p && dist(s, s.goal.p) < 1.6) {
      arrivePerson(s);
      return;
    }
    const done = follow(
      s,
      (s.goal.kind === "carry"
        ? RULES.walking.carrying
        : has(s, "Athlete")
          ? RULES.traits.Athlete.walk
          : RULES.walking.survivor) *
        (night ? RULES.walking.nightSlowdown : 1) *
        walkMul(s) *
        walkPace(s),
    );
    if (done && boatGoal(s)) return;
    if (done && s.goal.kind === "chore" && !s.goal.b) choreArrive(s, s.goal);
    else if (done && s.goal.b && inL(s, s.goal.b)) arrive(s);
    else if (done && s.goal.p) s.thinkT = 0.4;
    else if (done) {
      s.path = null;
      s.goal = null;
    }
  }
  s.stuckT += DT;
  if (s.stuckT > 2) {
    if (
      Math.hypot(s.x - s.lx, s.y - s.ly) < 0.3 &&
      s.goal &&
      !s.busy &&
      s.goal.kind !== "visit"
    )
      dropGoal(s);
    s.lx = s.x;
    s.ly = s.y;
    s.stuckT = 0;
  }
}

export { survivor };
