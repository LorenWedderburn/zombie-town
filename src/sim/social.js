// Sharing, refusing, bandaging, stealing, warnings, rescues and grief.
import { G } from "../state.js";
import { TS, dist, pick, rnd } from "../core.js";
import { learn, report, witness } from "./awareness.js";
import { release } from "./mind.js";
import { los } from "./movement.js";
import { FAMILY, alive, has, rel, trust } from "./people.js";
import { dayNo, log, say, stamp } from "./time.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { actedOn, remember, remembers } from "./memories.js";
import { turnedAway } from "./encounters.js";
import { biteSpot, hideBite, willHide } from "./secrets.js";
import { killNote, note } from "./journal.js";

function willing(s, o, key) {
  const need = key === "food" ? s.hunger : s.thirst;
  return (
    rel(s, o).t / 100 +
      (has(s, "Generous") ? RULES.traits.Generous.share : 0) -
      (has(s, "Selfish") ? RULES.traits.Selfish.share : 0) +
      (s.inv[key] >= RULES.social.shareSpareAt ? RULES.social.shareSpare : 0) -
      (need > RULES.social.shareNeedyAt ? RULES.social.shareNeedy : 0) >
    RULES.social.shareThreshold
  );
}
function offer(s, o, key, asked) {
  if (s.inv[key] <= 0) {
    if (asked) say(o, `${s.first} has nothing to spare.`);
    return false;
  }
  if (remembers(s, o, "stole")) {
    // not giving anything to someone who robbed them
    s.st.refused++;
    trust(o, s, RULES.trust.refuse);
    remember(o, s, "refused");
    actedOn(
      s,
      o,
      "noShare",
      `${s.first} wouldn't share ${key} with ${o.first}, who stole from them before.`,
      `Wouldn't give ${o.first} anything. Not after they stole from me.`,
    );
    say(s, "After what you did? No.");
    return false;
  }
  if (willing(s, o, key)) {
    s.st.shared++;
    remember(o, s, "shared");
    s.inv[key]--;
    o.inv[key]++;
    trust(o, s, RULES.trust.shareReceiver);
    trust(s, o, RULES.trust.shareGiver);
    log(s, `${s.first} shared ${key} with ${o.first}.`, 1, "share");
    note(s, "shareGave", { o, key });
    note(o, "shareGot", { o: s, key });
    say(s, pick(["Here. Take it.", "We look after each other."]));
    say(o, "Thank you. I won't forget this.");
    return true;
  }
  s.st.refused++;
  trust(o, s, RULES.trust.refuse);
  remember(o, s, "refused");
  log(s, `${s.first} refused to share ${key} with ${o.first}.`, 1, "refuse");
  note(s, "refused", { o, key });
  note(o, "refusedMe", { o: s, key });
  say(s, "Sorry. I've barely enough for myself.");
  say(o, "Unbelievable.");
  return false;
}
function bandage(s, o) {
  s.st.healed++;
  s.inv.meds--;
  remember(o, s, "patched");
  o.hp = Math.min(
    100,
    o.hp +
      (has(s, "Medic") ? RULES.traits.Medic.bandage : RULES.healing.bandage),
  );
  trust(o, s, RULES.trust.bandageReceiver);
  trust(s, o, RULES.trust.bandageGiver);
  log(s, `${s.first} patched up ${o.first}'s wounds.`, 1, "heal");
  note(s, "bandaged", { o });
  note(o, "bandagedMe", { o: s });
  say(o, "You might have just saved me.");
}
function social(s) {
  for (const o of G.S) {
    if (o === s || !alive(o) || o.sleeping) continue;
    if (dist(s, o) > RULES.social.range || !los(s, o)) continue;
    const r = rel(s, o),
      ro = rel(o, s);
    if (r.k === "stranger") {
      r.k = ro.k = "met";
      trust(s, o, RULES.trust.meet);
      trust(o, s, RULES.trust.meet);
      log(s, `${s.first} met ${o.first} ${o.sur} for the first time.`, 1);
    }
    if (
      s.aw >= RULES.social.warnAwareness &&
      o.aw < s.aw - RULES.social.warnGap &&
      G.clock - (s.tell[o.id] || -99) > RULES.social.warnAgain
    ) {
      s.tell[o.id] = G.clock;
      s.st.warned++;
      const gain =
          (s.aw - o.aw) *
          (RULES.social.warnBase +
            (RULES.social.warnTrusted * rel(o, s).t) / 100) *
          (has(o, "Cowardly") ? RULES.traits.Cowardly.warnedBelief : 1),
        bel = gain >= RULES.social.warnBelieved;
      log(
        s,
        `${s.first} warned ${o.first} about what's happening. ${bel ? `${o.first} believes it.` : `${o.first} thinks it's nonsense.`}`,
        1,
        "warn",
      );
      note(s, "warned", { o, bel });
      remember(o, s, "warned");
      note(o, "warnedBy", { o: s, bel });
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
    if (
      o.hunger > RULES.social.offerWhenHungry &&
      o.inv.food === 0 &&
      s.inv.food > 0
    ) {
      offer(s, o, "food");
      s.shareCD = RULES.social.shareGap;
      continue;
    }
    if (
      o.thirst > RULES.social.offerWhenHungry &&
      o.inv.water === 0 &&
      s.inv.water > 0
    ) {
      offer(s, o, "water");
      s.shareCD = RULES.social.shareGap;
      continue;
    }
    if (
      o.hp < RULES.social.bandageBelow &&
      s.inv.meds > 0 &&
      (r.t >= RULES.social.bandageTrust || has(s, "Medic"))
    ) {
      bandage(s, o);
      s.shareCD = RULES.social.bandageGap;
      continue;
    }
    // someone who stole from you before, close by: you keep an eye on them
    if (remembers(s, o, "stole")) {
      s.fear = Math.min(100, s.fear + RULES.memories.waryFear);
      actedOn(
        s,
        o,
        "wary",
        `${s.first} kept a wary eye on ${o.first}, who stole from them before.`,
        `${o.first} came close. Kept my hand on my bag.`,
        "fear",
      );
    }
    if (
      s.hunger > RULES.social.stealHunger &&
      s.inv.food === 0 &&
      o.inv.food >= RULES.social.stealVictimFood &&
      r.t < RULES.social.stealFromTrust &&
      (has(s, "Selfish") || random() < RULES.social.stealChance)
    ) {
      if (remembers(o, s, "stole")) {
        // the victim is watching this time
        trust(o, s, RULES.trust.stealThief);
        s.shareCD = RULES.social.stealGap;
        actedOn(
          o,
          s,
          "caught",
          `${s.first} went for ${o.first}'s food again, but ${o.first} was watching this time.`,
          `Caught ${s.first} reaching for my food again. Not this time.`,
        );
        say(o, "Don't even think about it.");
        continue;
      }
      s.st.stole++;
      remember(o, s, "stole");
      o.inv.food--;
      s.inv.food++;
      trust(o, s, RULES.trust.stealVictim);
      trust(s, o, RULES.trust.stealThief);
      s.shareCD = RULES.social.stealGap;
      log(s, `${s.first} stole food from ${o.first}!`, 1, "betrayal");
      note(s, "stole", { o });
      note(o, "robbed", { o: s });
      say(o, "Hey! Thief!");
      say(s, "I'm not dying for your manners.");
    }
  }
}
function credit(s, z) {
  for (const o of G.S) {
    if (o === s || !alive(o)) continue;
    const d = Math.hypot(o.x - z.x, o.y - z.y);
    if (d < RULES.trust.killNearbyRange) {
      trust(o, s, RULES.trust.killNearby);
      if (d < RULES.trust.savedWithin) {
        s.st.saved++;
        trust(o, s, RULES.trust.saved);
        say(o, "You saved my life!");
        log(s, `${s.first} saved ${o.first} from a zombie.`, 1, "rescue");
        note(s, "saved", { o });
        note(o, "savedMe", { o: s });
        remember(o, s, "saved");
      }
    }
  }
  killNote(s);
}
function infect(v) {
  if (v.hidBite) return; // already carrying a bite they're hiding
  const t = rnd(...RULES.infection.namedTurn) * TS;
  v.biteSpot = biteSpot();
  if (willHide(v)) {
    hideBite(v, t);
    return;
  }
  report(RULES.radio.namedBitten.weight);
  v.type = "i";
  v.t = t;
  v.goal = null;
  v.sleeping = false;
  v.guarding = false;
  release(v);
  v.status = "Feverish";
  v.aw = Math.min(100, v.aw + RULES.awareness.bitten);
  say(v, "I've been bitten…");
  log(v, `${v.first} was bitten on the ${v.biteSpot}.`, 0, "bite");
  note(v, "bitten", { spot: v.biteSpot });
  for (const f of G.S)
    if (
      f !== v &&
      alive(f) &&
      FAMILY.includes(rel(f, v).k) &&
      dist(f, v) < RULES.awareness.witnessRange
    )
      note(f, "familyBitten", { o: v });
  witness(v.x, v.y, RULES.awareness.seeBite);
}
function turn(s, why) {
  const rp = why.includes("hospital")
    ? RULES.radio.turnedInHospital
    : RULES.radio.namedTurned;
  report(rp.weight, rp.chance);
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
  note(s, "end", { why, key: false });
  s.carer = null;
  witness(s.x, s.y, RULES.awareness.seeTurn);
  // how fresh they look depends on when and how they died (see encounters.js)
  s.turnedAt = G.clock;
  s.mauled = why.includes("torn apart");
  s.cd = rnd(...RULES.encounters.risingFor);
  // family don't grieve yet: they find out when they see what's left of them
  turnedAway(s);
}

export { willing, offer, bandage, social, credit, infect, turn };
