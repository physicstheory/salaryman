# CLAUDE.md: instructions for Claude (same rules as AGENTS.md, which ChatGPT/Codex reads)

## Mandatory: the AAA gate before every push

1. Once per clone, run `sh Tools/qa/install-hook.sh`. It turns on the pre-push hook and installs Pillow and numpy.
2. Before you push, run `python3 Tools/qa/aaa_gate.py`.
3. If it prints **FAIL**, do every numbered instruction it gives (texture bare primitives, fix characters, add street detail...), run it again, and push only once it prints **PASS**.
4. Never bypass it. That means no `--no-verify`, no lowering numbers in `Tools/qa/rules.json`, no new entries in `Tools/qa/baseline.json`, and no fake `// aaa-ok:` waivers. CI runs the same gate and blocks the build.

Full rules: `docs/AAA_GATE.md`.

## Art direction (Duncan, 2026-11-01)

Hyper-realistic world and hyper-realistic characters. No anime or toon assets. Every surface uses full PBR: base colour, normal and roughness/ORM maps.

**Clay (Duncan, 2027-01-01):** "the whole game should have a distinctive clay like feel to it", under realistic light. Models and textures are still made to the rules above; `Web/game/clay.js` turns every lit surface to clay by rewriting three.js's shader chunks once at load (soft matte colour, thumb dents, fingerprints), and `Web/game/nextgen.js` presses the edges and does the street lamps' real light and shadows. New lit materials get it for free. A shader that replaces `#include <map_fragment>` or `<normal_fragment_maps>` outright loses it; one that must stay glossy (water) starts its fragment shader with `#define CLAY_OFF`. Check: `node Game/tools/clay-test.mjs`. Off: `?clay=0`.

## Performance engine (stutter / 60 fps)

`Engine/src/perf/Performance.js` (frame pacer, hitch profiler, per-frame budgets, governor) and `Web/game/perf-hook.js` (the game side). Frames are paced to whole screen refreshes (144 Hz runs at a steady 72), deferrable work asks `KONTO_PERF.budget(name, ms)`, background work waits on `KONTO_PERF.idle()`, and the governor only touches resolution and cheap levers, never the tier. New per-frame work that can be spread out should take a budget instead of a fixed ms. Each long frame is blamed (F3 overlay, console `shigoto.perf()`); repeated hitches raise SM-PRF-001. Tests: `node Engine/tools/perf-test.mjs` and `Game/tools/perf-engine-test.mjs`. Off switch `?perf=0`.

## Error codes (SM-...)

The game's error engine (`Web/game/error-engine.js`, plus the "error engine" section of `Game/main.js`) shows codes like `SM-GPU-001-3FA2` with a Copy report button. When Duncan pastes one, look it up in `docs/ERROR_CODES.md` (where to look for each kind) and use the pasted report. Adding a code: add it to the `CODES` table in error-engine.js, then run `node Tools/qa/error-codes.mjs` to regenerate the doc (`--check` verifies it). Test: `node Game/tools/error-engine-test.cjs`.

## Interface (menus, HUD, logo)

The look is `Web/art/ui.css` (loaded last, wins over `interface.css` and module styles) and the behaviour is `Web/game/ui-kit.js`. Everything the game tells the player goes in one tray, bottom left above the minimap: `say()` and `notify()` already land there, other cards use `UIKIT.toast({app,title,body,secs})` or `UIKIT.slot(el)`. Do not float new boxes elsewhere. Only speech (text with a “quote”) is a subtitle. House rules: sentence case, no wide-tracked capitals, no monospace, no glow, no sharp corners. The title, the pause pages and settings are `Web/art/menus.css` + `Web/game/menus.js` (colours are the `--m-*` variables). Duncan, 2027-01-01: keep menus low key, and only the real game world goes behind a menu, never drawn scenery or props. Test: `node Game/tools/menus-test.cjs`. The logo is drawn by `Tools/brand/build_logo.py`; the title face by `Tools/fonts/build_signature_fonts.py`. Test: `node Game/tools/ui-kit-test.cjs`.

