// Seeded randomness, so a run can be replayed exactly.
//
// A seed is just a number. Feed the same number into the generator and it hands back the same
// sequence of "random" numbers every time. There are two generators:
//   - the town generator lays out roads, buildings, rooms and furniture (the town seed);
//   - the run generator decides everything else: who lives where, who gets sick first, and every
//     chance roll while the run plays (the run seed).
// Keeping them apart means you can replay a different run in the same town, or the same run in it.
//
// The simulation always draws from whichever generator is "current": reset() switches to the town
// generator while it builds the town, then to the run generator for the rest of the run.
// Only the simulation may draw from these. The UI, renderer and director mode use their own
// randomness, so watching, pausing or clicking around can never change what happens.

// mulberry32: a tiny, fast generator. Same seed in, same numbers out, on every machine.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let cur = mulberry32(1);
// The run seed is mixed with a constant so typing the same number for both seeds still gives the
// town and the run different sequences.
const useTownSeed = (seed) => (cur = mulberry32(seed));
const useRunSeed = (seed) => (cur = mulberry32(seed ^ 0x9e3779b9));
// A number between 0 and 1 from the current simulation generator: the sim's Math.random.
const random = () => cur();
// A fresh seed for a new town or run. This is the one place outside the sim that picks a number at
// random, and it never touches the simulation's generators.
const newSeed = () => 1 + Math.floor(Math.random() * 999999);

export { mulberry32, useTownSeed, useRunSeed, random, newSeed };
