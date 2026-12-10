// Headless run: simulates the town without a browser and prints the run report.
// Usage: npm run sim              (10 days, report only)
//        npm run sim -- 5         (5 days)
//        npm run sim -- 5 --log   (also print the full event log)
// Handy for tuning: change rules, run this, read what happened.

// Minimal stand-in for the browser canvas used when the town is pre-rendered.
const ctx = new Proxy(
  {},
  {
    get: (t, k) => (k in t ? t[k] : () => ({ width: 0 })),
    set: (t, k, v) => ((t[k] = v), true),
  },
);
globalThis.document = {
  createElement: () => ({ getContext: () => ctx, width: 0, height: 0 }),
};

const days = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 10);
const { G } = await import("../src/state.js");
const { reset } = await import("../src/sim/setup.js");
const { step } = await import("../src/sim/step.js");
const { DAY, DT } = await import("../src/core.js");
const { buildReport, reportText } = await import("../src/sim/report.js");

reset(true);
const steps = Math.round((days * DAY) / DT);
for (let i = 0; i < steps; i++) step();
if (process.argv.includes("--log"))
  console.log(G.events.map((e) => `${e.t}  ${e.txt}`).join("\n") + "\n");
console.log(reportText(buildReport()));
