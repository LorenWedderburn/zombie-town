# Zombie town

An agent-based zombie outbreak simulation. Families and friends live through the first days of an outbreak nobody understands, in a procedurally grown English market town (a market square, winding main roads, a ring road with roundabouts, a river with bridges, a railway and station, terraced, semi-detached and detached streets, Kingsmead Mall, pubs, a church, hospital, school, leisure centre and an industrial estate), plus countryside with a hamlet, farmsteads and Hollow Farm in the distance. Cars, vans, trucks, police cars and pickups drive the roads. You don't play it — you watch it.

## Run it

Needs Node.js 20.19+ (or 22.12+).

```bash
npm install
npm run dev        # http://localhost:5173 with hot reload
```

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run host` | Dev server visible to other devices on your network |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves the built `dist/` on your network |
| `npm run sim` | Runs 10 days headless in Node and prints the run report (`npm run sim -- 5 --log` for 5 days plus the full event log; `npm run sim -- 10 --town 7 --seed 42` replays a particular town and run) |
| `npm run sim -- 10 --journal` | Also prints every survivor's personal log |
| `npm run check-seed` | Plays the same seeds twice and fails if the two runs differ in any way |
| `npm run format` | Formats the code with Prettier (the code is currently compact; run this once) |

## Deploying to a home machine

`npm run build` produces a fully static site in `dist/`: no server code, no database. Any static file server will do:

- Quickest: `npm run preview` on the home machine, then open `http://<machine-ip>:4173` from any device on your network.
- Always-on: point nginx or Caddy at `dist/`. A Caddyfile is one line: `:8080 { root * /path/to/dist; file_server }`.
- Or copy `dist/` to Netlify, like the CRM.

## How the code is organised

```
index.html              page markup
src/
  main.js               entry point: starts the simulation's worker and runs the animation loop
  state.js              shared mutable state (G.ag, G.S, G.L, G.clock …)
  core.js               constants, tile types, the tile map, helpers
  rng.js                seeded randomness: the town seed and the run seed
  settings.js           tunable outbreak settings (P) and slider definitions
  rules.js              the rules: every tunable number (needs, trust, awareness, radio,
                        infection, combat, traits, routines, vehicles, starting stock),
                        each with a plain-English note
  styles.css
  world/
    locations.js        location kinds, buildings, multi-room splitting, the mall
    generate.js         procedural English town: a wide river that opens into a lake (boathouse,
                        wooded island with a hut on a footbridge), railway with a station
                        platform and level crossings, market square, main roads and ring road,
                        landmarks, side streets and estates, houses facing the road (terraces in
                        the old centre, semis in pairs and detached houses in gardens further
                        out, mix in RULES.housing), trees, villages, farmsteads, woods
    town-names.js       town and street names (edit freely: they never change the layout)
    furnish.js          rooms and furniture: each room gets a purpose and furniture
                        (decoration for now; containers come in the items session)
  sim/
    setup.js            households, relationships, civilians, police, zombies
    people.js           names, traits, relationship kinds, trust helpers
    movement.js         collision, spatial hash, line of sight, BFS pathfinding
    time.js             clock, day/night, event log, speech
    awareness.js        what people understand, witnessing, radio broadcasts
    journal.js          each survivor's personal log: what happened to them and how they felt
    diary.js            the everyday side of the log: daily life, chats, thoughts, reasons, frustrations
    vehicles.js         spawning, boarding, road-only driving on the left, deliveries,
                        police patrols, roadkill, fuel
    home-life.js        everyday use of rooms: beds, sofas, tables, kitchens, windows
    mind.js             survivor utility AI: scoring options and choosing goals
    social.js           sharing, refusing, bandaging, stealing, warnings, grief
    grudges.js          scarcity, unforgivable moments (shut doors, the last of the food), and acting on grudges
    sickness.js         what someone with the fever does: bed, the GP surgery or A&E
    holing-up.js        staying put wherever you are once getting home looks too dangerous
    knowledge.js        what each survivor believes, one fact at a time, and passing it on
    memories.js         what survivors remember others doing to them, and how it
                        changes who they ask, help, share with and trust near them
    secrets.js          hidden bites: deciding to hide one, clothes covering it, others
                        noticing, and caring for, locking in or throwing out the bitten
    survivor.js         per-tick survivor update: needs, combat, sleep, goals
    civilians.js        civilian daily routines
    police.js           arrests while unaware, lethal force once they know
    step.js             one tick of the whole world
    actions.js          your actions (hordes, dropped zombies), applied and recorded by tick
    windows.js          windows: line of sight through glass, curtains, smashing, noise,
                        broken glass, boarding up
    report.js           end-of-run report: timeline, fates, awards, bonds, notable moments
    detail.js           full and light detail for townsfolk
    looks.js            everyone's looks (skin, hair, clothes, age) and townsfolk names
    name-lists.js       first names, surnames, skin tones and hair colours by family background
                        (edit freely: they never change what happens)
    snapshot.js         what the screen is sent after each batch of ticks, as plain data
  host/
    simhost.js          the simulation's side: new runs, stepping, your actions, snapshots
    worker.js           the Web Worker the simulation runs in
  render/
    town.js             pre-renders the static map
    gpu.js              PixiJS: town, windows, night and everyone's dots on the graphics card
    renderer.js         survivors, cars, labels, bubbles on top (and everything, without WebGL)
    figures.js          the little people drawn when zoomed in: shapes, layers and colours
    furniture.js        furniture as sharp shapes, and icons for what each cupboard or shelf holds
  ui/
    client.js           the screen's side: talks to the worker and keeps V, its picture of the run
    ui.js               side panel, survivor file, households, log, controls
    settings-ui.js      settings sliders
scripts/
  simulate.mjs          headless runner
  headless.mjs          shared helper that plays a run without a browser
  check-seed.mjs        checks that the same seeds replay exactly
```

