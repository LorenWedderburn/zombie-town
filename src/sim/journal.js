// The personal log: what has happened to each named person, and how they felt about it.
//
// Every named survivor keeps a log from the first tick of a run, whether or not anyone is
// watching them, so clicking anyone shows their whole story so far. Each entry is one line about
// what happened ("Priya shared water with me.") plus, usually, a short inner reaction in their own
// voice ("There are still good people."). Which reaction they have depends on who they are:
// honesty, self-preservation, traits like Brave, and their personality words.
//
// The log only ever writes down what the simulation has already decided. It never changes a
// decision and never draws from the simulation's random numbers (reactions are picked by a fixed
// rule from who they are and how long their log is), so seeded runs play out exactly as before.
//
// Built to be fed by later sessions:
// - Every entry carries a `feel` (hope, warmth, relief, resolve, fear, grief, despair, anger or
//   guilt) and a signed `weight` from -5 to +5. Values and mood (Session 26) can turn recent
//   weights into a mood, and write its big mood swings here with `note(s, "mood", …)`.
// - Entries about another person carry `about` (their id). Memories (Session 5) can record its
//   memories from the same moments, and anything else can call `note()` with a new kind.
// - Anyone with a `first` name can have a log, so civilians who step up into named characters
//   later just start getting entries: the log is created on their first entry.
import { G } from "../state.js";

// Other modules listen to every note() here (lingering.js). A hook list, not an
// import, so journal.js stays free of import cycles.
export const noteHooks = [];
import { RULES } from "../rules.js";
import { dayNo, stamp } from "./time.js";

const J = RULES.journal;

// A few words on who someone is, used to pick a reaction that fits them.
function tone(s) {
  const t = s.traits || [],
    p = s.persona || [],
    sp = s.selfPreservation ?? 5,
    ho = s.honesty ?? 5;
  return {
    hard: sp >= 8,
    soft: sp <= 3,
    honest: ho >= 8,
    liar: ho <= 3,
    nervy: t.includes("Cowardly") || p.includes("anxious"),
    brave: t.includes("Brave"),
    gloomy: p.includes("gloomy"),
    cheery: p.includes("cheerful"),
    medic: t.includes("Medic"),
    knows: (s.aw || 0) >= RULES.awareness.knows,
  };
}

