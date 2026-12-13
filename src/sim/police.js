// Police officers: arrests while unaware, lethal force once they know.
import { G } from "../state.js";
import { DT, TS, dist, pick, rnd, ti } from "../core.js";
import { P } from "../settings.js";
import { report, witness } from "./awareness.js";
import {
  bfs,
  bounce,
  flowStep,
  follow,
  inL,
  inside,
  nearest,
  pathTo,
  slide,
  solid,
} from "./movement.js";
import { log } from "./time.js";
import { officerWelfare } from "./welfare.js";
import { TR, board, carFree } from "./vehicles.js";
import { noise } from "./windows.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { biteMul, downMul } from "./lifecycle.js";

// A prisoner locked in the cells at the police station. They stay shut in their cell, unable to reach
// anyone, until the cells give way (see step.js). Someone shut in at home is a different matter: they
// can roam their own house.
const inCells = (z) => !!z.jail && z.jail.kind === "police";

// o.cd (time until the next arrest attempt or shot) ticks down in step.js, like everyone else's.
function officer(o, night) {
  if (o.held) {
    const z = o.held;
    if (z.dead || z.type !== "z") {
      o.held = null;
    } else {
      z.x = o.x - Math.cos(o.a) * 0.6;
      z.y = o.y - Math.sin(o.a) * 0.6;
      if (solid(z.x, z.y)) {
        z.x = o.x;
        z.y = o.y;
      }
      if (random() < DT * RULES.police.escapeRate) {
        z.held = null;
        o.held = null;
        if (random() < P.bite / 100) {
          o.type = "i";
          o.wasCop = true;
          o.t = rnd(...RULES.infection.civilianTurn) * TS * biteMul();
          log(
            null,
            `${o.pname}'s prisoner broke free and bit them.`,
            0,
            "bite",
          );
          witness(o.x, o.y, RULES.awareness.seeBite);
        } else log(null, `${o.pname}'s prisoner broke free.`);
        return;
      }
      if (inL(o, o.st)) {
        report(RULES.radio.arrest.weight, RULES.radio.arrest.chance);
        z.held = null;
        z.jail = o.st;
        const [x, y] = inside(o.st);
        z.x = x;
        z.y = y;
        o.held = null;
        const n = G.ag.filter((a) => a.jail === o.st && a.type === "z").length;
        log(
          null,
          `${o.pname} locked a violent suspect in the cells at the police station (${n} held).`,
          0,
          "arrest",
        );
        return;
      }
      if (!flowStep(o, o.st, RULES.police.walk)) {
        o.repT -= DT;
        if (o.repT <= 0 || !o.path) {
          o.repT = 2;
          o.path = pathTo(o, o.st);
        }
        follow(o, RULES.police.walk);
      }
      return;
    }
  }
  const n = nearest(
    o,
    night ? RULES.police.sightNight : RULES.police.sightDay,
    (b) => b.type === "z" && !b.jail && !b.held,
  );
  if (n) {
    const z = n[0],
      d = n[1];
    if (o.aware) {
      if (o.cd <= 0) {
        o.cd = RULES.police.shotGap;
        noise(o.x, o.y, "gun");
        G.shots.push({ x1: o.x, y1: o.y, x2: z.x, y2: z.y, l: 0.2 });
        if (random() < RULES.police.shotHit * downMul(z, false)) {
          z.dead = true;
          G.kills++;
          witness(z.x, z.y, RULES.awareness.seePoliceShoot);
          report(
            RULES.radio.policeShooting.weight,
            RULES.radio.policeShooting.chance,
          );
        }
      }
      if (d < RULES.police.backOff) {
        o.a = Math.atan2(o.y - z.y, o.x - z.x);
        slide(o, RULES.police.backOffSpeed);
      }
      return;
    }
    if (d > RULES.police.arrestRange) {
      o.a = Math.atan2(z.y - o.y, z.x - o.x);
      slide(o, RULES.police.approachSpeed);
      return;
    }
    if (o.cd <= 0) {
      o.cd = RULES.police.arrestGap;
      if (random() < RULES.police.arrestChance) {
        z.held = o;
        o.held = z;
        o.path = null;
      }
    }
    return;
  }
  // asked to look in on someone nobody has seen (welfare.js)
  if (officerWelfare(o)) return;
  o.patrolT -= DT;
  if (o.car && carFree(o.car) && o.patrolT <= 0 && TR.length) {
    if (dist(o, o.car) < 1.4) {
      if (
        !board(
          o,
          o.car,
          null,
          random() < RULES.police.returnToStation ? o.st.park : pick(TR),
        )
      )
        o.patrolT = RULES.police.retryCar;
    } else {
      o.repT -= DT;
      if (o.repT <= 0 || !o.path) {
        o.repT = 2;
        const vt = ti(o.car);
        o.path = bfs(o.x, o.y, (c) => c === vt);
      }
      if (o.path) follow(o, RULES.police.toCar);
      else o.patrolT = RULES.police.retryWalk;
    }
    return;
  }
  if (
    !o.car &&
    Math.hypot(o.x - o.st.cx, o.y - o.st.cy) > RULES.police.stayNear
  ) {
    if (!flowStep(o, o.st, RULES.police.walk)) {
      o.repT -= DT;
      if (o.repT <= 0 || !o.path) {
        o.repT = 3;
        o.path = pathTo(o, o.st);
      }
      follow(o, RULES.police.walk);
    }
  } else {
    o.a += rnd(-1, 1) * DT * 2.5;
    bounce(o, RULES.police.wander);
  }
}

export { inCells, officer };
