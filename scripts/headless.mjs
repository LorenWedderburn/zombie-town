// Runs the simulation without a browser. Shared by simulate.mjs and check-seed.mjs.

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

const { G } = await import("../src/state.js");
const { reset } = await import("../src/sim/setup.js");
const { step } = await import("../src/sim/step.js");
const { DAY, DT } = await import("../src/core.js");
const { buildReport, reportText } = await import("../src/sim/report.js");

// Plays `days` days of the run given by the two seeds, replaying any recorded actions, and returns
// the event log and the report as text.
function runHeadless({ town, seed, days, actions = [] }) {
  reset(town, seed, actions);
  const steps = Math.round((days * DAY) / DT);
  for (let i = 0; i < steps; i++) step();
  return {
    log: G.events.map((e) => `${e.t}  ${e.txt}`).join("\n"),
    report: reportText(buildReport()),
    // everyone's personal log (src/sim/journal.js), for --journal
    journals: G.S.map(
      (s) =>
        `${s.name}\n` +
        ((s.journal || [])
          .map(
            (e) => `  ${e.t}  ${e.txt}${e.thought ? `  "${e.thought}"` : ""}`,
          )
          .join("\n") || "  (nothing yet)"),
    ).join("\n\n"),
  };
}

export { runHeadless };
