// One simulation tick for the whole world.
import { choresHour } from "./chores.js";
import { householdsHour } from "./households.js";
import { lostHousemate, story, whereAt } from "./story.js";
import { rowsHour, rowsTick } from "./rows.js";
import { tenderHour, tenderTick } from "./tender.js";
import { hiddenFrom } from "./hiding.js";
import { corpse, leaveBody } from "./dead.js";
import { nameOf } from "./looks.js";
import { keysFromBody, keysHour } from "./keys.js";
import { comfortEvening, spoilDay } from "./items.js";
import { arcHour } from "./arc.js";
import { lightPull, lightsTick } from "./lights.js";
import { bitten, bittenTick, shaken } from "./bitten.js";
import { G } from "../state.js";
import { detailTick, lightTick } from "./detail.js";
import { DAY, DT, TS, bid, dist, pick, rnd, ti } from "../core.js";
import { P } from "../settings.js";
import { RULES } from "../rules.js";
import { diaryTick } from "./diary.js";
import { arrived, sickTarget } from "./sickness.js";
import { hiddenTick, secretTurn, secretsHour } from "./secrets.js";
import { ampHour } from "./amputation.js";
import { herdTurn, moan, townPull, zombieDrift } from "./sounds.js";
import { wake } from "./sleep.js";
import { tryGrab } from "./mauling.js";
import { applyActions } from "./actions.js";
import { radioTick, report, witness } from "./awareness.js";
import { civRoutine } from "./civilians.js";
import {
  bounce,
  steer,
  countHomes,
  flowStep,
  follow,
  hash,
  inL,
  pathTo,
  pathToP,
  RESK,
  sense,
  slide,
  spotIn,
} from "./movement.js";
import { bedSpot } from "./home-life.js";
import { alive } from "./people.js";
import { inCells, officer } from "./police.js";
import { infect, tornApart, turn } from "./social.js";
import { survivor } from "./survivor.js";
import { darkness, dayNo, hour, log, say } from "./time.js";
import { note, watchNeeds } from "./journal.js";
import { dreadTick } from "./dread.js";
import { patientRose, wardsTick } from "./wards.js";
import { vehicleStep } from "./vehicles.js";
import { random } from "../rng.js";
import { welfareTick } from "./welfare.js";
import { rumourCheck, rumourTick } from "./rumours.js";
import { biteMul, zSpeed, hitMul, rememberWho } from "./lifecycle.js";

