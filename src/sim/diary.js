// The diary: the everyday side of the personal log, so you can tell what's going on with a dot.
//
// journal.js writes down the big moments. This file adds everything around them, in each person's
// own voice:
//   daily life    getting to work, an evening out, pottering at home, meals, going to bed and how
//                 they slept;
//   chats         who they talked to, what about (work, hobbies, family, the heat, the news, later
//                 the attacks, supplies, rumours and the people they've lost) and how it went;
//   thoughts      every few hours awake, whatever is weighing on them most: hunger, fear, someone
//                 missing, being cooped up, a grudge, a debt, what they can't quite believe;
//   reasons       why they've just chosen to do what they're doing;
//   frustrations  a place picked clean, no way in, having to run, the car running dry.
//
// Like the rest of the log, it only writes down what the simulation has already decided. It never
// changes a decision and never draws from the simulation's random numbers: wording is picked by a
// fixed rule from who they are and the time, so seeded runs play out exactly as before.
// Numbers (how often) are in RULES.diary.
import { G } from "../state.js";
import { DAY, bid, ti } from "../core.js";
import { KNOW } from "./awareness.js";
import { BOOK, note } from "./journal.js";
import { believes, belief } from "./knowledge.js";
import { FAMILY, alive, rel } from "./people.js";
import { zNear } from "./movement.js";
import { hour, dayNo } from "./time.js";
import { RULES } from "../rules.js";

const R = RULES.diary;
const HOUR = DAY / 24;

// A fixed choice from a list: the same person at the same moment always gets the same line.
const fix = (s, list, salt = 0) =>
  list.length
    ? list[
        Math.abs((s.id || 0) * 31 + Math.floor(G.clock / 7) * 17 + salt * 13) %
          list.length
      ]
    : "";
const partOfDay = () => {
  const h = hour();
  return h < 5
    ? "night"
    : h < 12
      ? "morning"
      : h < 17
        ? "afternoon"
        : h < 22
          ? "evening"
          : "night";
};
const persona = (s, p) => (s.persona || []).includes(p);
const where = (s) => {
  const b = bid[ti(s)];
  return b >= 0 ? G.L[b] : null;
};

// The hobby from their bio, as something to chat about.
const HOBBYTALK = {
  "never misses the Thursday pub quiz": "the pub quiz",
  "plays five-a-side on Sundays": "Sunday's five-a-side",
  "keeps an allotment": "the allotment",
  "collects old vinyl": "records",
  "follows the cricket religiously": "the cricket",
  "is learning the guitar, badly": "guitar lessons",
  "walks along the river every morning": "the walk along the river",
  "does the crossword in pen": "the crossword",
  "bakes for the church fete": "the church fete",
  "is restoring an old motorbike in the garage": "the motorbike in the garage",
  "runs a book club": "the book club",
  "sings in the church choir": "the choir",
  "is mad about Formula 1": "the Grand Prix",
  "goes fishing at the weekend": "fishing",
};
function hobby(s) {
  for (const h in HOBBYTALK) if ((s.bio || "").includes(h)) return HOBBYTALK[h];
  return null;
}
const job = (s) => (s.job && s.job !== s.home ? s.job.name : null);

