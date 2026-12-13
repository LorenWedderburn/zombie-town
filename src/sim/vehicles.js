// Vehicles: spawning, boarding, road-only driving on the left, deliveries, police patrols, roadkill and fuel.
import { carGun } from "./dead.js";
import { practise, skillMul } from "./character.js";
import { G } from "../state.js";
import {
  DT,
  H,
  PAVE,
  ROAD,
  W,
  bid,
  clamp,
  dist,
  drive,
  map,
  zone,
  pick,
  rnd,
  ti,
} from "../core.js";
import { KNOW } from "./awareness.js";
import { D4, Q, bfs, each, inL, nearest, pathTo, prev } from "./movement.js";
import { alive } from "./people.js";
import { arrivedOut } from "./fleeing.js";
import { hour, log, say } from "./time.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { canDrive } from "./amputation.js";
import { diaryFuel } from "./diary.js";

// Cars, vans, trucks, police cars and pickups. Drive on road tiles only, keep to the left, draw zombies with their noise.
// w and h are the size drawn on the map; v is the top speed, from rules.js
const VK = {
  car: { w: 1.5, h: 0.8, v: RULES.vehicles.speed.car },
  van: { w: 1.8, h: 0.9, v: RULES.vehicles.speed.van },
  truck: { w: 2.6, h: 1, v: RULES.vehicles.speed.truck },
  police: { w: 1.6, h: 0.8, v: RULES.vehicles.speed.police },
  pickup: { w: 1.7, h: 0.85, v: RULES.vehicles.speed.pickup },
};
const CARCOL = [
  "#b03a2e",
  "#2e86c1",
  "#d4ac0d",
  "#85929e",
  "#e5e8e8",
  "#1e8449",
  "#6c3483",
  "#ba4a00",
  "#2c3e50",
  "#a04000",
  "#5d6d7e",
  "#f0b27a",
];
const NPC = { type: "npc", x: 0, y: 0 };
const TR = [];
const DELK = [
  "supermarket",
  "grocery",
  "foodcourt",
  "hardware",
  "petrol",
  "pharmacy",
  "pub",
  "chippy",
];
const isRoad = (c) => drive[c] === 1; // roads, car parks, forecourts: never footpaths
const roadPath = (from, to) =>
  to < 0
    ? null
    : bfs(
        (from % W) + 0.5,
        Math.floor(from / W) + 0.5,
        (c) => c === to,
        isRoad,
      );
const carFree = (v) =>
  !v.wreck && !v.driver && v.fuel > RULES.vehicles.fuelNeeded;
