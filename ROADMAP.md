# Zombie town roadmap

A hobby project about **emergent stories**, with **tinkering** a close second. Each session below is one Claude Code session that ends in one commit. Paste the prompt, check it against "Done when", then move to the next. Big sessions may take two or three sittings: that's fine, as long as each sitting leaves the sim working.

## Design decisions

These came out of planning and should guide every session.

- **Stories:** dilemmas and drama matter most, with tension as a by-product. Stories stay emergent, with no scripted events; richer character ingredients make them.
- **How a run is judged:** drama per in-game week, measured across a batch of seeds. Any single run can be any length, and a 14-day collapse is fine if it went down in an interesting way. Across a batch, many runs should last 50–90 days so the long arc of bonds being tested can play out.
- **Economy:** two phases, with scavenging in weeks 1–3 and farming after that. Scarcity forces trade-offs and pushes groups out to the farms.
- **Groups:** they form around leaders in different areas. Good leaders are fair, decisive and have a track record. Better leaders mean bigger groups, which mean more tension and splintering.
- **The middle of a run:** carried by social friction (who does the chores, especially the supply runs) and needs (spoiling food, running out of medicine).
- **Threat:** two or three big hordes in rough windows, plus small random arrivals drawn by noise. Runs end only when the named survivors are gone.
- **Cast:** mostly adults, with children and elderly people in families; age sets stats (speed, strength, stamina, health) and carrying limits. Some households have dogs, which turn feral if abandoned and unfed. Civilians step up into named characters. Strangers are rare, their arrival is a director moment, and they can step up too.
- **Conflict:** medium as the norm, with cooperation the default. Deaths between people are rare and come from broken bonds or splits gone wrong.
- **Watching:** director mode runs fast, then drops to 1× on drama and waits for me to resume.
- **Ending:** a late rescue with limited seats, bittersweet with the bitter leading.
- **Setting:** a fictional English town where guns are rare: one or two families with shotguns, the police station armoury and two police cars, and the farms. Most fighting is close quarters. Anyone can search the dead.
- **Season:** a real calendar from mid-August: late summer heat, harvest, autumn rain and frosts, possible first snow. The world gets harder as the run goes on, and warmth becomes a need.
- **Zombies:** a dead person getting older. Fast when fresh, decaying into shamblers (faster in the cold), and varying by who they were.
- **The town:** a fictional English market town grown organically (market square, winding roads, river, railway, mixed housing, Kingsmead Mall and other landmarks), with the countryside, a hamlet and farms off in the distance. One fixed, named town by default (a saved layout), with generated towns as an option.
- **Interventions:** a small toolbox (rumour, stranger, horde, power or water cut, weather), always logged as my doing.
- **Replays:** every run is saved with its seeds and my interventions, and can be replayed exactly. Nothing in the UI or director mode may affect the simulation's randomness.
- **Windows:** glass you can see through both ways, curtains that block the view (closed at night and when hiding), zombies smashing glass to reach people they've seen, noise that draws others, broken glass that can cut, and windows boarded up with planks. Already built.
- **Floors:** houses, flats and big buildings get upper floors with stairs; upstairs is the safest place to sleep and the easiest place to get trapped.
- **Radio:** driven by reports reaching the authorities, not a fixed schedule. Officials dither, so broadcasts come late, vary run to run, and may never reach the truth; people often have to work it out themselves or from rumours.
- **Phones and walkie-talkies:** calls carry warnings and rumours between trusted people, 999 calls feed the radio, networks fail early, and walkie-talkies outlast them but can be overheard.
- **Scale:** aim for a town of about 7,500 people. The structure that makes this possible (a bigger map, full and light detail, a Web Worker) is built early, in Sessions 6 and 7, after a three-session story preview, so every later system is written with it in mind. Pure speed tuning waits until the end, when it's clear what is actually slow.
- **Characters:** three layers. **Attributes** (1–10, mostly fixed, starting ranges set by age): strength, stamina, speed, toughness, perception (physical); nerve, bravery, wits, resolve (mental); leadership, persuasion, honesty, temper (social); self-preservation (how much they put their own survival first) and circle of care (how far their concern reaches: self, family, friends, people they know, everyone). Circles can shrink under pressure (grief, hunger, betrayal) and widen when a stranger saves them. **Skills** that improve with use: sneaking, melee, firearms, medicine, mechanics, carpentry, farming, cooking, scavenging, driving. **Traits** stay as quirks on top (Night owl, Ex-cop, Farmer…). Every stat must change a decision or a story, or it goes.
- **Homes:** private. You get in with your own key, by being let in by people who trust you, or by breaking in once things have fallen apart.
- **Outbreak start:** a single patient zero who varies each run (who, where, how they turn) and always gets a roster card so you can follow them.
- **Seeing the numbers:** stats are hidden behind plain descriptions, with an easy toggle to show them while building. Decide near the end whether the toggle stays. No scattered zombies at the start.
- **Pace:** a 10-minute day at 1×, so people can get to work and back in a day. A full run should take an evening (about 45–90 minutes) with director mode stopping for 10–20 moments, so 64× must stay smooth at full population. Runs can be saved mid-way and resumed.
- **Parked:** a rival challenging the leader (revisit if the middle of runs drags).

# Foundation

## Session 0: Set up

> Read CLAUDE.md and README.md. Run `npm install`, then `npm run format`, then `npm run sim -- 3` to confirm everything still works. Commit the formatting on its own with the message "Format code".

**Done when:** the dev server runs, the sim prints a report, and the code is readable.
**By hand:** create a GitHub repo and push.