// What each kind of entry says. Each returns [what happened, feel, weight, reactions to pick from].
// `o` is the other person involved, if any; the rest of `x` is whatever that moment needs.
const BOOK = {
  // sharing and refusing
  shareGave: (s, t, { o, key }) => [
    `Gave ${o.first} some ${key}.`,
    "warmth",
    1,
    t.hard
      ? [
          "Can't keep doing that. We'll need it ourselves.",
          "That's a favour I'll be calling in.",
        ]
      : t.soft
        ? [
            "We look after each other. That's the only way through this.",
            "I'd want someone to do the same for me.",
          ]
        : ["Felt right.", `${o.first} needed it more than I did.`],
  ],
  shareGot: (s, t, { o, key }) => [
    `${o.first} shared ${key} with me.`,
    "warmth",
    2,
    t.gloomy
      ? ["Kind. For now. Let's see how long kindness lasts."]
      : [
          "I won't forget that.",
          "There are still good people.",
          `I owe ${o.first} one.`,
        ],
  ],
  refused: (s, t, { o, key }) =>
    t.hard
      ? [
          `Turned ${o.first} down for ${key}.`,
          "resolve",
          0,
          [
            "Barely enough for me. That's just how it is now.",
            "Can't save everyone.",
          ],
        ]
      : [
          `Turned ${o.first} down for ${key}.`,
          "guilt",
          -1,
          t.soft
            ? [
                "I hated saying no. I hated it.",
                `I keep seeing ${o.first}'s face.`,
              ]
            : ["Sorry, but no. Not this time.", "I need it. I do."],
        ],
  refusedMe: (s, t, { o, key }) => [
    `${o.first} wouldn't share ${key} with me.`,
    "anger",
    -2,
    t.soft
      ? ["Maybe they really don't have enough. Maybe."]
      : [
          "Unbelievable.",
          "Noted. I'll remember that.",
          `So that's who ${o.first} really is.`,
        ],
  ],
  // wounds
  bandaged: (s, t, { o }) => [
    `Patched up ${o.first}.`,
    "warmth",
    1,
    t.medic
      ? ["This is what I trained for.", "Clean, tight, done. Next."]
      : ["My hands were shaking the whole time.", "Hope that holds."],
  ],
  bandagedMe: (s, t, { o }) => [
    `${o.first} patched up my wounds.`,
    "relief",
    2,
    ["Might have saved my life.", "Stings like anything. Grateful, though."],
  ],
  // warnings
  warned: (s, t, { o, bel, fact }) => [
    `Told ${o.first} ${fact || "about the dead"}. ${bel ? `${o.first} believed me.` : `${o.first} laughed it off.`}`,
    bel ? "resolve" : "anger",
    bel ? 0 : -1,
    bel
      ? ["At least someone's listening."]
      : [
          "They'll see. I hope they see it in time.",
          "Why won't anyone listen?",
        ],
  ],
  warnedBy: (s, t, { o, bel, fact }) =>
    bel
      ? [
          `${o.first} told me ${fact || "the dead are getting back up"}.`,
          "fear",
          -1,
          [
            "I didn't want to believe it. I do.",
            "My hands won't stop shaking.",
          ],
        ]
      : [
          `${o.first} told me ${fact || "the dead are getting back up"}.`,
          "resolve",
          0,
          ["Nonsense. Too many films.", `${o.first} has lost it. Poor thing.`],
        ],
  // stealing
  stole: (s, t, { o }) =>
    t.liar || t.hard
      ? [
          `Took food from ${o.first}.`,
          "resolve",
          0,
          [
            "I'm not dying for anyone's manners.",
            "They had plenty. I had nothing.",
          ],
        ]
      : [
          `Took food from ${o.first}.`,
          "guilt",
          t.honest || t.soft ? -2 : -1,
          t.honest || t.soft
            ? [
                "I'm not this person. I wasn't this person.",
                "I'll pay it back. Somehow.",
              ]
            : ["Hunger makes you someone else."],
        ],
  robbed: (s, t, { o }) => [
    `${o.first} stole my food.`,
    "anger",
    -3,
    [
      "Thief. I'll be watching.",
      `Never turn your back on ${o.first}.`,
      "So this is what we're becoming.",
    ],
  ],
  // fighting
  saved: (s, t, { o }) => [
    `Saved ${o.first} from one of them.`,
    "resolve",
    1,
    t.brave
      ? ["Didn't even think. Just went.", "That's one they won't get."]
      : t.nervy
        ? ["I don't know how I did that. I'm still shaking."]
        : ["Close. Too close."],
  ],
  savedMe: (s, t, { o }) => [
    `${o.first} saved my life.`,
    "relief",
    3,
    [
      `I owe ${o.first} everything now.`,
      "It was right on top of me. Then it wasn't.",
      "I'd be one of them by now.",
    ],
  ],
  kills: (s, t, { n }) =>
    n === 1
      ? [
          "Put one of them down. My first.",
          t.hard || t.brave ? "resolve" : "fear",
          t.hard || t.brave ? 0 : -1,
          t.hard || t.brave
            ? ["Easier than I thought. That scares me."]
            : [
                "It used to be a person. I keep thinking that.",
                "I was sick afterwards.",
              ],
        ]
      : [
          `That's ${n} of them now.`,
          "resolve",
          0,
          [
            "It's getting easier. I don't like that.",
            "Keeping count. Not sure why.",
          ],
        ],
  hit: () => [
    "One of them got hold of me. Not a bite. Not this time.",
    "fear",
    -2,
    ["Too close.", "I can still feel its hands on me."],
  ],
  attacked: () => [
    "Tried to help a sick stranger. It went for my throat.",
    "fear",
    -3,
    [
      "That wasn't a sick person. That wasn't a person.",
      "Who does that? What does that?",
    ],
  ],
  outOfAmmo: () => ["Out of ammo.", "fear", -2, ["Just me and my fists now."]],
  foundGun: (s, t, { place }) => [
    `Found a gun at ${place}.`,
    "resolve",
    1,
    [
      "Never held one before. Heavier than it looks.",
      "Feels safer. Shouldn't, but it does.",
    ],
  ],
  // bites and secrets
  bitten: (s, t, { spot }) => [
    `Bitten on the ${spot}.`,
    "despair",
    -4,
    t.knows
      ? [
          "I know what this means. I've seen what this means.",
          "How long have I got?",
        ]
      : [
          "It's just a bite. People get bitten. Don't they?",
          "It burns. Why does it burn like this?",
        ],
  ],
  hidBite: (s, t, { spot }) => [
    `Bitten on the ${spot}. Told no one.`,
    "fear",
    -4,
    t.liar
      ? [
          "Nobody needs to know. Nobody.",
          "If they find out, they'll put me out on the street.",
        ]
      : t.honest
        ? [
            "I should tell them. I will. Tomorrow.",
            "I've never lied to them before. Not like this.",
          ]
        : [
            "Maybe it won't turn. Maybe I'm the lucky one.",
            "Keep calm. Keep it covered.",
          ],
  ],
  coveredUp: (s, t, { what }) => [
    `Changed into ${what} so nobody sees.`,
    "fear",
    -1,
    [
      "Bit chilly, I told them. In August.",
      "Every time someone looks at me I think they know.",
    ],
  ],
  lieDown: () => [
    "Told everyone I'm coming down with a cold.",
    "despair",
    -3,
    [
      "I can feel it in my head now. It's close.",
      "Just a cold. Just a cold. Just a cold.",
    ],
  ],
  foundOut: (s, t, { o, how }) =>
    how === "care"
      ? [
          `${o.first} found my bite. No shouting.`,
          "relief",
          2,
          [
            "I'm so sorry. I was so scared.",
            `${o.first} held my hand. I didn't deserve that.`,
          ],
        ]
      : how === "quarantine"
        ? [
            `${o.first} found my bite and locked me in.`,
            "despair",
            -3,
            [
              "I can hear them talking through the door.",
              "I'd have done the same. I think.",
            ],
          ]
        : [
            `${o.first} found my bite and threw me out.`,
            "despair",
            -5,
            [
              "Where am I supposed to go?",
              "After everything. After everything.",
            ],
          ],
  foundIt: (s, t, { o, how, place }) =>
    how === "care"
      ? [
          `Found the bite ${o.first} was hiding. Said I'd look after them.`,
          "grief",
          -2,
          [
            "Why didn't they tell me?",
            "Whatever happens, they won't be alone.",
          ],
        ]
      : how === "quarantine"
        ? [
            `Found the bite ${o.first} was hiding. Locked them in at ${place}.`,
            "guilt",
            -2,
            [
              "I can't risk the others. I can't.",
              "Every time they knock, I nearly open it.",
            ],
          ]
        : t.hard
          ? [
              `Found the bite ${o.first} was hiding, and threw them out.`,
              "resolve",
              0,
              [
                "They lied to us. They'd have killed us all.",
                "I'd do it again.",
              ],
            ]
          : [
              `Found the bite ${o.first} was hiding, and threw them out.`,
              "guilt",
              -3,
              ["Did I just kill them?", "I keep looking at the door."],
            ],
  // rumours (src/sim/rumours.js)
  rumourSaw: (s, t, { txt }) => [
    `Saw it with my own eyes: ${txt}. People need to know.`,
    "fear",
    -1,
    ["Nobody's going near there. Nobody."],
  ],
  rumourHeard: (s, t, { txt, src }) => [
    `Heard from ${src} that ${txt}.`,
    "hope",
    0,
    ["Could be nothing. Could be everything.", "Worth remembering."],
  ],
  rumourFound: (s, t, { txt, ok, from }) =>
    ok
      ? [
          `Went to see for myself. It's true: ${txt}.`,
          "relief",
          1,
          ["Something went right for once."],
        ]
      : [
          `Went to see for myself. It isn't true that ${txt}.`,
          "anger",
          -2,
          from
            ? [`${from} told me. ${from} was wrong.`, "Never again on hearsay."]
            : ["All that way for nothing."],
        ],
  // a memory changed what they did (src/sim/memories.js)
  memory: (s, t, { txt, feel }) => [
    txt,
    feel,
    feel === "warmth" ? 1 : -1,
    feel === "warmth"
      ? ["You don't forget something like that."]
      : ["Fool me once.", "I remember. I always remember."],
  ],
  liedTo: (s, t, { o }) => [
    `Found out ${o.first} had been hiding a bite.`,
    "anger",
    -2,
    [
      "They lied to us. Under our own roof.",
      "How long were they going to keep that quiet?",
    ],
  ],
  familyThrownOut: (s, t, { o, by }) => [
    `${by.first} threw ${o.first} out.`,
    "anger",
    -3,
    ["How could they? That's family.", `I won't forgive ${by.first} for this.`],
  ],
  familyBitten: (s, t, { o }) => [
    `${o.first} has been bitten.`,
    "fear",
    -3,
    [
      "It's just a bite. Please let it just be a bite.",
      `I'll stay with ${o.first}. Whatever happens.`,
    ],
  ],
  // understanding what's happening
  uneasy: () => [
    "Something is very wrong out there.",
    "fear",
    -1,
    [
      "People don't act like that. Not normal people.",
      "Kept the curtains shut today.",
    ],
  ],
  learnRules: () => [
    "Worked out the rules. Don't get bitten. Go for the head.",
    "resolve",
    -1,
    [
      "I don't know what they are. I don't need to.",
      "Rules. Rules I can follow.",
    ],
  ],
  learn: (s, t) => [
    "The dead are walking. I know it now.",
    t.brave ? "resolve" : "fear",
    t.brave ? 0 : -3,
    t.brave
      ? ["Fine. Then we fight."]
      : [
          "They're not sick. They're dead. They're all dead.",
          "Nothing will be the same again.",
          "Said it out loud and it sounded mad. It isn't.",
        ],
  ],
  radio: (s, t, { txt }) => [
    `Heard on the radio: “${txt}”`,
    "fear",
    -1,
    t.gloomy
      ? ["Too little, too late."]
      : [
          "So it's official now.",
          "At least we're not imagining it.",
          "Is that all they've got to say?",
        ],
  ],
  // first encounters (see encounters.js): before it sinks in, and the moment it does
  confused: (s, t, { o, b, kn, help }) =>
    kn === 2
      ? [
          `Saw ${o.first}. I know what they are now. I couldn't move.`,
          "grief",
          -3,
          [
            "My legs wouldn't run. Not from them.",
            `It still looks like ${o.first}. That's the cruel part.`,
          ],
        ]
      : b === "family"
        ? [
            help
              ? `Found ${o.first} up on their feet. Went to them.`
              : `Found ${o.first} up on their feet. Called and called.`,
            "hope",
            1,
            [
              "I thought the fever had broken. I actually thought that.",
              `${o.first} just stood there, swaying. Not looking at me.`,
              "Why wouldn't they answer me?",
            ],
          ]
        : [
            help
              ? `${o.first} looked ill. Went over to help.`
              : `${o.first} looked ill. Called out to them.`,
            "fear",
            0,
            [
              "Grey. Swaying. Didn't know my voice.",
              `Thought ${o.first} had had a turn.`,
            ],
          ],
  confusedStranger: (s, t, { help }) => [
    help
      ? "Someone in a bad way. Went over to help."
      : "Someone in a bad way. Called out to them.",
    "fear",
    0,
    t.knows
      ? ["Couldn't be sure. Not from there."]
      : [
          "Thought they were drunk. Or hurt.",
          "Grey in the face and not answering.",
          "Someone should call an ambulance, I thought.",
        ],
  ],
  realised: (s, t, { o, b, how }) =>
    b === "family"
      ? [
          how === "hurt"
            ? `${o.first} went for me. That's when I knew.`
            : how === "first"
              ? `Saw what ${o.first} has become.`
              : `Got close enough to see ${o.first}'s eyes. ${o.first} is gone.`,
          "grief",
          -5,
          how === "hurt"
            ? [
                "I reached for their hand. It reached for my throat.",
                "They didn't know me. Not even a flicker.",
              ]
            : [
                "Nothing behind the eyes. Nothing at all.",
                `I keep saying ${o.first}'s name. It doesn't stop.`,
                "It's still wearing their face.",
              ],
        ]
      : [
          how === "hurt"
            ? `${o.first} went for me. They're one of them now.`
            : `${o.first} is one of them now.`,
          "grief",
          b === "rival" ? -1 : b === "friend" ? -4 : -2,
          b === "rival"
            ? ["Never liked them. Wouldn't wish that on anyone."]
            : [
                `I knew ${o.first}. I knew them.`,
                "Somebody's going to have to put them down. Not me. Please.",
              ],
        ],
  realisedStranger: (s, t, { how }) => [
    how === "hurt"
      ? "Went to help a stranger. It went for me."
      : "Got close to a stranger in a bad way. It wasn't a person.",
    "fear",
    -3,
    [
      "Grey skin. Dead eyes. And it was still walking.",
      "I was going to call it an ambulance.",
    ],
  ],
  missing: (s, t, { o }) => [
    `${o.first} hasn't come back.`,
    "fear",
    -2,
    [
      `Keep looking up at the door for ${o.first}.`,
      "No word. Nothing. Where are they?",
      "Left a light on. In case.",
    ],
  ],
  bittenByLoved: (s, t, { o }) => [
    `${o.first} bit me. I was trying to help.`,
    "despair",
    -5,
    ["I'd go to them again. That's the worst of it.", "They didn't know me."],
  ],
  // dread: the fear that lingers (see dread.js)
  dread: (s, t, { why, o }) => [
    why === "loved"
      ? `Can't stop worrying about ${o.first}.`
      : why === "town"
        ? "Can't shake it. The whole town is going wrong."
        : "On edge all the time now.",
    "fear",
    -2,
    why === "loved"
      ? [
          "Every noise, I think it's them.",
          "I keep checking the door.",
          "Can't eat. Can't sleep. Can't stop thinking.",
        ]
      : t.brave
        ? ["Keep busy. Keep moving. Don't think."]
        : [
            "Jumped at my own shadow twice today.",
            "Lay awake listening to the street.",
            "It's always there now, in the back of my head.",
          ],
  ],
  dreadEased: () => [
    "First time in days I've felt able to breathe.",
    "relief",
    2,
    ["It's still out there. But not right now.", "Slept properly. Imagine."],
  ],
  // loss
  grief: (s, t, { o }) => [
    `${o.first} is gone.`,
    "grief",
    -5,
    t.gloomy
      ? ["It should have been me."]
      : [
          "I can't. I can't write any more today.",
          `I keep thinking I hear ${o.first} in the next room.`,
          "It should have been me.",
        ],
  ],
  end: (s, t, { why }) => [
    `${s.first} ${why}. The log ends here.`,
    "despair",
    0,
    [],
  ],
  // being sick and cared for
  wentToBed: (s, t, { place }) => [
    `Went to lie down at ${place}. Feverish.`,
    "despair",
    -2,
    ["I feel awful.", "So hungry. Why am I so hungry?"],
  ],
  admitted: (s, t, { o }) => [
    `${o.first} took me to the hospital. They're keeping me in.`,
    "fear",
    -2,
    [
      "The ward smells of bleach and something worse.",
      "Everyone in here has a bite. Everyone.",
    ],
  ],
  putToBed: (s, t, { o, place }) => [
    `${o.first} put me to bed at ${place}.`,
    "warmth",
    1,
    ["Can't stop shivering.", "Head's pounding. Sleep. Just sleep."],
  ],
  tookIn: (s, t, { o, hosp, place }) => [
    hosp
      ? `Took ${o.first} to the hospital.`
      : `Put ${o.first} to bed at ${place}.`,
    "hope",
    0,
    hosp
      ? [
          "They'll know what to do. They have to.",
          "Left them there. Felt wrong.",
        ]
      : [
          "Rest. You'll feel better in the morning.",
          "Please let it be the flu.",
        ],
  ],
  satWith: (s, t, { o }) => [
    `${o.first} sat with me.`,
    "warmth",
    2,
    ["Didn't let go of my hand.", "Nice not to be alone."],
  ],
  // home and the group
  alarm: (s, t, { o }) => [
    `${o.first} raised the alarm in the night.`,
    "relief",
    1,
    ["Woke to shouting. Thank God someone was on watch."],
  ],
  wardAlarm: (s, t, { o, bitten }) => [
    bitten
      ? `A nurse on the ward screamed that ${o ? o.first : "a patient"} had bitten them.`
      : `The hospital staff raised the alarm: ${o ? o.first + " had" : "a patient had"} died and got back up.`,
    "fear",
    -3,
    t.knows
      ? ["Even here. Even in the hospital."]
      : t.nervy
        ? ["They were shouting to get out. I didn't stop to ask why."]
        : [
            "That can't be right. People don't get back up.",
            "Everyone was running. What did they see?",
          ],
  ],
  watch: (s, t, { place }) => [
    `Kept watch over ${place} all night.`,
    "resolve",
    0,
    t.nervy
      ? ["Every noise was one of them. Every single one."]
      : ["Long night. Somebody has to.", "Quiet out there. Too quiet."],
  ],
  escortAsked: (s, t, { o, place }) => [
    `Asked ${o.first} to cover me on a run to ${place}.`,
    "hope",
    1,
    ["Better with two.", `Glad it's ${o.first}.`],
  ],
  hid: (s, t, { where, place }) => [
    `Hid ${where} at ${place} while they came in.`,
    "fear",
    -2,
    ["Don't breathe. Don't breathe.", "I could hear it moving about."],
  ],
  found: (s, t, { place }) => [
    `They found me hiding at ${place}.`,
    "fear",
    -3,
    ["It looked right at me."],
  ],
  comforted: (s, t, { o, heart }) => [
    heart
      ? `Talked for hours with ${o.first}. Felt lighter after.`
      : `${o.first} held me when I needed it.`,
    "warmth",
    3,
    ["Didn't know how much I needed that.", "Not on my own. Not really."],
  ],
  comfortedThem: (s, t, { o, heart }) => [
    heart
      ? `Heart-to-heart with ${o.first}.`
      : `${o.first} was low. Did what I could.`,
    "warmth",
    1,
    ["Glad I was there.", "We look after each other. That's what you do."],
  ],
  madeUp: (s, t, { o }) => [
    `Made up with ${o.first}.`,
    "relief",
    2,
    ["Life's too short.", "Should have done it sooner."],
  ],
  fond: (s, t, { o, how }) => [
    how === "kiss" ? `A kiss with ${o.first}.` : `Cuddled up with ${o.first}.`,
    "warmth",
    1,
    ["Little things.", "Still got each other."],
  ],
  rowSorted: (s, t, { o, what }) => [
    `Had words with ${o.first} about ${what}. Sorted it out in the end.`,
    "relief",
    1,
    ["Clears the air, a row.", "We're alright, me and them."],
  ],
  rowSulk: (s, t, { o, what }) => [
    `Row with ${o.first} about ${what}. Not speaking now.`,
    "anger",
    -1,
    ["Why is everything a fight?", "They'll come round. Or they won't."],
  ],
  rowBlew: (s, t, { o, what }) => [
    `Blazing row with ${o.first} about ${what}.`,
    "anger",
    -3,
    [
      "I'm not having it any more.",
      "Never speaking to them again.",
      "Still shaking with it.",
    ],
  ],
  relived: (s, t, x) => [x.txt, x.feel, x.weight, [x.thought]],
  sawBody: (s, t, { o }) => [
    o ? `Found what was left of ${o.first}.` : "Found a body, torn to pieces.",
    "fear",
    o ? -4 : -2,
    ["I'll never unsee it.", "What does that to a person?"],
  ],
  pickedUp: (s, t, { o, place }) => [
    `Got ${o.first} out of ${place}.`,
    "relief",
    2,
    ["Never letting go of that hand again.", "Thank God. Thank God."],
  ],
  escorting: (s, t, { o, place }) => [
    `Covering ${o.first} on a run to ${place}.`,
    "resolve",
    0,
    t.nervy ? ["Why did I say yes?"] : ["Somebody has to watch their back."],
  ],
  gaveUp: (s, t, { place }) => [
    `Couldn't get back home to ${place}. Too many of them.`,
    "fear",
    -3,
    [
      "Sleeping somewhere else tonight. Wherever that is.",
      "Everything I own is in there.",
    ],
  ],
  // grudges (grudges.js)
  letThemIn: (s, t, { o }) => [
    `${o.first} was hammering on the door. I let them in.`,
    "warmth",
    1,
    t.hard
      ? ["One more mouth. We'll see."]
      : ["Couldn't leave them out there."],
  ],
  wasLetIn: (s, t, { o, place }) => [
    `${o.first} opened the door at ${place} and let me in.`,
    "relief",
    3,
    ["I won't forget that.", `I owe ${o.first} my life.`],
  ],
  keptShut: (s, t, { o }) => [
    `${o.first} was at the door, begging. I kept it shut.`,
    t.hard ? "resolve" : "guilt",
    t.hard ? 0 : -3,
    t.hard
      ? ["We can't feed everyone.", "It was them or us."]
      : [
          "I can still hear the knocking.",
          "What kind of person have I become?",
        ],
  ],
  shutOut: (s, t, { o, place }) => [
    `Hammered on the door at ${place}. ${o.first} wouldn't open it.`,
    "anger",
    -4,
    [
      `I saw ${o.first} at the window. I saw them.`,
      "Remember this. Remember who they are.",
    ],
  ],
  tookLastMe: (s, t, { o, place }) => [
    `${o.first} took the last of the food at ${place}. I watched them do it.`,
    "anger",
    -2,
    t.soft
      ? ["They must have been desperate. Still."]
      : ["Not a word. Just took it.", "Noted."],
  ],
  recall: (s, t, { o, what }) => [
    `Saw ${o.first} again. They ${what}.`,
    "anger",
    -1,
    ["I haven't forgotten.", "Some things you don't forgive."],
  ],
  warnedOff: (s, t, { o, x }) => [
    `${o.first} warned me about ${x.first}.`,
    "fear",
    0,
    [`I'll keep an eye on ${x.first}.`, "Good to know who to watch."],
  ],
  sickPlan: (s, t, { plan }) => [
    plan === "home"
      ? "Feel awful. Going to bed. It's just a bug."
      : plan === "gp"
        ? "Feel awful. Going to get the GP to look at me."
        : "Feel awful. Something's really wrong. Going to A&E.",
    "fear",
    -1,
    ["Probably nothing.", "I never get ill. Never."],
  ],
  holedUp: (s, t, { place, home, o, alone }) => [
    `Couldn't risk the way back to ${home}. Staying at ${place}${o ? ` with ${o.first}` : ""}.`,
    "fear",
    -1,
    alone
      ? ["Just me and four walls. Fine. Fine.", "Nobody knows where I am."]
      : t.nervy
        ? [
            "I keep listening at the door.",
            "Strangers. But they're here, and they're alive.",
          ]
        : [
            "Safer to stick together than go out there.",
            "We'll work it out. Together, for now.",
          ],
  ],
  headHome: (s, t, { place }) => [
    `The streets went quiet. Heading back to ${place}.`,
    "hope",
    1,
    ["My own bed. If it's still there.", "Fast, quiet, no stopping."],
  ],
  movedIn: (s, t, { o, place }) => [
    `Moved in with ${o.first} at ${place}.`,
    "hope",
    2,
    ["Safer together.", "Strange bed. Better than no bed."],
  ],
  evacuated: (s, t, { place }) => [
    `Made it to ${place}.`,
    "hope",
    2,
    t.gloomy
      ? ["Safe. For tonight."]
      : ["We made it. For now, we made it.", "Feels safer here. Feels."],
  ],
  brokeIn: (s, t, { place }) =>
    t.honest
      ? [
          `Broke into ${place}.`,
          "guilt",
          -1,
          [
            "I've never stolen anything in my life.",
            "Left a note. Stupid, I know.",
          ],
        ]
      : [
          `Broke into ${place}.`,
          "resolve",
          0,
          ["Nobody's coming back for any of it."],
        ],
  // needs: noted when they cross a line, and again when they recover (see watchNeeds)
  starving: () => [
    "Starving. Can't remember the last proper meal.",
    "despair",
    -2,
    ["Stomach's eating itself.", "Thinking about food all the time now."],
  ],
  fed: () => [
    "Finally ate something.",
    "relief",
    1,
    ["Never tasted anything so good."],
  ],
  parched: () => [
    "Parched. My lips are cracking.",
    "despair",
    -2,
    ["Head's pounding.", "Would kill for a glass of water. Maybe literally."],
  ],
  watered: () => ["Water at last.", "relief", 1, ["Drank till it hurt."]],
  terrified: (s, t) => [
    "Terrified. Couldn't stop shaking.",
    "fear",
    -2,
    t.brave
      ? ["Breathe. Just breathe. Then move."]
      : ["I just want to go home.", "Not like this. Please."],
  ],
  calm: () => ["Calmer now.", "relief", 1, ["Heart's finally slowing down."]],
  hurt: () => [
    "Badly hurt.",
    "fear",
    -2,
    ["Everything hurts.", "Need bandages. Need them now."],
  ],
  mended: () => [
    "Feeling more like myself.",
    "relief",
    1,
    ["Still sore. Still here."],
  ],
};