const occ = new Set();
function spotNear(t) {
  if (t < 0) return -1;
  prev.fill(-2);
  let h = 0,
    q = 0;
  Q[q++] = t;
  prev[t] = -1;
  while (h < q && h < 600) {
    const c = Q[h++];
    if (isRoad(c) && !occ.has(c)) return c;
    const cx = c % W,
      cy = (c / W) | 0;
    for (const [dx, dy] of D4) {
      const nx = cx + dx,
        ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx;
      if (prev[n] !== -2 || !isRoad(n)) continue;
      prev[n] = c;
      Q[q++] = n;
    }
  }
  return -1;
}
function addV(kind, tile, owner) {
  const t = spotNear(tile);
  if (t < 0) return null;
  occ.add(t);
  const hz = isRoad(t - 1) && isRoad(t + 1),
    col =
      kind === "police"
        ? "#f4f6f7"
        : kind === "truck"
          ? pick(["#ecf0f1", "#d0d3d4", "#2471a3"])
          : pick(CARCOL);
  const v = {
    id: G.V.length,
    kind,
    x: (t % W) + 0.5,
    y: Math.floor(t / W) + 0.5,
    a: (hz ? 0 : Math.PI / 2) + (random() < 0.5 ? Math.PI : 0),
    col,
    fuel: rnd(...RULES.vehicles.fuelStart),
    hp: 100,
    driver: null,
    pass: [],
    path: null,
    dest: null,
    spd: 0,
    owner,
    wreck: false,
    stuckT: 0,
    auto: false,
    waitT: rnd(0, 6),
    yard: t,
    chk: 0,
    rk: -99,
  };
  G.V.push(v);
  return v;
}
function spawnVehicles(house) {
  G.V = [];
  G.movers = [];
  occ.clear();
  TR.length = 0;
  for (let i = 0; i < W * H; i++) if (map[i] === ROAD && zone[i]) TR.push(i);
  for (const m of house)
    addV(
      m[0].home.kind === "farmhouse" ? "pickup" : pick(["car", "car", "van"]),
      m[0].home.park,
      m[0].hh,
    );
  // townsfolk's cars belong to the household: one (or two) on the drive, shared by its grown-ups
  const homes = new Map();
  for (const a of G.ag)
    if (a.type === "c" && a.ageGroup !== "child" && a.home) {
      if (!homes.has(a.home)) homes.set(a.home, []);
      homes.get(a.home).push(a);
    }
  for (const [home, ad] of homes) {
    if (random() >= RULES.civilians.householdCar) continue;
    const cars = [addV(pick(["car", "car", "car", "van"]), home.park, ad[0])];
    if (ad.length > 1 && random() < RULES.civilians.secondCar)
      cars.push(addV(pick(["car", "car", "van"]), home.park, ad[1]));
    ad.forEach((a, i) => (a.car = cars[i % cars.length]));
  }
  if (G.mallBox) {
    const mp = [];
    for (let y = G.mallBox.y0 - 3; y < G.mallBox.y0 + G.mallBox.h + 3; y++)
      for (let x = G.mallBox.x0 - 3; x < G.mallBox.x0 + G.mallBox.w + 3; x++) {
        const i = y * W + x;
        if (map[i] === PAVE && bid[i] < 0) mp.push(i);
      }
    for (let k = 0; k < 16 && mp.length; k++) addV("car", pick(mp), null);
  }
  for (const l of G.L) {
    if (l.kind === "police")
      for (let k = 0; k < 2; k++) addV("police", l.park, "police");
    if (l.area === "industrial") {
      const n = l.kind === "depot" ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const v = addV(
          k === 0 || random() < 0.5 ? "truck" : "van",
          l.park,
          null,
        );
        if (v) v.auto = true;
      }
    }
    if (l.kind === "petrol") addV("car", l.park, null);
    if (l.kind === "supermarket")
      for (let k = 0; k < 8; k++)
        addV(pick(["car", "car", "van"]), l.park, null);
    if (l.kind === "hospital")
      for (let k = 0; k < 3; k++) addV("car", l.park, null);
    if (l.kind === "farmhouse" && !l.owner) addV("pickup", l.park, null);
  }
  for (let k = 0; k < 14 && TR.length; k++)
    addV(pick(["car", "car", "van"]), pick(TR), null);
  const cops = G.ag.filter((a) => a.type === "p");
  G.V.filter((v) => v.kind === "police").forEach((v, i) => {
    if (cops[i]) {
      cops[i].car = v;
      cops[i].patrolT = rnd(0, 8);
    }
  });
}
function board(o, v, dest, destTile) {
  v.driver = o;
  o.inCar = v;
  v.dest = dest;
  v.stuckT = 0;
  v.path = roadPath(ti(v), destTile);
  if (!v.path || !v.path.length) {
    v.driver = null;
    o.inCar = null;
    v.path = null;
    return false;
  }
  return true;
}
function exitV(o, v) {
  o.inCar = null;
  o.x = v.x;
  o.y = v.y;
  if (o === NPC) return;
  if (o.type === "p") {
    o.patrolT = rnd(...RULES.police.patrolAfter);
    o.path = null;
    return;
  }
  if (o.name) {
    o.drive = null;
    o.path = o.goal && o.goal.b ? pathTo(o, o.goal.b) : null;
    if (!o.goal) o.thinkT = 0;
    return;
  }
  o.path = [];
  o.goL = v.dest || null;
  o.wait = rnd(...RULES.vehicles.civilianPauseAfter);
}
function park(v) {
  const d = v.driver,
    occs = [d, ...v.pass];
  if (d && d.name && d.goal && d.goal.kind === "evacuate")
    for (const p of v.pass) {
      p.home = d.goal.b;
      p.evac = true;
      arrivedOut(p);
      p.goal = null;
      p.thinkT = 0;
    }
  v.driver = null;
  v.pass = [];
  v.spd = 0;
  v.path = null;
  for (const o of occs) if (o) exitV(o, v);
}
function pickCar(s) {
  if (!canDrive(s)) return null; // can't drive with one arm (amputation.js)
  const kn = KNOW(s);
  let best = null,
    bd = 1e9;
  for (const v of G.V) {
    if (!carFree(v) || v.fuel < RULES.vehicles.fuelToTake) continue;
    const own = v.owner === s.hh;
    if (!own && !(kn === 2 || (kn === 1 && v.owner == null))) continue;
    const d = dist(s, v);
    if (
      d < (own ? RULES.vehicles.ownCarRange : RULES.vehicles.otherCarRange) &&
      d < bd
    ) {
      bd = d;
      best = v;
    }
  }
  return best;
}
function boardS(s, v) {
  const b = s.goal.b;
  if (!board(s, v, b, b.park)) return false;
  if (v.owner !== s.hh && G.clock - (s.carLog || -99) > 60) {
    s.carLog = G.clock;
    log(
      s,
      `${s.first} took ${v.owner == null ? "an abandoned" : v.owner === "police" ? "a police" : "someone else's"} ${v.kind === "police" ? "car" : v.kind}.`,
      0,
      "vehicle",
    );
  }
  if (v.kind === "police") carGun(s, v);
  // a child being fetched from school gets in too (pickup.js)
  if (s.fetched) {
    for (const c of G.S)
      if (c.lead === s && !c.inCar && alive(c) && dist(c, s) < 8) {
        v.pass.push(c);
        c.inCar = v;
        c.goal = null;
        c.lead = null;
        c.path = null;
      }
    s.esc = null;
    s.fetched = null;
  }
  if (s.goal.kind === "evacuate") {
    const fam = G.S.filter(
      (o) =>
        alive(o) &&
        o !== s &&
        o.hh === s.hh &&
        !o.inCar &&
        !o.busy &&
        (dist(o, s) < 6 || (o.fleeWith === s && inL(o, o.home))),
    );
    for (const o of fam) {
      v.pass.push(o);
      o.inCar = v;
      o.goal = null;
      o.sleeping = false;
      o.guarding = false;
      o.path = null;
      o.drive = null;
    }
    log(
      s,
      `${s.first} is driving ${fam.length ? fam.map((o) => o.first).join(", ") + " " : ""}out to ${b.name}.`,
      1,
      "evacuate",
    );
    say(s, "We're getting out of town.");
  }
  s.drive = null;
  s.path = null;
  return true;
}
function vehicleStep(v) {
  if (v.wreck) {
    v.spd = 0;
    return;
  }
  if (!v.driver) {
    if (v.auto) {
      v.waitT -= DT;
      const h = hour();
      if (
        v.waitT <= 0 &&
        h >= RULES.vehicles.deliveriesFrom &&
        h < RULES.vehicles.deliveriesUntil &&
        G.bcI < RULES.vehicles.deliveriesStopAfter &&
        v.fuel > RULES.vehicles.deliveryFuel
      ) {
        v.waitT = rnd(...RULES.vehicles.deliveryGap);
        const home =
          Math.hypot(
            v.x - ((v.yard % W) + 0.5),
            v.y - (Math.floor(v.yard / W) + 0.5),
          ) < 3;
        const dl = G.L.filter((l) => DELK.includes(l.kind) && l.park >= 0),
          dest = home && dl.length ? pick(dl) : null;
        board(NPC, v, null, home ? (dest ? dest.park : -1) : v.yard);
      }
    }
    return;
  }
  const dr = v.driver;
  if (dr.type === "p") {
    v.chk -= DT;
    if (v.chk <= 0) {
      v.chk = RULES.police.carCheckEvery;
      if (
        nearest(
          v,
          RULES.police.carStopFor,
          (b) => b.type === "z" && !b.jail && !b.held,
        )
      ) {
        park(v);
        return;
      }
    }
  }
  if (!v.path || !v.path.length) {
    park(v);
    return;
  }
  const i = v.path[0],
    tx = (i % W) + 0.5,
    ty = Math.floor(i / W) + 0.5,
    j = v.path[1];
  let hx, hy;
  if (j != null) {
    hx = (j % W) - (i % W);
    hy = Math.floor(j / W) - Math.floor(i / W);
  } else {
    hx = tx - v.x;
    hy = ty - v.y;
    const m = Math.hypot(hx, hy) || 1;
    hx /= m;
    hy /= m;
  }
  const px = tx + hy * 0.42,
    py = ty - hx * 0.42,
    dx = px - v.x,
    dy = py - v.y;
  if (Math.hypot(dx, dy) < 0.55) {
    v.path.shift();
    return;
  }
  const want = Math.atan2(dy, dx),
    da = Math.atan2(Math.sin(want - v.a), Math.cos(want - v.a));
  v.a += clamp(da, -DT * RULES.vehicles.turnRate, DT * RULES.vehicles.turnRate);
  const max =
    VK[v.kind].v *
    (!zone[ti(v)] ? RULES.vehicles.countrySpeed : 1) *
    (Math.abs(da) > 0.5 ? RULES.vehicles.cornerSlowdown : 1);
  v.spd += clamp(
    max - v.spd,
    -DT * RULES.vehicles.brake,
    DT * RULES.vehicles.accelerate,
  );
  v.x += Math.cos(v.a) * v.spd * DT;
  v.y += Math.sin(v.a) * v.spd * DT;
  v.fuel -= v.spd * DT * RULES.vehicles.fuelUse;
  for (const o of [dr, ...v.pass]) {
    o.x = v.x;
    o.y = v.y;
  }
  if (v.spd < 0.3) {
    v.stuckT += DT;
    if (v.stuckT > 2) {
      v.stuckT = 0;
      v.path.shift();
    }
  } else v.stuckT = 0;
  if (v.spd > RULES.vehicles.roadkillSpeed)
    each(v.x, v.y, 1.5, (z) => {
      if (
        z.type !== "z" ||
        z.dead ||
        z.held ||
        z.jail ||
        (z.x - v.x) ** 2 + (z.y - v.y) ** 2 > 0.6
      )
        return;
      v.hp -=
        (v.kind === "truck"
          ? RULES.vehicles.roadkillDamageTruck
          : RULES.vehicles.roadkillDamage) / skillMul(dr, "driving");
      practise(dr, "driving");
      v.spd *= RULES.vehicles.roadkillSlowdown;
      if (random() < RULES.vehicles.roadkillChance) {
        z.dead = true;
        G.kills++;
        if (dr.name) {
          dr.kills++;
          if (G.clock - v.rk > 15) {
            v.rk = G.clock;
            log(
              dr,
              `${dr.first} ran down a zombie on the road.`,
              0,
              "roadkill",
            );
          }
        }
      }
    });
  if (v.hp <= 0) {
    v.wreck = true;
    v.spd = 0;
    if (dr.name) {
      log(
        dr,
        `${dr.first} wrecked the ${v.kind === "police" ? "police car" : v.kind} ploughing through the dead.`,
        0,
        "crash",
      );
      for (const o of [dr, ...v.pass])
        if (o.name) o.hp -= RULES.vehicles.crashInjury;
    }
    park(v);
    return;
  }
  if (v.fuel <= 0) {
    v.fuel = 0;
    if (dr.name)
      log(
        dr,
        `${dr.first}'s ${v.kind === "police" ? "police car" : v.kind} ran out of fuel.`,
        0,
        "fuel",
      );
    if (dr.first) diaryFuel(dr);
    park(v);
  }
}

export {
  VK,
  CARCOL,
  NPC,
  TR,
  DELK,
  isRoad,
  roadPath,
  carFree,
  occ,
  spotNear,
  addV,
  spawnVehicles,
  board,
  exitV,
  park,
  pickCar,
  boardS,
  vehicleStep,
};
