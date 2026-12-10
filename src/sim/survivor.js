// Per-tick survivor update: needs, combat, fleeing, sleeping, following goals.
import { G } from "../state.js";
import { DT, TS, bid, clamp, dist, pick, rnd, ti } from "../core.js";
import { KNOW, learn } from "./awareness.js";
import { arrive, arrivePerson, dropGoal, finish, fled, think } from "./mind.js";
import { bfs, follow, inL, nearest, pathToP, slide } from "./movement.js";
import { alive, has, trust } from "./people.js";
import { credit, social, turn } from "./social.js";
import { darkness, log, say } from "./time.js";
import { boardS, carFree } from "./vehicles.js";
import { noise, setCurtains } from "./windows.js";

function survivor(s, night) {
  const dd = DT / TS;
  s.hunger = Math.min(100, s.hunger + dd * (s.sleeping ? 0.5 : 0.9));
  s.thirst = Math.min(100, s.thirst + dd * (s.sleeping ? 0.6 : 1.2));
  s.fatigue = s.sleeping
    ? Math.max(0, s.fatigue - dd * 5)
    : Math.min(
        100,
        s.fatigue + dd * (has(s, "Night owl") || s.guarding ? 0.5 : 0.75),
      );
  if (s.hunger >= 100 || s.thirst >= 100) {
    s.hp -= dd * 1.5;
    if (s.hp <= 0) {
      turn(s, "starved and rose again");
      return;
    }
  }
  if (s.hunger > 55 && s.inv.food > 0) {
    s.inv.food--;
    s.hunger = Math.max(0, s.hunger - 55);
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
  if (s.thirst > 55 && s.inv.water > 0) {
    s.inv.water--;
    s.thirst = Math.max(0, s.thirst - 60);
  }
  if (s.hp < 60 && s.inv.meds > 0) {
    s.inv.meds--;
    s.hp = Math.min(100, s.hp + (has(s, "Medic") ? 55 : 35));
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
  if (s.thT > 0) s.thT -= DT;
  s.cd -= DT;
  s.shareCD -= DT;
  s.askCD -= DT;
  s.socT -= DT;
  if (s.socT <= 0 && !s.sleeping) {
    s.socT = 1;
    social(s);
  }
  const sight = night ? (has(s, "Night owl") || s.guarding ? 6 : 4.5) : 7,
    n = nearest(s, sight, (b) => b.type === "z");
  s.fear = clamp(s.fear + (n ? 30 : -6) * DT, 0, 100);
  const kn = KNOW(s);
  if (n && kn < 2) {
    const z = n[0],
      d = n[1];
    if (s.sleeping && d < 3) {
      s.sleeping = false;
      s.goal = null;
      say(s, "Who are you? Get out of my house!");
    }
    if (kn === 1 && s.gun && s.inv.ammo > 0 && d < 2.5 && s.cd <= 0) {
      s.cd = 0.9;
      s.inv.ammo--;
      noise(s.x, s.y, 14);
      G.shots.push({ x1: s.x, y1: s.y, x2: z.x, y2: z.y, l: 0.2 });
      if (Math.random() < 0.5) {
        z.dead = true;
        G.kills++;
        s.kills++;
        credit(s, z);
        learn(s, 20);
      }
    }
    const fl = kn === 1 ? 4 : 1.1;
    if (d < fl && !s.busy && !(s.goal && s.goal.kind === "check")) {
      s.a = Math.atan2(s.y - z.y, s.x - z.x) + rnd(-0.4, 0.4);
      slide(s, has(s, "Athlete") ? 3 : 2.4);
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
    if (kn === 0 && s.thT <= 0 && Math.random() < 0.01)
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
    if (s.guarding) {
      let woke = 0;
      for (const o of G.S)
        if (alive(o) && o.sleeping && inL(o, s.goal.b)) {
          o.sleeping = false;
          o.goal = null;
          trust(o, s, 5);
          woke++;
        }
      if (woke) {
        log(s, `${s.first} raised the alarm at ${s.goal.b.name}.`, 1, "alarm");
        say(s, "Up! Everyone up! They’re here!");
      }
    }
    if (s.sleeping && d < 4) {
      s.sleeping = false;
      s.goal = null;
      say(s, "Something woke me. They're here!");
    }
    if (s.gun && s.inv.ammo > 0 && s.cd <= 0) {
      s.cd = has(s, "Brave") ? 0.6 : 0.85;
      s.inv.ammo--;
      noise(s.x, s.y, 14);
      G.shots.push({ x1: s.x, y1: s.y, x2: z.x, y2: z.y, l: 0.2 });
      if (
        Math.random() <
        (night ? 0.4 : 0.65) + (has(s, "Ex-cop") ? 0.15 : 0)
      ) {
        z.dead = true;
        G.kills++;
        s.kills++;
        credit(s, z);
      }
      if (!s.inv.ammo) {
        say(s, "I'm out of ammo!");
        log(s, `${s.first} ran out of ammo.`);
      }
    } else if (d < 0.9 && s.cd <= 0) {
      s.cd = 0.8;
      if (Math.random() < (has(s, "Brave") ? 0.45 : 0.22)) {
        z.dead = true;
        G.kills++;
        s.kills++;
        credit(s, z);
        say(s, "Got one with my bare hands!");
      }
    }
    const flee = !s.gun || !s.inv.ammo ? (has(s, "Cowardly") ? 6 : 3.5) : 2;
    if (d < flee && !s.busy && !(s.goal && s.goal.kind === "help" && d > 1.5)) {
      s.a = Math.atan2(s.y - z.y, s.x - z.x) + rnd(-0.4, 0.4);
      slide(s, has(s, "Athlete") ? 3 : 2.4);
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
    slide(s, has(s, "Athlete") ? 2.6 : 2);
    s.status = "Running!";
    return;
  }
  if (s.sleeping) {
    if ((s.fatigue < 5 && darkness() < 0.5) || s.hunger > 85 || s.thirst > 85) {
      s.sleeping = false;
      s.goal = null;
      say(s, "Morning. Or close enough.");
      if (KNOW(s) < 2 && darkness() < 0.3 && Math.random() < 0.7) {
        const l = G.L[bid[ti(s)]];
        if (l) setCurtains(l, false);
      }
    }
    return;
  }
  if (s.guarding) {
    if (s.fatigue > 85 || darkness() < 0.3) {
      s.guarding = false;
      const b = s.goal.b;
      let n2 = 0;
      for (const o of G.S)
        if (alive(o) && o.sleeping && inL(o, b)) {
          trust(o, s, 8);
          n2++;
        }
      if (n2) s.st.watch++;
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
    if (s.busy <= 0) finish(s);
    return;
  }
  if (s.goal && s.goal.kind === "escort") {
    const l = s.lead;
    if (
      !l ||
      !alive(l) ||
      (!l.goal && !l.busy) ||
      s.hunger > 85 ||
      s.thirst > 85 ||
      s.hp < 40
    ) {
      if (l && l.esc === s) l.esc = null;
      s.lead = null;
      s.goal = null;
    } else {
      s.repT -= DT;
      if (s.repT <= 0) {
        s.repT = 1.2;
        s.path = pathToP(s, l);
      }
      if (dist(s, l) > 1.8) follow(s, l.busy ? 1.3 : 1.5);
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
        follow(s, 1.4);
        return;
      }
      s.drive = null;
    }
  }
  if (s.actT > 0) {
    s.actT -= DT;
    if (s.goal && s.goal.act === "lounge")
      s.fear = Math.max(0, s.fear - DT * 4);
    if (s.actT <= 0) {
      s.goal = null;
      s.thinkT = 0;
    }
    return;
  }
  s.thinkT -= DT;
  if ((s.thinkT <= 0 || !s.goal) && !(s.goal && s.goal.kind === "carry")) {
    s.thinkT = 3;
    think(s);
  }
  if (s.goal) {
    const gp = s.goal.p,
      ok =
        !gp ||
        (s.goal.kind === "check"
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
      (s.goal.kind === "carry" ? 1.25 : has(s, "Athlete") ? 1.6 : 1.3) *
        (night ? 0.85 : 1),
    );
    if (done && s.goal.b && inL(s, s.goal.b)) arrive(s);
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
