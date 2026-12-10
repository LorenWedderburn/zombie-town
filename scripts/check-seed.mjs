// Checks that seeded runs replay exactly: plays the same seeds (and the same recorded actions)
// twice in one go and fails if the two reports or event logs differ in any way.
// Usage: npm run check-seed
import { runHeadless } from "./headless.mjs";

const run = {
  town: 1234,
  seed: 5678,
  days: 3,
  // a horde and a dropped zombie, to check that recorded actions replay on the same ticks too
  actions: [
    { tick: 9000, kind: "horde", side: 1 },
    { tick: 20000, kind: "drop", x: 60.5, y: 60.5 },
  ],
};

const a = runHeadless(run),
  b = runHeadless(run);
const text = (r) => r.log + "\n" + r.report;
if (text(a) === text(b)) {
  console.log(
    `Seeds replay exactly: town ${run.town}, run ${run.seed}, ${run.days} days, ${run.actions.length} recorded actions.`,
  );
} else {
  const la = text(a).split("\n"),
    lb = text(b).split("\n"),
    i = la.findIndex((l, k) => l !== lb[k]);
  console.error("Seed check FAILED: the same seeds gave two different runs.");
  console.error(
    `First difference, line ${i + 1}:\n  first:  ${la[i]}\n  second: ${lb[i]}`,
  );
  process.exit(1);
}
