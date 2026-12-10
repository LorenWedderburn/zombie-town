# Zombie town roadmap

A hobby project about **emergent stories**, with **tinkering** a close second. Each session below is one Claude Code session that ends in one commit. Paste the prompt, check it against "Done when", then move to the next.

**Order:** foundation (sessions 1–2), then three waves of richer ingredients, then looks. The foundation goes first because it touches every module. Each wave builds on the one before: rumours, for example, get more interesting once there are leaders who can choose whether to act on them.

- **Wave 1 (3–8):** memories, rumours, hiding a bite, amputation, medical needs, plus two vehicle fixes
- **Wave 2 (9–11):** personal goals, values and mood, sceptics and skills
- **Wave 3 (12–15):** leaders, factions and debts, hoarding and lying, pets and precious things
- **Looks (16):** the isometric view

---

## Session 0: Set up

> Read CLAUDE.md and README.md. Run `npm install`, then `npm run format`, then `npm run sim -- 3` to confirm everything still works. Commit the formatting on its own with the message "Format code".

**Done when:** the dev server runs, the sim prints a report, and the code is readable.
**By hand:** create a GitHub repo and push.

---

## Session 1: Seeded runs

> Add seeded randomness so a run can be replayed exactly. Create `src/rng.js` with a small seeded generator (mulberry32 is fine) exposing `random()`, `setSeed(n)` and `getSeed()`. Replace every `Math.random()` in `src/sim/`, `src/world/` and `src/core.js` (the helpers `rnd`, `ri`, `pick`, `shuffle`) with it. Rendering and UI may keep `Math.random`. A new town gets a random seed; show it in the HUD, let me type one in to replay it, and put it in the run report. Add `--seed N` to `scripts/simulate.mjs`, and add `npm run check-seed`, which runs the same seed twice and fails if the two reports differ. Explain in the commit message, in plain English, how seeding works.

**Done when:** `npm run check-seed` passes, and typing a seed in the app rebuilds the same town with the same households.

---

## Session 2: One rules file

> Create `src/rules.js` and move every tunable number into it, grouped and commented in plain English: needs rates, eating and healing amounts, trust changes for each social action, awareness thresholds and witness amounts, radio broadcast times and effects, infection timers, bite and hit chances, trait effects, civilian routine hours, vehicle speeds and fuel use, and starting stock for each location kind. Logic files should import from it and contain no unexplained numbers. Behaviour must not change: the run report for a fixed seed must be identical before and after. Keep the existing sliders for the settings in `P`.

**Done when:** `npm run sim -- 10 --seed 42` gives an identical report before and after, and you can change, say, how much trust sharing food earns by editing one line in `rules.js`.

---

# Wave 1: cheap, dramatic ingredients

These produce a story on almost every run and build on systems that already exist (trust, awareness, infection, location stock).

## Session 3: Memories

> Give survivors memories. Add a `memories` list to each survivor recording notable events involving other people (shared with me, refused me, stole from me, saved me, kept watch over me, warned me, abandoned me), with the day. Make memories matter: survivors won't ask someone who refused them, will rush to help someone who saved them, and get wary when someone who stole from them comes close. Show the five most recent memories in the survivor file and add a "Grudges and debts" section to the run report. New numbers go in `rules.js`.

**Done when:** a 10-day seeded run shows at least one decision clearly caused by a memory, in the log or the report.

---

## Session 4: Rumours

> Add rumours that spread by word of mouth like awareness does, but can be false. Examples: "the army is evacuating people from the school", "the hospital is safe", "the Timber yard is full of them", "there's food at Ashby Farm". A rumour starts from an event or at random, is passed on when people meet (believed more readily from someone trusted, less by sceptical traits), and changes decisions: believers head to the promised safety or avoid the warned place. Some rumours are true and some aren't; the sim decides when it starts one. When believers find the truth, trust in whoever told them changes. Log rumours starting, spreading and being proved right or wrong, and add a "Rumours" section to the run report.

**Done when:** a seeded run has a false rumour that draws people somewhere dangerous, and the report traces who told whom.

---

## Session 5: Hiding a bite

> Bitten survivors may hide it, depending on fear, trust in their household and traits. Hidden bites look normal to others. Medics and very close family have a daily chance to notice. If it's found before they turn, that's a big trust event, positive or negative depending on how people react (care for them, quarantine them, or throw them out). If it isn't found, they turn inside the household. Log discoveries and add a "Secrets" section to the report.

**Done when:** a seeded run produces a hidden bite that is either discovered or turns inside a home, and the report tells the story.

---

## Session 6: Amputation

> Give each bite a location (arm, leg, torso, neck); only arm and leg bites are treatable. Add amputation as a way to save a bitten survivor: it only works within a short window after the bite (in `rules.js`, about two in-game hours), so a hidden bite usually means it's too late. Nobody knows it works at first. The knowledge spreads like awareness, from someone trying it or from a later radio broadcast, and a false remedy ("burn the wound") can spread first. Success depends on who does it (Medics best), bandages or medicine to hand, and being at the hospital or clinic. Failure can still mean death from blood loss, or turning anyway. Survivors who make it keep a lasting effect: a lost leg means slower movement and no running; a lost arm means poor shooting and no driving. The patient's consent, who does it and who hesitates are big trust events. Show it in the survivor file, log it as a story, and add outcomes to the report.

