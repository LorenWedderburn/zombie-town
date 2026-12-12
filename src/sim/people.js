// Names, traits, relationship kinds and trust helpers.
import { giveBedtime } from "./sleep.js";
import { G } from "../state.js";
import { clamp, pick, ri, rnd } from "../core.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { giveBody } from "./body.js";
import { giveCharacter } from "./character.js";

const FIRST = [
  "Maya",
  "Tom",
  "Priya",
  "Dev",
  "Grace",
  "Callum",
  "Aisha",
  "Joe",
  "Hannah",
  "Marcus",
  "Ivy",
  "Sam",
  "Nadia",
  "Ollie",
  "Rosa",
  "Kwame",
  "Ellie",
  "Finn",
  "Leah",
  "Arjun",
  "Bea",
  "Theo",
  "Zara",
  "Owen",
  "Mei",
  "Luca",
  "Esther",
  "Ravi",
  "Clara",
  "Jonah",
];
const SUR = [
  "Okafor",
  "Patel",
  "Hughes",
  "Novak",
  "Reid",
  "Chen",
  "Walsh",
  "Mensah",
  "Kowalski",
  "Shah",
  "Bennett",
  "Ali",
  "Doyle",
  "Haddad",
];
const HUES = [
  "#ffd34d",
  "#ff6fa8",
  "#6fd3ff",
  "#c38bff",
  "#ffffff",
  "#ff9f6f",
  "#7fffd4",
  "#f0e68c",
  "#ffb3c7",
  "#9fb8ff",
  "#ffe0a3",
  "#d4a5ff",
  "#ffcf99",
  "#a3f7ff",
];
const TRAITS = [
  "Brave",
  "Cowardly",
  "Medic",
  "Scavenger",
  "Ex-cop",
  "Athlete",
  "Farmer",
];
// everyone also has one sleep habit (see sleep.js), shown with their traits
const SLEEP = [
  "Sleeps well",
  "Light sleeper",
  "Heavy sleeper",
  "Night owl",
  "Early riser",
  "Up in the night",
];
const CLASH = [["Brave", "Cowardly"]];
// ages, jobs, personality and a short bio for each named survivor
const TRAITDESC = {
  Brave: "fights rather than flees; better odds up close",
  Cowardly: "runs early and avoids risky trips",
  Medic: "heals more with bandages and helps the hurt",
  Scavenger: "finds more when searching",
  "Night owl": "tires slowly and sees better at night",
  "Ex-cop": "starts with a gun and shoots straighter",
  Athlete: "runs faster",
  Farmer: "harvests more from the fields",
  "Light sleeper": "wakes at the slightest sound",
  "Heavy sleeper": "sleeps through almost anything",
  "Sleeps well": "wakes if something comes close",
  "Early riser": "up at first light, whatever happened in the night",
  "Up in the night": "gets up in the small hours for the loo",
};
const TRAITLINE = {
  Brave: "Not one to back down.",
  Cowardly: "Tends to panic under pressure.",
  Medic: "First-aid trained and good in a crisis.",
  Scavenger: "Can make something out of whatever's lying around.",
  "Night owl": "Has always come alive after dark.",
  "Ex-cop": "Spent years on the force.",
  Athlete: "Fit and quick on their feet.",
  Farmer: "Has worked the land for years.",
  "Light sleeper": "Wakes if a floorboard creaks.",
  "Heavy sleeper": "Could sleep through a thunderstorm.",
  "Sleeps well": "",
  "Early riser": "Up with the lark.",
  "Up in the night": "Never sleeps through the night.",
};
const PERSONA = [
  ["warm", "reserved"],
  ["cheerful", "gloomy"],
  ["easy-going", "anxious"],
  ["stubborn", "agreeable"],
  ["practical", "dreamy"],
  ["talkative", "quiet"],
  ["proud", "modest"],
];
const HOBBY = [
  "never misses the Thursday pub quiz",
  "plays five-a-side on Sundays",
  "keeps an allotment",
  "collects old vinyl",
  "follows the cricket religiously",
  "is learning the guitar, badly",
  "walks along the river every morning",
  "does the crossword in pen",
  "bakes for the church fete",
  "is restoring an old motorbike in the garage",
  "runs a book club",
  "sings in the church choir",
  "is mad about Formula 1",
  "goes fishing at the weekend",
];
const JOBTITLES = {
  hospital: ["Nurse", "Doctor", "Hospital porter"],
  surgery: ["GP receptionist", "Practice nurse"],
  carehome: ["Care worker"],
  school: ["Teacher", "Teaching assistant", "School caretaker"],
  supermarket: ["Checkout supervisor", "Shelf stacker"],
  pub: ["Bar manager", "Barman"],
  chippy: ["Chip shop owner"],
  library: ["Librarian"],
  petrol: ["Petrol station attendant"],
  leisure: ["Lifeguard", "Fitness instructor"],
  cinema: ["Projectionist", "Cinema usher"],
  station: ["Ticket inspector"],
  church: ["Vicar", "Church warden"],
  hardware: ["DIY store assistant"],
  grocery: ["Greengrocer"],
  pharmacy: ["Pharmacist"],
  foodcourt: ["Café owner"],
  clothes: ["Shop assistant"],
  electronics: ["Phone shop manager"],
  sports: ["Sports shop assistant"],
  outdoor: ["Outdoor shop assistant"],
  concourse: ["Security guard"],
  foodwh: ["Forklift driver", "Warehouse manager"],
  timber: ["Timber yard worker"],
  depot: ["Lorry driver", "Mechanic"],
  storage: ["Warehouse operative"],
  bottling: ["Line operator"],
  barn: ["Farmhand"],
  field: ["Farmhand"],
  bakery: ["Baker"],
  butcher: ["Butcher"],
  bookies: ["Bookmaker's cashier"],
  charity: ["Charity shop volunteer"],
  barber: ["Barber"],
  takeaway: ["Takeaway owner"],
  newsagent: ["Newsagent"],
  gunsmith: ["Gunsmith"],
  vet: ["Vet", "Veterinary nurse"],
  garden: ["Garden centre assistant"],
  builders: ["Builders' merchant"],
  fuel: ["Tanker driver"],
  units: ["Storage manager"],
};
function profiles(house) {
  const work = G.L.filter(
    (l) =>
      JOBTITLES[l.kind] && !(l.kind === "field" && l.name === "Allotments"),
  );
  for (const m of house) {
    const fam = (a, b) => rel(a, b).k;
    if (m.length === 1) m[0].age = ri(20, 78);
    else if (m.length === 2) {
      const a = fam(m[0], m[1]) === "partner" ? ri(24, 70) : ri(19, 60);
      m[0].age = a;
      m[1].age = clamp(a + ri(-6, 6), 18, 85);
    } else {
      const a = ri(...RULES.body.parentAge),
        [g0, g1] = RULES.body.childAgeGap;
      m[0].age = a;
      m[1].age = clamp(a + ri(-4, 4), 24, 85);
      for (const c of m.slice(2)) c.age = ri(Math.max(3, a - g1), a - g0);
    }
    for (const s of m) giveBody(s);
  }
  const schools = G.L.filter((l) => l.kind === "school"),
    schoolFor = (h) =>
      schools.reduce(
        (b, l) =>
          !b ||
          Math.hypot(l.cx - h.cx, l.cy - h.cy) <
            Math.hypot(b.cx - h.cx, b.cy - h.cy)
            ? l
            : b,
        null,
      );
  for (const s of G.S) {
    // nobody takes a job further from home than townsfolk would (RULES.civilians.maxCommute)
    const near = work.filter(
        (l) =>
          Math.hypot(l.cx - s.home.cx, l.cy - s.home.cy) <
          RULES.civilians.maxCommute,
      ),
      jobs = near.length ? near : work;
    const pickJob = (kinds) => {
      const c = jobs.filter((l) => kinds.includes(l.kind));
      return c.length ? pick(c) : null;
    };
    let place = null,
      title = "";
    if (s.ageGroup === "child") {
      title = s.age < 5 ? "Too young for school" : "Pupil";
      if (s.age >= 5) place = schoolFor(s.home);
    } else if (has(s, "Ex-cop")) {
      title = s.age > 50 ? "Retired police officer" : "Security guard";
      if (s.age <= 50) place = pickJob(["concourse", "supermarket"]);
    } else if (has(s, "Farmer") && s.home.kind === "farmhouse") {
      title = "Farmer";
      place = s.home;
    } else if (has(s, "Medic"))
      place = pickJob(["hospital", "surgery", "carehome"]);
    else if (s.age <= 21 && random() < 0.6) title = "Student";
    else place = pick(jobs);
    if (place && !title) title = pick(JOBTITLES[place.kind]);
    if (!title) title = "Unemployed";
    if (s.age >= 67 && title !== "Retired police officer") {
      title = "Retired " + title.toLowerCase();
      place = null;
    }
    s.job = place;
    s.jobTitle =
      title +
      (place && place !== s.home
        ? " at " + place.name
        : place === s.home && place
          ? " at " + place.name
          : "");
    giveCharacter(s);
    giveBedtime(s);
    s.persona = PERSONA.slice()
      .sort(() => random() - 0.5)
      .slice(0, 2)
      .map((p) => pick(p));
    s.bio =
      `${s.first} is ${s.persona[0]} and ${s.persona[1]}, and ${pick(HOBBY)}. ` +
      s.traits
        .map((t) => TRAITLINE[t])
        .filter(Boolean)
        .join(" ");
  }
}