// ---------------------------------------------------------------- what each entry says
const DIARY = {
  // daily life
  atWork: (s, t, { place }) => [
    `Got to work at ${place}.`,
    "hope",
    0,
    KNOW(s)
      ? [
          "Kept looking out of the window.",
          "Everyone's on edge. Nobody's saying why.",
        ]
      : t.gloomy
        ? ["Another day, another pound.", "Same old."]
        : t.cheery
          ? ["Good to be busy.", "Nice lot, this shift."]
          : ["Head down, get through it.", "Kettle on first."],
  ],
  visiting: (s, t, { place }) => [
    `Spent some time at ${place}.`,
    "warmth",
    1,
    [
      "Good to get out of the house.",
      "Needed a change of scene.",
      "Busier than usual.",
    ],
  ],
  pottering: (s, t, { act, place }) => [
    {
      cook: `Made something to eat at ${place}.`,
      sit: `Sat at the table at ${place} for a bit.`,
      lounge: `Put my feet up at ${place}.`,
      window: `Watched the street from the window at ${place}.`,
      wash: `Had a wash at ${place}.`,
      read: `Read for a while at ${place}.`,
    }[act] || `Pottered about at ${place}.`,
    act === "window" && KNOW(s) ? "fear" : "warmth",
    act === "window" && KNOW(s) ? -1 : 1,
    act === "window"
      ? KNOW(s)
        ? [
            "Nothing moving. That's worse, somehow.",
            "Counted them. Lost count.",
            "Saw someone running. Didn't see what from.",
            "Curtains half shut. Just in case.",
          ]
        : [
            partOfDay() === "evening"
              ? "Lovely evening out there."
              : "Quiet out there.",
            "Nosy, I know.",
            "Next door's car's gone again.",
            "Kids on bikes, dogs on leads. Normal.",
          ]
      : KNOW(s)
        ? [
            "Trying to keep things normal.",
            "Couldn't settle to it.",
            "Kept stopping to listen.",
            "Hands needed something to do.",
          ]
        : {
            cook: [
              "Nothing fancy.",
              "Burnt it a bit.",
              "Should've got a takeaway.",
            ],
            sit: ["Bit of peace.", "Thinking about nothing much."],
            lounge: ["Telly on, brain off.", "Could've dozed off.", "Lovely."],
            wash: ["Felt human again.", "Needed that in this heat."],
            read: ["Couldn't put it down.", "Same page three times."],
          }[act] || ["Simple pleasures."],
  ],
  ate: (s, t, { left }) => [
    left ? "Had something to eat." : "Ate the last of what I was carrying.",
    left ? "relief" : "fear",
    left ? 1 : -1,
    left
      ? KNOW(s)
        ? ["Cold, straight from the tin.", "Eat while you can."]
        : ["Hit the spot.", "Should eat better, really."]
      : ["That's it. Nothing left on me.", "Need to find more. Soon."],
  ],
  bedtime: (s, t, { place, home }) => [
    partOfDay() !== "night" && partOfDay() !== "evening"
      ? home
        ? "Had a lie-down."
        : `Had a lie-down at ${place}.`
      : home
        ? "Turned in for the night."
        : `Bedded down at ${place}.`,
    (s.fear || 0) + (s.dread || 0) > R.uneasySleep ? "fear" : "relief",
    0,
    (s.fear || 0) + (s.dread || 0) > R.uneasySleep
      ? ["Lay there listening to every noise.", "Not sure I'll sleep."]
      : home
        ? ["Own bed. Bliss.", "Out like a light."]
        : [
            "Strange place to sleep.",
            "Floor's hard. I'm tired enough not to care.",
          ],
  ],
  woke: (s, t, { bad }) => [
    bad ? "Woke up. Slept badly." : "Woke up feeling all right.",
    bad ? "fear" : "hope",
    bad ? -1 : 1,
    bad
      ? ["Dreamt about them.", "Every creak woke me.", "Need more than this."]
      : ["New day.", "Right. Let's go."],
  ],
  // chats
  chat: (s, t, { o, topic, how }) => {
    const warm = /^(Good|Had a laugh|Helped|Glad|Felt less)/.test(how),
      sour = /^(Bit tense|Awkward|Barely|We argued|They don't)/.test(how);
    return [
      `Talked with ${o.first} about ${topic}. ${how}`,
      warm ? "warmth" : sour ? "anger" : "hope",
      warm ? 1 : sour ? -1 : 0,
      [],
    ];
  },
  // thoughts
  thought: (s, t, { txt, feel }) => [
    txt,
    feel,
    feel === "fear" || feel === "grief" || feel === "anger" ? -1 : 0,
    [],
  ],
  // reasons
  decided: (s, t, { txt }) => [txt, "resolve", 0, []],
  // frustrations
  pickedClean: (s, t, { place, home }) => [
    home
      ? `Looked for some at ${place}. None left.`
      : `Went all the way to ${place}. Picked clean.`,
    "anger",
    -1,
    ["Someone got there first.", "Waste of a trip. A dangerous waste."],
  ],
  noWay: (s, t, { place }) => [
    `Couldn't find a way to ${place}.`,
    "anger",
    -1,
    ["Every way was blocked.", "Gave up. For now."],
  ],
  hadToRun: (s, t, { place }) => [
    `Had to run from one of them${place ? ` near ${place}` : ""}. Didn't get done what I set out to do.`,
    "fear",
    -2,
    ["Heart's still going.", "Too close. Far too close."],
  ],
  outOfFuel: () => [
    "The car ran out of petrol.",
    "anger",
    -1,
    ["Of course it did.", "Walking, then."],
  ],
};
Object.assign(BOOK, DIARY);

// ---------------------------------------------------------------- daily life
function diaryArrive(s, g) {
  const place = g.b && g.b.name;
  if (g.kind === "work") {
    if (s.workDay === dayNo()) return;
    s.workDay = dayNo();
    note(s, "atWork", { place, key: false });
  } else if (g.kind === "visit" || g.kind === "home") {
    if (G.clock - (s.potT ?? -1e9) < R.potterGapHours * HOUR) return;
    s.potT = G.clock;
    note(s, g.kind === "visit" ? "visiting" : "pottering", {
      act: g.act,
      place,
      key: false,
    });
  }
}
function diaryEat(s) {
  note(s, "ate", { left: s.inv.food > 0, key: "ate" });
}

// ---------------------------------------------------------------- chats
// What two people talk about: everyday life before anything's wrong, the outbreak after.
function topicOf(s, o) {
  const kn = KNOW(s),
    out = [];
  if (kn === 0) {
    out.push(
      "the heat",
      "how close it's been at night",
      "whether it'll ever rain",
      "the price of everything",
      "the roadworks on the high street",
      "holidays",
      "the telly last night",
    );
    const h = hobby(o);
    if (h) out.push(h);
    if (job(o)) out.push(`work at ${job(o)}`);
    if (FAMILY.includes(rel(s, o).k))
      out.push(
        "what to have for tea",
        "family stuff",
        "whose turn it is to wash up",
        "the bills",
      );
    else out.push("people we both know");
    if (G.events.some((e) => e.kind === "radio"))
      out.push("what was on the radio");
    if (G.events.some((e) => e.kind === "arrest"))
      out.push("all the police about");
    if (belief(s, "violent") > 0) out.push("the trouble in town");
  } else {
    out.push(
      "the attacks",
      "whether it's safe to go out",
      "food and water",
      "what the police are doing",
    );
    if (believes(s, "rise")) out.push("the dead getting back up");
    if (believes(s, "head")) out.push("going for the head");
    if (believes(s, "bite")) out.push("keeping away from anyone bitten");
    if (s.lost && s.lost.length) out.push("the people we've lost");
    if (s.haven && s.haven !== s.home) out.push("whether we'll ever get home");
    if (G.events.some((e) => e.kind === "radio")) out.push("the radio");
    for (const w of ["fever", "drugs", "body"])
      if (believes(s, w)) out.push("what's really going on");
  }
  return fix(s, out, o.id || 0);
}
function howItWent(s, o) {
  const t = rel(s, o).t,
    gloomy = persona(s, "gloomy") || persona(s, "anxious"),
    grudged = (s.memories || []).some(
      (m) =>
        m.who === o.id &&
        ["stole", "shutOut", "tookLast", "abandoned"].includes(m.kind),
    );
  if (grudged) return "Barely civil.";
  if (KNOW(s) > 0)
    return t >= R.warmChat
      ? fix(
          s,
          [
            "Helped to talk it through.",
            "Glad they're here.",
            "Felt less alone.",
          ],
          3,
        )
      : t >= R.okChat
        ? fix(
            s,
            ["Didn't settle anything.", "Neither of us knows what to do."],
            5,
          )
        : fix(s, ["We argued about it.", "They don't get it. Or I don't."], 7);
  if (t >= R.warmChat)
    return fix(
      s,
      ["Good to talk.", "Had a laugh.", "Good to have them around."],
      3,
    );
  if (t >= R.okChat)
    return gloomy
      ? fix(s, ["Didn't help much.", "Fine, I suppose."], 5)
      : fix(s, ["Pleasant enough.", "Nice to chat."], 5);
  return fix(s, ["Bit tense.", "Awkward. Didn't last long."], 7);
}
function diaryChat(s, o) {
  s.chatT = s.chatT || {};
  const gap = s.home === o.home ? R.housemateChatGapHours : R.chatGapHours;
  if (G.clock - (s.chatT[o.id] ?? -1e9) < gap * HOUR) return;
  s.chatT[o.id] = G.clock;
  if (o.chatT) o.chatT[s.id] = G.clock;
  else o.chatT = { [s.id]: G.clock };
  const topic = topicOf(s, o);
  note(s, "chat", { o, topic, how: howItWent(s, o), key: false });
  note(o, "chat", { o: s, topic, how: howItWent(o, s), key: false });
}

// ---------------------------------------------------------------- thoughts
function thoughtOf(s) {
  const kn = KNOW(s);
  // someone missing
  const miss = (s.lost || []).find((x) => x.noted && x.z && x.z.first);
  if (miss)
    return [
      fix(s, [
        `Where is ${miss.z.first}? Nobody's seen them.`,
        `Keep looking for ${miss.z.first} in every face.`,
      ]),
      "grief",
    ];
  if (s.hunger > R.hungryAt)
    return [
      fix(s, [
        "Can't stop thinking about food.",
        "Stomach's been growling for hours.",
      ]),
      "fear",
    ];
  if (s.thirst > R.hungryAt)
    return [
      fix(s, ["Mouth like sandpaper.", "Would kill for a glass of water."]),
      "fear",
    ];
  if (s.fatigue > R.tiredAt)
    return [
      fix(s, ["So tired I can barely see straight.", "Everything aches."]),
      "despair",
    ];
  // a grudge or a debt on their mind
  const g = (s.memories || []).filter((m) =>
    ["stole", "shutOut", "tookLast", "abandoned", "refused"].includes(m.kind),
  );
  if (g.length && (s.id + Math.floor(G.clock / HOUR)) % 3 === 0) {
    const o = G.S[g[g.length - 1].who];
    if (o && alive(o))
      return [
        fix(s, [
          `Still thinking about what ${o.first} did.`,
          `I don't trust ${o.first}. Not any more.`,
        ]),
        "anger",
      ];
  }
  if (s.haven && s.haven !== s.home) {
    const long = G.clock - (s.holedAt || 0) > R.coopedHours * HOUR;
    return long
      ? [
          fix(s, [
            "Going stir crazy in here.",
            "Same four walls. Same faces.",
            "If I have to hear that cough one more time…",
          ]),
          "anger",
        ]
      : [
          fix(s, [
            `Wonder what ${s.home.name} looks like now.`,
            "Miss my own bed.",
          ]),
          "grief",
        ];
  }
  if (kn > 0 && (s.dread || 0) + (s.fear || 0) > R.scaredAt) {
    if (believes(s, "rise"))
      return [
        fix(s, [
          "Keep seeing it get back up.",
          "What if everyone who dies… no.",
          "Dead doesn't mean dead any more.",
        ]),
        "fear",
      ];
    return [
      fix(s, [
        "Something is badly wrong out there.",
        "Every siren makes me jump.",
        "Nobody's telling us anything.",
      ]),
      "fear",
    ];
  }
  // half-believing
  for (const f of ["rise", "bite"])
    if (
      !believes(s, f) &&
      belief(s, f) >= RULES.knowledge.believeAt * RULES.knowledge.wonderAt
    )
      return [
        f === "rise"
          ? fix(s, [
              "The dead getting up? Don't be daft. Still…",
              "Can't get what they said out of my head.",
            ])
          : fix(s, [
              "Is it the bite? Is that how it spreads?",
              "Keep checking my arms for scratches.",
            ]),
        "fear",
      ];
  if (kn > 0)
    return [
      fix(s, ["Just get through today.", "Keep your head down. Keep going."]),
      "resolve",
    ];
  // ordinary life
  const h = hobby(s),
    opts = [
      "Too hot to think.",
      "Must ring Mum.",
      "Should sort the garden out.",
      partOfDay() === "evening"
        ? "Early night, I think."
        : "Fancy a takeaway tonight.",
      "Need to book the car in.",
      "Haven't heard from my sister in weeks.",
      "Could do with a holiday.",
      "Bins go out tomorrow.",
    ];
  if (h) opts.push(`Looking forward to ${h}.`);
  if (job(s)) opts.push(`Work tomorrow. ${job(s)} again.`);
  if (G.events.some((e) => e.kind === "arrest" || e.kind === "bite"))
    opts.push("Sirens again. What's going on in this town?");
  return [fix(s, opts), persona(s, "gloomy") ? "despair" : "hope"];
}

// Checked every tick for each named survivor: sleep and waking, and the odd passing thought.
function diaryTick(s) {
  if (s.type !== "s" || s.gone) return;
  const d = (s.dy = s.dy || { sleeping: s.sleeping, thT: G.clock });
  if (s.sleeping !== d.sleeping) {
    d.sleeping = s.sleeping;
    const l = where(s);
    if (s.sleeping)
      note(s, "bedtime", {
        place: l ? l.name : "outside",
        home: l === s.home,
        key: "bed",
      });
    else
      note(s, "woke", {
        bad:
          (s.fear || 0) + (s.dread || 0) > R.uneasySleep ||
          s.fatigue > R.tiredAt,
        key: "woke",
      });
    return;
  }
  if (s.sleeping || G.clock - d.thT < R.thoughtEveryHours * HOUR) return;
  d.thT = G.clock;
  const [txt, feel] = thoughtOf(s);
  note(s, "thought", { txt, feel, key: false });
}

// ---------------------------------------------------------------- reasons
function diaryDecide(s, o) {
  const b = o.b,
    p = o.p,
    near = b ? zNear(b.cx, b.cy, 7) : 0,
    risk = near
      ? ` ${near === 1 ? "One of them was" : `${near} of them were`} near there.`
      : "";
  const txt = {
    food: b && `Hungry. Heading to ${b.name} for food.${risk}`,
    water: b && `Thirsty. Going to ${b.name} for water.${risk}`,
    meds: b && `Hurt. Need bandages, so going to ${b.name}.${risk}`,
    arm: b && `Want something to fight with. Trying ${b.name}.${risk}`,
    planks: b && `Need planks to board up. ${b.name} should have some.${risk}`,
    fortify: b && `Boarding up ${b.name}.`,
    island:
      b &&
      `Making for the boats at the ${b.name}. The dead can't follow us onto the island.${risk}`,
    ashore: `Can't stay on the island for ever. Rowing back across.`,
    guard: b && `Keeping watch at ${b.name} while the others sleep.`,
    heal: p && `${p.first} is hurt. Taking them a bandage.`,
    ask: p && `Going to ask ${p.first} for food. Hate asking.`,
    care: p && `Going to look after ${p.first}.`,
    check:
      "Someone out there looks really ill. Going to see if they're all right.",
    shelter: b && `Caught out in the open. Getting inside ${b.name}.`,
    visit: b && `Heading over to ${b.name}.`,
    rumour:
      b && `Everyone's saying ${b.name} is the place to be. Going to see.`,
    movein: o.mv && `Can't go home. Going to ${o.mv.first}'s.`,
    pickup: o.p2 && `${o.p2.first} is still at school. Going to get them.`,
  }[o.kind];
  // the same kind of plan isn't written down again too soon (people rethink every few seconds)
  s.decT = s.decT || {};
  if (!txt || G.clock - (s.decT[o.kind] ?? -1e9) < R.decideGapHours * HOUR)
    return;
  s.decT[o.kind] = G.clock;
  note(s, "decided", {
    txt,
    key: "decide:" + o.kind + (b ? b.id : p ? "p" + p.id : ""),
  });
}

// ---------------------------------------------------------------- frustrations
const diaryPickedClean = (s, b) =>
  note(s, "pickedClean", {
    place: b.name,
    home: b === s.home || b === s.haven,
    key: "clean:" + b.id,
  });
const diaryNoWay = (s, b) =>
  note(s, "noWay", { place: b.name, key: "noway:" + b.id });
const diaryRan = (s) => {
  const l = where(s);
  note(s, "hadToRun", { place: l ? l.name : null, key: "ran" });
};
const diaryFuel = (s) => note(s, "outOfFuel", { key: "fuel" });

export {
  diaryArrive,
  diaryEat,
  diaryChat,
  diaryTick,
  diaryDecide,
  diaryPickedClean,
  diaryNoWay,
  diaryRan,
  diaryFuel,
};
