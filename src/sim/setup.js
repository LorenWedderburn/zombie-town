// Creates households, relationships, civilians, police and zombies for a run.
import { deadReset, placeGuns } from "./dead.js";
import { rumourReset } from "./rumours.js";
import { giveBag, giveItem, stockBuilding } from "./items.js";
import { arcReset } from "./arc.js";
import { G } from "../state.js";
import { DAY, W, pick, ri, rnd, shuffle, zone } from "../core.js";
import { P } from "../settings.js";
import { random, useRunSeed, useTownSeed } from "../rng.js";
import { giveLooks, nameOf } from "./looks.js";
import { RULES } from "../rules.js";
import { staffHospital } from "./shifts.js";
import { countHomes, inside, mk, quietSpot } from "./movement.js";
import {
  COPS,
  FAMILY,
  FIRST,
  HUES,
  SUR,
  has,
  link,
  profiles,
  rel,
  traits,
} from "./people.js";
import { log, say } from "./time.js";
import { spawnVehicles } from "./vehicles.js";
import { genTown } from "../world/generate.js";
import { setupBoats } from "./boats.js";
import { KIND } from "../world/locations.js";
import { resetDetail } from "./detail.js";
import { townBody } from "./body.js";

// Starts a run from two seeds (see rng.js). The town is rebuilt from its seed every time, so a run
// never inherits anything (smashed windows, path caches) from the one before. Pass a list of
// recorded actions to replay them on the same ticks.
function reset(townSeed, runSeed, replay = []) {
  G.townSeed = townSeed;
  G.runSeed = runSeed;
  useTownSeed(townSeed);
  genTown();
  setupBoats();
  useRunSeed(runSeed);
  G.tick = 0;
  G.pending = [];
  G.actions = [];
  G.replay = replay.map((a) => ({ ...a }));
  for (const l of G.L) {
    l.bar = 0;
    l.owner = null;
    l.broken = false;
    l.occ = 0;
    stockBuilding(l, KIND[l.kind].st()); // real items in the furniture (items.js)
    l.name = l.base;
  }
  G.ag = [];
  G.S = [];
  G.logs = [];
  G.events = [];
  G.hist = [];
  arcReset();
  deadReset();
  rumourReset();
  G.peakZ = 0;
  G.shots = [];
  G.amps = [];
  G.lightCount = 0; // townsfolk in light detail right now (detail.js)
  resetDetail();
  G.maulings = []; // people dragged down by the dead (mauling.js) // amputation attempts this run (amputation.js)
  G.clock = 0;
  G.kills = 0;
  G.killsMelee = 0;
  G.killsGun = 0;
  G.ended = false;
  G.running = true;
  G.sel = null;
  // the town is bigger than its population for now (Session 6): people live in the homes nearest
  // the centre, and the outskirts stand empty until there are more people
  // (with two towns, nearest either centre; the second town is smaller, so its distances count for more)
  const fromCentre = (l) =>
    Math.min(
      Math.hypot(l.cx - G.MR.cx, l.cy - G.MR.cy),
      G.MR3
        ? Math.hypot(l.cx - G.MR3.cx, l.cy - G.MR3.cy) /
            RULES.townShape.second.size
        : 1e9,
    );
  const central = (ls, n) =>
    ls
      .slice()
      .sort((a, b) => fromCentre(a) - fromCentre(b))
      .slice(0, n);
  const homes = shuffle(
      central(
        G.L.filter((l) => l.kind === "house"),
        Math.ceil(P.surv * RULES.start.survivorHomesPer),
      ),
    ),
    farms = G.L.filter((l) => l.kind === "farmhouse"),
    firsts = shuffle([...FIRST]),
    surs = shuffle([...SUR]),
    house = [];
  let h = 0;
  while (G.S.length < P.surv) {
    const size = Math.min(
        pick(RULES.start.householdSizes),
        P.surv - G.S.length,
      ),
      home = (h === 1 || h === 4) && farms.length ? farms.shift() : homes.pop();
    if (!home) break;
    const sur = surs[h % surs.length],
      mem = [];
    for (let k = 0; k < size; k++) {
      const [x, y] = inside(home),
        s = mk("s", x, y),
        id = G.S.length;
      Object.assign(s, {
        id,
        first: firsts[id % firsts.length],
        sur,
        col: HUES[id % HUES.length],
        traits: traits(),
        home,
        hh: h,
        hunger: rnd(...RULES.start.hunger),
        thirst: rnd(...RULES.start.thirst),
        fatigue: rnd(...RULES.start.tiredness),
        fear: 0,
        hp: 100,
        inv: {
          food: ri(...RULES.start.food),
          water: ri(...RULES.start.water),
          meds: 0,
          ammo: 0,
          planks: 0,
        },
        gun: false,
        goal: null,
        path: null,
        thinkT: rnd(0, 2),
        busy: 0,
        sleeping: false,
        guarding: false,
        th: "",
        thT: 0,
        lx: x,
        ly: y,
        stuckT: 0,
        status: "Waking up",
        kills: 0,
        st: {
          shared: 0,
          refused: 0,
          healed: 0,
          saved: 0,
          stole: 0,
          watch: 0,
          warned: 0,
        },
        uneasyAt: null,
        learnedAt: null,
        fate: null,
        fateAt: null,
        fateDay: null,
        awBase: rnd(0, RULES.awareness.startMax), // background unease (see knowledge.js)
        aw: 0,
        carer: null,
        bedL: null,
        bedT: -1,
        tell: {},
        socT: rnd(0, 1),
        shareCD: 0,
        askCD: 0,
        lead: null,
        esc: null,
        repT: 0,
        // character attributes, 1 to 10 (random for now)
        honesty: ri(...RULES.character.honesty),
        selfPreservation: ri(...RULES.character.selfPreservation),
        perception: ri(...RULES.character.perception),
        stubbornness: ri(...RULES.character.stubbornness),
        persuasion: ri(...RULES.character.persuasion),
        // a bite they're keeping to themselves, and how that story went
        hidBite: false,
        secret: null,
        clothes: {
          sleeves: random() < RULES.clothing.longSleeves ? "long" : "short",
          legs: random() < RULES.clothing.trousers ? "trousers" : "shorts",
        },
        biteSpot: null,
      });
      giveBag(s, s.inv); // the starting counts become real items (items.js)
      s.keys = [home.id]; // the key to their own front door (keys.js)
      s.name = s.first + " " + sur;
      if (home.kind === "farmhouse" && !has(s, "Farmer"))
        s.traits.push("Farmer");
      if (has(s, "Ex-cop")) {
        giveItem(s, "truncheon"); // no gun in retirement (dead.js: guns are rare)
        s.awBase += RULES.traits["Ex-cop"].startAwareness;
      }
      if (has(s, "Medic")) s.inv.meds = RULES.traits.Medic.startMeds;
      s.aw = s.awBase;
      G.S.push(s);
      G.ag.push(s);
      mem.push(s);
    }
    home.owner = mem[0];
    if (home.kind !== "farmhouse") home.name = sur + " house";
    house.push(mem);
    h++;
  }
  const N = G.S.length;
  G.R = Array.from({ length: N }, () =>
    Array.from({ length: N }, () => ({
      k: "stranger",
      t: rnd(...RULES.start.strangerTrust),
    })),
  );
  for (const m of house) {
    if (m.length === 2)
      random() < RULES.start.partnerChance
        ? link(m[0], m[1], "partner", "partner", RULES.start.partner)
        : link(m[0], m[1], "sibling", "sibling", RULES.start.siblingPair);
    if (m.length >= 3) {
      link(m[0], m[1], "partner", "partner", RULES.start.partner);
      for (const c of m.slice(2)) {
        link(c, m[0], "parent", "child", RULES.start.parent);
        link(c, m[1], "parent", "child", RULES.start.parent);
      }
      for (let i = 2; i < m.length; i++)
        for (let j = i + 1; j < m.length; j++)
          link(m[i], m[j], "sibling", "sibling", RULES.start.sibling);
    }
  }
  for (const a of G.S)
    for (const b of G.S)
      if (
        a.id < b.id &&
        a.hh !== b.hh &&
        Math.hypot(a.home.cx - b.home.cx, a.home.cy - b.home.cy) <
          RULES.start.neighbourRange
      )
        link(a, b, "neighbour", "neighbour", RULES.start.neighbour);
  for (const a of G.S) {
    const n = ri(...RULES.start.friends);
    for (let k = 0; k < n; k++) {
      const b = pick(G.S);
      if (b !== a && b.hh !== a.hh && !FAMILY.includes(rel(a, b).k))
        link(a, b, "friend", "friend", RULES.start.friend);
    }
  }
  for (
    let k = 0;
    k < Math.max(1, Math.floor(N / RULES.start.rivalEvery));
    k++
  ) {
    const a = pick(G.S),
      b = pick(G.S);
    if (
      a !== b &&
      a.hh !== b.hh &&
      !FAMILY.includes(rel(a, b).k) &&
      rel(a, b).k !== "friend"
    )
      link(a, b, "rival", "rival", RULES.start.rival);
  }
  profiles(house);
  // ages are known now: children's friends are children, and a grown-up who was down as a
  // child's friend is just someone they know
  for (const a of G.S)
    for (const b of G.S)
      if (
        rel(a, b).k === "friend" &&
        (a.ageGroup === "child") !== (b.ageGroup === "child")
      )
        rel(a, b).k = "met";
  G.FC =
    G.L.find((l) => l.kind === "foodcourt") ||
    G.L.find((l) => l.kind === "concourse");
  G.LEIS = G.L.filter((l) =>
    [
      "concourse",
      "foodcourt",
      "church",
      "pub",
      "chippy",
      "library",
      "leisure",
      "cinema",
      "supermarket",
    ].includes(l.kind),
  );
  G.JOBS = G.L.filter(
    (l) =>
      ![
        "house",
        "concourse",
        "park",
        "place",
        "flats",
        "field",
        "farmhouse",
        "boathouse",
        "hut",
      ].includes(l.kind) || l.name === "Allotments",
  );
  const chomes = central(
    G.L.filter((l) => (l.kind === "house" || l.kind === "flats") && !l.owner),
    Math.ceil(P.civ / RULES.start.townsfolkPerHome),
  );
  G.R0 = G.R.map((r) => r.map((x) => x.t));
  const byNear = (ls, h, n) =>
    ls
      .slice()
      .sort(
        (a, b) =>
          Math.hypot(a.cx - h.cx, a.cy - h.cy) -
          Math.hypot(b.cx - h.cx, b.cy - h.cy),
      )
      .slice(0, n);
  // every workplace takes only as many staff as it would really have (RULES.civilians.staff); once
  // the nearby ones are full, people look further afield, and anyone left over works from home
  const C = RULES.civilians,
    room = new Map(G.JOBS.map((l) => [l, C.staff[l.kind] ?? C.staff.other])),
    schools = G.L.filter((l) => l.kind === "school"),
    EAT = G.L.filter((l) => C.lunchAt.includes(l.kind)),
    nearest = (ls, p) =>
      ls.reduce(
        (b, l) =>
          !b ||
          Math.hypot(l.cx - p.cx, l.cy - p.cy) <
            Math.hypot(b.cx - p.cx, b.cy - p.cy)
            ? l
            : b,
        null,
      );
  const findJob = (home) => {
    const open = G.JOBS.filter(
      (l) =>
        room.get(l) > 0 &&
        Math.hypot(l.cx - home.cx, l.cy - home.cy) < C.maxCommute,
    );
    if (!open.length) return home;
    const l =
      random() < C.jobNearby
        ? pick(byNear(open, home, C.jobChoices))
        : pick(open);
    room.set(l, room.get(l) - 1);
    return l;
  };
  for (let i = 0; i < P.civ; i++) {
    const home = pick(
        chomes.length ? chomes : G.L.filter((l) => l.kind === "house"),
      ),
      [x, y] = inside(home),
      c = mk("c", x, y);
    c.car = null;
    c.inCar = null;
    Object.assign(c, {
      aw: false,
      cur: random() < RULES.civilians.curiousChance,
      home,
      job: home,
      lunch: random() < RULES.civilians.lunchChance,
      off: rnd(-RULES.civilians.hoursOffset, RULES.civilians.hoursOffset),
      sp: rnd(...RULES.civilians.speed),
      path: null,
      wait: rnd(0, 4),
      hide: false,
      eveD: 0,
      eve: null,
    });
    townBody(c);
    if (c.ageGroup === "child") c.job = nearest(schools, home) || home;
    else if (c.ageGroup === "adult" || random() < C.elderlyWork)
      c.job = findJob(home);
    // lunch out means the café, chippy or pub nearest work, if there's one close enough
    const eat = c.job !== home && nearest(EAT, c.job);
    c.lunchAt =
      eat &&
      Math.hypot(eat.cx - c.job.cx, eat.cy - c.job.cy) < C.lunchMaxDistance
        ? eat
        : null;
    G.ag.push(c);
  }
  staffHospital(G.ag.filter((a) => a.type === "c" && a.ageGroup === "adult"));
  const st = G.L.find((l) => l.kind === "police");
  if (st)
    for (const n of COPS) {
      const [x, y] = inside(st),
        o = mk("p", x, y);
      Object.assign(o, {
        pname: n,
        aware: false,
        held: null,
        path: null,
        repT: 0,
        st,
        car: null,
        inCar: null,
        patrolT: 0,
      });
      G.ag.push(o);
    }
  G.bcI = 0;
  G.radio = "";
  G.radioT = 0;
  G.welT = 0; // welfare checks look round once a second (welfare.js)
  G.official = 0;
  G.bcPend = -1;
  spawnVehicles(house);
  placeGuns(); // a licensed shotgun or two, and the police cars' (dead.js)
  // patient zero: who it is and where they fall ill varies each run (RULES.lifecycle.patientZero)
  const fams = shuffle(
    G.ag.filter(
      (a) =>
        a.type === "c" &&
        G.ag.some((b) => b !== a && b.type === "c" && b.home === a.home),
    ),
  );
  const pz0 = P.z0 > 0 ? choosePatientZero() : null;
  G.pzA = pz0;
  if (pz0 && pz0.name) G.sel = pz0;
  for (let i = pz0 ? 1 : 0; i < P.z0; i++) {
    const a = fams.find((c) => c.type === "c");
    if (a) {
      a.type = "i";
      a.pz = true;
      a.t = (rnd(...RULES.infection.patientZeroTurnsAt) * DAY) / 24;
      const [x, y] = inside(a.home);
      a.x = x;
      a.y = y;
      a.path = null;
      a.goL = null;
      a.wait = 0;
    } else {
      const [x, y] = quietSpot(),
        z = mk("z", x, y);
      z.p0 = true;
      G.ag.push(z);
    }
  }
  giveLooks(runSeed); // names and faces: a generator of their own, so the run is unchanged
  if (G.onReset) G.onReset();
  log(
    null,
    `The outbreak begins. ${G.S.length} survivors in ${house.length} households are holed up around town.`,
    0,
    "start",
  );
  countHomes();
  for (const a of G.ag)
    if (a.pz) {
      const who = a.name ? a.first : nameOf(a) || "someone",
        at = a.name ? "" : `At ${a.home.name}, `;
      const txt = {
        family: `${at}${who} woke up this morning burning with fever and has gone back to bed.`,
        alone: `${at}${who} woke up this morning burning with fever and has gone back to bed. They live alone.`,
        work: `${at}${who} woke up feeling rough, but says they'll struggle in to ${a.pzGo ? a.pzGo.to.name : "work"} anyway.`,
        pub: `${at}${who} has been feverish all morning, but won't miss an evening at ${a.pzGo ? a.pzGo.to.name : "the pub"}.`,
        hospital: `${at}${who} woke up burning with fever and is taking themselves to A&E.`,
      }[a.pzWhere || "family"];
      log(a.name ? a : null, txt, 0, "start");
      if (a.name)
        say(
          a,
          a.pzWhere === "hospital"
            ? "Something's really wrong. I need a doctor."
            : a.pzWhere === "work" || a.pzWhere === "pub"
              ? "It's just a bug. I'll be fine."
              : "I feel awful. Just need to sleep it off.",
        );
    }
  // a townsperson who's patient zero gets a card of their own, so you can follow them
  G.pzCard = null;
  if (pz0 && !pz0.name) {
    const l = pz0.look || {},
      bits = [];
    bits.push(
      G.ag.some((o) => o !== pz0 && o.home === pz0.home && !o.dead)
        ? `Lives at ${pz0.home.name} with family`
        : `Lives alone at ${pz0.home.name}`,
    );
    if (pz0.job && pz0.job !== pz0.home)
      bits.push(
        `${pz0.ageGroup === "child" ? "goes to" : "works at"} ${pz0.job.name}`,
      );
    G.pzCard = {
      name: nameOf(pz0) || "Someone",
      age: l.age || null,
      bio: bits.join(", ") + ". Woke up with a fever on the first morning.",
    };
  }
}