---

## Session 1: Seeded runs

> Add seeded randomness so a run can be replayed exactly. Create `src/rng.js` with a small seeded generator (mulberry32 is fine) and use **two seeds**: a town seed (layout and buildings) and a run seed (people, homes, starting zombies, everything during the run). Replace every `Math.random()` in `src/sim/`, `src/world/` and `src/core.js` (the helpers `rnd`, `ri`, `pick`, `shuffle`) with the right generator. Rendering, UI and director mode must never draw from the simulation's generators, so watching or pausing can't change what happens. Anything I do during a run (sending a horde, dropping a zombie) must be recorded with the simulation tick it happened on, so a run can later be replayed exactly. Show both seeds in the HUD and the run report, and let me type them in to replay. Add `--town N --seed N` to `scripts/simulate.mjs`, and add `npm run check-seed`, which runs the same seeds twice and fails if the two reports differ. Explain in the commit message, in plain English, how seeding works.

**Done when:** `npm run check-seed` passes, and typing both seeds into the app rebuilds the same town with the same households.

---

## Session 2: One rules file

> Create `src/rules.js` and move every tunable number into it, grouped and commented in plain English: needs rates, eating and healing amounts, trust changes for each social action, awareness thresholds and witness amounts, radio broadcast times and effects, infection timers, bite and hit chances, trait effects, civilian routine hours, vehicle speeds and fuel use, and starting stock for each location kind. Logic files should import from it and contain no unexplained numbers. Behaviour must not change: the run report for a fixed seed must be identical before and after. Keep the existing sliders for the settings in `P`.

**Done when:** `npm run sim -- 10 --seed 42` gives an identical report before and after, and you can change, say, how much trust sharing food earns by editing one line in `rules.js`.

---

# Story preview: a first taste of emergent drama

Three mostly social sessions before the engine work, so runs already throw up dilemmas: a hidden bite, a hard choice about an arm, and a group that remembers who did what.

---

## Session 3: Hiding a bite

> Add the first three character attributes early, as numbers from 1 to 10 in `rules.js` with plain-English comments: **honesty**, **self-preservation** and **perception** (random per survivor for now; Session 9 folds them into the full character model). Bitten survivors may hide it, depending on honesty, self-preservation, fear and trust in their household. Hidden bites look normal to others. Medics, very close family and anyone with high perception have a daily chance to notice. If it's found before they turn, that's a big trust event, positive or negative depending on how people react (care for them, quarantine them, or throw them out). If it isn't found, they turn inside the household. Log discoveries and add a "Secrets" section to the report.

**Done when:** a seeded run produces a hidden bite that is either discovered or turns inside a home, and the report tells the story.

---

## Session 4: Amputation

> Give each bite a location (arm, leg, torso, neck); only arm and leg bites are treatable. Add amputation as a way to save a bitten survivor: it only works within a short window after the bite (in `rules.js`, about two in-game hours), so a hidden bite usually means it's too late. Nobody knows it works at first. The knowledge spreads like awareness, from someone trying it or from a radio broadcast, if one ever comes, and a false remedy ("burn the wound") can spread first. Success depends on who does it (Medics best), bandages or medicine to hand, and being at the hospital or clinic. Failure can still mean death from blood loss, or turning anyway. Survivors who make it keep a lasting effect: a lost leg means slower movement and no running; a lost arm means poor shooting and no driving. The patient's consent, who does it and who hesitates are big trust events. Show it in the survivor file, log it as a story, and add outcomes to the report.

**Done when:** a seeded run includes an amputation attempt that succeeds or fails, and the report tells who acted, who hesitated and how it ended.

---

## Session 5: Memories

> Give survivors memories. Add a `memories` list to each survivor recording notable events involving other people (shared with me, refused me, stole from me, saved me, kept watch over me, warned me, abandoned me), with the day. Make memories matter: survivors won't ask someone who refused them, will rush to help someone who saved them, and get wary when someone who stole from them comes close. Show the five most recent memories in the survivor file and add a "Grudges and debts" section to the run report. New numbers go in `rules.js`. The personal log (`src/sim/journal.js`) already notes most of these moments with the other person's id in `about`; record memories at the same call sites, and write a log line when a memory changes a decision ("Didn't ask Marcus. Not after last time.").

**Done when:** a 10-day seeded run shows at least one decision clearly caused by a memory, in the log or the report.

---

# Scale foundations

The structural work for a town of about 7,500 people, done before the rest of the ingredients so they're written with it in mind.

---

## Session 6: Bigger town

> Make the town big enough for about 7,500 people: a map about 4–6 times larger with around 3,000 homes, still grown organically (more estates, a second retail area, more pubs and corner shops, villages and farms further out). Keep the shared route maps (`flowTo()`) for shared places such as shops, workplaces, the hospital and the police station. For homes, use a two-level route: a district map to get near, then a short local search, so memory stays small. Add a minimap and make the camera start on the town centre. Keep the default population where it is for now; this session is about space, not numbers.

**Done when:** a generated town has around 3,000 homes, 1,000 people still run at 16× in Chrome, and `npm run sim -- 10 --seed 42` finishes with sensible numbers.

---

## Session 7: Full and light detail

