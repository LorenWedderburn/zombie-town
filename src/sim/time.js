// Clock, day/night, the event log and speech bubbles.
import { G } from "../state.js";
import { DAY } from "../core.js";

// the same clock maths for any time, so the screen can use the clock in its snapshots
const hourAt = (c) => (6 + (c / DAY) * 24) % 24;
const dayAt = (c) => Math.floor(((c / DAY) * 24 + 6) / 24) + 1;
const darkAt = (c) => {
  const h = hourAt(c);
  return h >= 20 || h < 5 ? 1 : h >= 19 ? h - 19 : h < 6 ? 6 - h : 0;
};
const stampAt = (c) => {
  const h = hourAt(c);
  return `D${dayAt(c)} ${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
};
const hour = () => hourAt(G.clock);
const dayNo = () => dayAt(G.clock);
const darkness = () => darkAt(G.clock);
const stamp = () => stampAt(G.clock);
function log(s, txt, soc, kind) {
  const t = stamp();
  G.logs.unshift({ t, txt, c: s ? s.col : "#9ba191", soc });
  G.logSeq = (G.logSeq || 0) + 1; // lets the event log add only what's new
  if (G.logs.length > 1000) G.logs.pop();
  G.logDirty = true;
  G.events.push({
    t,
    c: G.clock,
    txt,
    kind: kind || "",
    who: s && s.id != null ? s.id : null,
  });
}
function say(s, txt) {
  s.th = txt;
  s.thT = 5;
}

export {
  hour,
  dayNo,
  darkness,
  stamp,
  log,
  say,
  hourAt,
  dayAt,
  darkAt,
  stampAt,
};
