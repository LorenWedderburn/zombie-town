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
import { TR, board, carFree } from "./vehicles.js";
import { noise } from "./windows.js";
import { random } from "../rng.js";

function officer(o, night) {
  o.cd -= DT;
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
      if (random() < DT * 0.08) {
        z.held = null;
        o.held = null;
        if (random() < P.bite / 100) {
          o.type = "i";
          o.t = rnd(15, 25) * TS;
          log(
            null,
            `${o.pname}'s prisoner broke free and bit them.`,
            0,
            "bite",
          );
          witness(o.x, o.y, 20);
        } else log(null, `${o.pname}'s prisoner broke free.`);
        return;
      }
      if (inL(o, o.st)) {
        report(2, 1);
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
      if (!flowStep(o, o.st, 1.1)) {
        o.repT -= DT;
        if (o.repT <= 0 || !o.path) {
          o.repT = 2;
          o.path = pathTo(o, o.st);
        }
        follow(o, 1.1);
      }
      return;
    }
  }
  const n = nearest(
    o,
    night ? 6 : 8,
    (b) => b.type === "z" && !b.jail && !b.held,
  );
  if (n) {
    const z = n[0],
      d = n[1];
    if (o.aware) {
      if (o.cd <= 0) {
        o.cd = 0.7;
        noise(o.x, o.y, 14);
        G.shots.push({ x1: o.x, y1: o.y, x2: z.x, y2: z.y, l: 0.2 });
        if (random() < 0.6) {
          z.dead = true;
          G.kills++;
          witness(z.x, z.y, 8);
          report(0.8, 1);
        }
      }
      if (d < 1.6) {
        o.a = Math.atan2(o.y - z.y, o.x - z.x);
        slide(o, 2);
      }
      return;
    }
    if (d > 0.8) {
      o.a = Math.atan2(z.y - o.y, z.x - o.x);
      slide(o, 1.7);
      return;
    }
    if (o.cd <= 0) {
      o.cd = 1.2;
      if (random() < 0.5) {
        z.held = o;
        o.held = z;
        o.path = null;
      }
    }
    return;
  }
  o.patrolT -= DT;
  if (o.car && carFree(o.car) && o.patrolT <= 0 && TR.length) {
    if (dist(o, o.car) < 1.4) {
      if (!board(o, o.car, null, random() < 0.3 ? o.st.park : pick(TR)))
        o.patrolT = 3;
    } else {
      o.repT -= DT;
      if (o.repT <= 0 || !o.path) {
        o.repT = 2;
        const vt = ti(o.car);
        o.path = bfs(o.x, o.y, (c) => c === vt);
      }
      if (o.path) follow(o, 1.2);
      else o.patrolT = 5;
    }
    return;
  }
  if (!o.car && Math.hypot(o.x - o.st.cx, o.y - o.st.cy) > 16) {
    if (!flowStep(o, o.st, 1.1)) {
      o.repT -= DT;
      if (o.repT <= 0 || !o.path) {
        o.repT = 3;
        o.path = pathTo(o, o.st);
      }
      follow(o, 1.1);
    }
  } else {
    o.a += rnd(-1, 1) * DT * 2.5;
    bounce(o, 0.9);
  }
}

export { officer };
