# Working on Zombie town

A hobby simulation that I watch, not a game I play. What matters most is emergent stories between characters, then being able to tinker with the rules. The plan is in ROADMAP.md; read its **Design decisions** section first, and do one session at a time.

## Rules for every change

- **One feature per session, one commit.** Don't bundle unrelated changes.
- **Explain it to me.** End every commit message with a short plain-English paragraph: what changed, and how it works. I want to understand the core (the main loop, the rules file, how survivors decide), not every line.
- **Check with the sim.** After a change, run `npm run sim -- 10` (and `--seed N` once seeding exists) and read the report. If the change should not alter behaviour, the report for a fixed seed must be identical before and after.
- **Keep the layers apart.** `src/sim/` and `src/world/` must never touch the DOM or import from `src/ui/` or `src/render/renderer.js`, so the sim keeps running headless in Node.
- **Shared state lives in `G`** (`src/state.js`).
- **After Session 1:** all randomness in `sim/`, `world/` and `core.js` goes through `src/rng.js`. Never call `Math.random` there. The UI, renderer and director mode must never draw from the simulation's generators, and anything the user does during a run must be recorded by simulation tick, so replays stay exact. `npm run check-seed` must keep passing.
- **After Session 2:** tunable numbers go in `src/rules.js` with a plain-English comment, never inline.
- **After Session 4:** every new system must say how it treats light-detail people (see README.md). The simulation runs in a Web Worker, so it never touches the DOM.
- **Stories stay emergent.** No scripted events; add richer ingredients to characters instead.
- **Tone:** cooperation is the default, conflict is mostly medium, and deaths between people are rare and earned. Endings are bittersweet, with the bitter leading.
- **Once `npm run tune` exists,** run it after any balance change and say in the commit how drama per week and run lengths moved.
- Write UK English in logs and UI text.
- Run `npm run format` before committing.
