// Sharing, refusing, bandaging, stealing, warnings, rescues and grief.
import { G } from "../state.js";
import { TS, dist, pick, rnd } from "../core.js";
import { learn, report, witness } from "./awareness.js";
import { release } from "./mind.js";
import { los } from "./movement.js";
import { FAMILY, alive, has, rel, trust } from "./people.js";
import { dayNo, log, say, stamp } from "./time.js";
import { random } from "../rng.js";

function willing(s, o, key) {
  const need = key === "food" ? s.hunger : s.thirst;
  return (
    rel(s, o).t / 100 +
      (has(s, "Generous") ? 0.3 : 0) -
      (has(s, "Selfish") ? 0.35 : 0) +
      (s.inv[key] >= 3 ? 0.2 : 0) -
      (need > 60 ? 0.3 : 0) >
    0.45
  );
}
function offer(s, o, key, asked) {
  if (s.inv[key] <= 0) {
    if (asked) say(o, `${s.first} has nothing to spare.`);
    return false;
  }
  if (willing(s, o, key)) {
    s.st.shared++;
    s.inv[key]--;
    o.inv[key]++;
    trust(o, s, 12);
    trust(s, o, 4);
    log(s, `${s.first} shared ${key} with ${o.first}.`, 1, "share");
    say(s, pick(["Here. Take it.", "We look after each other."]));
    say(o, "Thank you. I won't forget this.");
    return true;
  }
  s.st.refused++;
  trust(o, s, -10);
  log(s, `${s.first} refused to share ${key} with ${o.first}.`, 1, "refuse");
  say(s, "Sorry. I've barely enough for myself.");
  say(o, "Unbelievable.");
  return false;
}
function bandage(s, o) {
  s.st.healed++;
  s.inv.meds--;
  o.hp = Math.min(100, o.hp + (has(s, "Medic") ? 55 : 35));
  trust(o, s, 18);
  trust(s, o, 3);
  log(s, `${s.first} patched up ${o.first}'s wounds.`, 1, "heal");
  say(o, "You might have just saved me.");
}
function social(s) {
  for (const o of G.S) {
    if (o === s || !alive(o) || o.sleeping) continue;
    if (dist(s, o) > 2.2 || !los(s, o)) continue;
    const r = rel(s, o),
      ro = rel(o, s);
    if (r.k === "stranger") {
      r.k = ro.k = "met";
      trust(s, o, 5);
      trust(o, s, 5);
      log(s, `${s.first} met ${o.first} ${o.sur} for the first time.`, 1);
    }
    if (
      s.aw >= 40 &&
      o.aw < s.aw - 15 &&
      G.clock - (s.tell[o.id] || -99) > 30
    ) {
      s.tell[o.id] = G.clock;
      s.st.warned++;
      const gain =
          (s.aw - o.aw) *
          (0.2 + (0.6 * rel(o, s).t) / 100) *
          (has(o, "Cowardly") ? 1.2 : 1),
        bel = gain >= 12;
      log(
        s,
        `${s.first} warned ${o.first} about what's happening. ${bel ? `${o.first} believes it.` : `${o.first} thinks it's nonsense.`}`,
        1,
        "warn",
      );
      say(
        s,
        pick([
          "You have to listen. They don't stay down.",
          "Stay away from anyone who's been bitten.",
          "It's spreading through bites. I've seen it.",
        ]),
      );
      say(o, bel ? "God help us." : "You sound crazy.");
      learn(o, gain);
    }
    if (s.shareCD > 0) continue;
    if (o.hunger > 60 && o.inv.food === 0 && s.inv.food > 0) {
      offer(s, o, "food");
      s.shareCD = 15;
      continue;
    }
    if (o.thirst > 60 && o.inv.water === 0 && s.inv.water > 0) {
      offer(s, o, "water");
      s.shareCD = 15;
      continue;
    }
    if (o.hp < 60 && s.inv.meds > 0 && (r.t >= 40 || has(s, "Medic"))) {
      bandage(s, o);
      s.shareCD = 10;
      continue;
    }
    if (
      s.hunger > 85 &&
      s.inv.food === 0 &&
      o.inv.food >= 2 &&
      r.t < 25 &&
      (has(s, "Selfish") || random() < 0.25)
    ) {
      s.st.stole++;
      o.inv.food--;
      s.inv.food++;
      trust(o, s, -35);
      trust(s, o, -5);
      s.shareCD = 30;
      log(s, `${s.first} stole food from ${o.first}!`, 1, "betrayal");
      say(o, "Hey! Thief!");
      say(s, "I'm not dying for your manners.");
    }
  }
}
function credit(s, z) {
  for (const o of G.S) {
    if (o === s || !alive(o)) continue;
    const d = Math.hypot(o.x - z.x, o.y - z.y);
    if (d < 3) {
      trust(o, s, 6);
      if (d < 1.6) {
        s.st.saved++;
        trust(o, s, 10);
        say(o, "You saved my life!");
        log(s, `${s.first} saved ${o.first} from a zombie.`, 1, "rescue");
      }
    }
  }
}
function infect(v) {
  report(1.5);
  v.type = "i";
  v.t = rnd(35, 60) * TS;
  v.goal = null;
  v.sleeping = false;
  v.guarding = false;
  release(v);
  v.status = "Feverish";
  v.aw = Math.min(100, v.aw + 30);
  say(v, "I've been bitten…");
  log(v, `${v.first} was bitten.`, 0, "bite");
  witness(v.x, v.y, 20);
}
function turn(s, why) {
  report(why.includes("hospital") ? 5 : 2.5, 0.8);
  s.type = "z";
  s.fate = why;
  s.fateAt = stamp();
  s.fateDay = dayNo();
  s.goal = null;
  s.sleeping = false;
  s.guarding = false;
  release(s);
  if (s.lead) {
    s.lead.esc = null;
    s.lead = null;
  }
  log(s, `${s.first} ${why}.`, 0, "death");
  s.carer = null;
  witness(s.x, s.y, 40);
  for (const o of G.S)
    if (alive(o) && FAMILY.includes(rel(o, s).k)) {
      o.fear = 100;
      say(o, `No… not ${s.first}…`);
      log(o, `${o.first} is grieving ${s.first}.`, 1, "grief");
    }
}

export { willing, offer, bandage, social, credit, infect, turn };