The `sim/` and `world/` folders don't touch the DOM, so you can run and test the simulation in Node.

In the browser the simulation runs in a Web Worker (`src/host/worker.js`), so a slow batch of ticks never freezes the screen. The screen never reads `G`: after each batch the worker sends a snapshot (`src/sim/snapshot.js`) with positions, the event log and the selected survivor's file, and the renderer and side panel draw from `V` in `src/ui/client.js`. Anything you do (hordes, dropped zombies, new towns, the report) is a message to the worker; hordes and dropped zombies are still queued as recorded actions, so replays stay exact. If a browser won't start the worker, the same host runs on the main thread instead. A new screen feature needs its data added to the snapshot.

Drawing uses PixiJS (`src/render/gpu.js`) on the graphics card for the heavy parts: the town picture, windows and barricades, the night, and every townsperson and zombie dot. The few named survivors, cars, street labels and speech bubbles are drawn on the ordinary canvas laid on top (`renderer.js`). If a browser can't start WebGL, `renderer.js` draws everything itself as before. With drawing on the graphics card, the limit on population is now the simulation, not the screen.

## How the simulation works

- **Survivors** have an age, a job tied to a real workplace in town (they go to work while life still seems normal), two personality traits, a hobby and a short bio, plus needs (hunger, thirst, tiredness, fear, health), traits and an inventory. Every few seconds `think()` in `sim/mind.js` scores each option (getting food, arming up, resting, helping a friend…) by need, distance and danger, and picks the best.
- **Relationships** are a trust matrix (`G.R[a][b]`). Sharing, bandaging, rescues and keeping watch raise trust; refusing and stealing lower it. Trust decides who shares, who escorts whom, and who believes a warning.
- **Knowledge and awareness:** nobody learns "the truth" in one go (`src/sim/knowledge.js`). There are five facts about what is going on (the sick are attacking people, a bite makes you sick, they don't feel pain, only a blow to the head stops them, the dead get back up), plus one remedy (see Amputation), and each survivor believes each one from 0 to 100. Seeing things, being bitten and the radio teach facts directly; everyday chat passes them on one at a time. How it lands depends on trust, whether the teller is a professional (medic, ex-copper, police officer) or saw it themselves, how sceptical the listener is, and how many different people have said the same thing. Frightened tellers can garble a fact into a comforting wrong idea ("it's just a fever", "it's drugs", "any blow will do"), which spreads the same way until someone trusted sets them straight or they see the truth. Their overall understanding (`s.aw`, shown as Unaware, Uneasy or Knows the truth) adds up the facts they believe; the practical rules alone are enough to "know" how to survive. The authorities only learn from reports (bites, turnings, hospital admissions, arrests, officers bitten), each with a roll for whether anyone calls it in; a broadcast airs once enough reports pile up, after a random delay, at the next news slot (7:00, 12:00, 18:00 or 22:00). A quiet outbreak means a quiet radio. Most behaviour is gated on understanding; some on single facts (believers in "the head" fight better, believers in "the bite" stop checking on the sick, believers in "just a fever" look after the bitten more). The run report traces who told whom.
- **Civilians** follow a daily routine and drive if they own a car and the trip is long; **police** patrol by car and arrest until they know better.
- **Vehicles** path over road tiles only and keep left. Moving vehicles draw zombies with their noise and can run them down, at a cost to the vehicle. Survivors drive for long trips (their own car, or any car once they know the truth), and when town gets too dangerous a household piles into a car and evacuates to a farm. Warehouse trucks make delivery runs until the third radio broadcast.
- **Map:** 400 × 256 tiles (about 4.7 times the old town), starting zoomed in on the market square. Zoom with + / − or the mouse wheel, drag to pan; selecting a survivor while zoomed follows them.
- **Town generation:** the river and railway go down first, then main roads wind out from the market square, with a partial ring road and roundabouts. Big landmarks claim land next, then a second shopping parade (shops, a pub, a chemist, a health centre) grows round a little square on a main road out on the edge of town. Side streets and estates grow off the roads (spaced so two rows of houses fit back to back), corner shops are dotted along them, and houses are built wherever a footprint fits facing a road (terraces near the centre, semis, then detached). Out along the country road are two villages (the bigger one has a church), farms down lanes and Hollow Farm at the far end. How much of everything gets grown scales with the map size (`SCALE` in `src/world/generate.js`).
- **Who lives where:** 1,000 townsfolk by default. Survivors' households live among the homes nearest the centre (`RULES.start.survivorHomesPer`) so they still cross paths, and townsfolk fill homes outwards from the centre at about 3.5 to a home (`RULES.start.townsfolkPerHome`).
- **Sleep:** everyone has a sleep habit as well as their traits (`src/sim/sleep.js`, `RULES.sleep`): sleeps well, light sleeper, heavy sleeper, night owl, early riser, or up in the night for the loo. Sleepers don't wake just because one of the dead is near: each second there's a small chance, higher the closer it is, much higher for light sleepers, lower for heavy sleepers and the worn out, higher for the well rested. Being bitten, a scream, a gunshot or breaking glass close by always wakes them.
- **When family turn:** seeing someone you love on their feet after death, disbelief lasts far longer than for a stranger (up to about an in-game hour), and people try something by who they are (`tryWhat()` in `src/sim/encounters.js`): the brave and the trained hold them down (risking a bite), people indoors with them get out and wedge the door shut on them, the frightened ring 999 (a report towards the radio), the rest plead with them.
- **Sounds and hordes:** noisy things carry (`src/sim/sounds.js`, `RULES.sounds.reach`): chatting a few tiles, a scream further, breaking in or smashing glass further still, a gunshot furthest. The dead inside the reach head for where it came from until they get there or lose interest; moving cars draw them too. Each of the dead has its own pull towards the others: when one stops swaying and shuffles on, a strong herder heads for the dead it can see, so they bunch into hordes over time, weak ones wander off, and some never join. One that sees someone moans and the dead nearby follow it. A survivor who is alone, frightened and hears another survivor (voices, a scream, a gunshot) nearby may make for that building to find them.
- **Windows:** sight passes through glass but not closed curtains or three planks. Zombies that have seen someone smash the glass (the noise turns nearby zombies), broken windows become ways in and out, survivors close curtains when they settle down and board windows up once their doors are done, and gunshots make noise too.
- **Floor plans:** homes are laid out from the front door, which faces the road (`src/world/floorplan.js`). Semis, detached houses and farmhouses have a hallway from the front door to the back: the living room at the front and the kitchen behind it, with the back door to the garden, on one side; the bedrooms with the bathroom between them on the other. Terraces near the centre are narrow and deep: the front door opens into the living room, which leads to the kitchen (with a side door to the yard) and the back bedroom with a small bathroom. The map is one storey, so bedrooms stand in for upstairs. Each room gets furniture to suit it (`src/world/furnish.js`). Homes are bigger than before, so there are fewer of them on the current map until the bigger town (Session 6).
- **Dragged down:** not every attack is just a bite (`src/sim/mauling.js`, `RULES.mauling`). When two or more of the dead are on a named survivor, an attack can become a grab: they're pinned, screaming, and each second may be torn apart (more likely the more there are), bitten as they wrench free, or fight free. One zombie is enough to hold someone frail (68 or older, or a child once there are children). Family who hear the scream come running, friends and anyone they trust who see it may run in, and even a stranger sometimes does; rescuers pull the dead off one by one (faster with a gun), may be bitten doing it, or have to give up. Anyone close who hung back is remembered for it if the victim lives. The report lists every grab under "DRAGGED DOWN". Light-detail townsfolk are not grabbed and don't run in.
- **Home life:** at home people sleep in beds, lounge on sofas (which eases fear), sit at tables, potter in the kitchen, watch the street from a window, read and wash, especially in the evening. Civilians do the same at home and use desks, counters and pews at work.
- **Performance (see ROADMAP Sessions 6, 7 and 36 for scaling to 7,500):** walking townsfolk, police and the feverish use shared route maps (flow fields, `flowTo()` / `flowStep()` in `src/sim/movement.js`). Each shared destination gets one map, built the first time anyone heads there, and people walk downhill on it. Homes are too many for a map each, so all the homes in a 32 × 32 block share one district map that leads to their doors; within 10 tiles of the house a short search finds the way in. Inside a building they use a short local search (`spotIn()`, also in `movement.js`). Zombies and townsfolk look around on every third tick, staggered, and keep tracking what they last saw in between (`sense()`, also in `movement.js`). In Chrome, 1,000 people run at 50fps at 16× and 31fps at 32×; before this change it was 22fps and 7fps.
- **Looks and names:** everyone has a look and every townsperson has a name (`src/sim/looks.js`, lists in `src/sim/name-lists.js`, numbers in `RULES.looks`). Townsfolk are grouped into households by home (blocks of flats hold several); each household gets a family background, which picks a shared surname, first names by generation (grandparents are Margarets and Harolds, children Islas and Alfies), skin tones and hair colours. Sometimes a couple come from two backgrounds and their children are a mix. Hair greys with age; some older men are bald and some elderly people walk with a stick. Named survivors keep their names and look like their surname; officers wear uniform; the dead that shamble in from outside have no name. All of it comes from a generator of its own seeded from the run seed, so it never changes what happens and the same run always has the same people. The log uses the names: "holing up at the Timber yard with Tom, Dave Hollis, Priya Shah and 3 others". Light-detail townsfolk: looks and names are set once at the start and never change, so being light makes no difference.
- **Little people:** zoomed in, everyone is drawn as a small standing figure instead of a dot (`src/render/figures.js`): children small, the elderly shorter and stooped, with their own skin tone, hair and clothes; officers in a hi-vis vest and cap; the sick on an orange ring; named survivors on a ring in their colour; the dead greenish and grimy with their arms out. Zoom further in and names appear under everyone. Hover over (or tap) anyone to see their name, age, where they live and where they work.
- **Furniture and what's in it:** furniture is drawn as clean shapes rather than blocks (`src/render/furniture.js`): beds with pillows and duvets, sofas and armchairs, tables with chairs, fridges, counters, wardrobes, bookshelves, baths, shop shelving, pallets, pews. Each cupboard, fridge or shelf that still holds something shows small icons for what's in it (a tin for food, a bottle for drink, a first-aid box, a bat for weapons, a hammer for tools, cartridges, a jumper, a book, a red fuel can), and they disappear as the place is picked clean. The screen gets what each container holds now and then in the snapshot; nothing about it changes the simulation. Light-detail townsfolk carry nothing and don't search, so this doesn't touch them.
- **Run report:** every notable action is recorded as a tagged event (`G.events`), the population is sampled hourly (`G.hist`), and `buildReport()` turns these into the report shown in the app, or printed by `npm run sim`.
- **Time:** one in-game day is 600 real seconds at 1× (`DAY` in `core.js`), so an hour lasts 25 seconds and a walk across a neighbourhood takes a realistic slice of the day. Anything paced per day (hunger, thirst, tiredness, sleep, infection, crops) is scaled by `TS = DAY / 60`, so changing the day length changes how much people get done in a day without changing the balance. Speeds run from 1× to 64×, all set through `setSpeed()` in `ui/ui.js`, which director mode can call later.
- **Routines:** most townsfolk work at one of the five workplaces nearest home, spend evenings at one of the three nearest pubs, shops or other haunts (anywhere in town if they have a car), and only eat lunch at the mall food court if they work nearby. Anyone with a car drives for longer trips.
- **Falling ill:** someone with the fever picks a plan that fits who they are (`src/sim/sickness.js`): stubborn people mostly go to bed at home, others walk to the GP surgery (which may send them on to hospital, and may ring it in), and people who put their own survival first may take themselves to A&E. Family who want to take a stubborn patient to hospital have to talk them round, which takes a persuasive person. Feverish townsfolk pick a plan by chance. Every survivor now has stubbornness and persuasion (1 to 10). Numbers in `RULES.sickness`.
- **Amputation:** a bite on an arm or a leg can be cut away, but only within about two in-game hours of the bite, so a hidden bite is usually too late (`src/sim/amputation.js`). Nobody knows it works at first: "cutting off a bitten limb can save them" is a fact like the others, and a Medic who knows a bite makes you sick may work it out. A false remedy, "burning a bite clean stops the fever", can come first, from frightened people or a garbled retelling. A survivor close to a bitten friend or family member acts on whichever they believe: they may freeze (which the patient remembers), the patient has to agree (persuasion against stubbornness), and the cut works more often for a Medic, with bandages and at the hospital or GP surgery. Otherwise the patient bleeds to death and rises. Done too late, they live through it and turn anyway. When the hour they'd have turned passes, everyone around them sees it worked, and the word spreads; the final radio broadcast says so too. Survivors keep it: a lost leg means slow walking and no running, a lost arm means poor shooting and no driving. The survivor file shows it and the report lists every attempt. Numbers in `RULES.amputation`.
- **Holing up:** every survivor has a haven, their bolt hole, which starts as home (`src/sim/holing-up.js`). Once things are bad for them (uneasy or worse, and they've seen the dead lately or are badly frightened) they weigh up the trip back: the dead along the way and around it, the dark and the distance. If it looks too risky they stay in whatever safe building they're in, with whoever is there, and rest, keep watch and board up there instead. Caught outside, they get indoors nearby. People sheltering together grow closer, so new groups form that aren't family. While things are bad, supply runs stay close to the haven, and nobody wanders about outside. Once the streets have been quiet for a while and it's daylight, they head home. Numbers in `RULES.holeUp`.
- **Grudges and scarcity:** once people know things are badly wrong, food matters more (`src/sim/grudges.js`): they ration what they have rather than pop out for more, share less when frightened, and the hungry steal more readily, even from someone asleep. New moments to remember: knocking at a survivor's door when caught outside and being let in or shut out, and someone taking the last of the food while others watch. Grudges now show: nobody opens the door to someone they hold a grudge against, people warn those who trust them off whoever wronged them, they won't run to help or cover someone they hold a grudge against, and the log says what they remember when they meet again ("Hannah remembers Tom shutting the door on them."). Numbers in `RULES.grudges`.
- **Homes are private:** `access()` in `src/sim/movement.js` decides how someone gets into a home: their own key, being let in by a survivor household that trusts them (65+), or breaking in. Survivors only break in once things have fallen apart for them (they are at least uneasy) and only into homes with no living townsfolk left; occupied break-ins come with the character model (Session 9). A break-in makes noise and is logged. Route searches and route maps treat other people's homes as walls, so nobody cuts through a neighbour's house. Other buildings (shops, pubs, the leisure centre...) aren't shortcuts either: routes only pass through the building someone is leaving, the one they're heading to, and the shopping centre walkway, unless one of the dead is within `RULES.walking.chasedWithin` tiles, when any open building will do. Light-detail people don't walk, so it doesn't touch them. Farmhouses are homes, so farmhands now work in the barns and fields.
- **How the outbreak starts:** one of the named survivors, from a household of two or more, wakes up at home with a fever, goes back to bed and turns in the small hours, among their sleeping family. They start selected, so you can follow them, and their family may sit with them or take them to hospital. Raising "Infected at the start" adds feverish townsfolk too. Until it has bitten someone, patient zero gets back up if it's put down, so a run can't end before it starts. Zombies with nothing to chase mostly stand and sway, and their bites come every few seconds rather than every moment.

## Your home town

Runs start in your home town by default (town seed 3, the one with the lake, until you save another). "Save this town" makes the town you're watching your home town; "Runs start in" switches between your home town and a new town each run. Both are remembered in this browser. "New town" still generates a fresh one, and "Restart" replays the same town with a new run. Every town has a name and street names (from `src/world/town-names.js`, picked with a generator of their own so the names never change the layout or a run); street names show on the map when you zoom in, and the town's name is on the map, in the report and at the top of the copied report.

## Full and light detail

Most townsfolk, most of the time, are nowhere near anything that could change a story, so they run in **light detail** (`src/sim/detail.js`, `RULES.detail`). Every 2 seconds the map is marked around every named survivor, zombie, sick person, police officer and moving car; any healthy townsperson more than about 20 tiles from all of them goes light. A light-detail person is settled somewhere (home, work, the pub): they don't look around or use furniture. When their timetable (`civWhere`) says it's time to be somewhere else they switch back to full detail and walk there, so nobody hops across the map. They're left out of the spatial grid, so nothing can see, hear or talk to them. The moment anything comes within range they switch back to full detail where they stand and carry on. Only the simulation decides who is light, never the camera, so seeded runs replay exactly.

How a new system should treat light-detail people:

- **Reaches them:** anything that doesn't need them to be near someone, such as the radio, rumours, phone calls, awareness, hours passing, getting sick from an old bite (a sick person is always full detail).
- **Doesn't reach them:** anything that needs seeing, hearing, walking or touching: scavenging, fights, conversations, sounds, furniture, cars, being grabbed. These only happen near a survivor or zombie, where everyone is full detail anyway.
- **Knocking at the door:** a survivor knocking is right there, so the household is already full detail and answers as normal.
- **New ranges:** keep `RULES.detail.near` above every sight, hearing and talking range, or people could be out of the grid while still within someone's reach.

## Ideas for next steps

- Refuelling at the petrol station
- Isometric rendering (swap `render/` without touching `sim/`)
- Save and load a run (serialise `G`)
- Seeded random numbers for reproducible towns
- Unit tests for `sim/` with Vitest
