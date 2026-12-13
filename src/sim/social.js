// Sharing, refusing, bandaging, stealing, warnings, rescues and grief.
import { markGone, newsTalk } from "./mourning.js";
import { inCircle, practise, pressureMul, skillMul } from "./character.js";
import { G } from "../state.js";
import { TS, dist, pick, rnd } from "../core.js";
import { learn, report, witness } from "./awareness.js";
import { release } from "./mind.js";
import { los } from "./movement.js";
import { FAMILY, alive, has, rel, trust } from "./people.js";
import { dayNo, log, say, stamp } from "./time.js";
import { random } from "../rng.js";
import { RULES } from "../rules.js";
import { biteMul, rememberWho } from "./lifecycle.js";
import { deedTalk, rumourFate, rumourTalk } from "./rumours.js";
import { diaryChat } from "./diary.js";
import { actedOn, remember, remembers } from "./memories.js";
import { turnedAway } from "./encounters.js";
import { biteSpot, hideBite, willHide } from "./secrets.js";
import { consider, turnedAnyway } from "./amputation.js";
import { sound } from "./sounds.js";
import { healMul } from "./body.js";
import { killNote, note } from "./journal.js";
import { officersTalk, sawKill, talk } from "./knowledge.js";
import {
  grudgeTalk,
  hoarding,
  stealChance,
  stealFromTrust,
  stealHunger,
} from "./grudges.js";

function willing(s, o, key) {
  const need = key === "food" ? s.hunger : s.thirst;
  return (
    rel(s, o).t / 100 +
      ((RULES.body.mid - (s.selfPreservation ?? 5.5)) *
        RULES.character.shareSelfPres +
        (inCircle(s, o) ? 1 : -1) * RULES.character.shareCircle) +
      (s.inv[key] >= RULES.social.shareSpareAt ? RULES.social.shareSpare : 0) -
      (need > RULES.social.shareNeedyAt ? RULES.social.shareNeedy : 0) -
      hoarding(s) >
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
      (has(s, "Medic") ? RULES.traits.Medic.bandage : RULES.healing.bandage) *
        healMul(o) *
        skillMul(s, "medicine") *
        pressureMul(s),
  );
  practise(s, "medicine");
  trust(o, s, RULES.trust.bandageReceiver);
  trust(s, o, RULES.trust.bandageGiver);
  log(s, `${s.first} patched up ${o.first}'s wounds.`, 1, "heal");
  note(s, "bandaged", { o });
  note(o, "bandagedMe", { o: s });
  say(o, "You might have just saved me.");
}
function social(s) {
  officersTalk(s);
  for (const o of G.S) {
    if (o === s) continue;
    // a bitten friend close by: maybe try to save them (amputation.js)
    if (o.type === "i" && !o.gone) {
      if (dist(s, o) <= RULES.social.range && los(s, o)) consider(s, o);
      continue;
    }
    if (!alive(o)) continue;
    if (dist(s, o) > RULES.social.range || !los(s, o)) continue;
    const r = rel(s, o),
      ro = rel(o, s);
    if (o.sleeping) {
      if (s.shareCD <= 0) trySteal(s, o, r);
      continue;
    }
    if (r.k === "stranger") {
      r.k = ro.k = "met";
      trust(s, o, RULES.trust.meet);
      trust(o, s, RULES.trust.meet);
      log(s, `${s.first} met ${o.first} ${o.sur} for the first time.`, 1);
    }
    // passing on what they believe about the outbreak, one thing at a time (see knowledge.js)
    if (G.clock - (s.tell[o.id] || -99) > RULES.social.warnAgain) {
      s.tell[o.id] = G.clock;
      talk(s, o);
      rumourTalk(s, o); // places: safe, food, overrun (rumours.js)
      deedTalk(s, o); // what someone now dead once did
      newsTalk(s, o); // that someone is gone (mourning.js)
      // chatting makes a little noise (sounds.js)
      if (G.clock - (s.talkT || -99) > RULES.sounds.talkGap) {
        s.talkT = G.clock;
        sound(s.x, s.y, "talk", s);
      }
    }
    grudgeTalk(s, o);
    diaryChat(s, o);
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
    trySteal(s, o, r);
  }
}
// A hungry survivor with no food may take some from someone they don't trust much: more likely
// once things are bad (see grudges.js), and easier while the other person is asleep.
function trySteal(s, o, r) {
  if (!(
    s.hunger > stealHunger(s) &&
    s.inv.food === 0 &&
    o.inv.food >= RULES.social.stealVictimFood &&
    r.t < stealFromTrust(s) &&
    ((s.selfPreservation >= RULES.character.stealSelfPres && !inCircle(s, o)) ||
      random() < stealChance(s))
  ))
    return;
  if (o.sleeping) {
    s.st.stole++;
    o.inv.food--;
    s.inv.food++;
    s.shareCD = RULES.social.stealGap;
    trust(s, o, RULES.trust.stealThief);
    // they may notice when they wake, or not
    const found = random() < RULES.grudges.sleepNotice;
    if (found) {
      remember(o, s, "stole");
      trust(o, s, RULES.trust.stealVictim);
      note(o, "robbed", { o: s });
    }
    log(
      s,
      `${s.first} took food from ${o.first}'s bag while they slept.${found ? ` ${o.first} worked out who.` : " Nobody saw."}`,
      1,
      "betrayal",
    );
    note(s, "stole", { o });
    return;
  }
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
    return;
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
  sawKill(z.x, z.y);
}
function infect(v) {
  if (v.hidBite) return; // already carrying a bite they're hiding
  rumourFate(v); // bitten while following a rumour?
  const t = rnd(...RULES.infection.namedTurn) * TS * biteMul(); // the run's virulence (lifecycle.js)
  v.biteSpot = biteSpot();
  v.bitAt = G.clock; // amputation only works soon after (amputation.js)
  if (willHide(v)) {
    hideBite(v, t);
    return;
  }
  report(RULES.radio.namedBitten.weight);
  v.type = "i";
  v.t = t;
  v.t0 = t; // for how far the sickness has got (body.js)
  v.goal = null;
  v.sleeping = false;
  v.guarding = false;
  release(v);
  v.status = "Feverish";
  learn(v, RULES.awareness.bitten, { how: "bitten" });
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
  turnedAnyway(s, why);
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
  rumourFate(s); // caught while following a rumour?
  rememberWho(s); // what they had on, how big they are (lifecycle.js)
  s.mauled = why.includes("torn apart");
  s.cd = rnd(...RULES.encounters.risingFor);
  // family don't grieve yet: they find out when they see what's left of them
  turnedAway(s);
  markGone(s); // unless they saw it (mourning.js)
}

// Torn apart by the dead: too much damage to get back up. They stay where they fell, a body
// (dead.js), and family find out when they come across what's left, as with turning.
function tornApart(s, why) {
  const rp = RULES.radio.namedTurned;
  report(rp.weight, rp.chance);
  turnedAnyway(s, why);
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
  witness(s.x, s.y, RULES.awareness.seeBite);
  rumourFate(s);
  s.mauled = true;
  s.corpse = true;
  s.dead = true; // off the map now; step.js leaves the body (dead.js)
  turnedAway(s);
  markGone(s);
}

export { willing, offer, bandage, social, credit, infect, turn, tornApart };
