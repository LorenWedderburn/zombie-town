// Dread: the fear that stays with you after the thing you were afraid of has gone round the corner.
//
// Fear (s.fear) is the sharp, in-the-moment kind: it shoots up with one of the dead in sight. Dread
// (s.dread) is the slow kind underneath it. It builds from what someone knows and who they're
// worried about, and fades only slowly, so fear never drops below it: someone who has seen the
// dead, has family missing and hears the town falling apart stays on edge all day.
//
// What someone dreads settling towards (their "worry") adds up from:
//   what they understand (nothing for the unaware, some for the uneasy, more once they know)
//   how far gone the town is (the share of people who are now the dead), once they're uneasy
//   each family member who is sick with a bite they know about, or missing
// Dread climbs towards that worry, and is also pulled up by every fright (a share of their fear
// soaks in). Above it, dread eases off slowly, a little faster while asleep. Radio news jolts it.
//
// Values and mood (Session 26) can fold dread into mood; for now it raises the floor under fear,
// which already feeds how readily people hide a bite and the "Terrified" lines in the log.
import { G } from "../state.js";
import { DAY, DT, clamp } from "../core.js";
import { KNOW } from "./awareness.js";
import { FAMILY, alive, rel } from "./people.js";
import { note } from "./journal.js";
import { RULES } from "../rules.js";

const D = RULES.dread;
const HOUR = DAY / 24;

// How far gone the town is, from 0 (nobody turned) to 1 (nobody left but the dead).
function townGone() {
  const h = G.hist[G.hist.length - 1];
  if (!h) return 0;
  const all = h.z + h.civ + h.s;
  return all ? h.z / all : 0;
}

// What this survivor has to worry about right now, and the biggest reason.
function worry(s) {
  const kn = KNOW(s);
  let w = kn === 0 ? 0 : kn === 1 ? D.uneasy : D.knows,
    why = kn ? "town" : null,
    loved = 0,
    o1 = null;
  if (kn) w += townGone() * D.townGone;
  for (const o of G.S) {
    if (o === s || !G.R[s.id] || !FAMILY.includes(rel(s, o).k)) continue;
    if (o.type === "i" && !o.hidBite && !o.gone) {
      loved++;
      o1 = o1 || o;
    }
  }
  if (s.lost)
    for (const x of s.lost)
      if (x.noted) {
        loved++;
        o1 = o1 || x.z;
      }
  if (loved) {
    w += loved * D.perLovedOne;
    why = "loved";
  }
  return [Math.min(D.most, w), why, o1];
}

// Called every tick for each survivor, after their own update.
function dreadTick(s) {
  if (s.dread == null) s.dread = 0;
  const [w0, why, o] = worry(s);
  // the jumpy dread more than the steady (nerve)
  const w = Math.min(
    D.most,
    w0 *
      Math.max(
        0.4,
        1 + (5.5 - (s.nerve ?? 5.5)) * RULES.character.nerveFx.dreadPer,
      ),
  );
  let d = s.dread;
  if (d < w) d = Math.min(w, d + (D.climbPerHour / HOUR) * DT);
  else
    d = Math.max(
      w,
      d - ((D.easePerHour * (s.sleeping ? D.sleepEases : 1)) / HOUR) * DT,
    );
  if (s.fear > d) d += (s.fear - d) * D.soak * DT;
  s.dread = clamp(d, 0, D.most);
  if (s.fear < s.dread) s.fear = s.dread;
  // a line when it settles in, and another when it lifts
  if (!s.dreading && s.dread >= D.noteAt) {
    s.dreading = true;
    note(s, "dread", { why, o: why === "loved" ? o : null, key: "dread" });
  } else if (s.dreading && s.dread <= D.easedAt) {
    s.dreading = false;
    note(s, "dreadEased", { key: "dreadEased" });
  }
}

// Radio news: a jolt for everyone who heard it.
function radioJolt(s) {
  s.dread = Math.min(D.most, (s.dread || 0) + D.radioJolt);
}

export { dreadTick, radioJolt, worry, townGone };
