// Looks and names for everyone: what each person looks like on the map (skin tone, hair, clothes,
// how old they are) and, for townsfolk, a first name and surname shared with their household.
//
// None of this changes what happens. It all comes from a random generator of its own, seeded from
// the run seed, so a seeded run plays out exactly the same with or without it, and the same run
// always gives the same people the same names and faces. The simulation only reads it to name
// people in the log.
//
// How it works: townsfolk are grouped into households by home (a block of flats is split into
// several). Each household gets a family background (RULES.looks.backgrounds), which picks the
// surname, the first names (by generation: a grandmother is more likely to be a Margaret than an
// Isla), skin tones and hair colours from name-lists.js. Sometimes the second grown-up comes from
// another background, and their children are a mix of the two. Hair goes grey with age.
// Named survivors keep their names; their looks follow their surname. Officers wear uniform.
// Zombies that shamble in from outside town get a look but no name: nobody knows who they were.
//
// Light-detail townsfolk: looks and names are set once at the start and never change, so being
// light makes no difference.
import { mulberry32 } from "../rng.js";
import { RULES } from "../rules.js";
import { G } from "../state.js";
import {
  BACKGROUNDS,
  GIRLS,
  GREY,
  KID_TOPS,
  LEGS,
  SCARVES,
  SURNAME_BG,
  TOPS,
  WHITE,
} from "./name-lists.js";

const R = RULES.looks;
let rng = mulberry32(1);
const rr = () => rng();
const pk = (a) => a[Math.floor(rr() * a.length)];
const between = ([a, b]) => a + Math.floor(rr() * (b - a + 1));
const weighted = (pairs) => {
  let tot = 0;
  for (const [, w] of pairs) tot += w;
  let r = rr() * tot;
  for (const [v, w] of pairs) if ((r -= w) <= 0) return v;
  return pairs[pairs.length - 1][0];
};
const pickBg = () => weighted(Object.entries(R.backgrounds));
// blend two colours, t from 0 (all a) to 1 (all b)
function mix(a, b, t) {
  const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  let o = "#";
  for (let i = 0; i < 3; i++)
    o += Math.round(p(a, i) * (1 - t) + p(b, i) * t)
      .toString(16)
      .padStart(2, "0");
  return o;
}

function hairColour(bg, age) {
  let c = weighted(BACKGROUNDS[bg].hair);
  if (age >= R.greyFrom) {
    const g = Math.min(1, (age - R.greyFrom) / (R.allGreyAt - R.greyFrom));
    if (rr() < g) c = age >= 70 && rr() < 0.5 ? WHITE : GREY;
    else c = mix(c, GREY, g * 0.5);
  }
  return c;
}

function hairStyle(bg, sex, age, group) {
  const afro = bg === "blackAfrican" || bg === "blackCaribbean";
  if (sex === "f") {
    if (group !== "child" && rr() < BACKGROUNDS[bg].scarf) return "scarf";
    if (group === "elderly") return rr() < 0.6 ? "short" : "bun";
    if (afro && rr() < 0.5) return "curly";
    return weighted([
      ["long", 5],
      ["bun", 2],
      ["short", group === "child" ? 1 : 3],
    ]);
  }
  if (age > 50 && rr() < R.baldChance) return "bald";
  if (afro && rr() < 0.4) return "curly";
  return "short";
}

// one person's look; `other` is a second background for a child of a mixed couple
function makeLook(bg, sex, age, group, other) {
  const B = BACKGROUNDS[bg];
  let skin = pk(B.skin);
  if (other) skin = mix(skin, pk(BACKGROUNDS[other].skin), 0.5);
  const hb = other && rr() < 0.5 ? other : bg,
    style = hairStyle(hb, sex, age, group);
  return {
    sex,
    age,
    group,
    skin,
    hair: hairColour(hb, age),
    style,
    scarf: style === "scarf" ? pk(SCARVES) : null,
    top: group === "child" ? pk(KID_TOPS) : pk(TOPS),
    legs: pk(LEGS),
    stick: group === "elderly" && rr() < R.stickChance,
    first: null,
    sur: null,
  };
}
const ageIn = (group) =>
  between(
    group === "child"
      ? R.childAge
      : group === "elderly"
        ? R.elderlyAge
        : R.adultAge,
  );
