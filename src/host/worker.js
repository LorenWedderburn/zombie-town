// The Web Worker the simulation runs in (Session 7): it just passes messages to the sim host.
import { handle } from "./simhost.js";

self.onmessage = (e) => {
  const r = handle(e.data);
  if (r) self.postMessage(r);
};