## Building exteriors

`Web/game/exteriors.js` (window.EXTERIORS, off `?exteriors=0`) designs every office, shop building, block of flats, civic hall and tower in Tōkonto: `TYPES` and `C` hold the kinds, claddings and colours, `EX.design(b)` gives one building its design (`b.ex`), the far half is worked out per pixel on one box and the near half (`EX.build`) is built in front of it on the same grid. Anything fixed to a wall (signs, units, pipes) reads `b.ex` for its storeys. These walls are not clay (`CLAY_OFF`). Test, in seconds: `node Game/tools/exteriors-test.mjs [picture.png]`.

## Roads and cars

Every car on the island exists for good (`Web/game/living-traffic.js`, window.LIVING): about 7,000 to 12,000 by graphics tier, put out once by `trafficSpawn`, turning from road to road. City streets off the avenues have a lane each way too (`LIVING.streetLanes`, kind "street", off `?streetcars=0`), cars turn at junctions giving way to oncoming ones (`junctionTurns`), and `Web/game/traffic-manners.js` (window.MANNERS, off `?manners=0`) does lane changes, bus stops, taxis and vans at the kerb, steering round parked cars, brake lights and indicators. Near ones drive properly, the rest cheaply, and nothing is ever deleted or created in sight: take a car out with `LIVING.take`, give one back with `LIVING.adopt`, and ask `LIVING.hidden(x, y, z)` before anything appears or goes. New roads must reach `traffic.lanes` before `LIVING.build`. Anything solid that a road could meet goes in `world._roadKeepOut` before the country roads are laid, or is checked with `roadCorridors`. Test both over the whole map: `node Game/tools/living-traffic-test.mjs`.

## Signs (round boards, text that fits)

Every sign is a board with rounded corners and nothing written on it may leave it (Duncan, 2027-01-02). `Web/art/signshape.js` (window.SignShape): `geo(w, h[, d])` instead of a PlaneGeometry or a box, `border(...)` instead of `strokeRect`, `text(g, str, x, y, maxW, px, font)` instead of `fillText`. In `SignFonts`, `text(..., px, maxW, maxH)` and `vertical(..., px, maxW)` shrink by the ink itself. In the station and shop batches, wrap a sign's print in `StationMall.signed(...)` and hang its backing with `B.plate`. Keep lettering 9% in from the ends, and keep the canvas in the board's own proportions. Test: `node Game/tools/signs-test.mjs`, and `--game <folder>` for the city and highways in a running `repl.mjs` started with `INIT=Game/tools/signs-audit.js`.

## Highways and direction signs

`Web/game/highways.js` (window.HIGHWAYS) plans and builds the coastal road, the airport road and their interchange: three lanes each way, 33 m across (`WIDE`, `HIGHWAYS.X(halfWidth)` gives the lane centres; the city's viaduct has the same lanes on 29 m). `planAirport(w)` finds the interchange and the route wherever the airport stands (`ap.roadAt` moves its end), `lay(w)` hands the roads to the traffic, `build(root)` makes the surface, barriers, bridges and lamps, `hold(car, half)` keeps a car inside the barriers. Signs are planned by `planSigns()` from the exits the map really has, in Japanese and English: add a town or ward to `TOWN`/`WARD`/`SPOT` there. Only the 16 nearest are painted at a time; before a photograph call `await HIGHWAYS.settle()`. Off: `?signs=0`. Test, whole map: `node Game/tools/highways-test.mjs`, and then the traffic test.

## The sea

The waves are one set of numbers, worked out in `Engine/src/vehicles/Sea.js` (`TRAINS` = swell and wind waves, `SEA_STATES` = what each weather does, breakers that follow the shore) and used twice: `Web/game/ocean.js` (window.SEA, off `?sea=0`) draws them, `Web/game/boat-hook.js` floats boats on them. The JavaScript sums and `SEA_GLSL` sit side by side and must stay word for word the same. Anything that floats asks `SEA.sea.sample(x, z, out)`; quieter water round a pier or harbour is `SEA.shelter(x, z, radius, 0.3)`; foam on the water uses `SEA.foamMaterial()`. Console: `SEA.force("storm")`, `SEA.force(null)`. Test, in seconds: `node Game/tools/sea-test.mjs [picture folder] [views]`.

The shoreline is `Web/game/shore.js` (window.SHORE, off `?shore=0`): natural beaches are rounded off between the nineteen-metre height samples, drawn six times finer, and `world.sampleHeight` returns that surface. `SHORE.lift`/`horns` and `SHORE.GLSL` are the same sum and must stay so. The sand's look (wet, damp, tide lines, ripples, pebbles, each coast's tone) is `landSand` in countryside.js, and the same again in `TERRAIN_GLSL` in konto.html for the plainer ground: change both. Same test.