**Done when:** a seeded run includes an amputation attempt that succeeds or fails, and the report tells who acted, who hesitated and how it ended.

---

## Session 7: Medical needs

> Give a few survivors (and some civilians) an ongoing need for medication, such as insulin or heart tablets, that only the pharmacies and hospital stock. They carry a few days' supply. Running low becomes a high-priority goal for them and for family who trust them, which creates risky supply runs. Running out causes failing health and eventually death (and rising). Medicine stock is finite. Show supply in the survivor file; log runs, near misses and deaths; add the outcomes to the report.

**Done when:** a seeded run has at least one desperate medicine run, and its outcome appears in the report.

---

## Session 8: Vehicle fixes

> Two fixes. (1) Refuelling: survivors whose car is low on fuel can stop at the petrol station, with fuel stock limited. (2) Vehicles shouldn't drive through each other: slow down and queue behind a vehicle ahead in the same lane, and treat wrecks as obstacles to route around.

**Done when:** a seeded run shows at least one refuel in the log, and at 1× speed cars visibly queue rather than overlap.

---

# Wave 2: deeper individuals

## Session 9: Personal goals

> Give some survivors a personal goal at the start of a run, chosen to fit their situation: find a family member who lives in another household, get my family out to a farm, keep the household fed, or prove the radio wrong. Goals compete with needs in `think()` through a new option scored from `rules.js`. When a goal succeeds or becomes impossible, log it as a story event. Show goals in the survivor file and list goals and their outcomes in the report.

**Done when:** a seeded run has at least one goal completed and one failed, and both appear in the report.

---

## Session 10: Values and mood

> Give each survivor a core value (family first, the group first, or themselves first) that weights decisions about sharing, rescuing and leaving people behind. Add a mood (hope, fear, grief, despair) driven by events: losses, rescues, good finds, radio news. Mood changes behaviour; for example, grieving survivors scavenge less and despairing ones take reckless risks or give up. Show both in the survivor file and mark big mood swings in the log.

**Done when:** two survivors facing the same choice in a seeded run decide differently because of their values, and it's visible in the log.

---

## Session 11: Sceptics and skills

> (1) Add a sceptic trait: sceptics barely believe word of mouth or the radio and only learn the truth by seeing it. (2) Add skills: Mechanic (can get wrecked vehicles running again), Farmer (crops regrow faster where they work), Nurse (better at bandaging and at spotting hidden bites), Teacher (warnings and rumours they pass on are believed more). Skills should make specific people valuable to their group. Show skills in the survivor file.

**Done when:** a seeded run shows at least two skills changing an outcome, for example a repaired car or a hidden bite found by a Nurse.

---

# Wave 3: group dynamics

## Session 12: Leaders

> Households, and groups living together, informally follow whoever the others trust most. Leaders make group calls: when to evacuate, whether to ration the stores, whether to take in strangers or the bitten. Others mostly follow but can refuse if their trust is low. A bad call (an evacuation that ends in deaths) costs the leader trust and can lose them the role. Log leadership changes and big calls, and add a "Leaders" section to the report.

**Done when:** a seeded run shows a leader making a call that others follow, and ideally a leadership change after a bad call.

---

## Session 13: Factions and debts

> Groups that live together become factions with a name, a base and shared stores. Factions compete over the warehouses and the farms: they avoid each other, bargain, or clash over supplies. Add explicit debts and favours between individuals ("you covered me at the depot, I owe you"), repaid later by sharing, escorting or rescuing. Show factions on the map, and add faction histories and outstanding debts to the report.

**Done when:** a seeded run has two factions competing over a supply site, and at least one debt repaid.

---

## Session 14: Hoarding and lying

> Two more secrets. (1) Hoarding: selfish or desperate survivors keep food back from the household stores. If it's discovered, trust drops sharply and can split the household. (2) Lying: a survivor may lie about a sighting ("the mall's clear") to send a rival into danger or to keep a hiding place to themselves. Lies spread like rumours, and when they're exposed the liar's trust collapses. Log both and add them to the "Secrets" section of the report.

**Done when:** a seeded run produces either an exposed hoarder or an exposed lie, with visible consequences.

---

## Session 15: Pets and precious things

> (1) Some households have a dog. Dogs bark at zombies, which wakes the house (an early warning) but also draws zombies to a hiding place. Dogs can be lost, and the family grieves. (2) Some survivors have a precious item left at their old home, such as a ring or a photo, and may risk a trip back for it after evacuating. Log both and include them in the report's notable moments.

**Done when:** a seeded run includes a dog saving or dooming a household, or a trip back for a precious item.

---

# Looks

## Session 16: Isometric look

> Add an isometric renderer in `src/render/iso/` that draws the same simulation in a Project Zomboid-style 2.5D view: walls with height, roofs that fade when a survivor is inside, lit windows at night, and vehicles and people as simple original sprites drawn in code. Add a toggle between top-down and isometric views. Don't change anything in `src/sim/` or `src/world/`. Keep it at 60fps on a laptop.

**Done when:** the toggle switches views live and the simulation behaves identically in both.

---

## Ideas parked for later

- Save and load a run
- An always-running town on the home machine (needs a server, see README)
- More farmsteads and a second town down the road
