// Entry point: starts the simulation in its Web Worker, asks it for the first run and drives the
// animation loop. Each frame it asks the worker for the next batch of ticks (as many as the speed
// says) once the last batch has come back, and draws whatever the latest snapshot shows, so a slow
// batch at high speed never makes the screen stutter.
import "./ui/settings-ui.js";
import { render } from "./render/renderer.js";
import { initGPU } from "./render/gpu.js";
import { SPEEDS } from "./sim/people.js";
import { firstRun, ui } from "./ui/ui.js";
import { V, pump, start } from "./ui/client.js";

initGPU(document.getElementById("cv"));
start();
firstRun();
let f = 0;
function loop() {
  pump(V.running && !V.ended ? SPEEDS[V.spIdx] : 0, f % 4 === 0);
  if (V.ready) render();
  if (f % 8 === 0) ui();
  f++;
  requestAnimationFrame(loop);
}
loop();
