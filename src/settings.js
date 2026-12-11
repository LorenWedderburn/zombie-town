// Tunable outbreak settings and slider definitions.

const P = { surv: 16, civ: 1000, z0: 1, zs: 0.8, bite: 25 };
const SL = [
  ["surv", "Named survivors", 4, 24, 1, (v) => v],
  ["civ", "Civilians", 0, 2000, 50, (v) => v],
  ["z0", "Infected at the start", 1, 20, 1, (v) => v],
  ["zs", "Zombie speed", 0.5, 2.2, 0.1, (v) => (+v).toFixed(1) + "×"],
  ["bite", "Infection chance per bite", 10, 100, 5, (v) => v + "%"],
];

export { P, SL };