> Split the simulation into full detail and light detail. Named survivors, anyone within a set distance of them or of a zombie, and anyone on screen get the full simulation. Everyone else follows a cheap schedule model: they jump between home, work and shops on the clock, with no walking, sensing or furniture, and switch to full detail the moment something comes near. Write down in README.md how a new system should treat light-detail people (for example, rumours and phone calls reach them, but they don't scavenge), and decide how a light-detail household answers the door to someone fleeing (it switches to full detail when someone knocks). Move the simulation into a Web Worker that sends positions to the renderer each frame. The UI and director mode stay on the main thread. Seeded runs must stay exact.

**Done when:** 7,500 people run at 4× in Chrome at 60fps, a followed survivor's story looks the same as in a small town, `npm run check-seed` passes, and the README explains the two levels of detail.

---

## Session 8: Fixed town

> Make one fixed town the default. Add a "Save this town" option that stores the current town seed as the default town, and a setting to switch between the fixed town and a newly generated one each run. Let the fixed town have a name, and give its roads names (generated from a list of English street names, editable in a small `src/world/town-names.js` file) shown on the map when zoomed in. Landmarks keep their names. The run report names the town.

**Done when:** a new run starts in the saved town by default, with its name and street names, and generated towns are still one click away.

---

# Wave 1: cheap, dramatic ingredients

These produce a story on almost every run and build on systems that already exist (trust, awareness, infection, location stock). Ages and stats come first because almost everything after depends on them.

## Session 9: Ages, stats and inventories

> Give every person (survivors and civilians) an age group (child, adult or elderly) and stats derived from it with individual variation: speed, strength, stamina and health, all set in `rules.js`. Adults are most of the cast; each run should have some children and some elderly people, mostly inside families. Children are fast but weak, can't carry much or fight, and never do dangerous chores. Elderly people are slower, with less stamina, more often have medical needs, but bring skills and judgement. Replace unlimited inventories with a carry limit set by strength (items have weights), so supply runs mean choosing what to bring. Stats affect movement, fleeing, fighting, carrying and recovery. Households with children or elderly members weigh them in decisions like evacuating or long runs. Keep anything that happens to children off-screen in tone: logged plainly, never dwelt on. Show age and stats in the survivor file.

> Use the full character model from the design decisions: give everyone the 15 attributes (including self-preservation and circle of care) (age sets the starting ranges, with individual variation) and the 10 skills, all defined in `rules.js` with a plain-English line on what each one affects. Skills rise slowly when used (a successful scavenge, a treated wound, a fixed car) and the log notes milestones ("Theo is getting good at sneaking"). Wire up the physical attributes and the skills that existing systems already use (searching, healing, fighting, driving, barricading, farming). Fold in honesty, self-preservation and perception from Session 3. Mental and social attributes are stored and shown, ready for the sessions that use them (Rumours, Values and mood, Leaders, Hoarding and lying); Hiding a bite and Memories should start using them too. Self-preservation and circle of care replace the Generous and Selfish traits, and drive the decisions those traits drove now: sharing food and bandages, going back for someone, carrying the sick, and letting people in. The circle uses the existing family, friend and acquaintance relationships. Townsfolk at home decide whether to open the door to someone fleeing: a neighbour inside their circle gets in, a stranger only if their circle is Everyone, and high self-preservation keeps the door shut. Survivors only break into an occupied home when desperate (starving, or out of medicine for someone they love), the residents are outside their circle, and their self-preservation is high; the residents fight back, beg or let them take it, and it's logged as a moment. Stats are hidden by default behind short plain descriptions ("Puts family first. Keeps a cool head."), with an easy-to-reach toggle in the survivor file that shows every attribute and skill as small bars; the run report always shows them. If this session runs long, split it: ages, physical attributes, inventories and skills first, then mental and social attributes.

**Done when:** a seeded run shows a family's decision shaped by a child or elderly member (for example refusing a long walk), and a supply run limited by what someone could carry.

---

## Session 10: Items, furniture and containers

> Replace the six stock counts (food, water, meds, ammo, planks, guns) with real items. Define item types in `rules.js` with a category, weight and effect: food (tins, crisps, fresh food that spoils, pet food that people eat when desperate), drink (bottled water, juice, beer), clothing (coats, boots, jumpers; warmth matters once seasons exist), medical (bandages, painkillers, insulin), tools and improvised weapons (hammer, crowbar, kitchen knife, cricket bat), fuel and warmth (firewood, candles, petrol cans) and comfort (books, cigarettes, alcohol; these help mood). Furniture already placed by `src/world/furnish.js` becomes containers: fridges and cupboards hold food, wardrobes hold clothing, bathroom cabinets hold medicine, shop shelves hold their shop's goods. Each building kind gets a loot table in `rules.js` (the pet shop has pet food, pubs have crisps and beer, the chemist has medicine, the clothes shop has clothes). Some furniture (beds, shelves, counters, pallets) blocks movement. Searching means opening containers one at a time, which takes time and makes noise. Carrying uses the weight limit from Session 9. Show items in the survivor file and item finds in the log, and update the AI so "getting food" means finding containers likely to hold food.

> Add door keys as items. Everyone carries their own; a household can give a spare to someone they trust (which replaces the trust check for being let in), and keys can be found on bodies. Locked doors take time and noise to force, more for a front door than a back door or a window.

**Done when:** a seeded run shows survivors searching specific containers (for example "found 2 tins of beans in a kitchen cupboard"), carrying limits shaping what they take, and shops emptying item by item.

---

## Session 11: Setting, weapons and searching the dead

> Set the sim in a fictional English town where guns are rare. Remove guns from the sports store and general loot. Guns exist only in: one or two households with a licensed shotgun, the police station armoury, the two police cars, police officers themselves, and the farms (shotguns). Ammunition is just as scarce. Most fighting is close quarters with improvised weapons (bats, tools, kitchen knives) found in homes, the hardware store and the timber yard; weapons affect melee odds and wear out. Add searching the dead: anyone can search a body (police officers carry a firearm and ammo), but searching someone you knew is a trust and mood moment for those watching, and some won't do it. Put all of it in `rules.js`, log first finds of guns, and show weapons in the survivor file.

**Done when:** a seeded run shows guns as rare finds (traceable to a police car, a dead officer or a farm), most kills made in close combat, and someone searching the dead in the log.

---

# Wave 1b: ideas from the county video (planned, not yet approved)

Ideas taken from a county-scale zombie sim video (Vince's gun shop, Dana's stairwell, the highway jam, Ruth and her hens). Zombie town already has most of what made that video work: nerve, skills, sound drawing the dead into hordes, holing up, trust, hidden bites and the island. These sessions add what it had and we don't. Some are new sessions below; the rest are folded into existing sessions (marked **Video idea** there) rather than duplicated.

Where each idea lands, in the suggested order:

| Idea                              | Where                         | Rough size       |
| --------------------------------- | ----------------------------- | ---------------- |
| A visible list of choices         | Session 11a (new)             | ~30 min          |
| Lit windows and the sleeping dead | Session 11b (new)             | ~40 min          |
| Power and water failing           | Session 11c (new)             | ~45 min          |
| Noise lures                       | Session 11d (new)             | ~40 min          |
| Traffic jams on the roads out     | Session 16, widened           | ~1 h             |
| Trust that outlives people        | Session 13, added             | ~20 min on top   |
| Gatekeeping, radio and raids      | Sessions 29, 30 and 14, added | no extra session |

How they fit the four stages of the arc: **Before** shows lit windows and normal evenings. **Strange days** adds a few cautious people filling the bath or keeping the curtains shut. **Outbreak** is where lit windows draw the dead on the first nights, everyone tries the main road out at once and jams it, and the first lures are tried. **Aftermath** is the dark town: no power, no tap water, generators as a dilemma, sleeping dead waiting in stockrooms, groups choosing who gets in, raids, and opinions of the dead still shifting.

---

## Session 11a: Why they did it

> Show each survivor's choices in the survivor file. `think()` in `src/sim/mind.js` already scores a list of options before picking one; keep the top five from the last decision (the option, its score, and one plain-English reason such as "hungry", "too far from Lily" or "not after last time") and send them with the selected survivor's file in the snapshot. Show them as a short list with the chosen one marked and the ones that were ruled out greyed with why ("Go home: too risky"). Also note in the file how fear is narrowing the list. This must not change behaviour: the report for a fixed seed must be identical before and after, and `npm run check-seed` must pass. Light detail: light-detail townsfolk have no list; only survivors and full-detail people do.

**Done when:** selecting a survivor shows what they considered and why they picked what they did, and a fixed-seed report is unchanged.

**Why first:** it costs nothing in behaviour and makes every later session easier to judge, like the video's "Vince never picked the bunker".

---

## Session 11b: Lit windows and the sleeping dead

> (1) Lights: after dark, rooms with someone awake in them have the light on. A lit window can be seen by the dead from much further than a person (`RULES.lights.seenFrom`, a street or two), and draws them like a quiet sound that doesn't stop. Cautious, perceptive or aware people turn lights off or close the curtains once they know what's out there; the careless and the unaware don't, so the first nights of the outbreak take the lit houses. Show lit windows on the map at night. (2) The sleeping dead: one of the dead with nothing to see or hear for a while (`RULES.zombies.restAfter`) stops swaying and wandering and stands still where it is, indoors or out, until a sound, a light or a person wakes it. So a dark stockroom or a quiet house can hold the dead waiting, and scavenging becomes tense. Log a survivor walking in on sleeping dead. Light detail: a light-detail home counts as lit if anyone is home and awake after dark (from the timetable), and only full-detail dead look for lights.

**Done when:** a seeded run shows the dead gathering at a lit house on the first outbreak night, and a survivor disturbing dead that were standing still inside a building.

**Builds on:** windows and curtains, `sounds.js` (the idle sway and `heardAt`), sleep and bedtimes.

---

## Session 11c: Power and water failing

> Add town-wide power and water. Neither fails on a fixed day: once the outbreak stage begins, each day there's a growing chance the grid goes (`RULES.utilities`, tuned so it's usually between days 6 and 12), and the water pressure fails a few days after that. With the power off, lights go out (Session 11b) except for candles, torches and generators; fridges stop, so fresh food spoils faster (Session 10); landlines die once phones exist (Session 14). With the water off, taps stop, so homes no longer refill drinking water. Before it fails, people with wits, self-preservation or a warning from someone they trust fill the bath and every pan: a big one-off store of water in that home, which is exactly the small, smart act that saves a household later. Generators (farms, the hardware shop, a few homes) bring the lights back but are a loud, steady sound that draws the dead; whether to run one is a dilemma a household weighs by character. Log the power going, the taps running dry and who filled the bath. Make the switches the same ones the toolbox's "cut the power or water" will use (Session 23). Light detail: power and water are town-wide flags, so light-detail homes follow them at no extra cost; only full-detail people fill baths or run generators.

