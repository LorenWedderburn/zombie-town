# Working on Zombie town

A hobby simulation that I watch, not a game I play. What matters most is emergent stories between characters, then being able to tinker with the rules. The plan is in ROADMAP.md; do one session at a time.

## Rules for every change

- **One feature per session, one commit.** Don't bundle unrelated changes.
- **Explain it to me.** End every commit message with a short plain-English paragraph: what changed, and how it works. I want to understand the core (the main loop, the rules file, how survivors decide), not every line.
- **Check with the sim.** After a change, run `npm run sim -- 10` (and `--seed N` once seeding exists) and read the report. If the change should not alter behaviour, the report for a fixed seed must be identical before and after.
- **Keep the layers apart.** `src/sim/` and `src/world/` must never touch the DOM or import from `src/ui/` or `src/render/renderer.js`, so the sim keeps running headless in Node.
- **Shared state lives in `G`** (`src/state.js`).
- **After Session 1:** all randomness in `sim/`, `world/` and `core.js` goes through `src/rng.js`. Never call `Math.random` there.
- **After Session 2:** tunable numbers go in `src/rules.js` with a plain-English comment, never inline.
- **Stories stay emergent.** No scripted events; add richer ingredients to characters instead.
- Write UK English in logs and UI text.
- Run `npm run format` before committing.
