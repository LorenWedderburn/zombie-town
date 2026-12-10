// Work shifts: who works when at places that never close (the hospital for now).
// A shift is just { from, to } in hours; it can run past midnight (a night shift of 19 to 7.5).
// Shifts overlap a little at each end, so the outgoing and incoming staff are both there for
// a handover. Police (or anyone else) can reuse onShift() with their own hours.
import { G } from "../state.js";
import { pick, shuffle } from "../core.js";
import { inside } from "./movement.js";
import { hour, say } from "./time.js";
import { RULES } from "../rules.js";

// is hour h inside the shift? handles shifts that wrap past midnight
function onShift(h, sh) {
  return sh.from <= sh.to
    ? h >= sh.from && h < sh.to
    : h >= sh.from || h < sh.to;
}

// Hospital staffing, done once at setup. Townsfolk who already work at the hospital are its
// staff; if that's fewer than the rules want, a few more are moved over. Most work days and
// a smaller team works nights. Light-detail people (the unnamed civilians) are the only
// ones given shifts; named survivors who are medics keep their usual daytime choice.
function staffHospital(civs) {
  const H = RULES.hospital,
    hosp = G.L.find((l) => l.kind === "hospital");
  if (!hosp) return;
  const staff = civs.filter((c) => c.job === hosp),
    others = civs.filter((c) => c.job !== hosp && c.home !== hosp);
  // short of staff: take on whoever lives nearest
  others.sort(
    (a, b) =>
      Math.hypot(a.home.cx - hosp.cx, a.home.cy - hosp.cy) -
      Math.hypot(b.home.cx - hosp.cx, b.home.cy - hosp.cy),
  );
  while (staff.length < H.minDayStaff + H.minNightStaff && others.length) {
    const c = others.shift();
    c.job = hosp;
    staff.push(c);
  }
  const nights = Math.max(
    H.minNightStaff,
    Math.round(staff.length * H.nightShare),
  );
  shuffle(staff).forEach((c, i) => {
    c.shift = i < nights ? H.nightShift : H.dayShift;
    c.nightShift = i < nights;
    c.onDuty = onShift(hour(), c.shift); // no handover chatter at the very start
    // whoever is on shift when the run starts is already at work
    if (c.onDuty) [c.x, c.y] = inside(hosp);
  });
}

// a few words when someone arrives for, or leaves, their shift: the handover
function handoverLine(a, arriving) {
  if (a.thT > 0) return;
  say(
    a,
    pick(
      arriving
        ? a.nightShift
          ? ["Right, who's on the ward?", "Night shift, here we go."]
          : ["Morning. Quiet night?", "Anything I should know?"]
        : a.nightShift
          ? ["Handing over. Long night.", "Bed for me."]
          : ["That's me done.", "Over to the night lot."],
    ),
  );
}

export { onShift, staffHospital, handoverLine };