**Done when:** a seeded run shows the power failing, then the water, someone who filled the bath drinking from it days later, and a generator drawing the dead.

---

## Session 11d: Leading the dead away

> Survivors with enough wits and nerve can make a noise on purpose to draw the dead away from somewhere they need: their bolt hole, a shop they want to search, or a friend who is trapped. Options go from small to big, each a sound with its own reach in `rules.js`: banging a pot or throwing tins, setting off a car alarm, a radio left playing, or driving off slowly with the horn going to lead a whole horde out of town. It's risky: the one making the noise can be cornered, and a lure that goes wrong brings the dead to the wrong door. Groups can plan one (one lures, others search) once leaders exist. Add it as an option in `think()` scored by the dead near what they want, and log it as a story moment. Light detail: only survivors and full-detail people make lures; light-detail townsfolk never do.

**Done when:** a seeded run shows a survivor drawing the dead off a building with a noise and someone else getting in while they're gone, or a lure going wrong.

**Builds on:** `sounds.js` (reach and hordes), cars and `hearCars`, the items from Session 10 (pots, tins, radios).

---

## Session 12: Zombie lifecycle

> Model each zombie as a dead person getting older. Freshly turned zombies are fast and can run for their first day or two, then decay into shamblers over the following weeks: slower, weaker, easier to put down. Cold speeds up decay (once seasons exist, hook into temperature; until then, use time). Zombies keep traits of who they were: a police officer in a stab vest is hard to put down, someone in heavy work clothes is tougher, a child is small and easy to miss. Named survivors who turn keep their name as "what was once Maya", and fresh turnings inside a house are deadly because of the speed. All numbers go in `rules.js`. Show freshness when you tap a zombie. Make patient zero vary each run: sometimes a named survivor, sometimes a townsperson; at home with family, living alone, or falling ill at work, the pub or the hospital; turning overnight in bed or collapsing in public in front of strangers. Patient zero always gets a roster card (a townsperson gets a temporary one with a name and a short bio) so you can follow them.

