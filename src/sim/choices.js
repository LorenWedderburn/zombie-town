// Why they did it (Session 11a): a record of each survivor's last decision for the survivor file.
// think() in mind.js scores a list of options; this keeps the top few with one plain-English
// reason each, plus the places that were ruled out and why. Reading only, never deciding:
// nothing here draws random numbers or changes a score, so a fixed seed replays exactly.
// Light detail: townsfolk have no list; only named survivors think, so only they get one.
import { G } from "../state.js";
import { stampAt } from "./time.js";
import { nearest, zNear } from "./movement.js";
import { RULES } from "../rules.js";

const R = RULES.choices;

// what each kind of option is, as a short phrase
const LABEL = {
  food: "Get food",
  water: "Get water",
  meds: "Fetch medicine",
  arm: "Find a gun",
  planks: "Collect planks",
  fortify: "Board up",
  rest: "Rest",
  movein: "Move in",
  guard: "Keep watch",
  help: "Help",
  heal: "Bandage",
  ask: "Ask for food from",
  escort: "Cover",
  work: "Go to work",
  home: "Stay in",
  evacuate: "Evacuate to",
  patrol: "Keep watch",
  visit: "Visit",
  body: "Search a body",
  check: "Check on a sick stranger",
  care: "Look after",
  carry: "Help",
  shelter: "Take shelter",
  petfood: "Eat pet food",
  rumour: "Follow a rumour to",
  pickup: "Fetch",
  chore: "Chores",
};

const CHORE = {
  washup: "Wash up",
  bins: "Take the bins out",
  spoiled: "Clear out food gone off",
  clean: "Clean the house",
  wash: "Have a wash",
  teeth: "Brush teeth",
  body: "Drag the body away",
};
const label = (o) => {
  const l = LABEL[o.kind] || o.kind;
  if (o.p && o.p.first) return `${l} ${o.p.first}`;
  if (o.kind === "movein" && o.mv) return `Move in with ${o.mv.first}`;
  if (o.kind === "pickup" && o.p2) return `Fetch ${o.p2.first} from school`;
  if (o.kind === "chore") return CHORE[o.job] || "Chores";
  if (o.b && o.kind !== "patrol" && o.kind !== "home")
    return /to$|from$|^Visit$/.test(l)
      ? `${l} ${o.b.name}`
      : `${l} at ${o.b.name}`;
  return l;
};

const HOME = {
  lounge: "put their feet up",
  sit: "sit down for a bit",
  cook: "potter in the kitchen",
  window: "watch the street",
  wash: "get washed",
  read: "read",
};

// one reason, from what they were feeling and the place itself
function reason(s, o) {
  const h = Math.round(s.hunger),
    t = Math.round(s.thirst);
  let r =
    {
      food: h >= R.feltAt ? `hungry (${h})` : "running low on food",
      water: t >= R.feltAt ? `thirsty (${t})` : "running low on water",
      meds: "running low on bandages",
      arm: "wants something to defend themselves with",
      planks: "the house needs boarding up",
      fortify: "the house needs boarding up",
      rest: s.fatigue >= R.feltAt ? "tired" : "somewhere safe to be",
      movein: "doesn't want to be alone",
      guard: "someone should be watching",
      help: "they're in trouble",
      heal: "they're hurt",
      ask: "out of food",
      escort: "asked to come along",
      work: "on shift",
      evacuate: "it's not safe here any more",
      patrol: "nothing better to do",
      visit: "fancied some company",
      body: "they won't be needing it now",
      check: "looks unwell",
      care: "needs looking after",
      carry: "can't manage on their own",
      shelter: "too dangerous to be out",
      petfood: "desperate",
      rumour: "they've heard things",
      pickup: "still at school",
      chore: "needs doing",
    }[o.kind] || "";
  if (o.kind === "home") r = `wants to ${HOME[o.act] || "be at home"}`;
  if (o.b && o.kind !== "home") {
    const dz = zNear(o.b.cx, o.b.cy, RULES.decisions.zombiesNearPlace);
    if (dz)
      r =
        o.kind === "patrol" || o.kind === "guard"
          ? `${dz} of them about`
          : `${r}, even with ${dz} of them about`;
  }
  return r;
}

// keep the top options and the ruled-out ones from this decision
function recordChoices(s, opts, ruled, scared, hv) {
  const top = opts.slice(0, R.keep).map((o, i) => ({
    what: label(o),
    v: Math.round(o.v * 100) / 100,
    why: reason(s, o),
    chosen: i === 0,
  }));
  const seen = new Set(),
    out = [];
  for (const r of ruled) {
    const k = r.what + r.why;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
    if (out.length >= R.keepRuled - 1) break;
  }
  if (s.home && hv !== s.home && !s.home.lost)
    out.unshift({
      what: `Go home to ${s.home.name}`,
      why: "too risky",
      fear: true,
    });
  // a change of plan: remembered for the strip under the map (last few only)
  const now = top[0] ? `${top[0].what}: ${top[0].why}` : "";
  if (now && top[0].what !== s.planWas) {
    s.planWas = top[0].what;
    (s.plans = s.plans || []).push({ at: stampAt(G.clock), txt: now });
    if (s.plans.length > R.plansKept) s.plans.shift();
  }
  const risky = out.filter((r) => r.fear).length;
  s.why = {
    at: stampAt(G.clock),
    top,
    ruled: out,
    fear: scared
      ? `Frightened: sticking close to ${hv.name}${risky ? `, and ${risky} place${risky > 1 ? "s" : ""} ruled out as too risky` : ""}.`
      : risky
        ? `${risky} place${risky > 1 ? "s" : ""} ruled out as too risky.`
        : "",
  };
}

// What they're doing right now and why, in a few words, for the label over their head and the
// strip under the map. Read-only: worked out from their state each snapshot.
function intentOf(s) {
  if (s.type !== "s" || s.gone) return "";
  if (s.sleeping) return s.guarding ? "On watch" : "Asleep";
  const z = () => {
    const n = nearest(s, R.zombieWithin, (b) => b.type === "z");
    return n ? `zombie ${Math.max(1, Math.round(n[1]))}m away` : "";
  };
  if (s.frozen > 0) return `Froze: ${z() || "too frightened to move"}`;
  if (s.pinned) return "Pinned down by the dead";
  if (s.status === "Running!" || s.fleeT > 0)
    return `Running: ${z() || "getting clear"}`;
  if (s.isle) return "On the island";
  const g = s.goal;
  if (g && LABEL[g.kind]) return `${label(g)}: ${reason(s, g)}`;
  return s.status || "";
}

export { recordChoices, LABEL, intentOf };