const KL = {
  partner: "Partner",
  sibling: "Sibling",
  parent: "Parent",
  child: "Child",
  friend: "Friend",
  neighbour: "Neighbour",
  stranger: "Stranger",
  met: "Acquaintance",
  rival: "Rival",
};
const FAMILY = ["partner", "sibling", "parent", "child"];

const SPEEDS = [1, 2, 4, 8, 16, 32, 64];
const COPS = [
  "Officer Harris",
  "Officer Byrne",
  "Sergeant Kaur",
  "Officer Mills",
  "Officer Grant",
];
const has = (s, t) => s.traits.includes(t);
const alive = (s) => s.type === "s" && !s.gone;
const rel = (a, b) => G.R[a.id][b.id];
const trust = (a, b, d) => {
  const r = rel(a, b);
  r.t = clamp(r.t + d, 0, 100);
};
const link = (a, b, k, kb, t) => {
  const j = RULES.start.trustJitter;
  G.R[a.id][b.id] = { k, t: clamp(t + rnd(-j, j), 0, 100) };
  G.R[b.id][a.id] = { k: kb, t: clamp(t + rnd(-j, j), 0, 100) };
};
function traits() {
  const t = [pick(TRAITS)];
  if (random() < RULES.traits.secondTraitChance) {
    const u = pick(TRAITS);
    if (
      u !== t[0] &&
      !CLASH.some(
        ([a, b]) => (t[0] === a && u === b) || (t[0] === b && u === a),
      )
    )
      t.push(u);
  }
  // and a sleep habit
  const w = RULES.sleep.habits;
  let r = random() * SLEEP.reduce((a, k) => a + w[k], 0);
  for (const k of SLEEP) {
    r -= w[k];
    if (r < 0) {
      t.push(k);
      break;
    }
  }
  return t;
}

export {
  FIRST,
  SUR,
  HUES,
  TRAITS,
  CLASH,
  TRAITDESC,
  TRAITLINE,
  PERSONA,
  HOBBY,
  JOBTITLES,
  profiles,
  KL,
  FAMILY,
  SPEEDS,
  COPS,
  has,
  alive,
  rel,
  trust,
  link,
  traits,
};