**Done when:** a seeded run shows a fast fresh turning causing harm, and late-run zombies visibly slower than early ones.

---

## Session 13: Rumours

> Add rumours that spread by word of mouth like awareness does, but can be false. Examples: "the army is evacuating people from the school", "the hospital is safe", "the Timber yard is full of them", "there's food at Ashby Farm". A rumour starts from an event or at random, is passed on when people meet (believed more readily from someone trusted, less by sceptical traits), and changes decisions: believers head to the promised safety or avoid the warned place. Some rumours are true and some aren't; the sim decides when it starts one. When believers find the truth, trust in whoever told them changes. Log rumours starting, spreading and being proved right or wrong, and add a "Rumours" section to the run report.

**Done when:** a seeded run has a false rumour that draws people somewhere dangerous, and the report traces who told whom.

**Video idea, trust that outlives people:** opinions of the dead don't freeze when they die. News about what someone did travels by word of mouth like any rumour ("she held the door so we could get out", "he took the car and left the kids"), so a survivor can learn it days later and change how they feel about them: grief can sour into anger, or a grudge can soften. This changes how the living treat that person's family and friends too. Log it as a memory moment ("Only found out today what Tom did at the bridge."). Light detail: the news reaches light-detail people like any rumour.
---

## Session 13b: Memories that linger (planned, from Dwarf Fortress)

