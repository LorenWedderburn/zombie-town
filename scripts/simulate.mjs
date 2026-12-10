// Headless run: simulates the town without a browser and prints the run report.
// Usage: npm run sim                          (10 days, new random seeds, report only)
//        npm run sim -- 5                     (5 days)
//        npm run sim -- 5 --log               (also print the full event log)
//        npm run sim -- 10 --town 7 --seed 42 (replay a particular town and run)
//        npm run sim -- 5 --journal           (also print every survivor's personal log)
// Handy for tuning: change rules, run this, read what happened. The report starts with both
// seeds, so any run worth a second look can be replayed exactly.
import { newSeed } from "../src/rng.js";
import { runHeadless } from "./headless.mjs";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return null;
  const v = Number(args[i + 1]);
  if (!Number.isInteger(v) || v <= 0) {
    console.error(
      `${name} needs a whole number above 0, for example ${name} 42`,
    );
    process.exit(1);
  }
  return v;
};
const town = flag("--town") ?? newSeed(),
  seed = flag("--seed") ?? newSeed(),
  days = Number(
    args.find((a, i) => /^\d+$/.test(a) && !/^--/.test(args[i - 1] || "")) ||
      10,
  );

const { log, report, journals } = runHeadless({ town, seed, days });
if (args.includes("--log")) console.log(log + "\n");
console.log(report);
if (args.includes("--journal")) console.log("\nPersonal logs\n\n" + journals);
