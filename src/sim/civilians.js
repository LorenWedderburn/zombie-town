// Daily routines for civilians: home, work, lunch, evenings, hiding.
import { G } from "../state.js";
import { DT, dist, pick, rnd, ti } from "../core.js";
import { civSpot } from "./home-life.js";
import { bfs, flowStep, follow, inL, pathTo, spotIn } from "./movement.js";
import { dayNo, hour } from "./time.js";
import { board, carFree } from "./vehicles.js";
import { handoverLine, onShift } from "./shifts.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { civSick } from "./sickness.js";
import { errandWhere } from "./households.js";

// home overnight, work in the day, lunch at the food court, an evening out, then home; once they know, they hide at home

function civWhere(a) {
  const h = (hour() + a.off + 24) % 24,
    d = dayNo();
  if (a.leaving) return a.leaving; // off to the station to leave town (arc.js)
  if (a.type === "i") {
    // home, the GP, A&E or the police (sickness.js); a household that's shut itself in keeps them
    // home unless they're off to be seen to
    const t = civSick(a);
    if (a.sickPlan !== "push" && (!a.hide || t !== a.job)) return t;
    if (a.hide) return a.home;
    // pushing through: the usual day, feeling rotten (sickness.js gives up for them in time)
  }
  if (a.hide) return a.home;
  if (a.errand) return errandWhere(a); // stocking up for the household (households.js)
  if (a.shift) {
    // shift workers keep the rota's hours, not their own body clock
    // they set off early enough to get there for the start, and leave when it ends
    const on = onShift(hour(), {
      from: (a.shift.from - RULES.hospital.setOffEarly + 24) % 24,
      to: a.shift.to,
    });
    if (on !== !!a.onDuty) {
      a.onDuty = on;
      handoverLine(a, on);
    }
    if (on) return a.job;
    // night staff go home to sleep; day staff get their evening as normal
    if (a.nightShift) return a.home;
  }
  if (h >= RULES.civilians.homeFrom || h < RULES.civilians.homeUntil)
    return a.home;
  if (h < RULES.civilians.workUntil && !a.shift)
    return h >= RULES.civilians.lunchFrom &&
      h < RULES.civilians.lunchUntil &&
      a.lunch &&
      a.lunchAt
      ? a.lunchAt
      : a.job;
  if (a.eveD !== d) {
    a.eveD = d;
    // children don't go to the pub: their evenings out are anywhere else
    const leis =
      a.ageGroup === "child" ? G.LEIS.filter((l) => l.kind !== "pub") : G.LEIS;
    a.eve =
      random() < RULES.civilians.eveningAtHome || !leis.length
        ? a.home
        : a.car && random() < RULES.civilians.eveningDrive
          ? pick(
              leis.filter(
                (l) =>
                  Math.hypot(l.cx - a.home.cx, l.cy - a.home.cy) <
                  RULES.civilians.maxCommute,
              ),
            ) || a.home
          : pick(
              leis
                .slice()
                .sort(
                  (p, q) =>
                    Math.hypot(p.cx - a.home.cx, p.cy - a.home.cy) -
                    Math.hypot(q.cx - a.home.cx, q.cy - a.home.cy),
                )
                .slice(0, RULES.civilians.eveningNearby),
            );
  }
  return a.eve;
}
function civRoutine(a) {
  if (a.thT > 0) a.thT -= DT;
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
    follow(a, a.type === "i" ? RULES.infection.sickWalk : a.sp);
    return;
  }
  if (a.goL) {
    const l = a.goL;
    if (inL(a, l)) {
      a.goL = null;
      a.path = spotIn(a, civSpot(a, l), l) || [];
      a.wait = rnd(...RULES.civilians.stayFor);
      return;
    }
    if (flowStep(a, l, a.type === "i" ? RULES.infection.sickWalk : a.sp))
      return;
    a.goL = null;
    a.path = pathTo(a, l) || [];
    a.wait = rnd(...RULES.civilians.pauseFor);
    return;
  }
  if (a.wait > 0) {
    a.wait -= DT;
    return;
  }
  const l = civWhere(a);
  // in ordinary times townsfolk keep their tank topped up (they stop for petrol on the way); once the
  // outbreak takes hold the filling stations are no help, and an empty car stays empty
  const v0 = a.car;
  if (
    v0 &&
    !v0.driver &&
    !v0.wreck &&
    v0.fuel < RULES.civilians.fillUpBelow &&
    (G.stage || 0) < 2
  )
    v0.fuel = RULES.civilians.fillUpTo;
  if (
    a.car &&
    a.type === "c" &&
    carFree(a.car) &&
    l.park >= 0 &&
    !inL(a, l) &&
    Math.hypot(l.cx - a.x, l.cy - a.y) > RULES.civilians.driveOver &&
    dist(a, a.car) < RULES.civilians.carWithin
  ) {
    const vt = ti(a.car),
      pp = bfs(
        a.x,
        a.y,
        (c) => c === vt,
        undefined,
        RULES.civilians.carWithin * 2,
      );
    if (pp) {
      a.toCar = a.car;
      a.vdest = l;
      a.path = pp;
      return;
    }
  }
  if (inL(a, l)) {
    a.path = spotIn(a, civSpot(a, l), l) || [];
    a.wait = rnd(...RULES.civilians.stayFor);
  } else {
    a.goL = l;
    a.path = [];
  }
}

export { civWhere, civRoutine };
