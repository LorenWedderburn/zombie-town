// Daily routines for civilians: home, work, lunch, evenings, hiding.
import { G } from "../state.js";
import { DT, dist, pick, rnd, ti } from "../core.js";
import { civSpot } from "./home-life.js";
import { bfs, flowStep, follow, inL, pathTo, spotIn } from "./movement.js";
import { dayNo, hour } from "./time.js";
import { board, carFree } from "./vehicles.js";
import { random } from "../rng.js";

// home overnight, work in the day, lunch at the food court, an evening out, then home; once they know, they hide at home

function civWhere(a) {
  const h = (hour() + a.off + 24) % 24,
    d = dayNo();
  if (a.hide || a.type === "i") return a.home;
  if (h >= 22 || h < 7.5) return a.home;
  if (h < 17)
    return h >= 12 &&
      h < 13.2 &&
      a.lunch &&
      G.FC &&
      Math.hypot(G.FC.cx - a.job.cx, G.FC.cy - a.job.cy) < 30
      ? G.FC
      : a.job;
  if (a.eveD !== d) {
    a.eveD = d;
    a.eve =
      random() < 0.5 || !G.LEIS.length
        ? a.home
        : a.car && random() < 0.5
          ? pick(G.LEIS)
          : pick(
              G.LEIS.slice()
                .sort(
                  (p, q) =>
                    Math.hypot(p.cx - a.home.cx, p.cy - a.home.cy) -
                    Math.hypot(q.cx - a.home.cx, q.cy - a.home.cy),
                )
                .slice(0, 3),
            );
  }
  return a.eve;
}
function civRoutine(a) {
  if (a.inCar) return;
  if (a.toCar) {
    const v = a.toCar;
    if (!carFree(v)) a.toCar = null;
    else if (dist(a, v) < 1.4) {
      a.toCar = null;
      if (board(a, v, a.vdest, a.vdest.park)) return;
    } else if (a.path && a.path.length) {
      follow(a, a.sp);
      return;
    } else a.toCar = null;
  }
  if (a.path && a.path.length) {
    follow(a, a.type === "i" ? 0.7 : a.sp);
    return;
  }
  if (a.goL) {
    const l = a.goL;
    if (inL(a, l)) {
      a.goL = null;
      a.path = spotIn(a, civSpot(a, l), l) || [];
      a.wait = rnd(6, 16);
      return;
    }
    if (flowStep(a, l, a.type === "i" ? 0.7 : a.sp)) return;
    a.goL = null;
    a.path = pathTo(a, l) || [];
    a.wait = rnd(0.5, 2);
    return;
  }
  if (a.wait > 0) {
    a.wait -= DT;
    return;
  }
  const l = civWhere(a);
  if (
    a.car &&
    a.type === "c" &&
    carFree(a.car) &&
    l.park >= 0 &&
    !inL(a, l) &&
    Math.hypot(l.cx - a.x, l.cy - a.y) > 16 &&
    dist(a, a.car) < 14
  ) {
    const vt = ti(a.car),
      pp = bfs(a.x, a.y, (c) => c === vt);
    if (pp) {
      a.toCar = a.car;
      a.vdest = l;
      a.path = pp;
      return;
    }
  }
  if (inL(a, l)) {
    a.path = spotIn(a, civSpot(a, l), l) || [];
    a.wait = rnd(6, 16);
  } else {
    a.goL = l;
    a.path = [];
  }
}

export { civWhere, civRoutine };
