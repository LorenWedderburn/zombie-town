// Things you do during a run (sending a horde, dropping a zombie), recorded by tick so a run can be
// replayed exactly.
//
// The UI never changes the world directly. It queues an action, and the simulation applies it at the
// start of the next tick, writing down the tick number. Replaying the same seeds with the same list
// of actions, each applied on the same tick, gives exactly the same run.
import { G } from "../state.js";
import { H, W, rnd } from "../core.js";
import { mk, solid } from "./movement.js";
import { log, stamp } from "./time.js";
import { giveLook } from "./looks.js";

const SIDES = ["west", "east", "north", "south"];

// Called by the UI: ask for something to happen on the next tick.
function queueAction(kind, data) {
  G.pending.push({ kind, ...data });
}

function apply(act) {
  if (act.kind === "drop") {
    if (!solid(act.x, act.y)) G.ag.push(giveLook(mk("z", act.x, act.y)));
  } else if (act.kind === "horde") {
    // the UI chose the side; where along it each zombie appears is the simulation's roll
    const side = act.side;
    let n = 0;
    for (let i = 0; i < 60 && n < 15; i++) {
      const x = side === 0 ? 0.5 : side === 1 ? W - 0.5 : rnd(1, W - 1),
        y = side === 2 ? 0.5 : side === 3 ? H - 0.5 : rnd(1, H - 1);
      if (!solid(x, y)) {
        G.ag.push(giveLook(mk("z", x, y)));
        n++;
      }
    }
    log(
      null,
      `A horde of ${n} shambles in from the ${SIDES[side]}.`,
      0,
      "horde",
    );
  }
}

// Called by step() at the start of every tick: first any recorded actions due on this tick (when
// replaying), then whatever you asked for since the last tick.
function applyActions() {
  while (G.replay.length && G.replay[0].tick <= G.tick) {
    const { tick, at, ...act } = G.replay.shift();
    G.actions.push({ tick: G.tick, at: stamp(), ...act });
    apply(act);
  }
  for (const act of G.pending.splice(0)) {
    G.actions.push({ tick: G.tick, at: stamp(), ...act });
    apply(act);
  }
}

// Plain-English list of what you did, for the run report.
const actionText = (a) =>
  a.kind === "horde"
    ? `sent a horde from the ${SIDES[a.side]}`
    : `dropped a zombie at ${a.x.toFixed(1)}, ${a.y.toFixed(1)}`;

export { queueAction, applyActions, actionText };
