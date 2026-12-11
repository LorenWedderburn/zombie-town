// The simulation's side of the conversation with the screen (Session 7). It owns the run: it builds
// towns, steps time forward, applies what you do (queued as recorded actions, so replays stay exact)
// and answers with snapshots (src/sim/snapshot.js). It normally runs inside a Web Worker
// (src/host/worker.js); if a browser can't start one, the page runs it on the main thread instead,
// through exactly the same messages.
import { G } from "../state.js";
import { P } from "../settings.js";
import { reset } from "../sim/setup.js";
import { step } from "../sim/step.js";
import { queueAction } from "../sim/actions.js";
import { buildReport } from "../sim/report.js";
import { frameView, resetViews, townView } from "../sim/snapshot.js";

// msg -> reply (or null)
function handle(msg) {
  if (msg.P) Object.assign(P, msg.P);
  if (msg.type === "reset") {
    reset(msg.town, msg.run);
    resetViews();
    return { type: "town", town: townView(), frame: frameView(-1, true) };
  }
  if (msg.type === "frame") {
    for (const a of msg.actions || []) queueAction(a.kind, a.data);
    for (let i = 0; i < msg.n; i++) step();
    return { type: "frame", frame: frameView(msg.sel, msg.slow) };
  }
  if (msg.type === "report") return { type: "report", report: buildReport() };
  return null;
}

export { handle, G };