## A law-abiding Seiko, and his conscience

Duncan, 2027-01-02: Seiko is a law-abiding citizen; no buying weapons, he can't steal a car, and the story shows his mind and moral decisions degrading through white-collar work. `Web/game/lawful.js` (window.LAWFUL, loaded first, off `?lawful=0`) holds the first part: ask `LAWFUL.on` before adding anything criminal, send anything locked through `LAWFUL.tryCar` or `lockedDoorSound("car"|"bike"|"boat"|"plane")`, and give a drive mission its car with `LAWFUL.poolCar()`. Guns, robberies, boat theft and the yakuza path (`yakuza.js`) are switched off by it, not deleted, and saves keep them. `Web/game/conscience.js` (window.conscience, off `?conscience=0`) holds the second: wear 0 to 100 in `story.career.mind`, five stages, how choices are worded (`sway`), after-work temptations (`ASKS`) and dreams. Endings are still decided by honor. Test: `node Game/tools/lawful-test.mjs`. Probes that need guns open the game with `?lawful=0`.

## The countryside: mountains, plants, dirt tracks, temples

`Web/game/countryside.js` (window.LAND, off `?land=0`) draws all ground outside the towns from 17 photoscans (`Web/art/nature`, `Web/art/terrain`) in two texture arrays, with gullies worked out on the graphics card at load, and grows grass, flowers, ferns, bamboo grass and pampas grass round the camera (`LAND.kinds`, reach per tier in `LAND.reach`; none on low). It is not clay (`CLAY_OFF`). `LAND.plan` runs last in `makeWorld`: it eases cuttings, picks the temple sites, then lays the dirt tracks (`world.tracks`, `world.temples`; `LAND.trackAt(x, z)` is how far the nearest track's middle is, or null). The rise of the hills behind a town is `shoulder()` in `planCity`. `Web/game/temples.js` (window.TEMPLES, off `?temples=0`, dial 5550333) builds five kinds of temple; they must stay off the map until found. Test: `node Game/tools/countryside-test.mjs [repl folder]`. New scans: `Tools/nature` (ask Duncan before running `nature.yml`).

## Talking, eating, street food

`Web/game/talk.js` (people answer; lines in `talk-data.js`, all recorded, so rebuild voices with `Tools/voice/build_voices.py` after changing one), `Web/game/eat.js` (food held and eaten in bites, `vitals.food`, J eats) and `Web/game/yatai.js` (food stalls). `Web/game/actions.js` (window.ACTS) is the list bottom right, as in RDR2: hold Z (L2 / LT) and it shows what he can do with whoever or whatever is in front of him, one button a line (E G B N; square triangle cross circle). Only what is listed can be pressed, and a new choice is a row there, never a prompt elsewhere. A meal is eaten one press at a time (J / R2) and X / circle puts it away. Honor for each deed is the one table in `standing-hook.js`. New food: an entry in `FOOD` and `MAKE` in eat.js. Test: `node Game/tools/talk-eat-test.mjs`. Off: `?talk=0`, `?eat=0`, `?yatai=0`.

## Flying school

`Web/game/flight-school.js` (window.flightSchool, off `?flightschool=0`) puts Sorano Flying School in a hangar at every airfield (at the main airport where `ap.schoolSite` says, by the cargo depot) and is the only way to fly: seven lessons (`LESSONS`), a licence, a jet rating, then hire. Parked airliners are locked and never stolen. Each lesson is `pts` (rings as metres along the runway, to the right, up) and `steps`; `lay()` picks the runway end and side with room, 400 m inside the world's edge. What Arai says must be a whole literal string, `"Arai: “...”"`, so that `python3 Tools/voice/build_voices.py --models <dir> --only Arai` finds it. Look at any lesson: `shigoto.flying()`, cheat FLIGHTSCHOOL. Test, in which a test pilot flies every lesson at every field: `node Game/tools/flight-school-test.mjs` (`ONLY=solo,HMU` for some).

## Stations

`Web/game/station-city.js` (window.StationCity, off `?stationcity=0`) builds Tōkonto Central and every city station as a shopping mall with indoor platforms: `central()` and `city()` lay out rooms from `openShop`, `glazedShop`, `island`, `planter`, and `track`/`platformEdge` for trains. Mizuho keeps the small station in `station-mall.js`. Signs go on the station's own sheet (`P(...)`), shop names on the shops' (`shopSign`). Boarding indoors is `seamless.ride(dest)`. Test: `node Game/tools/station-test.cjs [picture folder] [pattern]` (needs `PLAYWRIGHT=<path>` if it is not installed), which checks that every shop, floor and platform door can be walked to.

## Seiko's rise (office, home, car, suit, watch)

`Web/game/rise.js` (window.RISE, off `?rise=0`) holds the seven stages, one for each rank on the saga's ladder: floor in SOTI Tower, home, company car, suit and tie. Ask `RISE.stage()`; never store a copy. `RISE.sync()` makes the world agree after a promotion, a jump or a load. Rooms are in `rise-rooms.js` (`RISE_ROOMS.office(3..7)`, `.home(key)`), built with `ShopRooms.batch`; the picture outside each window is taken from that floor of the real building. `rise-tower.js` (window.TENJO, off `?tenjo=0`) is Tenjō Residence, whose top floor is his last home. Suit cloth: `python3 Tools/characters/build_rise_suits.py`; ties are painted in `rise.js` (`TIES`). Watches belong to `luxury.js` (`GIFTS.soti`). Look at a stage without playing: `RISE.show(1..7)`. Test: `node Game/tools/rise-test.mjs` (or give it the folder of a running `repl.mjs`).

## Airport

`Web/game/airport-city.js` (window.AirportCity) builds the inside of Tōkonto Airport (three terminals: arrivals, departures, flight deck, platforms, gate concourses), `airport-grounds.js` the outside (folded crane-wing roofs, forecourt, ring road, avenue, car parks P1 to P4, tower, cargo depot) and `airport-line.js` the train from the city stations. Everything outside is laid out in the airport's own frame (`fromRectLocal(x, z, ap.cx, ap.cz, ap.yaw)`, x along the runway, z towards the city); other features should use `ap.tzDoor`, `ap.cargo` and `ap.schoolSite` rather than fixed numbers. Roads reach the traffic through `LIVING.addRoad`/`addLoop`, one way round the ring. Off: `?airportcity=0`. Test, in seconds: `node Game/tools/airport-grounds-test.cjs` and `airport-hall-test.cjs` (need `PLAYWRIGHT=<path>`); walking, flying and driving through it: `airport-journey-test.mjs`.

## Crowds

`Web/game/crowd.js` (window.CROWD, off `?crowd=0`) puts hundreds of people on the pavements round the player (`TIER`: 70 low, 220 medium, 460 high, 680 ultra). Each look is a real figure from `pplFigure` boiled down to about 2,500 and 800 triangles with its walk baked into a texture, so a look is one draw call; only the nearest 4 to 24 are real figures in `peds.list` (`p.crowd`, `p.met`), swapped in the same place and clothes. How busy a street is: `BUSY` by the building beside it, `HOURS` by the clock, stations, rain. Nobody may appear or go in sight, except through a door; `CROWD.adopt(p)` takes over somebody walking out of reach. A new clip or body needs nothing here: the figure is baked as `pplFigure` returns it. Everyone walks with `pedNetStep`. Console: `CROWD.report()`; before a photograph `CROWD.settle()`. Test: `node Game/tools/crowd-test.mjs`.

## How people look (faces, clothes, weather)

`Web/game/npc-look.js` (window.NPC_LOOK, off `?npclook=0`) gives every passer-by their own face, skin, hair, dyed clothes, coat, hat, bag and umbrella, worked out from their seed, the place (`STYLES`: office wards, shopping streets, docks, farms, Seoul, the islands...) and the day's temperature and rain. Any figure from `pplFigure(e, height, o)` goes through it: pass `{ look: false }` for story people, `{ clothes: false }` for uniforms, `{ keep: true }` to keep the given body, `{ seated: true }` in vehicles. Garment masks for the cast are built by `python3 Tools/characters/build_look_masks.py` (rerun after changing a body in `Web/people/real`). Viewer: `Web/engine/street-cast.html?style=coast&temp=8&rain=0.6`. Test: `node Game/tools/npc-look-test.mjs`.

## How people move and are built (walks, poses, bodies)

`Web/game/motion.js` (window.MOTION, off `?motion=0`) moves everybody, Seiko too, on motion capture made for their own skeletons: `Web/people/real/motion.bin` + `motion.json`, built by `Tools/characters/build_motion.cjs` from the clips named in `motion_clips.json` (Microsoft Rocketbox, MIT; `--all` packs every clip you have checked out, to choose from). Each person has their own walk, stance and gestures by seed; steps are timed to the ground really covered, so move a figure's `holder` and call its `mixer.update(dt)`, and do not set walking speeds by hand. A pose added in code (`storyPeoplePoses`, `storySeikoClips`) is laid over a breathing body by itself. Seiko blends five gaits by `player.speed`. `Web/game/body.js` (window.BODY, off `?body=0`) gives each figure its own stature, legs, shoulders, arms and head by moving joints, and Seiko his slim build (`BODY.SEIKO`); the flesh is `FLESH` in npc-look.js. Viewer: `Web/engine/motion.html?bodies=man_01,woman_03&seiko`. Test, half a minute: `node Game/tools/motion-test.mjs [picture.png]`.

## Web builds and prototype mode

Every build is also playable as a website (GitHub Pages, `.github/workflows/web.yml`): `/play/` is the polished latest-build, `/prototype/` is unpolished experiments. Put experiments behind `KONTO_PROTO.feature("name", fn)` / `KONTO_PROTO.on` (`Web/game/channel.js`) so they stay out of the polished build, push them to a `prototype/<name>` branch, or run `gh workflow run web.yml -f prototype_ref=<branch>`. Full notes: `docs/WEB_BUILDS.md`.

## Where things are

- Game: `Web/konto.html` (Three.js r128), run in Electron from `Game/`.
- Engine: `Engine/src` (Shigoto). After changing it, run `node Engine/build.mjs` and commit `Web/engine/shigoto.js`.
- Realistic cast: `Web/people/real` with its `index.json`.
- Levels: edit `Web/levels/<name>/src`, then run `node Engine/tools/bake-level.mjs <name>`.

## Model Forge (making 3D models)

When Duncan asks for a new model (prop, furniture, vehicle part, building piece), make it with our own GPU, not Meshy/Tripo:
`gh workflow run forge.yml --ref claude/friendly-cannon-alnk4v -f action=make -f prompt="<one object, material, age>" -f id=<snake_id> -f size=height=<m>`
(or `action=batch` with a spec in `Tools/forge/requests/`). It commits `Web/props/<id>.glb` + `props/index.json` after the AAA gate.
Locally: `python3 Tools/forge/forge.py make ...`. Docs: `Tools/forge/README.md`. Test without a GPU: `python3 Tools/forge/test_forge.py`.
