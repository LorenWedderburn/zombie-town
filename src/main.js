// Entry point: starts a run and drives the animation loop.
import "./ui/settings-ui.js";
import { G } from "./state.js";
import { render } from "./render/renderer.js";
import { SPEEDS } from "./sim/people.js";
import { newSeed } from "./rng.js";
import { reset } from "./sim/setup.js";
import { step } from "./sim/step.js";
import { homeCam, ui } from "./ui/ui.js";

reset(newSeed(), newSeed());
homeCam();
ui();
let f = 0;
function loop() {
  if (G.running) for (let s = 0; s < SPEEDS[G.spIdx]; s++) step();
  render();
  if (f % 8 === 0) ui();
  f++;
  requestAnimationFrame(loop);
}
loop();
