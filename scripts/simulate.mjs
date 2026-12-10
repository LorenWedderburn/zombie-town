// Headless run: simulates the town without a browser and prints the story.
// Usage: npm run sim            (10 days)
//        npm run sim -- 5       (5 days)
// Handy for tuning: change rules, run this, read the log.

// Minimal stand-in for the browser canvas used when the town is pre-rendered.
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ width: 0 })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ getContext: () => ctx, width: 0, height: 0 }) };

const days = Number(process.argv[2] || 10);
const { G } = await import('../src/state.js');
const { reset } = await import('../src/sim/setup.js');
const { step } = await import('../src/sim/step.js');
const { DAY, DT } = await import('../src/core.js');
const { alive } = await import('../src/sim/people.js');

const all = [];
const seen = new Set();
reset(true);
const steps = Math.round((days * DAY) / DT);
for (let i = 0; i < steps; i++) {
  step();
  for (const l of [...G.logs].reverse()) if (!seen.has(l)) { seen.add(l); all.push(`${l.t}  ${l.txt}`); }
}
console.log(all.join('\n'));
const count = (t) => G.ag.filter((a) => a.type === t).length;
console.log(`\nAfter ${days} days: ${G.S.filter(alive).length}/${G.S.length} survivors alive, ${count('c')} civilians, ${count('p')} police, ${count('z')} zombies.`);