function step() {
  G.tick++;
  applyActions();
  G.clock += DT;
  hash();
  detailTick();
  welfareTick(); // checking on people nobody has seen (welfare.js)
  rowsTick(); // rows going on, a line at a time (rows.js)
  tenderTick(); // hugs and heart-to-hearts, a line at a time (tender.js)
  G.radioT -= DT;
  if (
    Math.floor(G.clock / (DAY / 24)) !== Math.floor((G.clock - DT) / (DAY / 24))
  ) {
    countHomes();
    secretsHour();
    ampHour();
    let c = 0,
      p = 0,
      z = 0,
      i = 0;
    for (const a of G.ag) {
      if (a.type === "c") c++;
      else if (a.type === "p") p++;
      else if (a.type === "z") z++;
      else if (a.type === "i") i++;
    }
    G.hist.push({ c: G.clock, s: G.S.filter(alive).length, civ: c + p, z, i });
    if (z > G.peakZ) G.peakZ = z;
    arcHour();
    keysHour();
    const hr = Math.floor(hour());
    if (hr === 6) spoilDay(G, log);
    choresHour(); // homes get messier, people grubbier (chores.js)
    rowsHour(); // everyday rows before the outbreak (rows.js)
    householdsHour(); // townsfolk households decide things together (households.js)
    tenderHour(); // comfort, making up and affection (tender.js)
    if (hr >= 19 && hr <= 23)
      for (const s of G.S)
        if (
          alive(s) &&
          !s.sleeping &&
          (inL(s, s.home) || (s.haven && inL(s, s.haven)))
        )
          comfortEvening(s, dayNo(), log);
  }
  radioTick();
  lightsTick(); // which windows are lit, street lights on (lights.js)
  rumourTick();
  wardsTick();
  const night = darkness() > 0.5,
    zsp = P.zs * (night ? RULES.zombies.nightSpeed : 1);
  const pst = placesOf().pst;
  if (pst) {
    // count first: almost always nobody's in the cells, so don't build a list every tick
    let nj = 0;
    for (const a of G.ag) if (a.jail === pst && a.type === "z") nj++;
    const j =
      nj >= RULES.police.cellsBreakAt
        ? G.ag.filter((a) => a.jail === pst && a.type === "z")
        : [];
    if (
      j.length >= RULES.police.cellsBreakAt &&
      random() < (DT * RULES.police.cellsBreakRate) / TS
    ) {
      for (const z of j) z.jail = null;
      log(
        null,
        `The holding cells at the police station gave way. ${j.length} prisoners are loose.`,
        0,
        "breach",
      );
    }
  }
  for (const l of placesOf().fields)
    if (l.kind === "field") {
      l.rg += DT;
      if (l.rg > RULES.fields.regrowEvery * TS) {
        l.rg = 0;
        if (l.stock.food < RULES.fields.regrowCap) l.stock.food++;
      }
    }
  for (const a of G.ag) {
    if (a.dead) continue;
    if (a.inCar && !a.name) continue;
    if (a.light) {
      lightTick(a); // far from anything that matters: a timetable, not a walk (detail.js)
      continue;
    }
    if (a.type === "s") {
      if (a.hidBite) hiddenTick(a);
      if (a.type === "s") {
        survivor(a, night);
        if (a.type === "s") {
          dreadTick(a);
          watchNeeds(a);
          diaryTick(a);
          rumourCheck(a); // close to a rumoured place: see for themselves (rumours.js)
        }
        continue;
      }
    }
    a.cd -= DT;
    a.a += rnd(-1, 1) * DT * 2.5;
    if (a.type === "p") {
      officer(a, night);
      continue;
    }
    // being marched to the station in handcuffs, or locked in the cells there: they can't move or bite
    // (a survivor holding them down lets go if they're no longer able to: see encounters.js)
    if (
      a.held &&
      a.held.held !== a &&
      !(a.held.holding === a && a.held.type === "s" && !a.held.gone)
    )
      a.held = null;
    if (a.type === "z" && (a.held || inCells(a))) continue;
    if (a.type === "z") {
      const n = sense(
        a,
        night ? RULES.zombies.sightNight : RULES.zombies.sightDay,
        // anyone still alive, the bitten included: the dead don't care who's already infected
        (b) =>
          !b.inCar &&
          (b.type === "c" ||
            b.type === "s" ||
            b.type === "p" ||
            b.type === "i") &&
          !hiddenFrom(b, a) &&
          !shaken(b), // just bitten and got away: they lose them for a while (bitten.js)
      );
      a.chase = !!n;
      if (!n && G.movers.length) {
        let mv = null,
          bd = RULES.zombies.hearCars ** 2;
        for (const v of G.movers) {
          const d = (v.x - a.x) ** 2 + (v.y - a.y) ** 2;
          if (d < bd) {
            bd = d;
            mv = v;
          }
        }
        if (mv) a.a = Math.atan2(mv.y - a.y, mv.x - a.x) + rnd(-0.3, 0.3);
        a.chaseMv = !!mv;
      } else a.chaseMv = false;
      if (n) {
        const v = n[0];
        moan(a); // the dead close by follow (sounds.js)
        a.a = Math.atan2(v.y - a.y, v.x - a.x) + rnd(-0.25, 0.25);
        if (n[1] < RULES.zombies.reach && a.cd <= 0) {
          a.cd = rnd(...RULES.zombies.attackGap);
          if (v.name) wake(v, "bitten"); // nobody sleeps through that (sleep.js)
          if (v.name && (v.pinned || tryGrab(v))) {
            // several of them on someone: they get hold of them (mauling.js)
          } else if (v.type === "i") {
            // already bitten: no new bite, they just tear at them
            if (v.name) {
              v.hp -= RULES.zombies.hitDamage * hitMul(a);
              say(v, "Get off me!");
              if (v.hp <= 0) tornApart(v, "was torn apart by the dead");
            } else if (random() < RULES.zombies.tearApart) {
              // a bitten townsperson set on again: sometimes torn apart, and they stay down
              v.dead = true;
              corpse(v.x, v.y);
            } else v.t = Math.min(v.t, RULES.zombies.infectedMauled * TS);
          } else if (random() < P.bite / 100) {
            a.p0 = false;
            // bitten while still trying to reach someone they loved
            if (v.conf && v.conf.z === a && a.first && v.conf.b !== "stranger")
              note(v, "bittenByLoved", { o: a });
            if (v.name) infect(v);
            else {
              if (v.type === "p") {
                v.wasCop = true; // still in the stab vest when they get back up (lifecycle.js)
                log(
                  null,
                  `${v.pname} was bitten${v.aware ? "" : " trying to make an arrest"}.`,
                  0,
                  "bite",
                );
                if (v.held) {
                  v.held.held = null;
                  v.held = null;
                }
              }
              // decide how it's reported before they stop being an officer
              const rp =
                v.type === "p"
                  ? RULES.radio.officerBitten
                  : RULES.radio.civilianBitten;
              v.type = "i";
              bitten(v, a); // tell the tale, and most get away (bitten.js)
              v.t = rnd(...RULES.infection.civilianTurn) * TS * biteMul();
              witness(v.x, v.y, RULES.awareness.seeBite);
              report(rp.weight, rp.chance);
            }
          } else if (v.name) {
            v.hp -= RULES.zombies.hitDamage * hitMul(a);
            say(v, "Argh! It got me!");
            note(v, "hit");
            if (v.hp <= 0) tornApart(v, "was torn apart by the dead");
          }
        }
      }
      // with nothing to chase, zombies mostly stand and sway, then shuffle on a little way
      // fresh ones run, old ones crawl along (lifecycle.js)
      if (n || a.chaseMv) {
        a.idle = false;
        steer(
          a,
          n ? zsp * zSpeed(a, true) : zsp * RULES.zombies.shamble * zSpeed(a),
        );
      } else if (zombieDrift(a)) {
        // heading for something it heard or a light it saw (sounds.js, lights.js), round walls in the way
        a.idle = false;
        steer(a, zsp * RULES.zombies.shamble * zSpeed(a));
      } else {
        a.idleT = (a.idleT || 0) - DT;
        if (a.idleT <= 0) {
          a.idle = !a.idle;
          a.idleT = a.idle
            ? rnd(...RULES.zombies.idleFor)
            : rnd(...RULES.zombies.wanderFor);
          // at night a lit window or a street light draws them (lights.js); out in the countryside the
          // town's light and noise draw them in, slowly (sounds.js)
          if (!a.idle && !(night && lightPull(a)) && !townPull(a)) herdTurn(a); // towards others of its kind, or off alone
          if (a.idle && night && a.pulled)
            a.idleT *= RULES.sounds.townPull.nightIdle;
        }
        if (!a.idle) bounce(a, zsp * RULES.zombies.shamble * zSpeed(a));
      }
    } else if (a.type === "i") {
      a.t -= DT;
      if (a.name) {
        if (a.thT > 0) a.thT -= DT;
        if (a.bedL && inL(a, a.bedL)) {
          // once through the door, walk to a free bed and lie down there
          if (a.bedT === -1) {
            const t = bedSpot(a, a.bedL);
            a.bedT = t < 0 ? -2 : t;
            a.path = spotIn(a, t, a.bedL) || [];
          }
          if (a.path && a.path.length) follow(a, RULES.infection.sickWalk);
          a.status =
            (a.bedL.kind === "hospital" ? "Admitted to " : "In bed at ") +
            a.bedL.name;
        } else if (
          a.carer &&
          a.carer.type === "s" &&
          a.carer.goal &&
          a.carer.goal.kind === "carry"
        ) {
          const c = a.carer;
          a.bedT = -1;
          a.status = "Being helped by " + c.first;
          a.repT -= DT;
          if (a.repT <= 0) {
            a.repT = 1;
            a.path = pathToP(a, c);
          }
          if (dist(a, c) > 1.3) follow(a, RULES.infection.keepUp);
        } else {
          a.carer = null;
          a.bedT = -1;
          // home to bed, the GP surgery or A&E, depending on who they are (sickness.js)
          const tg = sickTarget(a);
          const pushing = a.sickPlan === "push";
          if (inL(a, tg) && pushing && tg !== a.home) {
            a.status = `Pushing through at ${tg.name}, feverish`;
          } else if (inL(a, tg)) {
            if (!a.bedL && arrived(a, tg)) {
              a.bedL = tg;
              if (tg.kind !== "hospital") {
                log(
                  a,
                  `${a.first} went to lie down at ${tg.name}, feverish.`,
                  0,
                  "care",
                );
                note(a, "wentToBed", { place: tg.name });
              }
            }
          } else {
            a.status = pushing
              ? `Off to ${tg.name}, feeling rough`
              : tg === a.home
                ? "Stumbling home, feverish"
                : `Stumbling to the ${tg.kind === "hospital" ? "hospital" : "GP surgery"}, feverish`;
            if (!flowStep(a, tg, RULES.infection.stumble)) {
              a.repT -= DT;
              if (a.repT <= 0 || !a.path) {
                a.repT = 3;
                a.path = pathTo(a, tg);
              }
              follow(a, RULES.infection.stumble);
            }
          }
          if (a.thT <= 0 && random() < RULES.infection.moanChance)
            say(a, pick(["I feel awful…", "So hungry…", "My head…"]));
        }
      } else if (bittenTick(a)) {
        // running clear after a bite (bitten.js)
      } else if (a.home) civRoutine(a);
      else bounce(a, 0.6);
      if (a.t <= 0) {
        if (a.name) {
          if (a.pz) {
            a.pz = false;
            a.p0 = true;
          }
        }
        // patient zero collapsing out in public, not in bed at home
        const here = G.L[bid[ti(a)]],
          pub =
            (a.p0 || a.pz) &&
            (!here || (here.kind !== "hospital" && !RESK.has(here.kind)));
        if (a.name) {
          turn(
            a,
            pub
              ? `collapsed ${here ? "at " + here.name : "in the street"} and got back up`
              : secretTurn(a),
          );
          // someone locked in at home stays shut in there after turning
          if (a.quarantined && a.bedL && inL(a, a.bedL)) a.jail = a.bedL;
        } else {
          story(a, `Died ${whereAt(a)}, then got back up.`); // story.js
          lostHousemate(a);
          a.type = "z";
          a.turnedAt = G.clock;
          rememberWho(a);
          a.cd = rnd(...RULES.encounters.risingFor);
          if (a.pz) {
            a.pz = false;
            a.p0 = true;
            const w = here || a.bedL || a.home,
              who = nameOf(a);
            log(
              null,
              pub
                ? `${here ? "At " + here.name : "In the street"}, ${who || "someone"} collapsed in front of everyone, then got back up. They aren't themselves.`
                : `${w.kind === "hospital" ? "At the hospital" : "At " + w.name}, ${who ? who + ", who was" : "someone who was"} sick in bed, got back up. They aren't themselves.`,
              0,
              "turn",
            );
          }
          witness(a.x, a.y, RULES.awareness.seeCivilianTurn);
          report(RULES.radio.civilianTurned.weight);
        }
        // staff on shift may see a patient get back up on the ward (wards.js)
        patientRose(a);
      }
    } else {
      const n = sense(
        a,
        night ? RULES.civilians.sightNight : RULES.civilians.sightDay,
        (b) => b.type === "z" && !b.jail,
        true, // only the dead: search the zombie grid (movement.js)
      );
      if (n && (a.aw || n[1] < RULES.civilians.grabbed)) {
        if (!a.hide)
          story(
            a,
            a.aw
              ? `Saw one of the dead ${whereAt(a)} and ran for home.`
              : `Something grabbed at them ${whereAt(a)}. They ran for home.`,
          );
        a.aw = true;
        a.hide = true;
        a.path = null;
        a.goL = null;
        a.wait = 0;
        a.a = Math.atan2(a.y - n[0].y, a.x - n[0].x) + rnd(-0.5, 0.5);
        bounce(a, RULES.civilians.fleeSpeed);
      } else if (
        n &&
        a.cur &&
        n[1] > RULES.civilians.curiousFrom &&
        n[1] < RULES.civilians.curiousTo
      ) {
        a.a = Math.atan2(n[0].y - a.y, n[0].x - a.x);
        slide(a, RULES.civilians.curiousSpeed);
      } else civRoutine(a);
    }
  }
  for (const v of G.V) vehicleStep(v);
  G.movers = G.V.filter((v) => v.driver && v.spd > 1);
  // most ticks nobody died: skip the clear-up passes (and copying the whole crowd) entirely
  let anyDead = false;
  for (const a of G.ag)
    if (a.dead) {
      anyDead = true;
      break;
    }
  if (anyDead) clearUpDead();
  for (const s of G.shots) s.l -= DT;
  if (G.shots.length) G.shots = G.shots.filter((s) => s.l > 0);
}