> Memories stop being just a record and start working on people, the way Dwarf Fortress does it. (1) **Big moments become lingering memories**: seeing a loved one die or turn, finding what was left of someone, being pinned down, killing someone you knew, being saved, a rescue, a reunion. Each has a feeling (grief, horror, guilt, relief, gratitude) and a strength. A survivor holds a few fresh ones (about 6), and the weakest fades when a new one comes in. (2) **Reliving**: now and then, more often at night, when alone or when something brings it back (a body, the place it happened, the person's name in talk), a strong memory comes back. It adds to dread or eases it, gets a personal-log line ("Couldn't stop thinking about Grace's hands") and sometimes something said aloud. Bad ones resurface for days; most fade, a few never do. (3) **Memories that change people**: each time a strong memory is relived there's a small chance it becomes part of them for good and shifts a trait. Seeing family torn apart can lower nerve or raise self-preservation; being saved can raise trust in others or bravery; killing someone they knew can make them harder (less hesitation) or break them (lower resolve). Shown in magenta-style "changed by" lines in the survivor file, and listed in the report ("How people were changed"). (4) **Character shapes it**: bravery slows the build-up, nerve sets how hard it hits, and the caring feel losses of their circle more. Numbers in `rules.js`.
>
> Light-detail townsfolk: not affected (named survivors only). Builds on memories.js, journal.js and dread.js; feeds Session 26 (mood) later.

**Done when:** a seeded run shows a survivor reliving a loss several times over days, and at least one survivor whose trait changed because of something that happened, with the cause in the survivor file and report.

---

## Session 14: Phones and walkie-talkies

> Add phones and walkie-talkies as faster, longer-range word of mouth, built on the rumour system. Phones: people ring those they trust most to check on them, passing on warnings and rumours as if they'd met (believed by trust); witnesses ring 999, which feeds the report system behind the radio. The mobile network jams in the first day or two (calls drop or never connect, "Mum's not picking up"), and landlines work until the exchange loses power (tie into the power cut from the toolbox once it exists). A call can be the last anyone hears from someone: log last calls as story events and list them in the report. Walkie-talkies: found in pairs at the police station, outdoor and sports shops and farms (as items once the items session is in), short range, still working after the networks fail. Groups use them to coordinate supply runs and call for help at a distance. Anyone else on the channel hears everything, so other groups can learn where a base is, and someone can broadcast a lie to lure people (fully used once factions and lying exist). Numbers in `rules.js`.

**Done when:** a seeded run shows a warning or rumour spreading by phone, calls failing as the network jams, a 999 report feeding the radio, and a "last call" in the report.

**Video idea:** careless radio talk is how a big group finds a small one. Anyone who mentions their base on an open channel can be overheard, and that location can feed a raid (Session 30).
---

## Session 15: Medical needs

> Give a few survivors (and some civilians) an ongoing need for medication, such as insulin or heart tablets, that only the pharmacies and hospital stock. They carry a few days' supply. Running low becomes a high-priority goal for them and for family who trust them, which creates risky supply runs. Running out causes failing health and eventually death (and rising). Medicine stock is finite. Show supply in the survivor file; log runs, near misses and deaths; add the outcomes to the report.

**Done when:** a seeded run has at least one desperate medicine run, and its outcome appears in the report.

---

## Session 16: Vehicle fixes and the roads out

> Two fixes. (1) Refuelling: survivors whose car is low on fuel can stop at the petrol station, with fuel stock limited. (2) Vehicles shouldn't drive through each other: slow down and queue behind a vehicle ahead in the same lane, and treat wrecks as obstacles to route around.

**Done when:** a seeded run shows at least one refuel in the log, and at 1× speed cars visibly queue rather than overlap.

**Video idea, traffic jams:** (3) Give the map one main road out of town and a couple of country lanes, each reaching a map edge where cars leave the run. When the outbreak stage starts, many townsfolk and some survivors try to drive out at once, mostly by the main road. Queueing makes the jam; a collision makes a wreck that blocks a lane for good. Idling engines in a long queue are a steady noise that draws the dead (`hearCars`), so a jam can turn into a disaster. Stuck drivers weigh waiting, leaving the car and walking, or, with a high driving skill and the right vehicle, going off road across a field to a farm track. People banging on the windows of someone who drives off without them is a grudge moment. Light detail: townsfolk leaving in light detail join the back of the queue as parked cars at no cost and switch to full detail when the dead come near. A police roadblock checking for bites fits the police update when that's done.

**Done when (added):** a seeded run shows the main road jammed on the first outbreak morning, the dead drawn to the queue, and at least one driver getting out another way.
---

# Long-run slice: make 50-day runs real

Straight after Wave 1, so every later ingredient can be judged by whether it makes long runs better. Without this slice most runs end within two weeks.

**This is the real goal.** By the end of this slice (Session 24) you can watch, tinker with and replay proper long runs. Everything after it is a bonus.

## Session 17: Director mode

> Add a director mode for long runs. Define one list of "drama" events in `rules.js` (dilemmas such as one bandage for two wounded, fights, splits, betrayals, a hidden bite discovered, a death between people, a stranger arriving, a horde arriving, a leader's hard call). In director mode the sim runs fast (use the existing speed steps via `setSpeed()`, adding 64× if the machine can keep up) and, when a drama event fires, drops to 1×, zooms and follows the people involved, and shows a short caption. It stays at 1× until I press "Back to fast". Add per-type "don't stop for this" toggles. Count drama events per in-game week in `G` so the report and the tune script can use them.

**Done when:** a seeded run in director mode stops for at least three different kinds of drama, waits for me each time, and the report shows drama per week.

---

## Session 18: Two-phase economy

> Make survival two-phase. Phase 1 is scavenging: town stocks are finite and get harder to reach as sites are overrun. Phase 2 is producing: fields need planting, tending and harvesting by people (crops grow over in-game days; Farmers work faster), rain collected at farms gives water, and food spoils over time in stores. Medicine and ammunition never regrow. Tune starting stocks in `rules.js` so a typical group's town supplies run low around weeks 2–3, pushing groups out to the farms, where space and food are limited. Show stores and crop growth in the UI, and add an economy section (food in store and produced per week) to the report.

**Done when:** a seeded 60-day headless run shows town stocks running down, a group relocating to a farm and living on crops, and food spoilage forcing at least one risky run.

---

## Session 19: Seasons and weather

> Add a real calendar starting in mid-August. Days shorten through autumn, temperature falls, and weather varies by season: late summer heat (thirst rises, food spoils faster), September harvest, autumn rain and mud (slower walking, vehicles can get stuck on country lanes), frosts in October, possible first snow by mid-November. Crops stop growing as it gets cold. Add warmth as a need from autumn: people need shelter, firewood or fuel (timber yard, petrol station, trees), and cold harms health, especially for the elderly and children. Cold slows zombie decay further. Show the date, temperature and weather in the HUD, and add a weather line to the report timeline.

**Done when:** a seeded 90-day run shows the harvest, a cold snap that forces a firewood or fuel run, and crops stopping in the cold.

---

## Session 20: Chores and fairness

> Add chores for groups living together: supply runs, guard duty, farming and cooking. Someone assigns them (the leader once leaders exist; until then the most trusted adult in the house). Each person keeps a running tally of their share of dangerous or tiring chores compared with others. Feeling unfairly loaded lowers trust in whoever assigned the work and in those who get off lightly, and creates friction events such as complaints ("Why do I always have to go on the supply run?"), refusals and arguments. Friction builds up over days, and enough of it splits a group (handled properly in the leaders session; for now log it). Show chores and grievances in the survivor file. Put limits in `rules.js` so friction can't run away into every group splitting within days.

**Done when:** a seeded 40-day run shows complaints and at least one refusal, traceable to an uneven chore load in the report.

---

## Session 21: Hordes and arrivals

> Add outside pressure and cast renewal. (1) Hordes: two or three big hordes per run, each arriving on a random day within a window (roughly days 15–25, 40–55 and 70–85, set in `rules.js`), entering from a map edge and drawn towards noise. (2) Small random groups throughout, more likely near noise: gunfire, vehicles and large settlements. Loud, thriving groups attract trouble. (3) Civilians step up: an unnamed civilian who survives long enough or joins a group becomes a named character with traits and relationships. (4) Strangers: rare arrivals from outside, sometimes carrying a hidden bite, that trigger a director moment ("Do we take them in?") and can step up over time. Runs end only when the named survivors are gone, never because the town is clear. Log all of it and add an "Arrivals" section to the report.

**Done when:** a seeded 90-day headless run has at least two big hordes, a civilian stepping up and a stranger arriving, all in the report.

---

## Session 22: Tune script

> Add `npm run tune -- 20` which runs N seeded headless runs (default 20, up to 90 days each, stopping when the named survivors are gone) and prints a summary: drama events per in-game week (median and the emptiest fortnight), the spread of run lengths, the most common causes of death, how many runs reached the farming phase and how many saw a group split. Also flag problem patterns: most runs collapsing before day 20, or groups splitting within days of forming. Keep it fast enough to run 20 seeds in a few minutes.

**Done when:** `npm run tune -- 20` prints the summary, and changing one number in `rules.js` visibly moves the results.

---

## Session 23: Toolbox

> Add a small "act of god" toolbox, separate from director mode: start a rumour (pick or type one and choose who hears it first), send a stranger (optionally with a hidden bite), send a horde (move the existing button here), cut the power or water across town, and change the weather (cold snap or storm). Every use is recorded by simulation tick, so replays reproduce it, and appears in the event log and the report marked as my doing, so I can always tell provoked stories from natural ones. Keep "tap drops a zombie" as a testing tool inside the toolbox.

**Done when:** each tool works in a run, appears in the report as my doing, and a replay of that run reproduces it exactly.

**Note:** the power and water cut should flip the same switches Session 11c adds, rather than building its own.
---

## Session 24: Saved runs and replays

> Save every run automatically as a small record: both seeds, the settings, the rules that differed from the defaults, my interventions with their ticks, and the final report. Add a "Past runs" list (stored in the browser, with export and import as JSON so runs can be kept or moved between devices) where I can reread a report, replay a run exactly from day 1 (director mode works during replays), or rerun it with the current rules to see whether the story changes. Add **save and resume**: a snapshot of the whole town mid-run that can be reopened later and carries on exactly (replaying from day 1 would be too slow at 7,500 people). Add an "Export story" option that turns the report into a readable narrative, written up from the events, to copy and keep.

**Done when:** a run can be replayed and ends with an identical report, and rerunning it after changing one number in `rules.js` produces a visibly different story.

---

# Wave 2: deeper individuals

## Session 25: Personal goals

> Give some survivors a personal goal at the start of a run, chosen to fit their situation: find a family member who lives in another household, get my family out to a farm, keep the household fed, or prove the radio wrong. Goals compete with needs in `think()` through a new option scored from `rules.js`. When a goal succeeds or becomes impossible, log it as a story event. Show goals in the survivor file and list goals and their outcomes in the report.

**Done when:** a seeded run has at least one goal completed and one failed, and both appear in the report.

---

## Session 26: Values and mood

> Give each survivor a core value (family first, the group first, or themselves first) that weights decisions about sharing, rescuing and leaving people behind. Add a mood (hope, fear, grief, despair) driven by events: losses, rescues, good finds, radio news. Mood changes behaviour; for example, grieving survivors scavenge less and despairing ones take reckless risks or give up. Show both in the survivor file and mark big mood swings in the log. Build mood from the personal log (`src/sim/journal.js`): every entry already carries a `feel` and a signed `weight`, so mood can start as recent weights adding up, and big mood swings go into the personal log as `note(s, "mood", …)` entries as well as the event log.

**Done when:** two survivors facing the same choice in a seeded run decide differently because of their values, and it's visible in the log.

---

## Session 27: Sceptics and skills

> (1) Add a sceptic trait: sceptics barely believe word of mouth or the radio and only learn the truth by seeing it. (2) Add skills: Mechanic (can get wrecked vehicles running again), Farmer (crops regrow faster where they work), Nurse (better at bandaging and at spotting hidden bites), Teacher (warnings and rumours they pass on are believed more). Skills should make specific people valuable to their group. Show skills in the survivor file.

**Done when:** a seeded run shows at least two skills changing an outcome, for example a repaired car or a hidden bite found by a Nurse.

---

## Session 28: Dogs

> Some households have a dog. Dogs follow their family, bark at zombies (an early warning that wakes the house, but noise that draws zombies to a hiding place), and need feeding from the household stores. Dogs left behind after an evacuation, or whose owners died, go hungry; after roughly two weeks unfed (set in `rules.js`) they turn feral and form small packs that are fast, fearless and dangerous to everyone, raid stores and feed on the dead. A family can meet their abandoned dog again later. Draw dogs on the map, show the family dog in the survivor file, and log barking saves, losses and dogs turning feral as story events.

**Done when:** a seeded 40-day run includes a dog warning or dooming a household and, in a longer run, a feral pack.

---

# Wave 3: group dynamics

## Session 29: Leaders

> Groups living together form around a leader. A good leader is fair (shares and rations evenly, doesn't favour their own family), decisive (willing to make the hard call) and has a track record (their calls worked out). Followers' trust grows from those three, and better leaders draw bigger groups, settling in different areas around town and the farms. Leaders make group calls: chore assignments, when to evacuate, whether to ration, whether to take in strangers or the bitten. Others mostly follow but can refuse if trust is low. Bigger groups carry more tension: unfairness, chore grievances and bad calls build up, and groups fracture into splinter groups that leave and re-form elsewhere. Leaders can lose the role after a bad call. Log leadership changes, hard calls and splits, and add a "Leaders and groups" section to the report.

**Done when:** a seeded 60-day run shows a group growing around a leader, a hard call, and the group splintering, all traceable in the report.

**Video idea, gatekeeping:** the leader decides who gets let in, weighing what they bring (medicine, mechanics, farming, a gun), how many mouths there already are and what the group has heard about them. Turning someone away, or letting in someone with a hidden bite, are hard calls that are logged and remembered.
---

## Session 30: Factions and debts

> Groups that live together become factions with a name, a base and shared stores. Factions compete over the warehouses and the farms: they avoid each other, bargain, steal or sabotage. Conflict stays medium by default (arguments, exile, fistfights, theft, sabotage); people would rather get through this together. Deaths between people are possible but rare, reserved for the most broken bonds, such as ex-best friends or a split gone badly wrong. Tune that rarity in `rules.js`. Add explicit debts and favours between individuals ("you covered me at the depot, I owe you"), repaid later by sharing, escorting or rescuing. Show factions on the map, and add faction histories and outstanding debts to the report.

**Done when:** a seeded run has two factions competing over a supply site, and at least one debt repaid.

**Video idea, raids:** a big group that is short of food can raid a small one whose base it has heard about (overheard radio, rumours, a careless supply runner), and groups with radios can call each other to trade or warn. Raids stay medium by default: a stand-off, theft or being driven out, with deaths rare.
---

## Session 31: Hoarding and lying

> Two more secrets. (1) Hoarding: selfish or desperate survivors keep food back from the household stores. If it's discovered, trust drops sharply and can split the household. (2) Lying: a survivor may lie about a sighting ("the mall's clear") to send a rival into danger or to keep a hiding place to themselves. Lies spread like rumours, and when they're exposed the liar's trust collapses. Log both and add them to the "Secrets" section of the report.

**Done when:** a seeded run produces either an exposed hoarder or an exposed lie, with visible consequences.

---

## Session 32: Precious things

> Some survivors have a precious item left at their old home, such as a ring, a photo or a child's toy, and may risk a trip back for it after evacuating, weighing it against danger and what the group thinks. Log the trips and their outcomes and include them in the report's notable moments.

**Done when:** a seeded run includes a trip back for a precious item and its outcome in the report.

---

# Ending

## Session 33: Rescue ending

> Add a possible late rescue. Somewhere in the second half of a run (a window set in `rules.js`), the radio announces an evacuation point (a field off the far end of the country road) with a set day and limited seats. It becomes a final dilemma: who goes, who's left behind, which groups race for it or fight over it, and whether people trust the broadcast at all. The convoy is often late, short of seats, or never comes; the tone is bittersweet with the bitter leading. Even a good ending should cost something. The run report gets an "Ending" section telling who made it, who didn't and why.

**Done when:** across `npm run tune -- 20`, endings vary (some rescued, some left behind, some convoys that never came), and a watched run's ending reads like a story in the report.

---

# Looks

Multiple floors come right before the isometric view, because they belong together: top-down needs a floor switcher, while isometric can show floors stacked.

## Session 34: Multiple floors

> Give some buildings more than one floor: most houses two, the flats four or five, the hospital, school, police station and mall two or three, with bungalows, shops, the church and barns staying single-storey. Each floor is its own tile layer with rooms, furniture and windows; stairs link them. Pathfinding works across floors, through stairs. Upstairs changes behaviour: it's the safest place to sleep (zombies must get in, then find the stairs), people retreat upstairs when the ground floor is overrun and can be trapped there, and upstairs windows give a view over the street but are hard to escape through. Zombies are slow on stairs. In the top-down view, show the floor of whoever is selected and let me step between floors; otherwise show ground floor with a marker for people upstairs. Keep `npm run check-seed` passing.

**Done when:** a seeded run shows people sleeping upstairs, at least one retreat upstairs when the ground floor is overrun, and the view switching floors.

---

## Session 35: Isometric look

> Add an isometric renderer in `src/render/iso/` that draws the same simulation in a Project Zomboid-style 2.5D view: walls with height, roofs that fade when a survivor is inside, lit windows at night, and vehicles and people as simple original sprites drawn in code. Add a toggle between top-down and isometric views. Don't change anything in `src/sim/` or `src/world/`. Keep it at 60fps on a laptop.

**Done when:** the toggle switches views live and the simulation behaves identically in both.

---

## Session 36: Speed tuning

> Profile a 7,500-person run and fix what is actually slow. Likely candidates: storing agents in typed arrays, batching the drawing (one pass per sprite type, or WebGL), and caching the town layer. Don't change behaviour: the report for a fixed seed must be identical before and after.

**Done when:** 7,500 people run at 64× in Chrome at a smooth frame rate on a laptop (so a 60-day run with director mode fits in an evening), and `npm run check-seed` passes.

---

## Ideas parked for later

- An always-running town on the home machine (needs a server, see README)
- More farmsteads and a second town down the road
- **Nerve narrows the options (planned, not approved yet).** The lower a survivor's nerve at that
  moment, the more of their best-scoring options get struck off, best first, so a panicking person is
  left with things like run, hide or freeze. Bad news (a loved one dies, home or the area falls)
  knocks nerve down for a while, and calm stretches slowly bring it back. The why strip under the map
  would show which options fear took away.
