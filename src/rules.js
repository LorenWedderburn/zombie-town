// The rules of the outbreak: every number worth tuning, in one place, each with a plain-English note.
//
// Change a number here, run `npm run sim -- 10 --town 1 --seed 1`, and read the report to see what it did.
// The sliders in settings.js (P) still control the big outbreak settings: how many survivors and
// civilians, how many start infected, zombie speed and the infection chance per bite.
//
// Units, so the numbers make sense:
//   - "seconds" are simulation seconds. A day is 1,920 of them at 1×, so one second is 45 in-game
//     seconds, and an in-game hour is 80 seconds. Quick actions (a swing, a search) stay in plain
//     seconds; anything meant as part of the day is in hours or beats so it follows the clock.
//   - "beats" are a sixtieth of a day (about 24 in-game minutes). Needs, infection and crops are
//     paced in beats, so 1 point per beat is 60 points a day.
//   - "hours" are hours on the in-game clock (0 to 24).
//   - "tiles" are map squares. A house is roughly 6 to 10 tiles across.
//   - "chance" is between 0 (never) and 1 (always).
//   - trust runs from 0 to 100.

const RULES = {
  // ---- Needs: hunger, thirst and tiredness all climb from 0 to 100 ----
  needs: {
    hungerAwake: 0.9, // hunger gained per beat while awake (about 54 a day)
    hungerAsleep: 0.5, // hunger gained per beat while asleep
    thirstAwake: 1.2, // thirst gained per beat while awake (about 72 a day)
    thirstAsleep: 0.6, // thirst gained per beat while asleep
    tire: 0.75, // tiredness gained per beat while awake
    tireOnWatch: 0.5, // tiredness gained per beat while keeping watch at night
    rest: 5, // tiredness lost per beat while asleep
    starveDamage: 1.5, // health lost per beat while hunger or thirst is maxed out
    eatAt: 55, // eat from your own pockets once hunger passes this
    eatAmount: 55, // how much hunger one food takes away
    drinkAt: 55, // drink from your own pockets once thirst passes this
    drinkAmount: 60, // how much thirst one water takes away
    wakeRested: 5, // a sleeper gets up in daylight once tiredness is below this
    wakeDesperate: 85, // ...or at any time once hunger or thirst passes this
    openCurtainsChance: 0.7, // chance someone who doesn't know the truth opens the curtains on waking
    pocketsKeep: 2, // food and water a survivor keeps on them; extra goes into the home stores at bedtime
  },

  // ---- Healing ----
  healing: {
    selfHealBelow: 60, // use your own bandage on yourself when health drops below this
    bandage: 35, // health one bandage gives back (a Medic does better: see traits)
  },

  // ---- Fear ----
  fear: {
    rise: 30, // fear gained per second with a zombie in sight
    fall: 6, // fear lost per second with none in sight
    loungeCalm: 4, // extra fear lost per second while lounging at home
  },

  // ---- Dread: the fear that lingers (see src/sim/dread.js) ----
  // Fear jumps with one of the dead in sight; dread is the slow fear underneath, and fear never
  // drops below it. Dread settles towards what someone has to worry about, which adds up from these.
  dread: {
    uneasy: 15, // worry for someone who thinks something is very wrong
    knows: 25, // ...for someone who knows the dead are walking
    townGone: 30, // ...plus up to this much as the town is lost (the share of people now dead and walking)
    perLovedOne: 15, // ...plus this for each family member they know is bitten and sick, or who is missing
    most: 75, // dread never goes above this
    climbPerHour: 15, // how fast dread climbs towards their worry, per in-game hour
    easePerHour: 4, // how fast it fades once above their worry, per in-game hour...
    sleepEases: 2, // ...this many times faster while asleep
    soak: 0.03, // share per second of the gap between fear and dread that soaks in after a fright
    radioJolt: 8, // dread added by hearing news on the radio
    noteAt: 45, // dread this high gets a line in the personal log...
    easedAt: 20, // ...and another once it's back down to this
  },

  // ---- Survivors fighting and running ----
  combat: {
    sightDay: 7, // tiles a survivor can see zombies by day
    sightNight: 4.5, // ...and at night (Night owls see further: see traits)
    sightOnWatch: 6, // tiles someone keeping watch can see at night
    wakeUnawareWithin: 3, // a sleeper who doesn't know the truth wakes if a zombie gets this close
    wakeAwareWithin: 4, // a sleeper who knows the truth wakes if a zombie gets this close
    // someone uneasy (half-aware) with a gun fires in a panic when a zombie gets close
    panicShotRange: 2.5, // tiles
    panicShotGap: 0.9, // seconds between panicked shots
    panicShotHit: 0.5, // chance a panicked shot drops the zombie
    panicKillLearn: { nopain: 60, head: 80, violent: 30 }, // belief gained from putting one down
    // someone who knows the truth shoots properly
    shotGap: 0.85, // seconds between shots
    shotHitDay: 0.65, // chance a shot drops a zombie by day
    shotHitNight: 0.4, // ...and at night
    punchRange: 0.9, // tiles: close enough to fight with bare hands
    punchGap: 0.8, // seconds between swings
    punchKill: 0.22, // chance a bare-handed fight puts a zombie down
    // when to run
    fleeUnaware: 1.1, // tiles: someone who doesn't know the truth only backs off when grabbed
    fleeUneasy: 4, // tiles: someone uneasy runs from this distance
    fleeArmed: 2, // tiles: someone who knows, with a loaded gun, holds their ground until this close
    fleeUnarmed: 3.5, // tiles: someone who knows, without a gun or ammo, runs from this distance
    helpHoldGround: 1.5, // tiles: someone rushing to help a friend doesn't run until a zombie is this close
    fleeSpeed: 2.4, // running speed (walking is about 1.3)
    keepRunningSpeed: 2, // speed while still running after getting clear
    keepRunningFor: 1.2, // seconds a survivor keeps running after getting clear
    unawareRemarkChance: 0.01, // chance per tick an unaware survivor remarks on a "sick" person nearby
  },

  // ---- Walking ----
  walking: {
    survivor: 1.3, // normal walking speed
    wallFollow: 2, // seconds the dead keep feeling along a wall in one direction once it's in their way
    flowOver: 60, // tiles: somewhere further than this is reached by the shared route maps, not a full search
    carrying: 1.25, // walking while helping a sick person along
    nightSlowdown: 0.85, // walking speed is multiplied by this at night
    escortKeepUp: 1.5, // an escort's speed when catching up with the person they're covering
    escortWaitingBusy: 1.3, // ...when the person they cover is busy searching
    toCar: 1.4, // walking to a car
    chasedWithin: 6, // tiles: with one of the dead this close, a route may cut through shops and other buildings
  },

  // ---- How survivors pick what to do (the utility AI in mind.js) ----
  // Each option gets a score and the highest wins. Bigger numbers make an option more tempting.
  decisions: {
    thinkEvery: 3, // seconds between rethinks
    supplyReach: 220, // tiles: places further than this aren't considered for supplies (home and haven aside)
    zombieFear: 0.7, // how much nearby zombies put someone off a place (Brave and Cowardly differ: see traits)
    zombiesNearPlace: 7, // tiles around a place counted as "near" when weighing danger
    distanceScale: 30, // tiles: a place this far away scores half as much as one next door
    homeBonus: 1.5, // supplies at home are this much more tempting
    avoidedPenalty: 0.15, // a place near where you just had to run from zombies keeps this much of its score
    restockBelow: 2, // look for food or water once you carry fewer than this
    curve: 1.4, // how sharply hunger and thirst become urgent (higher = later but more urgent)
    food: 1.3, // weight of looking for food
    water: 1.4, // weight of looking for water
    medsBelow: 70, // look for bandages once health is below this and you have none
    meds: 1.6, // weight of looking for bandages
    gun: 0.3, // weight of looking for a gun (Brave people want one more: see traits)
    gunWhileUneasy: 0.6, // the gun weight is multiplied by this before someone fully knows the truth
    ammoBelow: 6, // look for ammo when you carry fewer rounds than this
    ammo: 0.6, // weight of looking for ammo
    planksBelow: 2, // look for planks when you carry fewer than this
    planksDay: 0.35, // weight of fetching planks by day
    planksNight: 0.15, // ...and by night
    planksWhileUneasy: 0.5, // the planks weight is multiplied by this before someone fully knows
    fortify: 0.6, // weight of boarding up home once you have the planks
    checkOnSick: 0.7, // weight of going to help a "sick" stranger (before knowing the truth)
    checkRange: 7, // tiles: how close a "sick" stranger must be to go and help
    workStart: 9, // hours: work starts (only before people know the truth)
    workEnd: 17, // hours: work ends
    workSetOff: 1, // hours: they set off this long before work starts
    workStay: 0.9, // weight of staying put at work until the day is done (beats visiting, chores)
    work: 0.24, // weight of going to work
    visitFriendTrust: 55, // trust needed to drop round to someone's house
    visitFriendChance: 0.7, // chance a visit is to a friend's home rather than the mall
    visit: 0.14, // weight of visiting
    careTrust: 60, // trust needed to look after someone who's been bitten
    careRange: 25, // tiles: how far you'll go to look after them
    careFamily: 0.95, // weight of looking after bitten family
    careFriend: 0.65, // weight of looking after a bitten friend
    careTakeHomeChance: 0.6, // chance family take a bitten loved one home rather than to hospital
    helpRange: 16, // tiles: how far you'll run to help someone being attacked
    helpTrust: 55, // trust needed to run to help
    help: 1.2, // weight of helping (times trust)
    healRange: 25, // tiles: how far you'll go to bandage someone
    healBelow: 60, // bandage people whose health is below this
    healTrust: 45, // trust needed to bring them a bandage (Medics help anyone)
    heal: 1.4, // weight of bandaging someone
    askRange: 30, // tiles: how far you'll go to ask someone for food
    askHunger: 70, // hunger at which you'll go and ask
    askTrust: 35, // trust needed to ask
    ask: 0.9, // weight of asking
    askAgainAfter: 30, // seconds before asking anyone again
    moveInTrust: 54, // trust needed (more than this) to move in with someone when home is overrun
    shelterDanger: 20, // when looking for any shelter, each nearby zombie counts as this many tiles further away
    rest: 1.3, // weight of going to bed when tired
    restAtNight: 0.45, // extra weight for bed at night
    restWhenStarving: 0.15, // bed weight is multiplied by this when hunger or thirst passes 80
    starvingAt: 80,
    guardTired: 60, // only take a night watch if tiredness is below this
    guardTrust: 50, // only keep watch over people you trust at least this much
    guard: 0.75, // weight of keeping watch
    guardUntilTired: 85, // a guard goes to bed once tiredness passes this (or at dawn)
    evacuateZombies: 4, // zombies within 10 tiles of home that make someone think about leaving town
    evacuateFarmSafe: 2, // a farm is safe to flee to if fewer zombies than this are near it
    evacuateMinDistance: 25, // tiles: only drive out if the farm is at least this far
    evacuate: 0.95, // weight of evacuating
    homeNear: 10, // tiles: close enough to home to potter about there
    homeEvening: 0.32, // weight of pottering at home 5pm to 10pm
    homeDay: 0.2, // ...and at other times
    homeFor: [6, 14], // seconds spent on something at home
    homeRemarkChance: 0.35, // chance of saying something about it
    workFor: [12, 24], // seconds at work before rethinking (they usually stay: see workStay)
    visitFor: [4, 8], // seconds before rethinking after arriving on a visit
    patrol: 0.12, // weight of wandering about (the fallback)
    patrolRange: 8, // tiles: how far a wander goes
    driveOver: 22, // tiles: take a car for trips longer than this
    noPathRetry: 30, // seconds before trying again to reach somewhere you couldn't find a way to
    speakChance: 0.8, // chance someone says what they're doing when they change plans
    // asking someone to cover you on a risky supply run
    escortWhenZombies: 1, // zombies within 9 tiles of the place that make a run "risky"
    escortTrust: 54, // the escort must trust you more than this
    escortTired: 70, // ...and have tiredness below this
    escortRange: 20, // tiles: ...and be this close
    escortGiveUpHunger: 85, // an escort gives up when their hunger or thirst passes this
    escortGiveUpHealth: 40, // ...or their health drops below this
    escortClose: 6, // tiles: close enough at the end of the run to share the haul
    // giving up on getting home
    fleeMemory: 25, // seconds a survivor remembers where they had to run from
    fleeSameSpot: 8, // tiles: runs this close together count as the same trouble spot
    avoidAfter: 2, // runs from the same spot before avoiding it
    avoidRadius: 10, // tiles around a trouble spot to avoid
    giveUpAfter: 3, // runs near home before giving up on getting back for now
  },

  // ---- Knowledge: what people believe about the outbreak, one fact at a time ----
  // See src/sim/knowledge.js. Belief in each fact runs from 0 to 100.
  // rumours about places, and news of the dead (rumours.js)
  rumours: {
    every: 80, // seconds between chances for a rumour to start (80 is one game hour)
    max: 10, // rumours started from scratch in a run (garbled ones can add as many again)
    hearsayChance: 0.12, // once things turn strange: chance each hour that someone picks one up
    hearsayBelief: 70, // how much the one who heard it believes it
    sources: [
      "someone at the shop",
      "a neighbour over the fence",
      "a friend's text",
      "a man at the bus stop",
      "a caller on local radio",
      "someone at work",
    ],
    claims: { safe: 5, food: 3, overrun: 2 }, // how likely each kind of hearsay is
    safeKinds: [
      "school",
      "leisure",
      "church",
      "hospital",
      "police",
      "station",
      "cinema",
      "carehome",
      "library",
    ],
    foodKinds: ["supermarket", "foodwh", "farmhouse", "foodcourt", "stores"],
    reach: 220, // tiles: rumours are about places within this of home, and believers go this far
    seeWithin: 15, // tiles: how close a survivor must be to a crowd of the dead to start a true rumour
    overrunSeen: 6, // dead round a building that make someone start an "overrun" rumour
    nearPlace: 8, // tiles round a place that count when judging it
    safeMax: 1, // "safe" is true if no more of the dead than this are in or around the place
    foodEnough: 5, // "food" is true if the place has at least this much food
    overrunMin: 4, // "overrun" is true if at least this many dead are in or around it
    believeAt: 50, // belief from which someone acts on a rumour
    speakBase: 0.35, // chance of passing a rumour on in a chat...
    speakTrust: 0.4, // ...plus this times trust / 100
    talkGain: 75, // belief gained from being told, times the teller's certainty and credibility
    sawItBonus: 1.4, // told by the person who saw it
    garbleRattled: 0.2, // chance of garbling it, times how rattled the teller is
    garbleLoose: 0.15, // extra chance for someone not very honest...
    looseHonesty: 3, // ...(honesty this or lower)
    garbleNear: 60, // tiles: a garbled place is one of the same kind within this
    correctGain: 60, // belief taken away when someone who saw the truth sets them straight
    leaderFix: 0.5, // leaders correct better: up to this much more at leadership 10
    checkWithin: 10, // tiles from a rumoured place at which a believer sees the truth
    checkGap: 2, // seconds between checks
    knowFor: 0.5, // days: seeing a place was fine only counts for this long (it may not be fine later)
    trustRight: 8, // trust gained in whoever told them, if it was true
    trustWrong: 15, // trust lost if it wasn't
    safePull: 1.2, // how strongly a frightened believer heads for a "safe" place
    foodPull: 1.1, // how strongly a hungry believer heads for promised food
    avoidPull: 0.15, // supply runs to a place believed overrun count for this much
    diedNear: 25, // tiles: bitten or killed this close to the place while following it counts
    newsChance: 0.5, // chance per chat of passing on news of what someone now dead did
    newsTrust: 3, // trust change in the dead person for each point of that memory's weight
    newsFamily: 0.4, // ...and this share of it towards their family
    reportDeeds: 8, // news of the dead listed in the report
  },
  knowledge: {
    believeAt: 60, // belief from which someone acts on a fact (and it counts fully towards understanding)
    // the facts. weight: how much each counts towards understanding (they add up to 100)
    facts: {
      // without "the dead get back up", the practical rules alone add up to knowing how to survive (70)
      violent: { weight: 25, txt: "the sick are attacking people" },
      bite: { weight: 25, txt: "a bite makes you sick" },
      nopain: { weight: 10, txt: "they don't feel pain" },
      head: { weight: 10, txt: "only a blow to the head stops them" },
      rise: { weight: 30, txt: "the dead get back up" },
      // a practical remedy, not part of understanding what's going on (see amputation.js)
      cut: {
        weight: 0,
        txt: "cutting off a bitten arm or leg straight away can save them",
      },
    },
    // garbled versions a rattled teller can pass on instead. of: the fact they garble
    wrong: {
      // appeal: comforting ideas are easier to believe than the truth (belief gained is times this)
      fever: {
        of: "bite",
        appeal: 1.6,
        txt: "it's just a nasty fever, and the bitten only need rest and looking after",
      },
      body: {
        of: "head",
        appeal: 1.2,
        txt: "a few good blows anywhere will put them down",
      },
      drugs: {
        of: "rise",
        appeal: 1.6,
        txt: "it's some bad drug going round, not the dead getting up",
      },
      animal: {
        of: "violent",
        appeal: 1.4,
        txt: "a wild animal is mauling people: a big dog, or something escaped",
      },
      burn: {
        of: "cut",
        appeal: 1.4,
        txt: "burning a bite clean stops the fever",
      },
    },
    // what someone says when passing each one on
    lines: {
      violent: [
        "They're attacking people. Biting them.",
        "Stay away from the sick ones. I mean it.",
      ],
      bite: [
        "Don't let them bite you. That's how it spreads.",
        "Anyone bitten gets the fever.",
      ],
      nopain: [
        "You can hit them and they don't even flinch.",
        "They don't feel a thing.",
      ],
      head: [
        "Go for the head. Nothing else works.",
        "It's the head. Only the head.",
      ],
      rise: [
        "They don't stay dead. I watched one get up.",
        "The dead are getting up. I'm not mad.",
      ],
      cut: [
        "If they get bitten on the arm or leg, take it off. Fast.",
        "Cut the bitten bit off, straight away. It's the only chance.",
      ],
      burn: [
        "Burn the bite. Heat kills whatever's in it.",
        "A hot blade on the bite. That stops the fever.",
      ],
      fever: [
        "It's a fever. Keep the bitten warm and they'll pull through.",
        "They just need rest. It's a fever.",
      ],
      body: [
        "Hit them hard enough and they go down.",
        "Just keep hitting. They drop eventually.",
      ],
      animal: [
        "Something's killing people. An animal. I saw what it left.",
        "Keep the kids in. There's a dog or something out there tearing people apart.",
      ],
      drugs: [
        "It's drugs. Some bad batch going round.",
        "They're off their heads on something.",
      ],
    },
    // speaking up: chance someone mentions it when chatting (trust in the listener raises it)
    speakBase: 0.25,
    speakTrust: 0.6, // added, times trust in the listener / 100
    speakBold: 0.15, // Brave people speak up more
    speakScared: 0.2, // added, times fear / 100: frightened people blurt it out
    // how it lands: belief gained = talkGain x how sure the teller is x credibility x the bits below
    talkGain: 65,
    credBase: 0.35, // even a stranger gets this much hearing
    credTrust: 0.65, // added, times the listener's trust in the teller / 100
    officerTrust: 60, // how much people trust a police officer they don't know
    proBonus: 0.4, // a medic, ex-copper or police officer is believed this much more
    proSceptic: 0.5, // professionals only take an ordinary person's word this much
    sharpEyed: 8, // people with perception this high...
    sharpEyedSceptic: 0.8, // ...need more convincing by hearsay
    sawItBonus: 1.4, // "I saw it myself" carries this much more weight
    moreVoices: 0.5, // each different person who has told them the same adds this much more
    sameVoiceAgain: 0.35, // the same person repeating themselves counts this much
    wrongBlocks: 0.5, // believing the garbled version makes the truth land this much
    wonderAt: 0.5, // past this share of believeAt, the listener "is starting to wonder"
    tipAfterStories: 1.5, // seeing it after hearing the stories lands this much harder
    // garbling: chance = 1 - (composure + garbleBase); composure falls with fear
    fearGarbles: 1, // composure lost at full fear
    hearsayGarbles: 0.15, // composure lost passing on something you only heard about
    steadyBonus: 0.15, // Brave, ex-coppers and medics keep their composure better (Cowardly worse)
    leastComposure: 0.2,
    garbleBase: 0.35, // so a calm teller never garbles and a frightened one sometimes does
    evidenceClears: 1, // seeing the truth wipes out the garbled version by this times what was learned
    // setting someone straight about a wrong idea
    correctGain: 50, // belief in the wrong idea lost, times credibility
    correctTeaches: 0.5, // ...and they gain this share of it in the true fact
    fixAgain: 60, // seconds before trying to correct the same person about the same thing
    // putting one of the dead down, or watching it done: the pattern shows after a few
    seeKill: { head: 10, nopain: 8 },
    // what the facts change
    headShot: 0.1, // added to shot hit chance for someone who believes it's the head
    headPunch: 1.5, // bare-handed kill chance times this
    bodyPunch: 0.6, // ...or this for someone who thinks any blow will do
    feverCare: 1.4, // looking after a bitten loved one weighs this much more for fever believers
  },

  // ---- Holing up: staying put wherever you are once getting home looks too dangerous ----
  // See src/sim/holing-up.js. "Things are bad" means: at least uneasy, and either saw one of the dead
  // in the last few hours or badly frightened.
  holeUp: {
    namesInLog: 2, // the log names this many of the townsfolk sheltering with someone, then says "and N others"
    spookedHours: 6, // in-game hours after last seeing one of the dead that someone stays on edge
    fearAt: 50, // ...or fear at least this high
    // how risky a trip looks: each of the dead near the route or the destination counts 1, darkness
    // makes them count more, and every distanceScale tiles adds 1 more (doubled in the dark)
    sampleEvery: 6, // tiles between the points checked along the route
    sampleRadius: 6, // tiles around each point where the dead are counted
    darkness: 1, // at full dark, each of the dead counts this much extra
    distanceScale: 40, // tiles of distance that count as much as one of the dead on the way
    stayRisk: 2, // a trip home riskier than this, and someone stays put where they are
    safeRadius: 5, // tiles: a building is only safe to stay in if fewer than...
    safeZombies: 2, // ...this many of the dead are within this of it (and none inside)
    settleHours: 12, // in-game hours after holing up somewhere before moving to another bolt hole (unless it's overrun)
    togetherTrust: 6, // trust gained in each named survivor you hole up with
    seekShelter: 1.0, // weight of getting indoors nearby when caught outside and the way back is risky
    goOutHungry: 60, // while things are bad, nobody goes out for food (or water) until hunger (or thirst) reaches this
    runDistanceScale: 25, // while things are bad, a supply run this far from the haven scores half as much
    homeAfterQuietHours: 8, // in-game hours without seeing the dead before thinking about going home
    homeRisk: 0.8, // ...and the trip home must look less risky than this (in daylight)
  },

  // ---- Searching places and boarding up ----
  searching: {
    searchTime: 1.5, // seconds spent searching a place
    fortifyTime: 3, // seconds spent boarding up
    food: 3, // food found per search (a Scavenger finds more: see traits)
    foodWater: 1, // water found alongside food
    water: 3, // water found per search
    meds: 2, // bandages found per search
    planks: 4, // planks found per search
    ammo: 15, // rounds found per search
    planksPerJob: 2, // planks used to board up a door or window
    doorBoard: 50, // barricade strength added to the doors per job (100 is fully boarded)
    windowPlanksMax: 3, // planks that fit over a window (3 blocks the view)
    windowPlankHp: 34, // strength of each plank on a window
  },

  // ---- Trust: how much each social act changes it (trust runs from 0 to 100) ----
  trust: {
    meet: 5, // both people, on meeting for the first time
    shareReceiver: 12, // trust the person given food or water gains in the giver
    shareGiver: 4, // trust the giver gains in the person they helped
    refuse: -10, // trust lost in someone who refused to share
    bandageReceiver: 18, // trust gained in someone who patched you up
    bandageGiver: 3, // trust the medic gains in their patient
    stealVictim: -35, // trust the victim loses in a thief
    stealThief: -5, // trust the thief loses in their victim
    killNearby: 6, // trust gained in someone who put down a zombie within 3 tiles of you
    saved: 10, // extra trust when it was within 1.6 tiles: they saved your life
    alarm: 5, // trust a sleeper gains in the guard who woke them
    watch: 8, // trust a sleeper gains in someone who kept watch all night
    escortHaulReceiver: 10, // trust an escort gains when given a share of the haul
    escortHaulGiver: 8, // trust the runner gains in their escort
    moveIn: 5, // trust a host gains in someone who moved in with them
    letIn: 65, // trust needed for a household to let you into their home or share its supplies
    killNearbyRange: 3, // tiles: put a zombie down within this of someone to earn killNearby
    savedWithin: 1.6, // tiles: ...within this to count as saving their life
  },

  // ---- Talking, sharing and stealing ----
  social: {
    range: 2.2, // tiles: close enough to talk
    checkEvery: 1, // seconds between looking around for people to talk to
    shareThreshold: 0.45, // willingness must beat this to share (trust/100 plus the bits below)
    shareSpare: 0.2, // added to willingness when you have 3 or more to spare
    shareSpareAt: 3,
    shareNeedy: 0.3, // taken off willingness when you're hungry or thirsty yourself
    shareNeedyAt: 60,
    offerWhenHungry: 60, // offer food or water to someone whose hunger or thirst passes this and has none
    shareGap: 15, // seconds before offering food or water again
    bandageBelow: 60, // bandage people nearby whose health is below this
    bandageTrust: 40, // ...if you trust them at least this much (Medics help anyone)
    bandageGap: 10, // seconds before bandaging again
    stealHunger: 85, // a starving survivor with no food may steal
    stealFromTrust: 25, // ...from someone they trust less than this
    stealVictimFood: 2, // ...who has at least this much food
    stealChance: 0.25, // chance they do it (very self-preserving people always do: see character)
    stealGap: 30, // seconds before trying anything else after stealing
    // passing on what you know: see RULES.knowledge
    warnAgain: 30, // seconds before talking to the same person about the outbreak again
  },

  // ---- Awareness: what people understand (0 to 100) ----
  // Worked out from what they believe (see RULES.knowledge): each fact counts for its weight.
  // Below, what people learn from each thing they see is given as fact: belief gained (0-100).
  awareness: {
    uneasy: 30, // from here people think something is very wrong
    knows: 70, // from here they know the dead are walking
    startMax: 8, // survivors start with a background unease between 0 and this
    witnessRange: 7, // tiles: how far away people can witness something
    civilianWitness: 0.8, // chance a civilian who sees it starts hiding
    officerWitness: 0.5, // chance an officer who sees it realises the truth
    // what a survivor comes to believe from seeing...
    seeBite: { violent: 50, bite: 40 }, // someone get bitten
    seeTurn: { rise: 100, violent: 25 }, // a named survivor die and get up again
    seeCivilianTurn: { rise: 100 }, // a stranger get up after dying
    seePoliceShoot: { nopain: 80 }, // police shooting someone who won't go down
    checkOnSick: { violent: 100, bite: 100 }, // walking up to a "sick" stranger and finding out the hard way
    bitten: { violent: 75, bite: 60 }, // being bitten yourself
    windowSmash: { violent: 50 }, // everyone inside when a window gets smashed
  },

  // ---- The radio: driven by reports reaching the authorities ----
  // Bites, turnings, hospital admissions, arrests and officers being bitten each add reports, with a
  // roll for whether anyone calls it in. A broadcast goes out once enough pile up, after a delay.
  // ---- The arc of an outbreak (src/sim/arc.js) ----
  // Four stages, worked out from what's happening, never scheduled: before (normal life, one sick
  // man), strange days (people turning here and there, nobody sure what it is), the outbreak (the
  // dead everywhere) and the aftermath (a few people left, holed up). Small things in the strange
  // days nudge people's unease, and the uneasy make early choices by character.
  arc: {
    strangeAt: 2, // the dead walking (counting patient zero) that start the strange days
    outbreakShare: 0.05, // share of the starting town dead and walking that starts the outbreak
    aftermathShare: 0.15, // share of the starting town still alive and well that starts the aftermath
    neighbourRange: 30, // tiles: a missing townsperson living this close to a survivor's home gets noticed
    missingWorry: 6, // unease (awareness points) from a neighbour who has gone missing
    sickColleagueWorry: 4, // ...from hearing someone at work went home with a fever
    sirenRange: 40, // tiles: a police car this close at night is heard
    sirenWorry: 3, // ...unease from sirens in the night
    choiceHour: 7, // hours: the uneasy make their early choices for the day at this time
    fleeUntilHour: 20, // hours: households may decide to leave town any hour from choiceHour until this (fleeing.js)
    keepHomeAt: 25, // awareness: a parent this uneasy keeps children home from school
    stockUpSelfPres: 6, // self-preservation this high (or wits from stockUpWits) and uneasy: a big shop, just in case
    stockUpWits: 7,
    stockUpExtra: 2, // food and water they aim to keep on them that day, above the usual
    laughOffStubborn: 7, // stubbornness this high and wits this low: laughs it off, and the unease fades a little
    laughOffWits: 4,
    laughOffDrop: 8,
    leaveChance: 0.003, // chance per hour a townsperson who has seen it heads for the station to leave town (strange days and outbreak)
  },

  // ---- Fleeing town early (sim/fleeing.js) ----
  // Each morning in the strange days and early outbreak, each household's most uneasy adult weighs
  // getting out to the countryside. Keenness adds up these (per point above or below the middle):
  flee: {
    selfPreservation: 0.5, // per point of self-preservation above 5
    kids: 1.5, // children to protect
    unease: 0.08, // per point of unease above the keep-children-home level
    seenIt: 2.5, // has seen the dead walk
    stageBoost: [0, 0.5, 1.5], // by arc stage: the town's mood (talk, sirens, the news) pushes people to go
    stubbornness: 0.35, // per point of stubbornness above 5 (holds them back)
    care: 0.45, // per step of circle of care (neighbours and friends they won't leave)
    duty: 2.5, // works somewhere people depend on: hospital, police, surgery, care home
    noise: 1, // random swing either way
    at: 2.5, // keenness at which the household goes
    talkedAbout: 1.5, // ...within this much of it, they talk about it but stay
    refuseStubborn: 8, // another adult this stubborn refuses to go (unless they've seen the dead walk)
    lastStage: 2, // arc stage after which it's too late to think about leaving (2 = the outbreak)
    minDistance: 120, // tiles: the refuge is at least this far from home...
    maxDistance: 420, // ...and no further than this
    quietWithin: 25, // tiles: no dead this close to the refuge
    pickSpread: 120, // random spread when choosing among refuges (so it isn't always the nearest)
    weight: 2, // weight of leaving (or waiting at home for the car) once decided: above almost anything
    giveUpHours: 24, // hours: still not there after this long, they give up
  },

  // ---- School pickups (sim/pickup.js) ----
  // Once things turn bad, a grown-up whose child is at school goes to fetch them.
  pickup: {
    weight: 1.1, // weight of fetching a child from school (about the same as helping someone in trouble)
    perCare: 0.15, // ...times 1 + this per step of circle of care
    danger: 1.4, // ...times this when the dead are near the school
    schoolDanger: 20, // tiles: the dead this close to the school make it urgent (and start the worry)
    homeWeight: 1.6, // weight of getting the child home once they have them
    claimHours: 1, // hours: once one grown-up has set off for a child, the others leave it to them this long
  },

  // ---- Hiding in place (sim/hiding.js) ----
  // When one of the dead gets inside, some hide instead of running.
  hiding: {
    base: 0.35, // chance of hiding rather than running, before character
    breach: 0.25, // ...plus this when the dead have just broken through the barricade (they heard it coming)
    perBravery: 0.05, // ...plus this per point of bravery below 5 (minus above)
    perSneaking: 0.02, // ...plus this per point of sneaking skill
    child: 0.35, // ...plus this for a child
    elderly: 0.2, // ...plus this for the elderly
    cowardly: 0.15, // ...plus this if Cowardly
    brave: 0.15, // ...minus this if Brave
    most: 0.85, // never more likely than this
    rollGap: 20, // seconds: after deciding not to hide, they don't think about it again for this long
    atTheDoor: 10, // tiles: one of the dead outside but this close counts as getting in (they see it coming)
    minFromDead: 3, // tiles: a hiding place must be at least this far from the one that got in
    reach: 14, // tiles: hiding places further than this are out of reach
    dashSpeed: 1.9, // speed getting to the hiding place
    barricadeStrength: 5, // strength this high (adults): they may barricade themselves in instead
    barricadeChance: 0.4, // ...with this chance
    barricadeBreak: 0.05, // chance per second the dead break through a barricade they're right at
    foundWithin: 1.6, // tiles: the dead find someone hidden only this close
    panicWithin: 4, // tiles: one of the dead this close may make the jumpy break cover...
    panicPer: 0.006, // ...chance per second per point of nerve below 10
    quietFor: 40, // seconds: the building quiet and nothing in sight this long, they come out
    longest: 600, // seconds: nobody stays hidden longer than this
  },

  // ---- Everyday chores and hygiene (sim/chores.js) ----
  rows: {
    lastStage: 1, // rows happen while the town is in "Before" (0) or "Strange days" (1)
    from: 7, // hours of the day rows can start
    until: 23,
    nextDoorFrom: 9, // neighbours only have words from this hour
    noiseFrom: 20, // ...and only complain about the noise from this hour
    lateHour: 22, // a teenager still out at this hour is "in late"
    teenFrom: 13, // age a child counts as a teenager
    perDay: 2, // most rows one person starts or gets drawn into a day
    calmFear: 40, // too frightened (fear) for petty rows
    base: 0.05, // chance an hour that two people in the right place start a row
    perTemper: 0.25, // times 1 + this per point of their average temper above 5.5
    trustMid: 50, // trust between them below this makes it likelier, above less
    messFuel: 50, // chores row: times 1 + house mess / this
    slackFuel: 0.1, // ...plus this per chore the starter has done more than the other
    moneyFuel: 0.8, // money rows: times this
    lateFuel: 6, // a teenager came in late: times this
    rivalFuel: 4, // rivals who run into each other: times this
    // the row itself
    turnGap: 5, // seconds between lines (about 4 game minutes)
    bubble: 6, // seconds a line stays in a speech bubble
    startHeat: 2, // how heated it starts (0 = sorted, blow = blows up)
    climb: 0.5, // heat each line adds anyway
    temperHeat: 0.25, // ...plus this per point of the speaker's temper above 5.5
    stubbornHeat: 0.12, // ...plus this per point of stubbornness above 5.5
    jitter: 0.8, // ...plus or minus up to this
    hot: 4, // from this heat lines turn nasty
    blow: 6, // at this heat it blows up and someone storms off
    most: 7, // lines before it fizzles out into a sulk
    calmBase: 0.2, // chance a line tries to cool it down
    persuasionCalm: 0.04, // ...plus this per point of persuasion above 5.5
    temperCalm: 0.04, // ...plus this per point of temper below 5.5
    trustCalm: 0.2, // ...plus this times trust (0-1) in the other
    stubbornCalm: 0.03, // ...minus this per point of stubbornness above 5.5
    calmBy: 1.6, // heat a calming line takes off
    // how it ends
    sortTrust: 3, // trust each gains when they sort it out
    sulkTrust: 3, // trust each loses in a sulk
    blowTrust: 10, // trust each loses when it blows up (and both remember "fell out with me")
    blowDread: 6, // dread a blow-up adds to both
    fileShows: 3, // rows shown in the survivor file
  },

  households: {
    dayFrom: 8, // hours when households go out to stock up or set off to leave
    dayUntil: 19,
    stageWorry: [0, 1, 2, 2.5], // how worried a household is in each arc stage...
    seenWorry: 1, // ...plus this if anyone in it has seen the dead
    kidsWorry: 0.5, // ...plus this if there are children
    temperament: [0.3, 1.2], // a household's caution: the first plus up to the second (rolled once)
    stockUp: 0.03, // chance an hour, times worry and caution, they send someone to stock up
    shopWithin: 150, // tiles: the nearest food shop within this
    shopFor: 0.75, // game hours spent in the shop
    bring: 6, // food and water each they come back with (if the shop has it)
    stayIn: 0.015, // chance an hour, times worry and caution, they decide to stay in
    boardUp: 0.04, // chance an hour, times worry, a household staying in boards up (once it's bad)
    boardTo: 40, // how well boarded (0 to 100, like a survivor's barricade)
    flee: 0.002, // chance an hour, times worry and caution, they leave town
    carMul: 1.5, // ...times this if they have a car
    summaryHour: 21, // hour the day's household decisions go in the log
  },

  story: {
    keep: 8, // lines kept in a townsperson's life story (story.js)
    shows: 4, // lines shown when you hover over or tap them
  },

  mourning: {
    sawWithin: 12, // tiles: close enough (and in sight) to know someone died or turned
    closeTrust: 60, // trust at which someone grieves who isn't family or a friend
    tellChance: 0.8, // chance someone passes on the news when talking with someone who knew them
    griefDread: 15, // dread the news adds for someone close
  },

  tender: {
    near: 6, // tiles apart, in sight, to count as together outdoors
    sameBuilding: 14, // ...or anywhere within this many tiles in the same building (another room)
    lowFear: 80, // someone low can be this frightened and still be comforted (helpers: calmFear)
    calmFear: 50, // too frightened (fear) for a tender moment; interrupted at 1.5 times this
    recentHours: 12, // how far back a bad day counts towards feeling low
    fearPart: 0.3, // lowness: dread + fear times this + bad notes
    perBadNote: 2, // ...plus this per point of bad journal entries lately
    lowAt: 30, // this low and someone may notice and comfort them
    tooLowToHelp: 45, // this low yourself and you can't comfort anyone
    trustMin: 55, // trust needed to comfort someone who isn't family or a friend
    gap: 6, // game hours before the same two share another moment
    lowGap: 10, // game hours before the same low person is comforted again
    comfort: 0.15, // chance an hour someone close comforts a low person (times trust 0-1)
    perCare: 0.25, // ...times 1 + this per step of circle of care
    outsideCircle: 0.4, // ...times this if the low one is outside their circle of care
    ease: 12, // dread a comfort takes off
    heartMul: 1.4, // ...times this for a heart-to-heart
    easeFear: 10, // fear it takes off
    trustUp: 4, // trust both gain
    coolOff: 1, // game hours after a row before they may make up
    makeUp: 0.25, // chance an hour two who rowed, together and calm, make up
    stubborn: 0.08, // ...times 1 - this per point of the other's stubbornness above 5.5
    makeUpTrust: 6, // trust each gets back on making up (and the "fell out" grudge goes)
    eveningFrom: 18, // partners' cuddles and kisses happen from this hour
    affection: 0.12, // chance an hour partners together share a kiss or a cuddle (times trust 0-1)
    bedtime: 20, // hour parents tuck children in
    tuckIn: 0.6, // chance they do
    fondEase: 3, // dread a kiss, cuddle or tuck-in takes off
    fondTrust: 1, // trust both gain
    lineGap: 4, // seconds between lines
    bubble: 6, // seconds a line stays in a speech bubble
  },

  chores: {
    weight: 0.45, // weight of a chore at its most needed (about the same as pottering at home in the evening)
    fairShare: 0.15, // ...times 1 + this per chore fewer than the household average (so the work gets shared round)
    perCare: 0.1, // ...times 1 + this per step of circle of care
    scared: 0.5, // ...times this while frightened (life goes on, but less so)
    logChance: 0.25, // chance a done chore gets a line in the log
    // people (grime, 0 to 100, per in-game hour)
    grimeAsleep: 0.5,
    grimeHome: 1.5,
    grimeOut: 3,
    grimeFright: 3, // extra in an hour spent frightened
    washAt: 40, // grime from which they want a wash
    filthyAt: 70, // grime this high counts as filthy
    // homes
    messPerPerson: 1.5, // general mess per person living there, per hour
    binPerMeal: 1, // rubbish per meal eaten in
    binFull: 8, // the bin's full: someone should take it out
    perBin: 3, // squalor per item over a full bin
    dishesFull: 6, // this many dirty plates and the washing up is as pressing as it gets
    perDish: 2, // squalor per dirty plate
    perRot: 6, // squalor per item gone off in the cupboards
    cleanAt: 25, // general mess from which someone thinks to clean
    cleanDoes: 60, // mess a clean takes away
    bodyNear: 14, // tiles: a body this close to the house
    bodySqualor: 45, // squalor from a body outside
    bodyNeed: 1.4, // how pressing dragging it away is (times weight)
    bodyBravery: 4, // bravery needed to face it
    bodyGrime: 40, // grime from doing it
    bodyDread: 10, // dread from doing it
    bodyThanks: 6, // trust from housemates who see them do it
    // living in it
    squalidAt: 60, // a home this bad is squalid
    miserableAfter: 6, // hours squalid or filthy (awake) before it starts wearing them down
    dreadPerHour: 2, // dread added each hour after that
    slackerGap: 4, // chores more than a housemate: they may snap at them (once a day)
    slackerTrust: 6, // trust lost in the slacker
  },

  // ---- Memories that linger (sim/lingering.js, after Dwarf Fortress) ----
  linger: {
    // the moments that stay with people (journal entry kinds): feeling, strength (0-10), and the
    // traits it can shift for good if it becomes part of them ([trait, change], one picked)
    kinds: {
      watchedDie: {
        feel: "grief",
        str: 8,
        shift: [
          ["nerve", -1],
          ["selfPreservation", 1],
          ["resolve", 1],
        ],
      },
      grief: {
        feel: "grief",
        str: 7,
        shift: [
          ["resolve", -1],
          ["care", -1],
        ],
      },
      couldntSave: {
        feel: "guilt",
        str: 8,
        shift: [
          ["bravery", 1],
          ["nerve", -1],
        ],
      },
      hungBack: {
        feel: "guilt",
        str: 7,
        shift: [
          ["bravery", 1],
          ["selfPreservation", 1],
        ],
      },
      bittenByLoved: { feel: "horror", str: 7, shift: [["nerve", -1]] },
      pinned: {
        feel: "horror",
        str: 6,
        shift: [
          ["nerve", -1],
          ["selfPreservation", 1],
        ],
      },
      realised: {
        feel: "horror",
        str: 6,
        onlyFamily: true,
        shift: [
          ["nerve", -1],
          ["resolve", 1],
        ],
      },
      found: { feel: "horror", str: 6, shift: [["nerve", -1]] },
      sawBody: { feel: "horror", str: 4, shift: [["nerve", -1]] },
      kills: { feel: "horror", str: 4, onlyFirst: true, shift: [["nerve", 1]] },
      familyBitten: { feel: "grief", str: 5 },
      savedMe: {
        feel: "gratitude",
        str: 6,
        shift: [
          ["bravery", 1],
          ["care", 1],
        ],
      },
      freedPin: { feel: "relief", str: 4 },
      comforted: { feel: "gratitude", str: 3 }, // someone held them when they were low (tender.js)
      pickedUp: { feel: "relief", str: 3 },
    },
    slots: 6, // lingering memories each survivor holds; a new one pushes out the weakest
    minStr: 1, // weaker than this and it's gone
    perBravery: 0.06, // strength times 1 - this per point of bravery above 5
    perNerve: 0.06, // ...times 1 + this per point of nerve below 5
    perCare: 0.12, // grief and guilt over someone in their circle: times 1 + this per step of circle of care
    fadePerDay: 1, // strength lost per in-game day
    deepen: 1, // the same kind of memory again adds this much to the one already held
    gap: 240, // sim seconds (DAY/8 = 3 game hours) at least between two relivings
    checkEvery: 30, // seconds between chances for a memory to come back
    relive: 0.02, // chance per check that a strength-10 memory comes back (weaker ones less)
    nightMul: 2, // ...times this at night (nightmares)
    aloneMul: 1.5, // ...times this with nobody within aloneWithin tiles
    aloneWithin: 12,
    wakeChance: 0.5, // chance a nightmare wakes them
    dreadPer: 1.5, // dread added per point of strength when a bad memory comes back
    easePer: 1, // dread eased per point of strength when a good one does
    sayChance: 0.3, // chance they say something when it comes back (awake)
    coreMin: 4, // only memories at least this strong can change someone
    coreChance: 0.15, // chance each time such a memory comes back that it changes them for good
    fileShows: 3, // lingering memories shown in the survivor file
  },

  radio: {
    reportChance: 0.45, // chance a report reaches the authorities, unless stated below
    reportSpread: [0.6, 1.4], // each report counts for this range times its weight
    delayHours: [6, 24], // hours officials dither before a broadcast
    delayGrowth: 0.6, // each later broadcast's delay is longer by this much per broadcast already made
    newsHours: [7, 12, 18, 22], // broadcasts only go out on the hour at these times
    // reports: how much each event counts for, and the chance it's reported
    civilianBitten: { weight: 0.8, chance: 0.5 },
    officerBitten: { weight: 4, chance: 1 },
    namedBitten: { weight: 1.5 },
    civilianTurned: { weight: 1 },
    namedTurned: { weight: 2.5, chance: 0.8 },
    turnedInHospital: { weight: 5, chance: 0.8 },
    admitted: { weight: 3, chance: 1 },
    arrest: { weight: 2, chance: 1 },
    policeShooting: { weight: 0.8, chance: 1 },
    // the broadcasts, in order. need: reports needed; learn: awareness every survivor indoors gains;
    // civilians: chance each civilian starts hiding; police: whether officers learn the truth.
    broadcasts: [
      {
        need: 16,
        txt: "Local news: police report a spate of violent assaults across town. Residents are urged to stay indoors.",
        learn: { violent: 50 }, // belief each survivor indoors gains
        civilians: 0.15,
      },
      {
        need: 45,
        txt: "Health officials warn of a fever spreading through bites. Do not approach anyone acting aggressively.",
        learn: { bite: 80, violent: 25 },
        civilians: 0.35,
      },
      {
        need: 100,
        txt: "Emergency broadcast: the infected do not respond to injury. Police are authorised to use lethal force.",
        learn: { nopain: 100, violent: 50, head: 50, bite: 20 },
        civilians: 0.6,
        police: true,
      },
      {
        need: 180,
        txt: "Emergency broadcast: the dead are rising. A bite is fatal unless a bitten limb is removed at once. Destroy the brain. Barricade your homes.",
        learn: { rise: 100, bite: 100, head: 100, violent: 50, cut: 70 },
        civilians: 0.9,
        police: true,
      },
    ],
  },

  // ---- Infection: from bite to turning ----
  // ---- Townsfolk bitten in a scuffle who get away (src/sim/bitten.js) ----
  bitten: {
    // once people know what a bite means, the chance a bitten townsperson hides it and tells no one,
    // by character (honesty and self-preservation, 1 to 10)
    hide: {
      base: 0.05, // everyone...
      dishonest: 0.5, // ...plus this times (10 - honesty) / 10...
      selfish: 0.35, // ...plus this times self-preservation / 10
      child: 0.05, // children nearly always tell
    },
    breakAway: 0.9, // chance a bitten townsperson shoves the thing off and runs
    runFor: 8, // seconds they run flat out
    runSpeed: 2.2, // how fast (walking is about 1.3)
    shove: 4, // seconds before the one that bit them can go again
    grace: 160, // seconds (about two in-game hours) the dead lose track of them, while they get clear
    police: 0.5, // weight of going to report the attack at the police station (compare RULES.sickness)...
    reportWeight: 2, // ...where their statement counts this many times an ordinary report (towards radio news)
    whoUnaware: [
      "some lunatic",
      "a drunk",
      "a man off his head on something",
      "a mad woman",
      "some nutter",
    ],
    saysUnaware: [
      "Some crazy person bit me. Just went for me, out of nowhere.",
      "Some nutter bit me! Off his head on something.",
      "A drunk bit me. Bit me! Who does that?",
    ],
    saysAware: [
      "One of those things bit me.",
      "It got me. One of them got me.",
    ],
  },
  infection: {
    namedTurn: [35, 60], // beats from a bite to turning, for a named survivor (14 to 24 hours)
    civilianTurn: [15, 25], // beats for a civilian or officer (6 to 10 hours)
    // virulence: each run rolls how fast this strain works, from 0 (slow) to 1 (fast)
    pzSlowest: 24, // hours from 6am until patient zero turns, at the slowest...
    pzFastest: 2, // ...and at the fastest
    pzSpread: 0.15, // give or take this share
    biteSlow: 1.5, // every bite's time to turning is times this at the slowest...
    biteFast: 0.6, // ...and this at the fastest
    patientZeroTurnsAt: [19, 22], // hours after 6am that patient zero turns (1am to 4am)
    sickWalk: 0.7, // walking speed when feverish and heading to bed
    stumble: 0.9, // walking speed when stumbling home alone
    keepUp: 1.5, // speed keeping up with whoever is helping them along
    moanChance: 0.003, // chance per tick a sick survivor complains out loud
  },

  // ---- Zombies ----
  // the zombie lifecycle (lifecycle.js): fresh ones run, then they rot and slow over weeks
  lifecycle: {
    runFor: 1.5, // days: a freshly turned zombie can run for this long...
    runSpeed: 2.2, // ...at this many times the usual zombie pace when it's after someone
    easeFor: 1, // days: then it eases down to the usual pace over this long
    decayDays: 21, // days: after that it keeps slowing for this long...
    minSpeed: 0.5, // ...down to this share of the usual pace
    rottenHit: 0.6, // a fully rotten zombie hits this hard compared with a fresh one
    freshDown: 0.75, // a fresh zombie is this much harder to put down (chance multiplier)
    rottenDown: 1.4, // a fully rotten one this much easier
    unknownDays: 5, // zombies nobody saw turn count as this many days dead
    vestMelee: 0.55, // an officer's stab vest: hand-to-hand blows land this much less
    workwearMelee: 0.85, // heavy work clothes (yard, depot, warehouse, farm) help a little
    workwear: [
      "timber",
      "builders",
      "fuel",
      "storage",
      "bottling",
      "units",
      "depot",
      "foodwh",
    ],
    childShot: 0.65, // a child is small: shots hit this much less often
    childSeen: 0.6, // ...and survivors only notice one at this share of their usual sight
    // patient zero (setup.js): who it is varies each run; what they do about the fever is their own
    // choice (sickness.js), and when they turn depends on the run's virulence (RULES.infection)
    patientZero: {
      namedChance: 0.4, // chance it's one of the named survivors, not a townsperson
      where: { family: 3, alone: 1 }, // living with family, or alone (always in a town)
    },
  },
  zombies: {
    sightDay: 6, // tiles a zombie can sense people by day
    sightNight: 8, // ...and at night
    nightSpeed: 1.3, // speed is multiplied by this at night (the slider sets the base speed)
    shamble: 0.4, // share of full speed when not chasing anyone
    hearCars: 10, // tiles: with nobody to chase, zombies turn towards moving cars this close
    reach: 0.7, // tiles: close enough to bite
    attackGap: [2, 3.5], // seconds between attacks
    tearApart: 0.03, // chance each time the dead get at a bitten townsperson that they tear them apart (they stay dead)
    infectedMauled: 0.25, // beats (about 6 in-game minutes): otherwise a mauled bitten townsperson rises this soon
    hitDamage: 25, // health lost when an attack doesn't break the skin
    checkOnSickHurt: 20, // health lost by someone who walks up to a "sick" stranger and gets away
    idleFor: [15, 45], // seconds a zombie stands and sways
    wanderFor: [4, 12], // seconds it shuffles on before standing again
    patientZeroRestFor: [8, 15], // seconds patient zero lies still after being "put down" before it bites anyone
    // windows and doors
    windowBreakIn: 1.5, // seconds of battering to smash a window
    fenceFlop: 1, // seconds of pushing at a garden fence or hedge before a zombie after someone flops over it...
    fenceFlopIdle: 5, // ...and for one just wandering
    windowIdleBattering: 0.04, // battering rate when not chasing anyone (chasing is 1)
    plankDamage: 3, // window plank strength lost per second of battering
    doorDamage: 2.5, // door barricade lost per second of battering
    glassCutChance: 0.02, // chance per tick of cutting yourself climbing through broken glass
    glassCut: 6, // health lost to a cut
  },

  // ---- Civilians: the unnamed townsfolk ----
  civilians: {
    homeFrom: 22, // hours: home for the night from this time...
    homeUntil: 7.5, // ...until this time
    workUntil: 17, // hours: work ends
    lunchFrom: 12, // hours: lunch at the food court...
    lunchUntil: 13.2, // ...until this time
    lunchChance: 0.5, // chance a civilian is the lunch-out type
    lunchMaxDistance: 30, // tiles: only if somewhere to eat is this close to work
    lunchAt: ["foodcourt", "chippy", "takeaway", "bakery", "pub"], // where people go for lunch (the one nearest work)
    eveningAtHome: 0.5, // chance of a quiet evening in
    eveningDrive: 0.15, // chance someone with a car drives anywhere for the evening, rather than somewhere near
    eveningNearby: 3, // pick from this many nearest places for an evening out
    bedFrom: 22, // hours: in bed at home from...
    bedUntil: 7, // ...until
    workSpotChance: 0.7, // chance a civilian at work stands at a desk or counter rather than anywhere
    stayFor: [6, 16], // seconds a civilian stays put once somewhere
    pauseFor: [0.5, 2], // seconds a civilian pauses when the quick route fails
    driveOver: 16, // tiles: drive for trips longer than this...
    carWithin: 14, // ...if their car is this close
    sightDay: 7, // tiles a civilian notices zombies by day
    sightNight: 4.5, // ...and at night
    grabbed: 1, // tiles: someone who hasn't heard runs only when a zombie is this close
    fleeSpeed: 2.2,
    curiousChance: 0.5, // chance a civilian is the curious type who edges closer for a look
    curiousFrom: 1.8, // tiles: curious civilians edge closer when a zombie is between this...
    curiousTo: 5, // ...and this far
    curiousSpeed: 0.5,
    speed: [0.9, 1.3], // walking speeds
    jobNearby: 0.85, // chance a civilian works at one of the 5 nearest workplaces
    jobChoices: 5,
    // most staff each kind of workplace takes; once a place is full, people find work further away, and
    // adults left over when everywhere is full work from home (or are between jobs)
    staff: {
      other: 3, // small shops, the chippy, the vet, the petrol station...
      pub: 4,
      foodcourt: 6,
      supermarket: 25,
      clothes: 4,
      sports: 4,
      electronics: 4,
      outdoor: 4,
      foodwh: 12,
      timber: 10,
      builders: 10,
      fuel: 8,
      storage: 6,
      bottling: 15,
      units: 10,
      depot: 12,
      hospital: 30,
      school: 15, // teachers and staff
      leisure: 8,
      cinema: 6,
      garden: 6,
      surgery: 6,
      carehome: 12,
      station: 4,
      library: 2,
      church: 2,
      police: 2,
    },
    maxCommute: 200, // tiles: nobody takes a job further from home than this (they work from home instead)
    elderlyWork: 0.1, // chance someone of pension age still works
    hoursOffset: 1, // each civilian's day runs up to this many hours early or late
    householdCar: 0.78, // chance a household has a car (UK: about 3 in 4)...
    secondCar: 0.35, // ...and, if it does, a second one
    fillUpBelow: 30, // before the outbreak takes hold, townsfolk fill up when their tank drops below this...
    fillUpTo: 90, // ...to this (compare RULES.vehicles.fuelStart)
  },

  // ---- Hospital: staff work shifts round the clock ----
  hospital: {
    dayShift: { from: 7, to: 19.5 }, // hours: the day shift...
    nightShift: { from: 19, to: 7.5 }, // ...and the night shift; the half-hour overlaps are the handovers
    setOffEarly: 1, // hours: staff leave home this long before their shift starts, to arrive on time
    nightShare: 0.3, // share of hospital staff on nights (fewer at night)
    minDayStaff: 4, // townsfolk moved to hospital jobs if it has fewer than this on days...
    minNightStaff: 2, // ...and this on nights
    nightStaffSleep: [8.5, 15], // hours: night staff are in bed at home between these
    onWard: 0.6, // chance staff on shift stand beside a ward bed rather than at a desk
  },

  // ---- The ward alarm: staff on shift noticing a patient who got back up (src/sim/wards.js) ----
  wards: {
    realiseAfter: [10, 22], // seconds (an in-game hour is 80) before the nurse who goes over realises...
    nightSlower: 1.6, // ...this many times longer in the dark
    closeUp: 1.6, // tiles: it sinks in at once if the patient is moving and this close
    heardWithin: 12, // tiles: named survivors outside the building this close hear the shouting
    learn: { rise: 70, violent: 25 }, // what named survivors who hear the alarm come to believe
    fright: 60, // their fear jumps to at least this (and some of it lingers as dread)
    report: { weight: 6, chance: 1 }, // the staff phone it in: counts towards the radio broadcasts
  },

  // ---- Police ----
  police: {
    sightDay: 8, // tiles
    sightNight: 6,
    walk: 1.1, // walking speed
    toCar: 1.2, // walking speed to their car
    wander: 0.9, // speed pottering about near the station
    stayNear: 16, // tiles: officers on foot stay this close to the station
    shotGap: 0.7, // seconds between shots, once they know
    shotHit: 0.6, // chance a shot drops a zombie
    backOff: 1.6, // tiles: armed officers back away when a zombie gets this close
    backOffSpeed: 2,
    approachSpeed: 1.7, // speed walking up to a "violent suspect"
    arrestRange: 0.8, // tiles
    arrestGap: 1.2, // seconds between arrest attempts
    arrestChance: 0.5, // chance an attempt gets them in handcuffs
    escapeRate: 0.08, // chance per second a prisoner breaks free on the way to the station
    cellsBreakAt: 5, // zombies in the cells before they might give way
    cellsBreakRate: 0.004, // chance per beat the cells give way once that full
    returnToStation: 0.3, // chance a patrol drives back to the station rather than somewhere random
    retryCar: 3, // seconds before trying to drive again when no route was found
    retryWalk: 5, // seconds before trying again when the car can't be reached
    patrolAfter: [6, 14], // seconds before setting off on another patrol
    carCheckEvery: 0.5, // seconds between looking out of the car for trouble
    carStopFor: 7, // tiles: stop the car if a zombie is this close
  },

  // ---- Vehicles ----
  vehicles: {
    // top speed of each kind, in tiles per second
    speed: { car: 6, van: 5.5, truck: 4.5, police: 7, pickup: 6 },
    countrySpeed: 1.4, // speed is multiplied by this out in the countryside
    cornerSlowdown: 0.35, // ...and by this through sharp turns
    turnRate: 7, // how quickly a car turns
    accelerate: 4,
    brake: 10,
    fuelStart: [35, 95], // fuel in the tank at the start
    fuelUse: 0.25, // fuel used per tile driven
    fuelNeeded: 3, // a car with less fuel than this can't be driven
    fuelToTake: 15, // survivors only take cars with at least this much fuel
    joinReach: 40, // tiles: how far the map maker will lay an access road to join a car park or street cut off from the rest
    ownCarRange: 28, // tiles: survivors will walk this far to their own car
    otherCarRange: 14, // tiles: ...or this far to someone else's
    roadkillSpeed: 1.5, // only hits zombies when going faster than this
    roadkillDamage: 5, // damage to a car per zombie hit
    roadkillDamageTruck: 2, // ...to a truck
    roadkillSlowdown: 0.7, // speed is multiplied by this per hit
    roadkillChance: 0.35, // chance a hit kills the zombie
    crashInjury: 15, // health everyone in a wrecked vehicle loses
    deliveriesFrom: 9, // hours: delivery lorries run from...
    deliveriesUntil: 16, // ...until
    deliveriesStopAfter: 3, // deliveries stop once this many broadcasts have gone out
    deliveryFuel: 5, // a lorry needs more fuel than this to go out
    deliveryGap: [4, 10], // seconds between delivery runs
    civilianPauseAfter: [4, 12], // seconds a civilian pauses after getting out
  },

  // ---- Fields ----
  fields: {
    regrowEvery: 18, // beats between each new food in a field
    regrowCap: 16, // fields stop regrowing at this much food
  },

  // ---- Character traits: what each one changes ----
  traits: {
    Brave: {
      zombieFear: 0.3, // nearby zombies barely put them off a place
      shotGap: 0.6, // seconds between shots
      punchKill: 0.45, // chance a bare-handed fight puts a zombie down
      gun: 0.55, // weight of looking for a gun
    },
    Cowardly: {
      zombieFear: 1.3, // nearby zombies put them right off a place
      fleeUnarmed: 6, // tiles: runs from further away
      help: 0.3, // the urge to help others is multiplied by this
      warnedBelief: 1.2, // warnings hit them harder
    },
    Medic: {
      bandage: 55, // health one bandage gives back
      heal: 0.3, // extra weight for bandaging others
      startMeds: 2, // bandages they start with
    },
    Scavenger: {
      search: 1.25, // supply runs are this much more tempting
      haul: 1.5, // finds this much more
    },
    "Night owl": {
      tire: 0.5, // tiredness gained per beat
      sightNight: 6, // tiles they can see at night
      rest: 0.8, // the bed weight is multiplied by this
      guard: 0.2, // extra weight for keeping watch
    },
    "Ex-cop": {
      shotHit: 0.15, // added to the chance a shot hits
      startAmmo: 0, // no gun in retirement: they keep their old truncheon instead
      startAwareness: 5, // extra awareness at the start
    },
    Athlete: {
      fleeSpeed: 3,
      keepRunningSpeed: 2.6,
      walk: 1.6,
    },
    Farmer: {
      field: 1.4, // fields are this much more tempting
      harvest: 1.5, // harvests this much more
    },
    secondTraitChance: 0.55, // chance a survivor has a second trait
  },

  // ---- First encounters: seeing one of the dead before you understand (see src/sim/encounters.js) ----
  // A fresh, unmarked zombie still looks like a person. The first time a survivor sees one, they may be
  // confused instead of running: calling out, staring, or walking up to help. A group is alarming.
  encounters: {
    // how alive a zombie still looks
    freshForDays: 2, // days after turning until they look plainly dead (Session 12 will add real decay)
    mauledLooks: 0.35, // someone torn apart looks this much as alive as an unmarked body
    // the chance of confusion at first sight is how alive it looks, times these...
    unaware: 0.95, // ...for someone who doesn't know the truth
    uneasy: 0.6, // ...for someone who thinks something is very wrong
    knows: 0.3, // ...for someone who knows (only ever for people they knew)
    bond: { family: 1, friend: 0.85, known: 0.65, rival: 0.45, stranger: 0.5 }, // ...times who they were to them
    pairDoubt: 0.6, // ...times this if more than one is in sight
    groupAlarm: 3, // this many in sight at once: no confusion, fear at full speed, and the unaware run sooner
    perPerception: 0.04, // taken off the chance for each point of perception above 5 (added below 5)
    most: 0.95, // the chance never goes above this
    // while confused
    longest: 29, // seconds (an in-game hour is 80) before it sinks in, at the latest
    familyLongest: 25, // ...for family and friends (about an in-game hour)
    denial: 0.35, // family and friends realise this much more slowly
    // what a confused family member or friend tries (weights, picked by who they are)
    tries: {
      hold: 0.6, // hold them down (never the Cowardly)...
      holdBrave: 1.5, // ...more likely if Brave
      holdTrained: 1, // ...or an Ex-cop or a Medic
      lock: 1, // shut them in and wedge the door, if indoors with them
      call: 0.8, // ring 999...
      callCowardly: 1, // ...more likely if Cowardly
      plead: 1, // just plead with them
    },
    holdBite: 0.12, // chance per second of being bitten while holding them down
    callReport: { weight: 2, chance: 1 }, // a 999 call counts towards the radio like this
    knowsLongest: 3, // ...for someone who already knows the truth
    realisePerSecond: 0.12, // chance each second that it sinks in...
    rotSpeedsUp: 3, // ...up to 1 + this times faster the deader they look
    closeUp: 1.6, // tiles: this close...
    closeUpBoost: 2.5, // ...it sinks in this many times faster
    perceptionSpeedsUp: 0.1, // ...and this much faster for each point of perception above 5
    carefulAt: 7, // self-preservation this high: hang back from anyone but family and friends
    approachSpeed: 1, // walking pace when going to help (walking is about 1.3)
    reachOutAt: 0.9, // tiles: stop this close and reach out
    callOutChance: 0.02, // chance per tick of calling out again
    fearWhileConfused: 0.15, // fear rises at this share of its usual speed while confused...
    fearUnawareAlone: 0.35, // ...at this share for someone unaware facing a lone figure (or two)...
    fearUneasyAlone: 0.6, // ...and this share for someone uneasy
    // realising: awareness gained and the fear it brings, by who it was
    learn: {
      family: { rise: 100, violent: 75 },
      friend: { rise: 90, violent: 50 },
      known: { rise: 80, violent: 30 },
      rival: { rise: 75, violent: 30 },
      stranger: { rise: 60, violent: 25 },
    },
    fearOnRealising: {
      family: 100,
      friend: 85,
      known: 70,
      rival: 60,
      stranger: 60,
    },
    // family who turn out of sight: their loved ones don't know until they see them
    risingFor: [3, 6], // seconds a newly risen body is too dazed to bite: the moment people mistake it for life
    missingAfterHours: 14, // hours before a family member notes that someone hasn't come back
  },

  // ---- Character attributes: numbers from 1 to 10, random for each survivor for now ----
  character: {
    // attributes, 1 to 10, each rolled from this range then nudged by age (see ageShift)
    honesty: [1, 10], // how readily they tell the truth when it costs them (hiding a bite)
    selfPreservation: [1, 10], // how much they put their own survival first (sharing, stealing, letting people in)
    perception: [1, 10], // how much they notice about the people around them (spotting a hidden bite)
    stubbornness: [1, 10], // how hard they dig their heels in once they've made up their mind (going to hospital)
    persuasion: [1, 10], // how good they are at talking people round (getting someone to hospital)
    nerve: [1, 10], // how steady they stay when it's frightening (see nerveFx below)
    bravery: [1, 10], // how willing they are to walk into danger (see braveryFx below)
    wits: [1, 10], // how quickly they read a situation (stored, for Rumours)
    resolve: [1, 10], // how long they keep going when things are grim (stored, for Values and mood)
    leadership: [1, 10], // how readily others follow them (stored, for Leaders)
    temper: [1, 10], // how quickly they flare up: grudges cut deeper (Memories)
    // circle of care: whose survival they count alongside their own
    // 0 themselves, 1 family, 2 friends too, 3 anyone they know, 4 everyone
    circleWeights: [0.1, 0.3, 0.3, 0.2, 0.1], // chance of each circle
    // age nudges, added to the roll and kept within 1 to 10
    ageShift: {
      child: { nerve: -2, wits: -2, leadership: -3, resolve: -1, temper: 1 },
      elderly: { wits: 1, resolve: 2, leadership: 1, temper: -1, nerve: 1 },
    },
    // nerve: how steady they stay. Ordinary is 5.5; each point either side moves these
    nerveFx: {
      fearPer: 0.08, // fear builds this much faster per point below ordinary (slower above)
      steadyPer: 0.05, // aim and blows land this much better per point above ordinary (worse below)
      freezeBelow: 4.5, // nerve under this can freeze when the dead come within running distance...
      freezePer: 0.1, // ...a chance of this per point under it (more when already frightened)...
      freezeFor: [1.5, 4], // ...rooted to the spot for this many seconds...
      freezeGap: 90, // ...and not again for this many seconds
      pressurePer: 0.12, // when terrified, work (first aid, barricades, searching) goes this much worse per point below ordinary
      muddlePer: 0.15, // when terrified, how wildly they weigh their options, per point below ordinary
      dreadPer: 0.08, // what they dread climbs this much higher per point below ordinary (lower above)
    },
    // bravery: how willing they are to walk towards danger. Ordinary is 5.5
    braveryFx: {
      fleePer: 0.07, // they run this much sooner per point below ordinary (stand their ground longer above)
      helpPer: 0.15, // going to help, or running in to pull someone free, is this much likelier per point above
      helpUnarmedFrom: 7, // bravery this high goes to help someone even without a gun (like the Brave trait)
      trait: 3, // the Brave trait adds this much bravery, Cowardly takes it away
    },
    // how these change decisions
    shareSelfPres: 0.07, // willingness to share, per point of self-preservation below/above ordinary (5.5)
    shareCircle: 0.2, // added to willingness to share with someone inside their circle (taken off outside it)
    stealSelfPres: 9, // self-preservation this high: a starving survivor always steals from someone outside their circle
    lastFoodSelfPres: 7, // self-preservation this high: shrugs off taking the last of the food
    careSoftAt: 3, // self-preservation this low: more likely to care for a bitten housemate
    throwOutHardAt: 8, // self-preservation this high: more likely to throw them out
    letInCircle: 0.25, // added to the chance of opening the door to someone inside their circle
    helpCircleSelfPres: 4, // self-preservation this low or lower: rush to help anyone in their circle under attack
    temperGrudge: 0.06, // a grudge's weight, per point of temper above or below ordinary
  },

  // ---- Skills: grow with use, 0 to 10 (src/sim/character.js) ----
  // Each skill nudges what it's used for by this much per point above 3 (or below).
  skills: {
    start: [0, 2], // everyone starts with a little of everything (children: none of the dangerous ones)
    jobBoost: 4, // a job or trait that uses a skill adds about this much
    rowedChance: 0.3, // share of people who have rowed before...
    rowedBoost: [2, 5], // ...and how much rowing that gives them
    elderlyBoost: [1, 3], // the elderly bring extra in two of cooking, carpentry, farming, medicine and mechanics
    gain: 0.15, // skill gained each time it's used successfully
    milestones: [4, 6, 8], // log a line when a skill passes these
    effect: {
      scavenging: 0.06, // more found per search
      medicine: 0.06, // more health back from a bandage
      melee: 0.08, // better chance of putting a zombie down bare-handed
      firearms: 0.05, // better chance a shot hits
      carpentry: 0.08, // stronger barricades per job
      farming: 0.06, // more from a harvest
      driving: 0.08, // less damage to the car when ploughing through the dead
    },
  },

  // ---- Bodies: age groups and physical stats (src/sim/body.js) ----
  // Everyone is a child, an adult or elderly. Age sets the range each stat is rolled from (1 to
  // 10); 5 or 6 is ordinary. Each stat nudges things by a few per cent a point either side of that.
  body: {
    childUnder: 16, // younger than this is a child
    elderlyFrom: 67, // this age and older is elderly
    mid: 5.5, // the ordinary value of a stat: no effect either way
    sickLoss: 5, // stat points lost by the time a bitten person turns (falling steadily from the bite)
    ranges: {
      child: {
        speed: [6, 9],
        strength: [1, 3],
        stamina: [5, 8],
        health: [5, 8],
      },
      adult: {
        speed: [4, 8],
        strength: [4, 8],
        stamina: [4, 8],
        health: [5, 9],
      },
      elderly: {
        speed: [2, 5],
        strength: [2, 5],
        stamina: [2, 5],
        health: [2, 6],
      },
    },
    walkPer: 0.05, // walking speed per point of speed (speed 9 walks about 17% faster than speed 5.5)
    runPer: 0.06, // running speed per point of speed...
    runStaminaPer: 0.03, // ...and per point of stamina
    fightPer: 0.12, // chance of putting a zombie down bare-handed, per point of strength
    tirePer: 0.06, // tiredness gained, per point of stamina below ordinary (more stamina, slower)
    healPer: 0.06, // health back from a bandage, per point of health
    starvePer: 0.08, // damage from starving, per point of health below ordinary
    // townsfolk: share of each age group, and how much their walking speed changes
    townAges: { child: 0.18, adult: 0.62, elderly: 0.2 },
    townPace: { child: 1.1, adult: 1, elderly: 0.8 },
    // families with a child or an elderly member at home don't go far for supplies
    familyRange: 70, // tiles: the furthest a parent or carer walks for supplies...
    desperateAt: 80, // ...unless hunger or thirst is past this
    orphanTrust: 20, // a child left with no grown-up at home moves in with the grown-up they trust most, if at least this much
    farLogDays: 3, // the log mentions it at most once every this many days per person
    // ages: parents of a 3+ household, and how old their children can be
    parentAge: [28, 66],
    childAgeGap: [20, 42], // children are this many years younger than the older parent
  },

  // ---- Looks and names (src/sim/looks.js) ----
  // Only how people are drawn and what they're called: these numbers never change what happens.
  // Names and looks come from a random generator of their own, so a seeded run plays out the same.
  looks: {
    // how common each family background is among townsfolk households (lists in name-lists.js)
    backgrounds: {
      british: 0.72,
      eastEuropean: 0.06,
      southAsianMuslim: 0.06,
      southAsianHindu: 0.05,
      blackAfrican: 0.04,
      blackCaribbean: 0.03,
      eastAsian: 0.025,
      middleEastern: 0.015,
    },
    mixedCouple: 0.1, // chance the second grown-up in a home comes from another background (they share a surname; children are a mix)
    flatHousehold: [1, 4], // a block of flats is split into households of this many people
    childAge: [3, 15], // ages shown for townsfolk (named survivors keep their own)
    adultAge: [18, 66],
    elderlyAge: [67, 93],
    greyFrom: 48, // hair starts going grey from this age...
    allGreyAt: 75, // ...and is grey or white for everyone by this age
    baldChance: 0.3, // chance a man over 50 is bald or balding
    stickChance: 0.45, // chance an elderly person walks with a stick
  },

  // ---- Carrying: weight limits, set by strength (src/sim/body.js) ----
  // Everything carried has a weight in kilograms. Room comes from pockets, a backpack (if they have
  // one) and their arms. Session 10 turns the stock counts into real items with their own weights.
  carry: {
    weight: { food: 0.5, water: 1, meds: 0.1, ammo: 0.02, planks: 2 }, // kg each
    pockets: 1.5, // kg anyone fits in their pockets
    backpackPerStrength: 1.2, // kg a backpack holds, per point of strength
    armsPerStrength: 0.8, // kg they can carry in their arms, per point of strength
    backpackChance: { child: 0.6, adult: 0.7, elderly: 0.35 }, // chance they own a backpack
  },

  // ---- Falling ill: what someone with the fever does about it (src/sim/sickness.js) ----
  // A plan is picked by weight: each weight below, plus the character-based extra.
  // ---- Mauling: grabbed by several of the dead at once (see src/sim/mauling.js) ----
  mauling: {
    packRange: 1.6, // tiles: the dead this close to someone are on them
    packMin: 2, // this many on them at once can get hold of them
    grab: 0.35, // chance an attack becomes a grab with that many...
    grabEach: 0.15, // ...plus this for each one more
    agile: 0.6, // Brave people and Athletes are this much as likely to be grabbed
    frailAge: 68, // people this old or older are frail...
    childAge: 14, // ...and so are children younger than this (none yet: ages start at 18)
    frailWeight: 2, // for the frail, each of the dead on them counts as this many (one can hold them)
    // each second held, with n of the dead on them
    tearEach: 0.05, // chance of being torn apart, times (n - 1)
    biteEach: 0.06, // chance of being bitten and wrenching free, times n
    breakFree: 0.12, // chance of fighting free, divided by n...
    breakFreeAgile: 2, // ...times this if Brave or an Athlete
    screamEvery: 0.3, // chance per second they scream again (drawing more of the dead)
    // rescuers
    rescueSight: 10, // tiles: who sees it happen
    rescueHear: 16, // tiles: family know the scream and come even without seeing
    rescueTrust: 60, // trust needed to go in for someone who isn't family (or who once saved their life)
    rescue: 0.35, // chance they go in...
    rescueStranger: 0.1, // ...or this, for a stranger or someone they barely know
    rescueFamily: 0.35, // ...more for family
    rescueBrave: 0.3, // ...more if Brave
    rescueArmed: 0.15, // ...more if they have a loaded gun
    rescueCowardly: 0.2, // ...times this if Cowardly
    runIn: 1.4, // running speed to get to them
    reachThem: 1.3, // tiles: close enough to start pulling the dead off
    rescueKill: 0.35, // chance per second of putting one of them down (bare hands, whatever's to hand)
    rescueKillArmed: 0.8, // ...with a loaded gun
    rescuerBite: 0.05, // chance per second the rescuer is bitten
    giveUp: 0.04, // chance per second they give up and have to leave them
    hungBackTrust: -25, // trust lost in someone who saw and hung back, if they live
  },

  // ---- What kind of houses the town is built from (see src/world/generate.js) ----
  housing: {
    localPubs: 3, // pubs on side streets out in the estates (fewer if there's no room)
    detachedOnly: true, // Ren: every house detached, in its own garden (the terrace/semi shares below are then unused)
    detachedGap: 2, // tiles of garden kept clear all round a detached house (houses at least twice this apart)
    spacing: 8, // tiles kept clear of other buildings beside and behind a house: twice fenceOut, so neighbours share one boundary fence (like real back gardens)
    fenceOut: 4, // tiles of yard between the house walls and its garden fence or hedge: room to walk all the way round
    coreRadius: 40, // tiles from the market square: the old centre...
    coreTerraces: 0.6, // ...where this share of homes are terraces (the rest semis)
    innerRadius: 95, // the inner suburbs, out to here...
    innerTerraces: 0.12, // ...a few terraces...
    innerSemis: 0.45, // ...semis in pairs, and the rest detached
    outerSemis: 0.3, // further out: this share semis, the rest detached in their own gardens
    trees: 0.07, // chance a patch of open grass in town gets a tree
    hedgeChance: 0.6, // chance a back garden is edged with a hedge rather than a fence
  },
  // the high street: shop units in a row along both sides of the main road east from the square
  highStreet: {
    length: 80, // tiles east of the square it runs for
    unitW: 6, // each unit's frontage...
    unitD: 7, // ...and depth
    alleyEvery: 3, // units between alleys through to the back
    // always there, in this order...
    first: ["bakery", "newsagent", "pub", "butcher", "takeaway", "gunsmith"],
    // ...then these, shuffled, until the street is full
    rest: [
      "bookies",
      "charity",
      "barber",
      "foodcourt",
      "grocery",
      "pharmacy",
      "charity",
      "bookies",
      "takeaway",
      "barber",
      "clothes",
    ],
  },
  // woods grow on open land this far from roads, buildings and fields, thicker further out
  woods: {
    from: 7, // tiles from anything before trees start
    ramp: 0.07, // how much more likely a tree is with each tile further
    max: 0.4, // at most this share of tiles are trees (enough gaps to walk through)
    patch: 28, // tiles: out in the countryside, woods and open ground alternate on about this scale...
    cover: 0.45, // ...and the higher this is (0 to 1), the less of it is woodland
  },
  // the town's outline: a lumpy oval round the market square, off to one side of the map
  townShape: {
    x: [0.24, 0.32], // where the market square sits across the map (share of its width)...
    y: [0.3, 0.7], // ...and down it
    // a second, smaller town across the countryside, joined to the first by the main road
    second: {
      x: [0.7, 0.8], // where its centre sits across the map...
      y: [0.15, 0.85], // ...and down it
      apart: 450, // tiles: at least this far from the first town's centre
      size: 0.7, // its size next to the first town
      offset: 0.25, // at least this share of the map's height up or down from the first town
      // it's a different sort of place: a long, narrow railway-and-mill town laid out on a grid,
      // strung along its straight main street, mostly terraces, with no closes or cul-de-sacs
      long: 1.7, // stretched this much along its main street...
      narrow: 0.55, // ...and squeezed this much across it
      terraces: 0.55, // share of its homes that are terraces...
      semis: 0.3, // ...and semis (the rest detached)
      // what it gets round its square: kind, width, depth, and how far out (tiles) it may go
      shops: [
        ["grocery", 8, 6, 25],
        ["pub", 8, 6, 25],
        ["bakery", 6, 6, 25],
        ["newsagent", 6, 5, 25],
        ["pharmacy", 7, 6, 25],
        ["chippy", 6, 5, 25],
        ["takeaway", 6, 5, 30],
        ["butcher", 6, 6, 30],
        ["barber", 6, 5, 30],
        ["charity", 6, 6, 30],
        ["foodcourt", 9, 7, 30],
        ["surgery", 8, 6, 35],
        ["church", 10, 9, 40],
        ["supermarket", 18, 10, 45],
        ["school", 16, 11, 50],
        ["pub", 8, 6, 60],
        ["carehome", 12, 9, 60],
      ],
    },
    rx: 250, // tiles: the town's reach east-west...
    ry: 222, // ...and north-south, before the lumps
    lumps: [0.12, 0.08, 0.05], // how lumpy the edge is (bigger is more ragged)
    ribbonReach: 1.35, // houses carry on along the main roads out to this many times the edge...
    ribbonWidth: 9, // ...in a strip this many tiles either side
    thinFrom: 0.75, // from this share of the way out, patches of the town are left as open land...
    thinMost: 0.65, // ...up to this share of them at the very edge
    thinCell: 16, // tiles: the size of each patch
    fill: 1, // how many shops, streets and estates the town gets for its size (1 is as tuned)
  },
  // ---- Welfare checks: someone shut in at home, alone, after turning (src/sim/welfare.js) ----
  welfare: {
    friendsAfter: 0.6, // days unseen before a family member or friend goes round to check on them...
    policeAfter: 1.5, // ...and before a neighbour asks the police to (if nobody has opened up by then)
    minTrust: 20, // the friend must trust them at least this much (family count for more)
    weight: 1.1, // how much the friend wants to go (compare RULES.decisions: rest 1.3, patrol 0.12)
  },
  // ---- the empty east (generate.js): a second lake, two villages and a retail park with a cinema ----
  eastFill: {
    from: 0.5, // only the eastern part of the map, from this far across
    lakeFrom: 0.72, // the big lake goes in the far east, from this far across
    lakeClear: 40, // tiles of open ground the lake needs round it
    lakeSize: [28, 34], // radius of the lake's main pool
    isle: [7, 10], // radius of the wooded island in it (nobody can reach it: no boats on this lake)
    villageClear: 34, // tiles of open ground a village needs round it
    streetLength: 70, // tiles: the village street
    shops: 2, // small shops besides the village stores
    houses: 14, // houses along the village street
    villages: [
      ["Great Oakley", "The Fox and Hounds"],
      ["Stoke Ferring", "The Bell"],
      ["Marston Green", "The Rising Sun"],
      ["Ashwell", "The White Swan"],
    ],
    retailClear: 40, // tiles of open ground the retail park needs round its middle
    nearPull: 0.1, // how strongly it's drawn towards the second town (open ground counts more)
    retailW: 64, // size of the retail park, car park included
    retailH: 34,
    retailUnits: ["hardware", "clothes", "sports", "outdoor"], // the big sheds beside the cinema
    retailName: "Eastgate Retail Park",
    cinemaName: "The Picture House",
  },
  // ---- Rowing boats and the island in the lake (src/sim/boats.js) ----
  boats: {
    count: 2, // rowing boats tied up at the boathouse jetty
    clumsyBelow: 3, // rowing skill below this and the boat can barely be handled...
    clumsySpeed: 0.3, // ...crawling along at this many tiles a second...
    clumsyStall: 0.35, // ...and losing way this share of the time
    speed: 0.5, // tiles a second for a rower at the clumsy line...
    perSkill: 0.12, // ...and this much faster for each point of skill above it
    reach: 120, // tiles: how far a crossing may wander
    walkReach: 30, // tiles: the last stretch on foot to a boat
    knownChance: 0.3, // everyone living in the lake's town knows the island; this share of everyone else does too
    choose: 1.25, // weight of making for the island once frightened (compare RULES.holeUp.seekShelter: 1)...
    considerWithin: 200, // tiles: only those this close to the boathouse think of it
    perTile: 0.0015, // ...less this much for every tile they are from the boathouse
    room: 6, // the hut holds at most this many
    leaveFor: 0.5, // someone on the island only rows back for something weighing at least this
  },
  // the industrial park: its own road off a main road, out towards the edge of town
  industrialPark: {
    from: 0.7, // it leaves the main road between this share of the way to the town's edge...
    to: 0.95, // ...and this
    length: 70, // tiles: how long the estate road is
  },
  countryside: {
    homesteads: 10, // little clusters of three or four houses out in the countryside
    cottages: 14, // cottages on their own along the country road (fewer if there's no room)
    farms: 14, // farmsteads down lanes off the country roads (each with its own fields)
    edgeHouses: 30, // big houses dotted along the roads just beyond the edge of town...
    edgeReach: 0.3, // ...within this share of the way out along each road
    fieldEvery: 0, // one try at a loose field per this many square tiles of countryside (0: none, Ren: farms keep their own fields, nothing in between)
    copseEvery: 1300, // one copse of trees per this many square tiles of countryside
  },

  // ---- Full and light detail (see src/sim/detail.js) ----
  detail: {
    on: true, // false runs everyone in full detail (slower, for comparing)
    near: 20, // tiles (keep above every sight and hearing range): townsfolk this close to a survivor, one of the dead, a sick person or an officer get full detail
    checkEvery: 2, // seconds between sorting people into full and light detail
  },

  // ---- Sleep: how hard it is to wake someone (see src/sim/sleep.js) ----
  sleep: {
    range: 5, // tiles: one of the dead closer than this can wake a sleeper
    perSecond: 0.008, // chance per second of waking with it at the edge of that range...
    closeBoost: 5, // ...rising to 1 + this times as likely right beside the bed
    light: 5, // a Light sleeper is this many times as likely to wake
    heavy: 0.25, // a Heavy sleeper this many times
    exhaustedAt: 70, // tiredness from which they sleep like a log...
    exhausted: 0.4, // ...this many times as likely to wake
    restedAt: 25, // tiredness below which they've slept enough...
    rested: 2, // ...and wake this many times as easily
    knows: 1.5, // people who know what's out there sleep lighter
    wokeBy: {
      something: "with a start, sure something was in the room",
      bitten: "to teeth in their arm",
      scream: "to a scream",
      gun: "to a gunshot",
      smash: "to breaking glass",
      breakIn: "to someone breaking in",
    },
    // how common each sleep habit is (everyone has one)
    habits: {
      "Sleeps well": 3,
      "Light sleeper": 1.5,
      "Heavy sleeper": 1.5,
      "Night owl": 1,
      "Early riser": 1,
      "Up in the night": 1,
    },
    // bedtimes: everyone has their own usual time (hours, past midnight written as 24+), moved a
    // little either way each night; how long they sleep depends on age
    bedtime: [21.5, 23.5], // usual bedtime for most adults
    bedtimeNightOwl: [23.5, 25.5], // ...for a Night owl
    bedtimeEarlyRiser: [20.5, 22], // ...for an Early riser
    bedtimeChild: [19.5, 21], // ...for a child (older children a bit later)
    bedtimeElderly: -0.5, // the elderly turn in this much earlier
    bedtimeJitter: 0.75, // hours either way, rolled fresh each night
    sleepFor: { child: [9, 11], adult: [7, 8.5], elderly: [6.5, 8] }, // hours of sleep they need
    upInTheNight: 0.35, // chance per hour, midnight to 5am, that someone who's "Up in the night" gets up
    earlyRiserAt: 5, // hour an Early riser wakes, if they're not worn out
    earlyRiserTired: 60, // ...unless their tiredness is above this
    wokenBy: { scream: true, gun: true, smash: true, breakIn: true }, // sounds that always wake sleepers in reach
  },

  // ---- Lights after dark: lit windows, street lights, and the dead drawn to them (src/sim/lights.js) ----
  lights: {
    on: 0.3, // darkness (0 day to 1 night) at which lights go on
    every: 2, // seconds between working out which buildings are lit
    window: 45, // tiles: the dead out in the street notice a lit window this far off...
    dimmed: 0.4, // ...this share of that when every lit window is curtained or boarded
    pull: 0.7, // chance a zombie setting off at night heads for the nearest lit window it can see
    lampEvery: 18, // tiles: one street light in each patch this size along the town's roads
    lampReach: 20, // tiles: a street light draws the dead from this far...
    lampPull: 0.3, // ...with this chance, when there's no lit window in sight
    walkFor: 6, // seconds per tile of the way they keep at it before losing interest
    blackout: 0.15, // once things are bad, chance a survivor who knows something is wrong keeps the lights off tonight...
    blackoutWits: 0.06, // ...plus this much for each point of wits (1-10)
    folkBlackout: 0.35, // chance a townsfolk household that has shut itself in sits in the dark (more if careful)
  },
  // ---- Sounds and hordes (see src/sim/sounds.js) ----
  sounds: {
    // the dead out in the countryside drift towards the nearest town or village (sounds.js townPull)
    townPull: {
      chance: 0.85, // chance each time they set off wandering that they head that way
      jitter: 0.5, // radians either side of straight at it
      nightIdle: 0.5, // at night (lit windows) they stand about for this share of the usual time
    },
    // how far each sound carries, in tiles: the dead inside it head for where it came from
    reach: {
      talk: 5, // people chatting
      scream: 22, // someone running for their life
      breakIn: 25, // breaking into a home
      smash: 28, // smashing glass
      gun: 90, // a gunshot: heard right across the neighbourhood
      moan: 10, // one of the dead that has seen someone: the dead close by follow it
    },
    followFor: 40, // seconds the dead keep heading for a sound before losing interest (at least)...
    followPerTile: 4, // ...or this many seconds per tile of the way, if longer, so far sounds are reached
    talkGap: 20, // seconds between one person's chats counting as a sound
    screamGap: 15, // seconds between one person's screams counting as a sound
    moanGap: 4, // seconds between moans from the same zombie
    // hordes
    loners: 0.15, // share of the dead that never join a horde
    join: 0.8, // chance a herding zombie heads for the others when it shuffles on, times its pull (0 to 1)
    herdSight: 14, // tiles: how far away it notices others of its kind
    herdClose: 2, // ...closer than this they're already together
    // survivors hearing survivors
    carries: { talk: true, scream: true, gun: true }, // sounds that tell you someone's alive in there
    heardAs: { talk: "voices", scream: "a scream", gun: "a gunshot" },
    heardFor: 300, // seconds a survivor remembers hearing someone
    aloneRange: 8, // tiles: nobody else alive this close counts as alone
    regroupRange: 30, // tiles: won't cross half the town for it
    regroup: 0.9, // how much they want to find whoever it was (compare RULES.holeUp.seekShelter)
  },

  // ---- Amputation: cutting off a bitten arm or leg (see src/sim/amputation.js) ----
  amputation: {
    windowHours: 2, // in-game hours after the bite in which it still works
    closeTrust: 55, // trust needed to try it on someone who isn't family (Medics try on anyone)
    medicIdea: 0.5, // chance a Medic who knows a bite makes you sick thinks of it, once per patient
    burnIdea: 0.2, // chance someone who knows a bite makes you sick thinks of burning it (more if frightened)
    ideaBelief: 70, // how sure they are of their own idea
    hesitate: 0.3, // chance they freeze when it comes to it
    hesitateCowardly: 0.3, // added for the Cowardly
    hesitateBrave: 0.2, // taken off for the Brave and Medics
    hesitateTrust: -15, // the patient's trust in someone who froze (family close by lose half this)
    consentBase: 0.35, // the patient's chance of agreeing if they don't believe in it...
    consentStep: 0.08, // ...plus this per point the carer's persuasion beats their stubbornness
    consentFamily: 0.15, // ...plus this if the carer is family
    consentTrust: 0.2, // ...plus this times their trust in the carer / 100
    success: 0.35, // chance they live through it, before the bonuses
    medicBonus: 0.35, // a Medic doing it
    bandageBonus: 0.1, // bandages or medicine to hand (one gets used)
    clinicBonus: 0.15, // at the hospital or the GP surgery
    bestChance: 0.92, // never better than this
    hpAfter: 25, // health left after it
    sawAttempt: 25, // belief in "cut" for anyone who sees it tried
    confirmed: 90, // belief for those around when it's clear it worked
    lateDoubt: 50, // belief the carer loses when the patient turns anyway
    burnDoubt: 50, // belief in burning lost when the burned one turns
    failTrust: -25, // trust from family and friends close by when the patient bleeds to death
    didTrust: 20, // the patient's trust in whoever did it (friends close by gain half)
    failFear: 30, // the carer's fear when it goes wrong
    reactRange: 7, // tiles: who's close enough to react
    burnHurt: 15, // health lost to burning a bite
    burnLeaves: 10, // burning never takes them below this
    // lasting effects
    legWalk: 0.6, // walking speed with one leg (and a crutch)
    legFlee: 0.45, // running speed: no running, a hobble
    armShot: 0.5, // chance a shot hits, times this, with one arm
  },

  sickness: {
    home: 1, // weight of going to bed at home...
    homeStubborn: 1.5, // ...plus this times stubbornness / 10
    gp: 0.5, // weight of going to see the GP (only while it's open)...
    gpNotStubborn: 0.8, // ...plus this times (10 - stubbornness) / 10
    hospital: 0.2, // weight of taking themselves to A&E...
    hospitalSelfPreservation: 0.6, // ...plus this times self-preservation / 10
    // pushing through: carrying on with the day (work, lunch, an evening out) as if it's nothing
    push: 0.3, // weight...
    pushStubborn: 0.5, // ...plus this times stubbornness / 10
    pushStamina: 0.4, // ...plus this times stamina / 10
    pushResolve: 0.3, // ...plus this times resolve / 10
    pushProvider: 0.2, // ...plus this if others depend on them (they look after more than themselves)
    pushSelfPreservation: 0.4, // ...minus this times self-preservation / 10
    giveUpHours: 2, // hours before turning when even the stubborn give up and head home
    pushFor: [2, 12], // hours they manage to keep going before giving up anyway
    pushWorkFrom: 7.5, // hours: named survivors pushing through go to work from this time until work ends
    gpFrom: 5, // hours: from this early, a feverish person may plan to see the GP when it opens
    gpOpens: 8, // hours: the GP surgery is open from...
    gpCloses: 18, // ...to
    gpWaitHours: 1.5, // in-game hours waiting to be seen
    gpRefers: 0.45, // chance the GP sends them on to the hospital
    refusesReferralAt: 7, // stubbornness from which a patient refuses the referral and goes home
    gpReports: 0.35, // chance the GP rings it in to the authorities (counts towards radio broadcasts)
    gpReportWeight: 2, // how much a GP's report counts
    // talking a feverish patient into going to hospital
    stubbornFrom: 6, // patients less stubborn than this just go
    persuadeBase: 0.7, // otherwise: chance = this + (persuasion - stubbornness) x persuadeStep
    persuadeStep: 0.15, // so stubbornness 9 needs persuasion 8 or so for an even chance
  },

  // ---- Clothing: what each survivor wears, and which bites it covers ----
  // Sleeves cover the arms, trousers cover the legs, any top covers the torso, nothing covers the
  // neck. The run starts in mid-August, so plenty of people are in short sleeves. (Weather, later,
  // can change what people wear, and covering up on a hot day can look suspicious.)
  clothing: {
    longSleeves: 0.45, // chance a survivor starts in long sleeves
    trousers: 0.7, // chance a survivor starts in trousers rather than shorts or a skirt
  },

  // ---- Where a bite lands: each spot's share of bites ----
  biteSpots: { arm: 0.4, leg: 0.3, torso: 0.15, neck: 0.15 },

  // ---- Secrets: hiding a bite ----
  secrets: {
    // the chance a bitten survivor keeps it to themselves is the sum of these, kept between 0 and 1
    hideBase: -0.2, // starting point
    hideCovered: 0.15, // added when clothes already cover the bite
    hideNeck: 0.3, // taken off for a neck bite, which no clothes can cover
    hidePerDishonesty: 0.06, // added for each point of honesty below 10
    hidePerSelfPreservation: 0.05, // added for each point of self-preservation
    hideFear: 0.25, // added at full fear (less when calmer)
    hideTrust: 0.35, // taken off when they fully trust their household (less when they don't)
    // nobody can hide a bite another survivor saw happen (see awareness.witnessRange)
    // noticing: checked every in-game hour for each person who could notice and is close by
    noticeRange: 5, // tiles: close enough to notice anything (or anywhere under the same roof)
    noticeHours: 6, // hours of each other's company a day: the daily chance is spread over these
    noticeFamilyTrust: 70, // family who trust them at least this much are close enough to notice
    perceptiveAt: 7, // anyone with perception this high might notice too
    noticePerDay: 0.4, // daily chance of noticing, before the extras below...
    noticePerPerception: 0.08, // ...plus this for each point of perception
    noticeMedic: 0.6, // extra daily chance for a Medic
    noticeFamily: 0.6, // extra daily chance for close family
    noticeCovered: 0.5, // the chance is multiplied by this when clothes cover the bite
    noticeNeck: 1.5, // ...and by this for a neck bite
    noticeWorsening: 2, // the chance grows as the fever shows: up to 1 + this times as likely near the end
    // the last part of the fever: they can't keep going and lie down at home, saying it's nothing
    lieDownFor: 4, // beats before turning that a hidden bite sends someone to bed
    // what the finder does: each option gets a weight and one is picked at random by weight
    care: 0.4, // look after them as best they can (plus how much the finder trusts them)
    careMedic: 0.5, // extra for a Medic
    careGenerous: 0.3, // extra for someone who puts others first (low self-preservation)
    careUnaware: 0.4, // extra if the finder doesn't yet know what a bite means
    quarantine: 0.4, // lock them in a room at home
    quarantineKnows: 0.6, // extra if the finder knows the truth
    throwOut: 0.6, // make them leave (times how little the finder trusts them)
    throwOutSelfish: 0.4, // extra for someone whose survival comes first (high self-preservation)
    throwOutCowardly: 0.4, // extra for someone Cowardly
    throwOutKnows: 0.3, // extra if the finder knows the truth
    // trust: finding out someone lied hurts; how they're treated matters to them
    liedTo: -12, // trust everyone in the household loses in someone who hid a bite from them
    caredFor: 20, // trust the bitten person gains in someone who looks after them anyway
    quarantined: -10, // trust they lose in someone who locks them in
    thrownOut: -40, // trust they lose in someone who throws them out
    familyThrownOut: -20, // trust the rest of the family lose in someone who throws out one of their own
    exileDistance: 8, // tiles: someone thrown out goes to the nearest empty building at least this far away
  },

  // ---- Memories: what survivors remember others doing to them (src/sim/memories.js) ----
  memories: {
    grudgeDays: 7, // days a refusal, theft or abandonment still changes what someone does
    savedHelp: 2, // the urge to help someone who once saved your life is multiplied by this
    waryFear: 15, // fear gained when someone who stole from you comes close
    fileShows: 5, // memories shown in the survivor file
    reportPairs: 6, // grudges and debts listed in the report, of each
    // how much each kind of memory counts when ranking the report's grudges and debts
    weight: {
      saved: 5,
      abandoned: 5,
      shutOut: 5,
      stole: 4,
      tookLast: 3,
      letIn: 4,
      patched: 3,
      shared: 2,
      watched: 2,
      refused: 2,
      fellOut: 2,
      warned: 1,
    },
  },

  // ---- Grudges: scarcity, unforgivable moments, and what people do about them (src/sim/grudges.js) ----
  grudges: {
    // scarcity: once things are bad, people hoard
    scaredHoard: 0.15, // taken off willingness to share once things are bad
    fearHoard: 0.25, // ...and this much more at full fear
    stealHungerScared: 65, // once things are bad, hunger at which someone with no food may steal (85 otherwise)
    stealScared: 1.6, // ...and the chance to steal is this many times higher
    sleepNotice: 0.6, // chance someone robbed in their sleep works out who did it
    stealFromTrustScared: 45, // ...and they'll steal from anyone they trust less than this (25 otherwise)
    selfPreservationScale: 5, // steal chance is times self-preservation / this (so 5 is average)
    // knocking on doors when caught outside
    knockRange: 40, // tiles: how far away a survivor home with someone in can be to go and knock
    knockAgain: 150, // seconds before knocking at the same door again
    openBase: 0.55, // chance the door opens for someone they don't trust enough to just let in...
    openTrust: 0.4, // ...plus this times trust / 100...
    openFear: 0.35, // ...minus this times their fear / 100...
    openShortOfFood: 0.25, // ...minus this if the house is short of food...
    openLowFood: 3, // ("short" is fewer than this in the stores)
    openSelfPreservation: 0.3, // ...minus this times self-preservation / 10
    letInTrust: 15, // trust gained in whoever let you in
    shutOutTrust: -20, // trust lost in whoever kept the door shut
    witnessCaresAt: 50, // others inside who trust the knocker this much think less of whoever kept it shut
    // taking the last of the food
    lastHunger: 45, // others there notice if their hunger is at least this
    tookLastTrust: -15, // trust they lose in whoever took it
    // warning others off
    warnOffTrust: 50, // only warn people who trust you at least this much
    warnOffChance: 0.5, // chance of mentioning it each time you chat
    warnOffDrop: 25, // trust the listener loses in the person they were warned about (times their trust in you / 100)
  },

  // ---- The personal log: each named survivor's own story (src/sim/journal.js) ----
  // These only change what gets written down, never what anyone does.
  journal: {
    keep: 600, // entries kept per person; the oldest drop off after this
    repeatGap: 80, // seconds (an in-game hour is 80): the same thing about the same person isn't noted again sooner
    starvingAt: 85, // hunger or thirst this high gets a line...
    fedAt: 40, // ...and another once it's back down to this
    terrifiedAt: 85, // fear this high gets a line...
    calmAt: 25, // ...and another once it's back down to this
    hurtBelow: 40, // health this low gets a line...
    mendedAbove: 75, // ...and another once it's back up to this
    killMilestones: [1, 5, 10, 25, 50], // kill counts worth a line
  },

  // ---- The diary: the everyday side of the personal log (src/sim/diary.js) ----
  // Like the rest of the log, these only change what gets written down, never what anyone does.
  diary: {
    chatGapHours: 3, // in-game hours before the same two people's chat is written down again...
    housemateChatGapHours: 8, // ...or this for people who live together
    potterGapHours: 4, // in-game hours between entries about pottering at home or an outing
    decideGapHours: 2, // in-game hours before the same kind of plan is written down again
    thoughtEveryHours: 3, // in-game hours awake between passing thoughts
    warmChat: 70, // trust from which a chat goes well...
    okChat: 40, // ...and from which it's pleasant enough (below: tense)
    hungryAt: 60, // hunger or thirst this high is what's on their mind
    tiredAt: 75, // tiredness this high is what's on their mind (and means a bad night)
    scaredAt: 60, // fear plus dread this high, once uneasy, is what's on their mind
    uneasySleep: 70, // fear plus dread this high at bedtime means lying awake
    coopedHours: 24, // in-game hours holed up away from home before they're going stir crazy
  },

  // ---- A new run: who starts where, with what, knowing whom ----
  start: {
    householdSizes: [1, 2, 2, 3, 3, 4], // picked at random for each household
    // the town has more homes than people for now: people live nearest the centre
    survivorHomesPer: 2.5, // survivors' homes are picked from this many central homes per survivor
    townsfolkPerHome: 2.4, // townsfolk fill the central homes at about this many to a home (UK average; outlying houses may stand empty)
    hunger: [10, 40],
    thirst: [10, 40],
    tiredness: [0, 30],
    food: [0, 2], // extra food and water in each survivor's kitchen at home (not carried)
    water: [0, 2],
    strangerTrust: [15, 30], // trust between people who don't know each other
    trustJitter: 5, // each starting bond is up to this much higher or lower
    partnerChance: 0.6, // chance a two-person household is a couple rather than siblings
    partner: 90,
    siblingPair: 82, // siblings living together as adults
    parent: 85,
    sibling: 80, // brothers and sisters in a family
    neighbour: 40,
    neighbourRange: 16, // tiles between homes to count as neighbours
    friends: [1, 2], // friends each survivor tries to have
    friend: 65,
    rivalEvery: 7, // one rivalry for every this many survivors
    rival: 10,
  },

  // ---- What each kind of place starts with ----
  // A number is a fixed amount; [a, b] is a random amount from a to b; { chance, n } or
  // { chance, range } means that much only some of the time. Places not listed start empty.
  // ---- Items (src/sim/items.js) ----
  // Every item: what it's called (one / many), what it's for, its category and its weight in kg.
  // `use` ties it to what people already look for: food, water (anything to drink), meds, ammo,
  // planks and guns. Items with no use (tools, clothing, fuel, comfort) wait in cupboards for later
  // sessions, except weapons, which a survivor without one picks up when they find it.
  items: {
    beans: {
      one: "tin of beans",
      many: "tins of beans",
      use: "food",
      cat: "food",
      kg: 0.4,
    },
    soup: {
      one: "tin of soup",
      many: "tins of soup",
      use: "food",
      cat: "food",
      kg: 0.4,
    },
    crisps: {
      one: "bag of crisps",
      many: "bags of crisps",
      use: "food",
      cat: "food",
      kg: 0.1,
    },
    bread: {
      one: "loaf of bread",
      many: "loaves of bread",
      use: "food",
      cat: "food",
      kg: 0.5,
      spoils: 3,
    },
    cereal: {
      one: "box of cereal",
      many: "boxes of cereal",
      use: "food",
      cat: "food",
      kg: 0.5,
    },
    chocolate: {
      one: "bar of chocolate",
      many: "bars of chocolate",
      use: "food",
      cat: "food",
      kg: 0.1,
    },
    veg: {
      one: "bag of veg",
      many: "bags of veg",
      use: "food",
      cat: "food",
      kg: 1,
      spoils: 5,
    },
    chips: {
      one: "portion of chips",
      many: "portions of chips",
      use: "food",
      cat: "food",
      kg: 0.3,
      spoils: 0.5,
    },
    petfood: {
      one: "tin of dog food",
      many: "tins of dog food",
      use: "petfood",
      cat: "food",
      kg: 0.4,
    },
    water: {
      one: "bottle of water",
      many: "bottles of water",
      use: "water",
      cat: "drink",
      kg: 1,
    },
    juice: {
      one: "carton of juice",
      many: "cartons of juice",
      use: "water",
      cat: "drink",
      kg: 1,
    },
    beer: {
      one: "can of beer",
      many: "cans of beer",
      use: "water",
      cat: "drink",
      kg: 0.4,
    },
    pop: {
      one: "can of pop",
      many: "cans of pop",
      use: "water",
      cat: "drink",
      kg: 0.35,
    },
    bandage: {
      one: "bandage",
      many: "bandages",
      use: "meds",
      cat: "medical",
      kg: 0.1,
    },
    painkillers: {
      one: "pack of painkillers",
      many: "packs of painkillers",
      use: "meds",
      cat: "medical",
      kg: 0.05,
    },
    round: { one: "round", many: "rounds", use: "ammo", cat: "ammo", kg: 0.02 },
    plank: { one: "plank", many: "planks", use: "planks", cat: "tools", kg: 2 },
    shotgun: {
      one: "shotgun",
      many: "shotguns",
      use: "guns",
      cat: "weapon",
      kg: 3,
    },
    pistol: {
      one: "pistol",
      many: "pistols",
      use: "guns",
      cat: "weapon",
      kg: 1,
    },
    truncheon: {
      one: "truncheon",
      many: "truncheons",
      cat: "weapon",
      kg: 0.6,
      melee: true,
    },
    hammer: {
      one: "hammer",
      many: "hammers",
      cat: "weapon",
      kg: 0.7,
      melee: true,
    },
    crowbar: {
      one: "crowbar",
      many: "crowbars",
      cat: "weapon",
      kg: 1.5,
      melee: true,
    },
    knife: {
      one: "kitchen knife",
      many: "kitchen knives",
      cat: "weapon",
      kg: 0.2,
      melee: true,
    },
    bat: {
      one: "cricket bat",
      many: "cricket bats",
      cat: "weapon",
      kg: 1.2,
      melee: true,
    },
    coat: { one: "coat", many: "coats", cat: "clothing", kg: 1.5 },
    boots: {
      one: "pair of boots",
      many: "pairs of boots",
      cat: "clothing",
      kg: 1.2,
    },
    jumper: { one: "jumper", many: "jumpers", cat: "clothing", kg: 0.5 },
    candles: {
      one: "box of candles",
      many: "boxes of candles",
      cat: "fuel",
      kg: 0.4,
    },
    firewood: {
      one: "bundle of firewood",
      many: "bundles of firewood",
      cat: "fuel",
      kg: 4,
    },
    petrol: {
      one: "can of petrol",
      many: "cans of petrol",
      cat: "fuel",
      kg: 5,
    },
    book: { one: "book", many: "books", cat: "comfort", kg: 0.4 },
    cigarettes: {
      one: "packet of cigarettes",
      many: "packets of cigarettes",
      cat: "comfort",
      kg: 0.05,
    },
    whisky: {
      one: "bottle of whisky",
      many: "bottles of whisky",
      cat: "comfort",
      kg: 1,
    },
  },
  // fresh food (items with `spoils`, in days) goes off: each day, each one has a 1-in-`spoils` chance
  // of going in the bin. Pet food is only eaten when someone is this hungry and has nothing else.
  petFoodHunger: 85,
  // comfort items: how much dread one eases, and whether it's used up (a book can be read again)
  comfort: {
    book: {
      dread: 6,
      keep: true,
      line: "got lost in a book for a while",
    },
    cigarettes: { dread: 8, line: "smoked a cigarette with shaking hands" },
    whisky: { dread: 12, line: "poured a whisky to steady their nerves" },
    useAt: 30, // dread this high, at home in the evening, and they reach for one (once a day)
    pickUpAt: 25, // dread this high and room to carry it: they pocket comfort items they find
  },
  // furniture that blocks the way (you walk round it, not through it)
  furniture: { blocks: ["shelf", "rack", "counter"] },
  // door keys: everyone has their own; a household gives a spare to someone they trust this much,
  // and keys can be taken from the body of someone who has been put down
  keys: {
    spareTrust: 70, // trust a resident needs in someone to hand them a spare key
    spareChance: 0.15, // chance per hour, while together, that they actually do
    takeFromBody: 3, // tiles: a survivor this close to a put-down neighbour takes their keys
    forceFront: 4, // extra seconds forcing a locked front door
  },
  // ---- Guns are rare, and most fights are close (src/sim/dead.js, survivor.js) ----
  // A fictional English town: guns only in a licensed home or two, the farms, the police armoury,
  // the police cars and on the officers themselves. Everything else is bats, tools and knives.
  guns: {
    licensedHomes: [1, 2], // homes with a licensed shotgun (and a few shells) in a cabinet
    licensedAmmo: [4, 10],
    carAmmo: 10, // rounds in the shotgun locked in each police car
    officerAmmo: [6, 12], // rounds an officer carries
  },
  // melee weapons: how much better a swing is with one (added to 1, so 0.6 is 60% better) and how
  // many swings before it breaks
  weapons: {
    bat: { kill: 0.6, wear: 40 },
    hammer: { kill: 0.45, wear: 70 },
    crowbar: { kill: 0.7, wear: 90 },
    knife: { kill: 0.3, wear: 25 },
    truncheon: { kill: 0.4, wear: 80 },
  },
  // searching the dead
  // curtains are drawn by hand, window by window
  // climbing over furniture and vaulting fences and hedges (survivors only; see movement.js)
  climbing: {
    minFitness: 3, // average of strength and speed needed to climb at all
    minAge: 6, // children younger than this can't
    speed: 0.35, // share of walking speed while clambering over something, for an ordinary build...
    perFitness: 0.08, // ...and this much better (or worse) per point of fitness above (below) ordinary
    pocket: 400, // tiles: someone who can only walk to fewer than this is trapped, and may climb out
  },
  curtains: {
    giveUpAfter: 60, // seconds: if it's taking longer than this they leave the rest
    retryAfter: 1920, // seconds (a day): a window nobody could get to (furniture in the way) is left alone this long
  },
  // the survivor file's "why they did it" list (only for showing; never changes a decision)
  choices: {
    plansKept: 5, // changes of plan remembered for the strip under the map
    zombieWithin: 14, // tiles: how far "zombie Nm away" looks
    keep: 5, // options kept from the last decision
    keepRuled: 4, // places ruled out, shown greyed
    feltAt: 40, // hunger, thirst or tiredness this high is named as the reason
  },
  dead: {
    range: 10, // tiles: a body this close is worth going through
    weight: 0.5, // how much they want to (against food, shelter and the rest)
    weightGun: 1.1, // ...when there might be a gun on it and they haven't got one
    refuseKnown: 0.6, // chance someone won't search a body they knew (less if they put themselves first)
    witnessRange: 8, // tiles: who sees it happen
    witnessTrust: -10, // trust lost by someone who watches a friend or relative's body being searched
    witnessDread: 6, // dread for anyone who watches
    corpsesKept: 600, // the torn apart left lying on the map (oldest cleared first, to keep it light)
    corpseCheck: 2, // seconds between looks for bodies nearby
    corpseSight: 12, // tiles: a body this close (and in sight) is noticed
    corpseFear: 45, // fear from coming across one
    corpseDread: 18, // dread added (it stays with them; see dread.js)
    corpseLearn: { violent: 30 }, // what it tells someone who sees it
    animalChance: 0.55, // chance someone who doesn't know what's going on takes it for an animal attack
    animalBelief: 70, // ...and how sure they are
  },
  // which furniture holds which categories, and where it is in a log line (`shop`: in a shop or workplace)
  containers: {
    counter: {
      name: "in a kitchen cupboard",
      shop: "behind the counter",
      holds: ["food", "drink", "medical", "weapon", "fuel"],
    },
    fridge: {
      name: "in the fridge",
      shop: "in a chiller",
      holds: ["food", "drink"],
    },
    wardrobe: {
      name: "in a wardrobe",
      holds: ["clothing", "comfort", "ammo", "weapon"],
    },
    cabinet: {
      name: "in a cabinet",
      holds: ["medical", "ammo", "comfort", "weapon"],
    },
    bath: { name: "in the bathroom cabinet", holds: ["medical"] },
    toilet: { name: "in the bathroom cabinet", holds: ["medical"] },
    shelf: {
      name: "on a shelf",
      holds: [
        "food",
        "drink",
        "medical",
        "tools",
        "weapon",
        "clothing",
        "fuel",
        "comfort",
        "ammo",
      ],
    },
    bookshelf: { name: "on a bookshelf", holds: ["comfort"] },
    desk: { name: "in a desk drawer", holds: ["comfort", "food", "medical"] },
    keg: { name: "in the cellar", holds: ["drink"] },
    table: { name: "on a table", holds: ["food", "drink"] },
  },
  // what each kind of building stocks: for each use, the items it comes as (picked at random);
  // `extra` is items with no use yet, as [item, how many]
  loot: {
    default: {
      food: ["beans", "soup", "crisps"],
      water: ["water", "juice"],
      meds: ["bandage"],
      ammo: ["round"],
      planks: ["plank"],
      guns: ["shotgun"],
      petfood: ["petfood"],
    },
    house: {
      food: ["beans", "soup", "bread", "cereal", "crisps", "chocolate"],
      water: ["water", "juice", "pop", "beer"],
      meds: ["bandage", "painkillers"],
      extra: [
        ["petfood", { chance: 0.3 }],
        ["petfood", { chance: 0.2 }],
        ["knife", [0, 1]],
        ["candles", [0, 1]],
        ["book", [0, 2]],
        ["coat", [0, 1]],
        ["bat", { chance: 0.15 }],
        ["hammer", { chance: 0.3 }],
      ],
    },
    farmhouse: {
      food: ["veg", "bread", "beans"],
      extra: [
        ["knife", 1],
        ["firewood", [1, 3]],
        ["boots", 1],
      ],
    },
    barn: {
      food: ["veg"],
      extra: [
        ["petrol", [0, 2]],
        ["firewood", [2, 4]],
      ],
    },
    field: { food: ["veg"] },
    hardware: {
      extra: [
        ["hammer", [3, 6]],
        ["crowbar", [2, 4]],
        ["candles", [2, 5]],
        ["petrol", [1, 3]],
      ],
    },
    timber: { extra: [["firewood", [6, 12]]] },
    grocery: {
      food: ["veg", "bread", "beans", "soup"],
      water: ["water", "juice", "pop"],
    },
    supermarket: {
      food: ["beans", "soup", "bread", "cereal", "crisps", "chocolate"],
      water: ["water", "juice", "pop", "beer"],
      meds: ["painkillers", "bandage"],
      extra: [
        ["candles", [3, 6]],
        ["cigarettes", [4, 8]],
        ["whisky", [2, 5]],
        ["knife", [2, 4]],
      ],
    },
    foodwh: {
      food: ["beans", "soup", "cereal", "crisps"],
      water: ["water", "juice", "pop"],
    },
    pub: {
      food: ["crisps"],
      water: ["beer", "pop"],
      extra: [
        ["whisky", [2, 4]],
        ["cigarettes", [1, 3]],
      ],
    },
    chippy: { food: ["chips"], water: ["pop"] },
    bakery: { food: ["bread"], water: ["juice", "pop"] },
    butcher: { food: ["soup", "beans"] }, // the chilled counter's long gone off: tinned stuff only
    takeaway: { food: ["chips"], water: ["pop"] },
    newsagent: {
      food: ["crisps", "chocolate"],
      water: ["pop", "water"],
      extra: [["cigarettes", [4, 8]]],
    },
    gunsmith: {
      extra: [
        ["knife", [2, 4]],
        ["boots", [1, 3]],
      ],
    },
    vet: { meds: ["bandage", "painkillers"] },
    garden: {
      food: ["veg"],
      water: ["water"],
      extra: [
        ["firewood", [4, 8]],
        ["hammer", [1, 2]],
      ],
    },
    builders: {
      extra: [
        ["hammer", [2, 5]],
        ["crowbar", [2, 4]],
      ],
    },
    fuel: { extra: [["petrol", [10, 20]]] },
    charity: {
      extra: [
        ["coat", [2, 5]],
        ["jumper", [3, 6]],
        ["book", [4, 10]],
      ],
    },
    foodcourt: {
      food: ["chips", "crisps", "chocolate"],
      water: ["pop", "water"],
    },
    pharmacy: { meds: ["painkillers", "bandage"] },
    petrol: {
      food: ["crisps", "chocolate"],
      water: ["pop", "water"],
      extra: [
        ["petrol", [3, 6]],
        ["cigarettes", [3, 6]],
      ],
    },
    sports: { extra: [["bat", [3, 6]]] },
    outdoor: {
      extra: [
        ["boots", [3, 6]],
        ["coat", [3, 6]],
        ["candles", [2, 4]],
      ],
    },
    clothes: {
      extra: [
        ["coat", [4, 8]],
        ["jumper", [4, 8]],
        ["boots", [2, 5]],
      ],
    },
    library: { extra: [["book", [10, 20]]] },
    school: {
      food: ["crisps", "bread"],
      water: ["juice", "water"],
      extra: [
        ["book", [4, 8]],
        ["bat", [1, 2]],
      ],
    },
    leisure: { food: ["crisps", "chocolate"], water: ["water", "pop"] },
  },
  itemSearch: {
    openTime: 0.6, // extra seconds for each container opened on a search
    maxOpen: 6, // containers opened on one search at most
  },

  stock: {
    house: {
      // homes are bigger family houses now (fewer of them), so fuller cupboards
      food: [1, 5],
      water: [1, 5],
      meds: { chance: 0.3, n: 1 },
      planks: [0, 2],
    },
    farmhouse: { food: 8, water: 6, meds: 1, ammo: 10, planks: 4, guns: 1 }, // the farmer's shotgun
    barn: { food: 20, water: 10, planks: 40 },
    field: { food: [8, 14] },
    police: { food: 4, water: 6, meds: 4, ammo: 60, guns: 3 }, // the armoury
    hardware: { water: 4, planks: 70 },
    hospital: { food: 4, water: 15, meds: 30 },
    church: { food: 10, water: 15, meds: 3, planks: 6 },
    school: { food: 12, water: 12, meds: 4, planks: 4 },
    foodwh: { food: 90, water: 40 },
    timber: { planks: 100 },
    depot: { food: 6, water: 10, meds: 2 },
    storage: { food: 15, water: 15, meds: 6, planks: 15 },
    bottling: { water: 90 },
    petrol: { food: 10, water: 15, meds: 1 },
    grocery: { food: 60, water: 50 },
    foodcourt: { food: 25, water: 30 },
    pharmacy: { water: 10, meds: 25 },
    sports: { water: 6 }, // no guns in an English sports shop
    outdoor: { food: 6, water: 20, meds: 4, planks: 10 },
    supermarket: { food: 120, water: 80, meds: 4 },
    pub: { food: 8, water: 20 },
    boathouse: { food: 3, water: 8, planks: 12 },
    hut: { food: 4, water: 6, meds: 1 },
    chippy: { food: 10, water: 4 },
    library: { water: 4 },
    surgery: { water: 4, meds: 12 },
    leisure: { food: 6, water: 20, meds: 4 },
    cinema: { food: 20, water: 20 }, // popcorn, sweets and fizzy drinks
    carehome: { food: 10, water: 10, meds: 10 },
    flats: { food: 8, water: 8, meds: 2, planks: 2 },
    station: { food: 4, water: 6 },
    // high street units
    bakery: { food: 18, water: 4 },
    butcher: { food: 14 },
    bookies: { water: 2 },
    charity: { planks: 2 },
    barber: { water: 2 },
    takeaway: { food: 12, water: 8 },
    newsagent: { food: 12, water: 12 },
    gunsmith: { ammo: 15, guns: 1 }, // the one place in town that sells shotguns: one left in the locked cabinet
    // edge of town
    vet: { water: 4, meds: 8, petfood: 10 },
    garden: { food: 4, water: 10, planks: 30 },
    builders: { planks: 90 },
    fuel: { water: 4 },
    units: { food: 8, water: 8, meds: 3, planks: 10 },
  },
};

export { RULES };
