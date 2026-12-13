// Townsfolk life stories: the big things that happen to an ordinary townsperson, a line each, so that
// tapping anyone on the map shows what they've been through (bitten, took to bed, saw the dead and
// ran home, lost someone they lived with, the household's decisions...). Cheap: it only writes down
// things that already happen. Named survivors have their own, much fuller, personal log (journal.js).
//
// Light-detail townsfolk: the same (lines are written wherever the event happens, at any detail).
import { RULES } from "../rules.js";
import { G } from "../state.js";
import { bid, ti } from "../core.js";
import { nameOf } from "./looks.js";
import { stamp } from "./time.js";

// a line in a townsperson's story (named survivors are skipped: they keep a journal)
function story(a, txt) {
  if (!a || a.first || a.dead) return;
  (a.story = a.story || []).push({ t: stamp(), txt });
  if (a.story.length > RULES.story.keep) a.story.shift();
  a.storyN = (a.storyN || 0) + 1;
}

// where someone is, in a few words: "at the Red Lion" or "in the street"
function whereAt(a) {
  const b = bid[ti(a)];
  if (a.home && b === a.home.id) return "at home";
  return b >= 0 && G.L[b] && G.L[b].name
    ? `at ${G.L[b].name}`
    : "in the street";
}

// the people a townsperson lives with
const housemates = (a) =>
  a.home
    ? G.ag.filter(
        (b) =>
          b !== a &&
          !b.first &&
          !b.dead &&
          b.home === a.home &&
          // a block of flats is many households: only their own family
          (a.home.kind !== "flats" ||
            (b.look && a.look && b.look.sur === a.look.sur)) &&
          (b.type === "c" || b.type === "i"),
      )
    : [];

// someone died and got back up: the people they lived with find out (or watched it happen)
function lostHousemate(a) {
  const nm = nameOf(a) || "someone";
  const home = a.home && bid[ti(a)] === a.home.id;
  for (const b of housemates(a))
    story(
      b,
      home && bid[ti(b)] === a.home.id
        ? `Watched ${nm} die at home, then get back up.`
        : `${nm} never came home.`,
    );
}

export { story, whereAt, housemates, lostHousemate };
