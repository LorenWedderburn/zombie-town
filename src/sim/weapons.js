// Melee weapons (Session 11): a cricket bat, hammer, crowbar, kitchen knife or truncheon makes
// each swing more likely to put a zombie down, and wears out with use until it breaks.
// Light-detail townsfolk never fight in close combat, so this only touches named survivors.
import { dropItem, weapon } from "./items.js";
import { log, say } from "./time.js";
import { RULES } from "../rules.js";

// how much better a swing is with what they're holding (1 = bare hands)
const weaponMul = (s) => {
  const w = weapon(s);
  return w && RULES.weapons[w] ? 1 + RULES.weapons[w].kill : 1;
};

// one swing's worth of wear; a weapon that's had its last swing breaks and is dropped
function wearWeapon(s) {
  const w = weapon(s);
  if (!w || !RULES.weapons[w]) return;
  if (s.wId !== w) {
    s.wId = w;
    s.wUse = 0;
  }
  s.wUse++;
  if (s.wUse < RULES.weapons[w].wear) return;
  dropItem(s, w);
  s.wId = null;
  s.wUse = 0;
  say(s, "It's broken!");
  log(s, `${s.first}'s ${RULES.items[w].one} broke.`);
}

// how worn their weapon is, for the survivor file: 0 new, 1 about to go
const weaponWear = (s) => {
  const w = weapon(s);
  if (!w || !RULES.weapons[w] || s.wId !== w) return 0;
  return s.wUse / RULES.weapons[w].wear;
};

export { weaponMul, wearWeapon, weaponWear };
