# Stratagem

A turn-based 4X strategy game for the browser, set in Western Europe from 1400 AD, or from 500 BC, to the Space Age.
Pick one of eight great powers, then explore, expand, exploit and exterminate against computer-controlled rivals and 29 independent states.

## Play

You need Node.js 20.19+ or 22.12+ (Vite 8's minimum).

```sh
npm install
npm run dev        # then open http://localhost:5173
```

The game opens at the main menu. New to the game? Choose **Tutorial**. It starts a game as France on easy, and a coach card teaches the game in 22 steps over seven chapters. **The basics:** the map, the top bar, and reading the land and its resources. **Knowledge:** choosing research and setting a research goal. **Your cities:** opening a city, how growth, production and borders work, choosing builds, and city focus. **Units:** exploring, fortifying and ending the turn. **Growing the realm:** founding a second city on a marked site, strategic and luxury resources, the Empire screen, and gold and upkeep. **War and peace:** combat odds and modifiers, healing, diplomacy, taking cities, and faith. **The long game:** eras, wonders, disasters and the ways to win. Each task step moves on by itself once you've done it; the others explain and wait for Next. You can skip a step, go back, or close the coach at any time.

For the full rules, open **Game Guide** from the main menu or the Help screen (it's `guide.html` next to the game). It covers every system in detail: realms and leaders, terrain, cities, research, combat, faith, diplomacy, super weapons and the space race. Its tables of techs, units, buildings and wonders are generated from the game's data, so they always match the rules.

Otherwise, choose **New Game**, pick a start era and a realm, and set the options:

| Option | Effect |
| --- | --- |
| Start era | *Medieval* (the default) starts in 1400 AD with the kingdoms of late medieval Europe. *Classical* starts in 500 BC with Rome, Carthage and the peoples of antiquity, and plays on through the Middle Ages to 2050 (see below). |
| Difficulty | Changes AI yields and natural disasters. Easy: AI cities produce 85% of normal yields, and disasters come half as often and strike more lightly. Hard: AI cities produce 125%, each AI power starts with an extra Levy and Settler, AIs are a little keener to attack you, and disasters come 1.6× as often and strike 1.4× as hard. |
| Map | *Known world* (the default) starts with the whole map charted. *Unexplored* starts it hidden. |
| Seed | Leave blank for a random game. Enter a number to get the same map and starting positions every time. |

Click **Begin the reign**. You start in your historical capital with two Levies, a Scout and a Settler. First choose a research path (`T`), then a build for your capital (click it twice), then press `Enter` to end the turn. The **End Turn** button in the bottom-right always names the next thing that needs attention.

### Building and hosting

```sh
npm run build      # type-checks, then writes a static site to dist/
npm run preview    # serves dist/ at http://localhost:4173
```

`dist/` uses relative paths, so any static web server can host it, at any path. It has to be **served over HTTP**: opening `dist/index.html` straight from disk (`file://`) shows a blank page, because browsers block module scripts there.

### Playing on a phone

The game plays in a phone's browser, by touch, upright or on its side (see Controls below). Hosted over **HTTPS** (or on `localhost`), the built site is also an installable app:

- **Install it.** On Android, open the site in Chrome and choose **Install app** (or **Add to Home screen**) from the menu. On an iPhone or iPad, open it in Safari, tap **Share**, then **Add to Home Screen**. It opens full screen, with its own icon.
- **Offline.** After the first visit, a service worker keeps every file of the game on the device, so it starts and plays with no connection, the game guide included.
- **Updates.** When you deploy a new build, a game that is open keeps the version it started with. The new one takes over once every open copy of the game has been closed.
- **Saves** stay on the device. On an iPhone or iPad, the home-screen app keeps its own storage, apart from Safari's, so games saved in one don't appear in the other.

`npm run dev` doesn't install the service worker, so it never serves stale files while you work; `npm run preview` does.

## The game

- **Map.** About 4,600 hexes (58 × 80, each about 40 km across), generated from real geography: coastlines from Ireland to the Balkans and Tunis, the Alps, Pyrenees and Apennines, 26 rivers (they act as roads and add gold), forests, marshes and resources. New cities take the name of the nearest real town.
- **Developing resources.** Buildings add to the resource tiles their city works: Granary on wheat and cattle, Harbor on fish, Market on luxuries, Workshop on iron and horses, Factory on iron, Supermarket on wheat, cattle and fish. The build list says how many such tiles the city has.
- **Luxuries.** Wine, Furs, Silver, Salt and Olives: each kind inside your borders adds +5% gold in every city and +1 culture in your capital, so variety pays and a second vineyard adds only its own tile. The Empire screen shows what you hold and what is still to find, and the AI settles toward kinds it lacks.
- **Strategic resources.** Iron and Horses are needed to train units: mounted units need Horses inside your borders, and swordsmen, legions, men-at-arms and cannon need Iron. Every great power has both within 3 tiles of its capital, so borders or a second city bring them in; lose the land and you can train no more. The city panel names what you're missing, a realm without Iron still gets trebuchets, and the AI settles toward sources it lacks.
- **Nations.** England, France, Castile, Portugal, the Holy Roman Empire, Burgundy, Venice and the Kalmar Union. Each starts at its historical capital with its own trait and starting tech, and is led by a representative historic figure, whose portrait appears on the realm selection screen and in diplomacy: Elizabeth I, Louis XIV, Isabella I, Henry the Navigator, Charles V, Philip the Good, Doge Francesco Foscari and Margaret I. Scotland, Aragon, the Papal States, the Hanseatic League, the Hafsids and two dozen more are independent states you can conquer.
- **Economy.** Each citizen works one tile within two hexes of its city, on land the city has claimed. Cities pick the tiles themselves, guided by a focus you set in the city panel (balanced, food, production or gold), and give up output for food rather than starve when they can. Opening a city outlines its worked tiles on the map and shows each tile's yields. Cities grow on food, build with production, earn gold and science, and push their borders out with culture. Gold pays unit and building upkeep and can rush-buy production.
- **Research.** 51 technologies (57 in a classical game) over eleven eras: from Pottery through the Ancient, Classical and Medieval eras, the Renaissance, the Reformation and the Enlightenment (reached around turn 140 in an all-AI game), then the Industrial, Modern, Atomic and Information eras to the Space Age (Space Flight, Satellites, Robotics, Fusion), reached around turn 280–300. Satellites chart the whole map. On the research screen (`T`), click an available technology to study it, or a locked one to make it your **goal**: research then picks each step on the way by itself, and the screen numbers the path. Hover a technology to light up everything it still needs and what it leads to. Each city beyond your fourth makes research 4% more expensive. Technologies unlock 27 units, 26 buildings, 14 world wonders and 4 national projects:
  - **Units.** Each line is replaced by its successor: Levy → Spearman → Pikeman (or Swordsman → Man-at-Arms) → Musketeer → Rifleman → Infantry → Mechanized Infantry; Horseman → Knight → Cuirassier → Cavalry → Tank → Modern Armor; Archer → Crossbowman → Gatling Gun → Machine Gun; Catapult → Trebuchet → Cannon → Artillery → Rocket Artillery (range 3). Plus Scouts, Settlers and Missionaries.
  - **Modern buildings.** Public School, Factory, Railway Station, Hospital, Power Plant, Stock Exchange, Broadcast Tower, Supermarket, Research Lab, Nuclear Plant and Spaceport.
  - **Wonders.** From Cluny Abbey, Notre-Dame and the Medici Bank to the Royal Society, Crystal Palace, Eiffel Tower, Curie Institute, CERN and the International Space Station.
  - **National projects.** Built once per realm and kept even if the city falls: the Manhattan Project, the Apollo Program and the colony ship's three parts.
- **Super weapons.** With Nuclear Fission, the Manhattan Project develops the bomb. After that, cities can build **Atomic Bombs** (range 10, blast radius 1) and, with Rocketry, **Nuclear Missiles** (range 24, blast radius 2). A weapon waits in its city until you select it, press `L` and click a target; the blast is previewed in red, and you confirm the launch.
  - Every unit in the blast dies, yours included. Cities lose most of their people (60% at ground zero) and many buildings.
  - Land in the blast is left in fallout and yields nothing for 20 turns.
  - Striking a realm you are at peace with means war (not allowed during a peace treaty), and AIs are readier to make war on any realm that has used the bomb.
  - A **Missile Shield** (Satellites) shoots down 3 in 4 strikes aimed within 3 tiles of its city.
  - AIs develop the bomb once a rival has it or they are at war with a great power, keep up to two weapons, and launch at most one every 5 turns. They only strike great powers they've been at war with for a while, never where the blast would hit their own cities or drag in another great power, and more readily when they are losing.
- **War.** Combat strength takes terrain, fortification, walls, veterancy and unit matchups into account. Pikes beat horse, and siege engines double against cities. Archers and siege engines shoot two tiles without retaliation. After each of your fights, what it cost each side rises over the map. To capture a city, kill every defender, then move a melee or mounted unit in. With Sailing, units can embark onto coastal waters, and with Navigation onto the open ocean.
- **Faith.** Every city follows Catholicism (+2 culture), Islam (+2 science) or, once the first great power learns Printing Press and starts the Reformation in its capital, Protestantism (+2 gold). Your state religion is your capital's; cities of another faith are in dissent (−20% production) and resist longer when conquered. Cities press their faith on others within 6 tiles, more so when large or with a Temple, Cluny Abbey, Notre-Dame or El Escorial, and a city that is outweighed converts. Rome and Tunis are holy cities: +3 gold, +2 culture, extra pressure, and they never convert. With Theology, cities train **Missionaries**, which convert a city of another faith next to them at once (`P`). AIs are readier to make war on realms of another faith.
- **The classical start.** Choose *Classical* to begin in 500 BC with eight powers of antiquity: Rome (Julius Caesar), Carthage (Hannibal Barca), Syracuse (Hieron II), the Gallic Confederacy (Vercingetorix), the Iceni (Boudica), the Marcomanni (Maroboduus), Numidia (Masinissa) and Illyria (Teuta), among 29 independent peoples from the Etruscans and Massalia to the Celtiberians and the Suiones.
  - **Calendar.** Turns cover 20 years until 1460 AD, then 5 until 1760, then 2, so the tech tree keeps roughly to history (all-AI games reach the Medieval era around 400 AD, the Renaissance around 1450 and the Space Age around 1990), and the last of 303 turns ends in 2050.
  - **Content of antiquity.** Six techs exist only in classical games (Mysticism, The Wheel, Philosophy, Construction, Discipline, Monotheism) and tie into the tree there (Construction leads to Engineering, Discipline to Feudalism, Monotheism to Theology). They bring the War Chariot and the Legion, the Shrine and the Amphitheatre, and six wonders: Stonehenge, the Tower of Hercules, the Pont du Gard, the Pantheon, the Colosseum and Hadrian's Wall.
  - **The old gods.** Realms start with Hellenism, the Punic faith, Druidism or Germanic paganism, with holy cities at Cumae, Gadir, Cenabum and Uppsala. The first great power to learn Monotheism founds Catholicism, and the first to learn Theology founds Islam. Then the old faiths wane (half pressure), and a realm of the old gods that learns a world faith's founding tech converts to it.
  - **Ancient names.** New cities take the ancient name of the nearest town that had one (Lutetia, Londinium, Lugdunum…).
  - The era names in the tech tree follow history in both starts: Ancient, Classical, Medieval, then the Renaissance onwards. A medieval game plays exactly as before: none of the classical content exists in it.
- **Natural disasters.** From turn 20, disasters can strike any realm, AI or human. At most one hits a city per turn, and a disaster never destroys a city.
  - *Plague* and *famine* cost people. Aqueducts and Hospitals make plague rarer; Granaries and Supermarkets do the same for famine.
  - *Floods* hit cities by rivers: the nearby river land grows no food for a few turns.
  - *Earthquakes* strike the seismic south (Italy, the Balkans, southern Iberia, North Africa). They bring down walls and buildings, but never wonders.
  - *Eruptions* of Vesuvius and Etna bury nearby units and leave land under ash, which yields nothing for a while.
  - *Storms* batter units at sea, and can sink weak ones.

  How often disasters come, and how hard they strike, scales with difficulty: ×0.5 and ×0.6 on Easy, ×1.6 and ×1.4 on Hard. The map marks flooded and ash-covered land, and each disaster that hits you plays its own sound.
- **Diplomacy.** Declare war, sue for peace, and accept or reject AI peace offers. Peace treaties last at least 10 turns.
- **Victory.** There are four ways to win:
  - Conquest: be the last great power standing.
  - Domination: hold every great power's original capital.
  - Space: with Space Flight, build the Apollo Program, then a Spaceport (needs a Factory), then the colony ship's Launch Booster (Space Flight), Orbital Habitat (Robotics) and Fusion Drive (Fusion) in Spaceport cities. The ship launches when the last part is done and lands 10 turns later; the first to land wins. If your capital falls during the flight, the ship is lost and its parts must be built again.
  - Score: have the highest score when turn 325 ends (2050 AD). Score is 8 per city, 3 per population, 5 per tech, 20 per wonder and 1 per 4 tiles of territory.

  You are eliminated, and lose, when your last city falls. Units alone don't keep you in the game.
- **Interface.** Dark slate panels in bronze frames. A resource ribbon runs along the top (science, gold, culture, cities and citizens, state religion, the turn and year, and the screens). The research ring is in the top-left, notifications of the other realms' turns run down the right edge, the unit panel with the unit's portrait sits in the bottom-left, and the turn button, minimap and chronicle (the event log) are in the bottom-right. On a phone, upright or on its side, the ribbon slims to one line with the screens (and the Chronicle) under ☰, the minimap folds away beside the turn button, the city panel slides up from the bottom as a sheet, and the research, diplomacy, empire and help screens fill the display. Notches and rounded corners are kept clear.
- **Sound.** Every action and event has its own sound effect, synthesized in the browser as it plays (there are no audio files). Units march, gallop, row or rumble as they move, and fight with blades, arrows, catapults, muskets, cannon, machine guns or rockets by type. Founding and capturing cities, discoveries, wonders, war, peace, conversions and nuclear strikes each have a cue. After a turn, the three most important events of the other realms' turns play in order, or a bell if nothing happened. Mute with the speaker button in the top bar or `M`. The setting is kept in `localStorage`.
- **Music.** An original orchestral score, composed in the browser as you play (there are no audio files here either). Each piece is written from a seed: an introduction, a theme, a contrasting middle, the theme again more fully scored, and a coda, in a mode and with instruments that suit your era. Antiquity has flute, lyre, choir and a drone. The Middle Ages bring recorder, lute and frame drum, the Renaissance strings and harpsichord, the Industrial era romantic strings and horns, the modern eras piano, and the Space Age bells and choir. At war the music turns minor and faster, with timpani and drums. The main menu has its own theme.
- **National music.** Each great power's music is played in the manner of its people: the era sets the form and the orchestra, the realm brings its modes, folk instruments, rhythms, ornaments and drums, the more of them the further back in time. Castile has the guitar, castanets and the Phrygian mode with its Andalusian cadence; Portugal the trembling guitarra and the adufe; France oboes, harpsichord, minuets and trills; England recorder, lute and viols in galliard time; the Empire chorales for organ and brass; Burgundy shawms, sackbuts and harp; Venice mandolins and antiphonal brass in a barcarolle's lilt; the Kalmar Union the fiddle, the polska and the lur. In antiquity Rome marches to cornu and water organ; Carthage and Numidia play double pipes, lutes and frame drums in the Levantine and desert modes; Syracuse and Illyria the aulos and kithara or the zurla and gajda in five-beat time; the Gauls and Iceni harp, whistle and pipes in gapped Celtic scales; the Marcomanni lur horns and war drums. On the realm screen the theme follows the realm you pick, with a line on its music; a game won or lost ends on your people's theme. Pieces rest between each other, as in a concert. The sound stops while the page is hidden (another tab or app, or a locked phone) and goes on from the same bar when you return. Toggle music with the note button in the top bar or `Shift`+`M`. **Options** in the menu sets the music and effects volumes separately; the settings are kept in `localStorage`.
- **Saves.** The game autosaves each time you end a turn. The menu has **Continue** (the autosave) and three manual save slots. Saves are kept in the browser's `localStorage` under keys starting with `stratagem:`, so they stay with that browser and site.

### Controls

| Input | Action |
| --- | --- |
| Left-click | Select a unit or city. Click a city twice to open it. |
| Right-click, or left-click empty ground with a unit selected | Move or attack. Hover to preview the path and combat odds. |
| Tap (touch screen) | Select a unit or city; tap a city twice to open it. With a unit selected, tap a tile to preview the path or the combat odds, then tap it again to move or attack. |
| Hold (touch screen) | Inspect a tile. With a unit selected, preview a move there, even onto your own units or into your city, then tap to go. |
| Drag (one finger, or two while pinching), or arrow keys | Pan |
| Wheel, pinch, or `+` / `−` | Zoom |
| Minimap, notification or chronicle entry | Click to jump there (right-click a notification to dismiss it) |
| `Space` / `N` | Next unit |
| `F` / `S` / `B` | Fortify / sleep / found city |
| `P` | Preach (Missionary) |
| `L` | Launch (Atomic Bomb or Nuclear Missile), then click a target |
| `C` | Centre on the selected unit |
| `Del` / `Backspace` | Disband |
| `Enter` | End turn |
| `T` / `D` / `E` / `H` (or `?`) | Research / diplomacy / empire / help |
| `M` | Sound effects on / off |
| `Shift`+`M` | Music on / off |
| `Esc` | Close the city panel, then deselect, then open the menu |

## Development

```sh
npm test           # unit tests plus a full all-AI game (up to 200 turns of the 325) with invariant checks
npm run bot        # a bot plays the human realm through whole games in both eras (a few minutes)
npm run typecheck
```

**Bot player.** `src/core/bot/` holds a bot that plays the human's realm with the same commands the interface gives a person: research and research goals, builds, city focus, buying, multi-turn moves, attacks, founding cities, preaching, answering peace offers and declaring war. `playThrough()` plays a game with it against the AI. After every turn it checks the rules that must always hold (`invariantProblems()`), and it saves and reloads along the way. `npm test` plays 90 turns; `npm run bot` plays five whole games and prints a line for each. In the browser, open `/?autoplay=325&nation=england&seed=7` (optionally with `&era=classical`), or call `stratagem.autoplay(50)` in a game: the bot plays through the real interface, which draws every turn, and reports rule breaks and errors in the console. Its turns are not autosaved, so your own autosave is safe.

To save that all-AI game's timeline and war log to a file, set `STRATAGEM_SIM_OUT=/path/to/out.txt` when you run `npm test`. In the browser, `window.stratagem` holds the running `App`, and `window.stratagem.game` the current `Game`, for poking at from the console.

```
index.html           page shell: map canvas, HUD and <dialog>s
guide.html           the game guide (a second page of the site)
public/              the app manifest and icons, copied into the build as they are
build/pwa.ts         Vite plugin: writes the service worker (sw-template.js) that keeps the build offline
src/main.ts          entry point: wires the menu to createGame()
src/core/            pure game logic: no DOM, runs headless
  era.ts             the two start eras (1400 AD, 500 BC) and their calendars
  hex.ts             hex grid maths (pointy-top, odd-r offset)
  rng.ts             seeded PRNG and noise
  map/geography.ts   Western Europe in lon/lat: coasts, ranges, rivers, towns
  map/mapgen.ts      rasterises geography onto the hex grid
  data/              terrain, units, buildings, techs, nations, religions
  rules/             movement + A*, combat, city economy, religion, space race, nuclear weapons, natural disasters
  game.ts            Game: state, caches, actions, turn cycle, victory
  setup.ts           new-game creation
  ai/ai.ts           computer players
  bot/               a bot for the human seat, rule checks and whole-game playthroughs (testing)
src/ui/
  app.ts             App: input, HUD, selection, city panel, turn flow
  input-mode.ts      mouse or touch: which the player uses, for the wording of hints
  sfx/               sound effects: which cue goes with what (cues.ts), Web Audio synthesis (synth.ts)
  music/             the soundtrack: composer (score.ts), the realms' musical cultures (cultures.ts), synthesized orchestra and folk instruments (instruments.ts), player (player.ts)
  renderer.ts        canvas map and minimap drawing
  hud/icons.ts       SVG yield and stat icons for the HUD
  render/            terrain textures, flat icons, faith badges, leader portraits
                     (SVG), and three/: 3D models
                     (three.js, loaded lazily) baked into sprites for the map
  dialogs.ts         menu, new game, research, diplomacy, empire, help, game over
  tutorial.ts        the guided first game's coach card and its steps
  storage.ts         localStorage save slots
  styles.css
src/guide/           the guide's tables (built from src/core data), sorting, scrollspy
tests/               Vitest: map, rules, full AI-vs-AI simulation
```