// the police station and the crop fields never change once the map is made: find them once per map
let PL = null,
  PLfor = null;
function placesOf() {
  if (PLfor !== G.L || PL.n !== G.L.length) {
    PLfor = G.L;
    PL = {
      n: G.L.length,
      pst: G.L.find((l) => l.kind === "police"),
      fields: G.L.filter((l) => l.kind === "field"),
    };
  }
  return PL;
}

// bodies left behind, patient zero kept going, the dead taken off the list
function clearUpDead() {
  for (const a of G.ag)
    if (a.dead && a.corpse && a.name) {
      corpse(a.x, a.y, a.first);
      keysFromBody(a);
      leaveBody(a); // what they had on them (dead.js)
    } else if (a.dead && a.name) {
      a.gone = true;
      log(a, `What was once ${a.first} was put down.`, 0, "putdown");
      keysFromBody(a);
      leaveBody(a);
    } else if (a.dead && a.pname && a.type === "z") {
      leaveBody(a); // an officer's body, with their gun (dead.js)
    }
  // patient zero can't be put down before it has bitten anyone: it gets back up, so a run can't end before it starts
  for (const a of G.ag)
    if (a.dead && a.p0 && a.type === "z") {
      a.dead = false;
      a.held = null;
      G.kills--;
      a.idle = true;
      a.idleT = rnd(...RULES.zombies.patientZeroRestFor);
    }
  G.ag = G.ag.filter((a) => !a.dead);
}

export { step };
