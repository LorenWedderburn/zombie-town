# Zombie town roadmap

A hobby project about **emergent stories**, with **tinkering** a close second. Each session below is one Claude Code session that ends in one commit. Paste the prompt, check it against "Done when", then move to the next.

**Order:** foundation (sessions 1–2), then richer characters (3–5), then small fixes (6), then looks (7). The foundation goes first because it touches every module.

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

## Session 3: Memories

> Give survivors memories. Add a `memories` list to each survivor that records notable events involving other people (shared with me, refused me, stole from me, saved me, kept watch over me, warned me, abandoned me) with the day. Make memories matter: survivors won't ask someone who refused them, will rush to help someone who saved them, and get suspicious if someone who stole from them comes close. Show the five most recent memories in the survivor file, and add a "Grudges and debts" section to the run report. Put the new numbers in `rules.js`.

**Done when:** a 10-day seeded run shows at least one decision clearly caused by a memory, in the log or the report.

---

## Session 4: Personal goals

> Give some survivors a personal goal at the start of a run, chosen to fit their situation, for example: find a family member who lives in another household, get my family out to a farm, keep the household fed, find medicine for someone who's hurt, or prove the radio wrong. Goals compete with needs in `think()` through a new option scored from the rules file. When a goal succeeds or becomes impossible, log it as a story event. Show the goal in the survivor file and list goals and their outcomes in the run report.

**Done when:** a seeded run has at least one goal completed and one failed, and both appear in the report.

---

## Session 5: Secrets

> Add secrets, starting with one: hiding a bite. A bitten survivor may hide it, depending on fear, trust in their household and traits. Hidden bites look normal to others; Medics and very close family have a chance to notice each day. If it's discovered before they turn, that's a big trust event, positive or negative depending on how people react. If it isn't discovered, the turning happens inside the household. Log discoveries, and add a "Secrets" section to the report. Numbers go in `rules.js`.

**Done when:** a seeded run produces a hidden bite that's either discovered or turns inside a home, and the report tells the story.

---

## Session 6: Vehicle fixes

> Two fixes. (1) Refuelling: survivors whose car is low on fuel can stop at the petrol station, with fuel limited and running out over time. (2) Vehicles shouldn't drive through each other: slow down and queue behind a vehicle ahead in the same lane, and treat wrecks as obstacles to route around.

**Done when:** a seeded run shows at least one refuel in the log, and at 1× speed cars visibly queue rather than overlap.

---

## Session 7: Isometric look

> Add an isometric renderer in `src/render/iso/` that draws the same simulation in a Project Zomboid-style 2.5D view: walls with height, roofs that fade when a survivor is inside, lit windows at night, and vehicles and people as simple original sprites drawn in code. Add a toggle between top-down and isometric views. Don't change anything in `src/sim/` or `src/world/`. Keep it at 60fps on a laptop.

**Done when:** the toggle switches views live and the simulation behaves identically in both.

---

## Ideas parked for later

- Save and load a run
- More secrets (stealing from the household stores, lying about a sighting)
- An always-running town on the home machine (needs a server, see README)
- More farmsteads and a second town down the road