const firstName = (bg, sex, group) => pk(BACKGROUNDS[bg][sex][group]);

// a household of townsfolk: one surname, one background (or two, for a mixed couple)
function household(mem) {
  const bg = pickBg(),
    sur = pk(BACKGROUNDS[bg].sur),
    other = rr() < R.mixedCouple ? pickBg() : null,
    partner = other && other !== bg ? other : null;
  let grownUps = 0;
  for (const a of mem) {
    const group = a.ageGroup || "adult",
      sex = rr() < 0.5 ? "f" : "m",
      age = ageIn(group);
    let mine = bg,
      mixed = null;
    if (group === "adult" && grownUps++ === 1 && partner) mine = partner;
    if (group === "child" && partner) {
      mixed = partner;
      if (rr() < 0.5) [mine, mixed] = [partner, bg];
    }
    a.look = makeLook(mine, sex, age, group, mixed);
    a.look.first = firstName(mine, sex, group);
    a.look.sur = sur;
  }
}

// A named survivor's look, to match their name.
function survivorLook(s) {
  const bg = SURNAME_BG[s.sur] || "british",
    sex = GIRLS.has(s.first)
      ? "f"
      : s.first === "Sam" && rr() < 0.5
        ? "f"
        : "m";
  s.look = makeLook(bg, sex, s.age, s.ageGroup || "adult", null);
  s.look.first = s.first;
  s.look.sur = s.sur;
}

// An officer: in uniform, with the surname they're known by.
function officerLook(o) {
  const sur = o.pname.split(" ").pop(),
    bg = SURNAME_BG[sur] || (sur === "Kaur" ? "southAsianHindu" : "british"),
    sex = sur === "Kaur" ? "f" : rr() < 0.35 ? "f" : "m";
  o.look = makeLook(bg, sex, ageIn("adult"), "adult", null);
  o.look.first = firstName(bg, sex, "adult");
  o.look.sur = sur;
  o.look.police = true;
  o.look.rank = o.pname.split(" ")[0];
  if (o.look.style === "long") o.look.style = "bun";
  if (o.look.style === "scarf") o.look.style = "bun";
  o.look.top = "#1e2a44";
  o.look.legs = "#15171c";
}

// One of the dead from outside town: a look, but nobody here knows their name.
function strangerLook(a) {
  const group = rr() < 0.2 ? "elderly" : "adult";
  a.look = makeLook(pickBg(), rr() < 0.5 ? "f" : "m", ageIn(group), group);
}

// Everyone at the start of a run (called at the end of reset, once everyone exists).
function giveLooks(seed) {
  rng = mulberry32((seed ^ 0x51ed270b) >>> 0);
  for (const s of G.S) survivorLook(s);
  // townsfolk by home; flats hold several households
  const homes = new Map();
  for (const a of G.ag) {
    if (a.first || a.look) continue;
    if (a.type === "p") officerLook(a);
    else if (!a.home) strangerLook(a);
    else {
      if (!homes.has(a.home)) homes.set(a.home, []);
      homes.get(a.home).push(a);
    }
  }
  for (const [l, mem] of homes) {
    if (l.kind !== "flats") {
      household(mem);
      continue;
    }
    for (let i = 0; i < mem.length;) {
      const n = between(R.flatHousehold);
      household(mem.slice(i, i + n));
      i += n;
    }
  }
}

// Anyone who turns up later (a dropped zombie, a horde).
function giveLook(a) {
  if (!a.look) strangerLook(a);
  return a;
}

// What to call someone in the log: survivors by first name, officers by rank, townsfolk in full.
function nameOf(a) {
  if (a.first) return a.first;
  if (a.pname) return a.pname;
  if (a.look && a.look.first) return `${a.look.first} ${a.look.sur}`;
  return null;
}

export { giveLooks, giveLook, nameOf };