// Patient zero: a named survivor or a townsperson, falling ill at home among family, alone, at
// work, at the pub or in hospital. At home they turn in bed in the small hours; out and about they
// collapse in public. Everything here uses the simulation's own random numbers.
function choosePatientZero() {
  const PZ = RULES.lifecycle.patientZero,
    HR = DAY / 24,
    lives = new Map();
  for (const a of G.ag)
    if (a.home && (a.type === "c" || a.type === "s"))
      lives.set(a.home, (lives.get(a.home) || 0) + 1);
  // in town, among people: out on a farm or in a hamlet the outbreak can burn itself out, and it
  // is meant to be inevitable
  const homely = (a) =>
    a.home &&
    (a.home.kind === "house" || a.home.kind === "flats") &&
    zone[Math.floor(a.home.cy) * W + Math.floor(a.home.cx)] === 1;
  const pubs = G.L.filter((l) => l.kind === "pub"),
    hospital = G.L.find((l) => l.kind === "hospital");
  const nearPub = (a) =>
    pubs
      .slice()
      .sort(
        (p, q) =>
          Math.hypot(p.cx - a.home.cx, p.cy - a.home.cy) -
          Math.hypot(q.cx - a.home.cx, q.cy - a.home.cy),
      )[0];
  const fits = {
    family: (a) => homely(a) && lives.get(a.home) > 1,
    alone: (a) => homely(a) && lives.get(a.home) === 1,
    work: (a) =>
      homely(a) &&
      a.ageGroup !== "child" &&
      a.job &&
      a.job !== a.home &&
      !a.shift &&
      Math.hypot(a.job.cx - a.home.cx, a.job.cy - a.home.cy) < PZ.workWithin,
    pub: (a) => {
      if (!homely(a) || a.ageGroup !== "adult" || !pubs.length) return false;
      const p = nearPub(a);
      return Math.hypot(p.cx - a.home.cx, p.cy - a.home.cy) < PZ.pubWithin;
    },
    hospital: (a) =>
      homely(a) &&
      a.ageGroup !== "child" &&
      !!hospital &&
      Math.hypot(hospital.cx - a.home.cx, hospital.cy - a.home.cy) <
        PZ.hospitalWithin,
  };
  // where first, then who: the named survivors some of the time, townsfolk otherwise
  const WH = PZ.where;
  let r = random() * Object.values(WH).reduce((x, y) => x + y, 0),
    where = "family";
  for (const k in WH) {
    r -= WH[k];
    if (r < 0) {
      where = k;
      break;
    }
  }
  const named = random() < PZ.namedChance,
    folk = G.ag.filter((a) => a.type === "c" && !a.name);
  let a = null;
  for (const [w, pool] of [
    [where, named ? G.S : folk],
    [where, named ? folk : G.S],
    ["family", folk],
  ]) {
    const c = pool.filter(fits[w]);
    if (c.length) {
      a = pick(c);
      where = w;
      break;
    }
  }
  if (!a) return null;
  a.type = "i";
  a.pz = true;
  a.pzWhere = where;
  a.status = "Feverish";
  a.goal = null;
  const [x, y] = inside(a.home);
  a.x = x;
  a.y = y;
  a.path = null;
  a.goL = null;
  a.wait = 0;
  a.sickPlan = "home";
  if (where === "family" || where === "alone")
    a.t = rnd(...RULES.infection.patientZeroTurnsAt) * HR;
  else if (where === "hospital") {
    a.sickPlan = "hospital";
    a.t = rnd(...PZ.hospitalTurns) * HR;
  } else {
    // in bed at home first, then off out (step.js moves them at pzGo.at)
    a.bedL = a.home;
    a.pzGo =
      where === "work"
        ? { at: PZ.workGoAt * HR, to: a.job }
        : { at: PZ.pubGoAt * HR, to: nearPub(a) };
    a.t = rnd(...(where === "work" ? PZ.workTurns : PZ.pubTurns)) * HR;
  }
  return a;
}

export { reset };
