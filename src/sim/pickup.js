// School pickups: when things turn bad, parents go and fetch their children from school.
//
// A parent (or other grown-up in the household) whose child is at school starts to worry once
// they've seen the dead walk, are frightened, the town is in the outbreak, or the dead are near the
// school. Fetching the child becomes one of their options in think(), weighted by how much they
// care (circle of care) and how brave they are; one grown-up per child goes. At the school the child
// falls in behind them (or gets in the car) and they head home together.
//
// Light-detail townsfolk: not affected (named survivors only; townsfolk children stay on timetables).
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { DAY, pick } from "../core.js";
import { KNOW } from "./awareness.js";
import { FAMILY, alive, rel } from "./people.js";
import { inL, zNear } from "./movement.js";
import { helpBravery } from "./character.js";
import { note } from "./journal.js";
import { dayNo, log, say } from "./time.js";

const R = RULES.pickup;
const HOUR = DAY / 24;
const atSchool = (c) =>
  c.job && c.job.kind === "school" && inL(c, c.job) ? c.job : null;

// options in think() for a grown-up: fetch a child of theirs who is at school
function pickupOptions(s, scared, opts) {
  if (s.ageGroup === "child") return;
  for (const c of G.S) {
    if (c === s || !alive(c) || c.ageGroup !== "child" || c.lead) continue;
    if (c.hh !== s.hh && !FAMILY.includes(rel(s, c).k)) continue;
    const sch = atSchool(c);
    if (!sch || inL(s, sch)) continue;
    // one grown-up goes: whoever set off first keeps it for a while, unless they've given up
    const f = c.fetcher;
    if (
      f &&
      f !== s &&
      alive(f) &&
      ((f.goal && f.goal.kind === "pickup") ||
        G.clock - c.fetchT < R.claimHours * HOUR)
    )
      continue;
    const near = zNear(sch.cx, sch.cy, R.schoolDanger);
    if (!(KNOW(s) === 2 || scared || G.stage >= 2 || near > 0)) continue;
    opts.push({
      kind: "pickup",
      b: sch,
      p2: c,
      v:
        R.weight *
        (1 + (s.care || 0) * R.perCare) *
        helpBravery(s) *
        (near > 0 ? R.danger : 1),
    });
  }
}

// when they set off
function pickupChosen(s, o) {
  const c = o.p2;
  if (c.fetcher !== s) c.fetchT = G.clock;
  c.fetcher = s;
  s.pickLog = s.pickLog || {};
  if (s.pickLog[c.id] === dayNo()) return;
  s.pickLog[c.id] = dayNo();
  log(
    s,
    `${s.first} dropped everything to fetch ${c.first} from ${o.b.name}.`,
    1,
    "pickup",
  );
  say(s, pick([`I'm getting ${c.first}.`, `${c.first}'s still at school!`]));
}

// at the school: the child (and any brothers and sisters there) fall in behind them
function pickupArrive(s, g) {
  const c = g.p2;
  s.goal = null;
  s.thinkT = 0;
  const kids = G.S.filter(
    (k) =>
      alive(k) &&
      k.ageGroup === "child" &&
      !k.lead &&
      inL(k, g.b) &&
      (k === c || k.hh === c.hh),
  );
  if (!kids.includes(c))
    log(
      s,
      `${s.first} got to ${g.b.name}, but ${c.first} wasn't there.`,
      1,
      "pickup",
    );
  if (!kids.length) return;
  for (const k of kids) {
    k.noSchool = true; // nobody is sending them back
    k.goal = { kind: "escort", p: s };
    k.lead = s;
    k.busy = 0;
    k.path = null;
    k.guarding = false;
    k.sleeping = false;
    k.status = `Going home with ${s.first}`;
    note(s, "pickedUp", { o: k, place: g.b.name });
  }
  s.esc = kids[0];
  s.fetched = kids[0];
  log(
    s,
    `${s.first} found ${kids.map((k) => k.first).join(" and ")} at ${g.b.name} and is taking them home.`,
    1,
    "pickup",
  );
  say(kids[0], pick(["You came!", `I knew you'd come, ${s.first}.`]));
}

// the walk (or drive) home with the children: above most things until they're in
function pickupHome(s, hv, opts) {
  const c = s.fetched;
  if (!c) return;
  if (!alive(c) || c.lead !== s || inL(s, hv)) {
    s.fetched = null;
    return;
  }
  opts.push({ kind: "home", b: hv, act: "sit", v: R.homeWeight });
}

export { pickupOptions, pickupChosen, pickupArrive, pickupHome };