// Picks one reaction by a fixed rule: who they are and how long their log is. Never random.
const choose = (s, list, kind) =>
  list.length
    ? list[
        ((s.id || 0) * 7 + s.journal.length * 13 + kind.length) % list.length
      ]
    : "";

// Writes an entry in someone's log. `x.o` is the other person, if any. `x.key` stops the same
// thing being noted over and over: the same key isn't noted again within RULES.journal.repeatGap.
function note(s, kind, x = {}) {
  if (!s || !s.first || !BOOK[kind]) return;
  s.journal = s.journal || [];
  s.jlast = s.jlast || {};
  const key = x.key || kind + (x.o ? ":" + x.o.id : "");
  if (
    x.key !== false &&
    s.jlast[key] != null &&
    G.clock - s.jlast[key] < J.repeatGap
  )
    return;
  s.jlast[key] = G.clock;
  const [txt, feel, weight, thoughts] = BOOK[kind](s, tone(s), x);
  const entry = {
    t: stamp(),
    day: dayNo(),
    c: G.clock,
    kind,
    txt,
    thought: choose(s, thoughts, kind),
    feel,
    weight,
    about: x.o && x.o.id != null ? x.o.id : null,
  };
  s.journal.push(entry);
  if (s.journal.length > J.keep) s.journal.shift();
  for (const h of noteHooks) h(s, kind, x, entry); // a big moment may stay with them (lingering.js registers here)
}

// Checked every tick for each survivor: hunger, thirst, fear and wounds crossing a line.
// Each is noted once when it gets bad and once when it eases, not every tick in between.
function watchNeeds(s) {
  const w = (s.jw = s.jw || {});
  const edge = (name, v, bad, ok, worse, better) => {
    if (!w[name] && v >= bad) {
      w[name] = true;
      note(s, worse);
    } else if (w[name] && v <= ok) {
      w[name] = false;
      note(s, better);
    }
  };
  edge("hunger", s.hunger, J.starvingAt, J.fedAt, "starving", "fed");
  edge("thirst", s.thirst, J.starvingAt, J.fedAt, "parched", "watered");
  edge("fear", s.fear, J.terrifiedAt, J.calmAt, "terrified", "calm");
  edge(
    "hurt",
    100 - s.hp,
    100 - J.hurtBelow,
    100 - J.mendedAbove,
    "hurt",
    "mended",
  );
}

// Kill counts worth a line.
const killNote = (s) => {
  if (J.killMilestones.includes(s.kills))
    note(s, "kills", { n: s.kills, key: false });
};

export { note, watchNeeds, killNote, BOOK };
