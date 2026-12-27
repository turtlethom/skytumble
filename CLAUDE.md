# Skytumble — working notes for Claude

An original rolling-block puzzle game (Vite + TypeScript + Three.js). **`DESIGN.md` is the source of
truth** for decisions, rules, the roadmap, and the playtest log. Read it first, and keep it updated
as decisions are made or levels change. Finished history (shipped release plans, build notes, older
playtest notes) moves word for word to `DESIGN-archive.md`; search it when a past decision's reason matters.

## How we work

- **Roles:** the user playtests and gives feedback; Claude writes the code and designs the levels.
  The user delegates detail decisions ("give me your recommendation"), so make the call and explain
  it briefly. Ask only about direction or taste.
- **Solutions:** every level handed over for playtest comes with its solution as arrow keys
  (`npm run -s directions -- <id>`), pasted into the hand-off message; the user keeps them for reference.
  `SOLUTIONS.md` holds every handmade level's; rewrite it with `npm run -s directions -- --write`
  whenever a level changes (`npm test` fails while it's stale).
- **The loop:** build something playable → verify it yourself → the user playtests → they send
  notes per level id (`frost-03`) or seed → act on the notes → log them in DESIGN.md's *Playtest
  log* → repeat. New mechanics get prototyped in throwaway "lab" levels first; rules freeze after
  the user signs off.
- **Commits:** the user says "commit it" to approve. Conventional Commits, committed directly on
  `main`. End each turn's summary by proposing the next commit message and step.
- **Deploys:** every push to `main` runs the tests, then publishes the game to
  <https://turtlethom.github.io/skytumble/> (`.github/workflows/deploy.yml`). The repo is public.
  A commit stays private until pushed, so "commit it" does not mean "push it": ask before pushing. When to offer a push (the user, 2026-12-18): once every existing world's sounds are finished (one push for all of them, not one per world), and a new world only once its levels and its sounds are both done (DESIGN.md *Sound*, the Release line). **Before a world's push, always check its ambient sounds are made** (the user, 2026-12-25): its bed and its world sounds, not only the block and the mechanics.
- **How To Play grows too:** every new mechanic gets its entry in `src/levels/mechanics.ts` (text, a scene on
  the real rules, an unlock in `mechanicsIn`, a test) when its lab is built. Splatter Studio's were missed until the user asked.
- **The block is part of a world's look** (the user, 2026-12-26): every backdrop redesign dresses the world's block too, to the detail of Copperhill Mines' and
  Amethyst Spires' (DESIGN.md *The block's dress* lists the worlds still to do).
- **Tools grow with the game:** when a new mechanic or feature lands, extend the design tools to
  cover it (its checks in `lint`, its role in `make`'s report, a test in `tests/design-tools.test.ts`),
  so level-making stays cheap as the game grows. The puzzle ideas still come from the user and Claude.
- **Batches:** pitch one-line ideas for the whole batch, and the user picks or vetoes them before
  anything is built. Ask any frozen-rule question in the pitch, not after building. Time-box each
  level: after two or three rebuilds, say so and switch to a simpler idea. Hand levels over one or
  two at a time rather than holding back five.
- **Feature decisions:** for anything big, grill the user first (they asked for `/grill-me` style
  sessions), then record the outcome in DESIGN.md before building.

## Commands

```
npm run dev            # play at the printed URL; a bare URL opens the main menu, ?level=<id> a level, &dev dev mode
npm run dev, then /sounds.html  # the sound sheet (dev server only, not in the build): every sound, its waveform, loudness and layers; `?world=crystal` one world's alone (quick), `?world=default` the shared set and mechanics
npm run dev, then /designer.html  # the sound designer (dev server only): a bridge or wall sound's layers on sliders, the settings in the URL, for the user to shape a sound and send the numbers
npm run -s devhash     # a phrase's hash for PHRASES in src/ui/commands.ts (the user runs it; only the hash goes in the repo)
npm test               # rules, solver, generator, chapter format, every handmade level valid
npm run levels:check   # validation report; `-- --fill-par` records par for new levels
npm run build          # static site in dist/ (game + levels.html)
npx tsc --noEmit       # typecheck (scripts/ is excluded: no @types/node)
```

Design tools (`scripts/design/`). Each takes a draft file of design blocks, or a level id (`wind-06`), or an id
prefix (`wind-`) for a whole chapter, so playtest notes can be acted on directly:

```
npm run -s analyze -- <file|id>...        # templates read as all-open; par, states, dead ends, pad/ice uses, untouched tiles (*)
                                          #   and special pieces the solution never touches (UNUSED);
                                          #   held→floor par: what keeping a hand on held switches costs; `water nudge` and `brace` (stood up held on the water), `off lodged` (a stone resting on a lodged one, pushed on), `under arch` and `arch hold`, `cube ride`, `tall ride` and `bend turn` in uses; `belt→ride` and `ride→belt`, and belts→floor par in a water level; `tube hold`, `ride→tube` and `tube→ride`; arches→water par (and each arch alone);
                                          #   backstop→off par: par if an idle cube may never hold a belt's push;
                                          #   the mine: `shots at 3,6,9  reloads 3,3`, the moves between crate shots (name the
                                          #   reload a pitch wants; Siege's three builds lost to 20-move walks back);
                                          #   unsolvable → diagnosis. TRACE=1 moves · DIAG=1 diagnosis
                                          #   always · BLOCK=1 print as a design block (copy to a draft)
                                          #   `luck` (random walks that win; WARN above 1%: from a world's tenth level on, it may play as a straight line) and `forks`
npm run -s sim -- <file|id> RRDL [name]   # replay moves (T = Tab, swap cubes); board at the end (SHOW=1: after every move)
npm run -s search -- <template> <palette> <parLo> <parHi> 1-4 2 "chain,belt→pad" > out.txt
                                          # seeds 1-4 in parallel, best first; stops at once with a
                                          #   diagnosis if the template can't be solved even all-floor;
                                          #   ITERS=<n> steps per restart (default 3000; paint fields need far fewer);
                                          #   HELD=<k> rewards each move held switches add to par (else they're laid as floor);
                                          #   BACKSTOP=<k> rewards each move a backstop saves (want "backstop" to ask for one);
                                          #   a want `a>b` asks for an order (b after the first a; water and mine uses), and `make`
                                          #   prints MISSING for any want a candidate lacks; RELOAD=<n> costs each move a gap between
                                          #   crate shots runs past n. Prints the all-floor solve's cost and the run's bound first:
                                          #   past 10 minutes, fix more cells before searching
npm run -s lattice -- 5 3 26 36 1 150 2 > out.txt
                                          # routing puzzles: columns rows parLo parHi seed seconds colors;
                                          #   MAZE=1 fills the rest with low stone, HEDGES=0 leaves hedges
                                          #   out (every world but First Glade). PADS=0.3 puts pads on junctions,
                                          #   SWITCHES=<n> caps switches. Run a few seeds at once
npm run -s locks -- <template> <parLo> <parHi> [rings=+MmPp] [colors=01] [top=5] > out.txt
                                          # ring networks: every coloring of the `Z` ring slots and `Y` switch
                                          #   slots, solved and ranked; STRICT=1 keeps levels where every color is
                                          #   needed both ways, KINDS=xo allows soft switches, MAX caps the count
npm run -s strip -- out.txt [name]        # remove what the solution doesn't need, keeping par
npm run -s plankify -- <file|id> [x0-x1]  # floor to planks wherever par holds (in columns x0-x1): a search
                                          #   fills plank fields with floor; this leaves only needed stones
npm run -s make -- <template> <palette> <parLo> <parHi> [1-4] [want] [out]
                                          # the whole loop in one command: lint, search, strip, wall
                                          #   and bridge check, regrow, unneeded walls to floor, drop
                                          #   unreachable tiles, flip if a wall hides something; prints a
                                          #   short ranked summary, writes finished blocks to <out> and
                                          #   the raw search to <out>.raw. KEEP=K keeps a maze's stone;
                                          #   FROM=<raw> re-finishes without searching again
WANT=walls,stones,both-hold npm run -s sweep -- <template> 20-45 [out]
                                          # pieces in chosen spots, every combination solved in parallel:
                                          #   `!cell <name> <cells> H h #` (a tile per choice), `!place <name> B
                                          #   4,2 8,3 none else #` (one of these cells), `!flowat <name> 9,1 > >H`
                                          #   (a water tile's flow; `!flow` covers the rest). Filters: walls (every
                                          #   color moves), stones / held (needed), block-holds, stone-holds,
                                          #   both-hold, round (a stone holds two switches), nudges:N, lodges, water-nudge, brace, under-arch, arch-hold, arches (each arch made water changes par; arches:N unsolvable or N longer). Prints
                                          #   par, states, who holds each held switch (`O@4,3 b1 s7`), alike
                                          #   layouts collapsed; TOP, RANK=states|par|dense, JOBS, LIMIT, MAX
npm run -s lint -- <file|id>...           # before solving: switches in reading order with colors (named as the
                                          #   level's world draws them: green and white in Cinderfall and Copperhill
                                          #   Mines; a draft file takes WORLD=mine or WORLD=cinder),
                                          #   skippable belts, goal only reachable lying, what raised
                                          #   walls and tubes hide (and whether a north-south flip fixes it), a board
                                          #   too big for the camera, pads aimed at walls (where each stops,
                                          #   a short stop over nothing, a sideways hop onto a wall); pieces on both floors'
                                          #   same cells (the other floor shows through); a held switch the block
                                          #   can hold itself and roll off onto its own pier (the pier waits); any belt that never
                                          #   pushes or pad that never fires from any reachable position; a stream a switch works that the best route
                                          #   never cuts or restarts (Cinderfall from 04 on); where each slinger's crate ends, shot
                                          #   after shot through the walls it opens, where it ends with a switch's wall on its line
                                          #   flipped, and HIDDEN where it parks behind a tall wall
npm run -s walls -- <file|id>...          # each switch color's walls, bridges and sluices fixed one way, then the
                                          #   other: must both change par. PLAIN=1 turns unneeded walls to floor
npm run -s needed -- <file|id>...         # takes each floor tile and bridge away in turn: NOT NEEDED if par holds without
                                          #   it. Amethyst Spires allows none (a test holds crystal-03 on to it)
npm run -s regrow -- stripped.txt full.txt # add back decoys that keep par and every moving wall
FILL=K npm run -s ease -- <file|id>      # make a level easier, same idea: fill tiles the solution never
                                          #   uses (stone with FILL=K) while it lowers states, keeps par ±2
                                          #   (PAR=lo-hi), keeps every moving color, and drops presses
                                          #   undone within two moves. TARGET=<states> stops early
npm run -s directions -- <id|prefix>      # the solution as arrow keys at the starting view, in groups of five
                                          #   (≈ ride, ✈ flight, ◼ nudge, ● press, ⇄ flip, ◎ portal, ✂ split, ✔ win; ↹ Tab first; ↑/↓ swap on a ceiling).
                                          #   --write rewrites SOLUTIONS.md; verify checks the arrows match the keys
npm run verify -- wind-                   # build, serve, play every solution in headless Chrome
```

**When a draft is unsolvable, read the diagnosis before changing anything.** It lists every pad
launch (where it lands, on what, `✗ FALLS`, whether play ever fires it), the closest approach to
the goal with the moves to get there, and a reach map (`S` the block rests standing, `l` only
lying, `-` never). Nearly every dead draft in Windy Peaks was one of three things it shows at a
glance: a pad landing one column off onto nothing, a start island that boxes the block in, or a
goal reachable only lying. **Dead ends** counts states you can reach but never win from
(without undo): 0 is forgiving; a finale with many (wind-08: 85 of 341) punishes wandering.

**Dev mode** (DESIGN.md *Dev mode*): `/` opens a prompt anywhere (level ids, worlds, screens, `restart`/`next`/`previous`, and phrases kept as hashes); dev mode (`?dev`, or the user's phrase) shows the next five moves under the score, re-solving off route, with par, states and dead ends, and puts the Labs on the main menu. Hand-off links add `&dev`. **World locks** (DESIGN.md *World locks*, `src/ui/unlock.ts`): worlds open on stars (Tutorial first, then 60% of earlier levels at three stars), each level once the one before it is cleared, and How To Play groups its entries under the world that introduces them; dev mode skips the locks, and `verify` opens levels with `&dev` for that reason.

`/levels.html` is the level index (mini-maps, validation status, play links); `/?level=<id>` opens
one level. `/?sheet=<theme>` shows every tile in a theme (`&bridges=0` retracts the bridges), for
approving readability before scenery; `/?sheet=toybox&toys` stands Toybox's sample toys on its floor; `/?sheet=peaks&aerie` shows Windy Peaks' rock structures and birds up close; `/?sheet=forest&warren` shows First Glade's rabbits and squirrels up close; `/?sheet=frost&summit` shows Frost Isle's reindeer up close; `/?sheet=splatter&cat` shows Splatter Studio's cat up close; `/?sheet=hollow` shows The Hollow Deep's tiles with every light lit (`&dark` unlit, `&raptor` its black eagle up close); `/?sheet=lagoon` shows Coral Cay's tiles (world 8: water, springs, sluices, a low arch, stones and what mixes with them); `/?sheet=crater` shows the lava world's (world 9: pools, a stream pouring and one cut, basalt walls, green and white switches, ash switches; `&bridges=0` too); `/?sheet=mine` shows Copperhill Mines' (world 10: slate with copper veins, timber shoring, the pale ash block, the crate with its reach, the button, a fuse, a mine, a charge, a slinger, and cracked walls plain, over a switch and over a fuse); `/?sheet=crystal` shows the crystal world's (world 11: emitters, receivers, mirrors, prisms, a crystal wall, the beams live; one roll south sets off its chain); `/?sheet=crystal&whale` shows its whale, calf and fox up close; `/?sheet=forest&seeds` shows First Glade's seedlings beside a hedge and a plank; `/?sheet=<theme>&walls` shows a world's walls (raised, sunk, low stone) beside the tiles they mustn't be mistaken for (Starfall's on both floors; `&up` starts on the ceiling); `&theme=<theme>` previews a theme on any level; `&gray` shows
the page in black and white, to check a tile reads without color. In the game,
F (or `?fps`) toggles a hidden frame-rate readout, which also shows triangles and draw calls, and lists late frames with what the game did just before (also `[hitch]` lines in the console); on the dev server it also appends them, with the frames before each and a line a second, to `perf.log` at the project's root (gitignored; `vite.config.ts`), so the user can play and Claude can read the log. No `backdrop-filter` on panels: Firefox re-blurs the moving scene behind them every frame. Keep draw calls low (`window.skytumbleDraws()` lists them by group): the board's still parts are merged after the intro (`batchStill` in world.ts; mark a new tile's unmoving parts with `still()`), and many small moving things belong in one mesh or one set of points. `?slides` turns on the
slide-end preview (a Settings toggle, off by default) for one visit.

## Designing handmade levels

Levels live in `src/levels/<chapter>.txt` (format documented in `src/levels/format.ts`; grid
characters in `src/game/ascii.ts`). A two-layer (gravity) level writes the ground, a `---` line,
then the ceiling grid in the same coordinates; `+` is a flip tile. The layers line up row for
row, so keep leading empty rows (trimming the ground's first row shifts it under the wrong
ceiling row). The rules run on one layer at a
time through `layerView`; the renderer mirrors the ceiling group (scale y −1), so tiles and
animations are shared. Shapes: a block's length (`n`: 1 cube, absent = 2, 3 tall) drives
rolling, support (a lying tall block rests on its ends), and weight; `c`/`t`/`n` are shape
switches, `X` an extra-heavy switch, `C`/`T` goals marked for a shape, and `shape: cube|tall`
(or `!shape` in a design block) sets the start shape. Traces print `cube`/`tall` before a pose.
Walls and hedges: `H I J K` a wall starting up in group 0-3, `h i j k` starting down, `a b d e` a
reversed bridge, `&` a toppling hedge (a standing block topples it only from right beside it, from two tiles off it bumps, 2026-12-25; at most 9; pad the grid around them, or validation fails).
A wall whose color has no switch in the level never moves: it's drawn low, with no colored line, and all
of them merge into one mesh. Use `K` for these, so a maze can have dozens.
Glass tubes: `=` east-west, `|` north-south, ice for the cube (it rolls in an open end and slides out onto the first tile past the other) and for a lying block fed in along it by belts (it shoots out wholly past the far end); any other entry bumps; a raised wall in the line brakes it; a row of tubes joins into one and needs no ground, so it can bridge islands); they mix with the basics, shapes, walls and belts. Walls mix with everything (a standing tall block is stopped by a wall three tiles off, a cube only by one beside it, and a raised wall under a lying tall block's middle blocks the roll), hedges with the basics only (validation fails otherwise). A ring can take a switch color (`M P Q W` starting locked, `m p q w` open, groups 0-3): a press opens or locks it, and a locked ring doesn't fire (traces print `LOCKED`). Splitters (Splatter Studio, **rules frozen** 2026-11-20): `[ ] A V` split a standing normal block into two cubes, the second to the west / east / north / south (not toward a gap or a raised wall). The cube that pops out moves first. The moving cube is always `state.block` and the idle one `state.other`; Tab swaps them for free, so `Solution.moves` (par) holds only rolls and `Solution.steps` the swaps too (replay with `play`, list moves with `successors`). Rolling one cube into the other joins them; the idle cube brakes slides and holds belts like a wall. Traces print `SPLIT`, `JOIN` and `T: swap`; analyze reports the share of swaps. Splitters stay on one floor with no hedges, shape switches or marked goals (validation). Paint (Splatter Studio, **rules frozen** 2026-11-21): `r u y` trays (red, blue, yellow) coat the part of the block resting on them (a standing block's bottom half), and coats mix (`coat`: two primaries make purple, orange or green; a coat on a mix is mud); `s` is water, which strips that part bare; `{` gates, colored by a `gates:` line in reading order (`!gates` in a design block), let through only a part exactly their color (a standing block needs both halves) and hold like raised walls otherwise; `paint: red blue` (or `!paint`) sets the start, bottom then top. Colors live in `State.paint` per half and `State.otherPaint`; traces print them after the pose (`r b y p o g m`, `·` unpainted) with `PAINT` and `WASH`. Held switches and lights (the Chasm, **rules frozen** 2026-11-24): `O` is a held switch (in the `switches:` order), whose color's walls, bridges and rings stay switched only while anything rests on it (traces print `HOLD`); `, ; ' "` are dark tiles in light colors 0-3, floor to the rules but unseen in play until lit; `*` is a light switch, set by a `lamps:` line in reading order (`4` lights color 0 for four moves after a press, `held/1` lights color 1 while something rests on it; `!lamps` in a design block). Lighting is presentation only (`src/game/lights.ts`), so the solver ignores it: a light has to sit on the best route, or par walks the dark blind (`lint` warns UNSEEN). A fall beside an unlit dark tile rewinds to when its light went out. One kind of switch per color, and a light color is never a switch color (validation). A wall never stands over or under a ring on the other floor (validation fails). Stones (Tide Lab, **rules frozen** 2026-11-27): `B` is a pushable stone on floor (`\` a held switch with a stone already on it, holding from the start: World 10's Sinkhole); a standing block beside it nudges it one tile and stays put, anything else bumps; it presses a soft or heavy switch it stops on and holds a held switch while it rests there, and over an edge or on a retracting bridge it's lost (`State.stones`, traces print `NUDGE` and `SANK`). Stones stay with the basics and held switches, at most 3, on one floor (validation); a wall a switch raises under a resting stone waits until the stone is nudged off, then stands. Water (Tide Lab, **rules frozen** 2026-11-27): `Y` is a spring, the solid stone basin a current pours out of (one just upstream of every current's head, validation); `_` is water, its flow from a `flow:` line in reading order (`> v < ^`, `o` an eddy, `>H` a sluice gate of that wall's color, `<*7` repeats, `v*` fills the rest; `!flow` in a design block). Whatever comes to rest wholly on flowing water rides it within the move (a lying block at a bend follows its downstream half) until it's off the water; a ride anything stops (a raised wall or sluice, a stone, the idle cube) holds the block there, on the water (the move ends there; since 2026-11-29, when a wall or stone stopped it used to sweep it under), and standing there it can nudge a stone on the bank, then rides on in the same move; a low arch (`>-` in the flow line, tile `Arch`, 2026-11-29) is water a lying block, a cube or a stone rides under and a standing block is held against, never standing on it (and no roll tips a standing block over into one or stands one up from under one: its roof bumps it, 2026-12-19; roll back away from it and ride under), with piers on its sides like a sluice's posts (two arches side by side join into one span), and an idle cube left on flowing water rides on at the end of the other's move once its way is clear (`StepResult.idleRide`; a held switch taken or let go clears it in the same move too, and `idleGates` says which gates move before it); a sluice's two posts stand on its sides, across the flow, and nothing passes them (the block comes onto and off a sluice only along its flow, and never lies across one with a half beside it: a roll that would bumps, a ride that would is held there, a flight landing that would counts the sluice as a raised wall, and a stone nudged into one across its flow bumps); half on sand holds; belts meet water like pads (2026-11-29, **frozen** 2026-12-03: a push onto water rides at once, a ride ending wholly on belts is pushed if nothing pushed that move, so a standing rider is launched on and a lying one stops half on the belt; belts beside water with land behind add nothing floor doesn't; no stones with belts); tubes meet water (2026-11-29, **frozen** 2026-12-03: a tube takes whatever fits, so a ride carries a cube, or a block lying along the tube, in and through, out past the far end and on along the next stream; a standing block, or anything meeting it side on, is held against it; a current can't start at a tube's far end, so the far stream needs its own spring); shapes ride too (**frozen** 2026-11-29 after `tidelab-18`/`19`): a cube like the standing block (under arches), a standing tall block likewise (held at arches), a lying tall block only wholly on flowing water, following its downstream end at a bend, and stones stay with the normal block; a stone ridden into something lodges as floor (`State.lodged`), and a ride ends on it. Rides run first in the motion loop, so flights land into them and they end on pads and switches. A cube a splitter pops out onto flowing water rides off at once, in the split move (`StepResult.splitRide`, played after the split; a soft switch where it ends presses; a ride something stops holds it there). No loop of flowing water without an eddy (validation). Lava (Lava Lab, 2026-12-04, **rules frozen** 2026-12-06; the world is Cinderfall, chapter `cinder`): `z` is still lava, `$` a stream tile and `E` its solid source, both of these with an entry in the `flow:` line in reading order (`> v <`, and for a source `@` always pours, `@H` starts pouring, `@h` starts cut, in that wall letter's color). Any part of the block touching it burns, a fall (`StepResult.burned`, traces print `BURNED`). A stone nudged into a pool cools there as floor; a stream carries it until something stops it, and it cools there (`State.lodged`, as in water). A press cuts or restarts a whole stream at its source; the dry bed is floor, for the block and for stones. Lava coming back burns the block or idle cube resting on its bed (the user, 2026-12-04), and carries every stone on its bed off in the same move (`StepResult.pours`, rounds played in order; traces print `LAUNCH`). A riding stone's way, in lava and in water, is closed to the block until it settles (presentation only, `stonesInWay`: the block leans and stays, or waits if it's nearly there; lava the stone hasn't reached burns it, `burnsEarly`; `verify` waits for stones to settle between moves, `!` in `MOVES` doesn't). Streams never meet, and at most 2 switchable streams and 2 things per color (`lint` warns). The ash coat (Lava Lab, 2026-12-10, **rules frozen** 2026-12-12; Cinderfall's own feature, in no other world): `g` is an ash switch, a heavy switch (a standing normal or tall block; a cube, a lying block or a stone does nothing) that fills `State.ash` to the level's `ash:` count (`!ash` in a design block; default 3, 1 to 7), never past it; every move that ends with any part of the block on lava (at the move's start or after its presses) spends one, however many lava tiles it covers, and at 0 lava burns, so lying across lava stretches the count (`StepResult.ashed`, `spent`); the idle cube keeps its own (`State.otherAsh`) and spends it on lava at the end of each move; a split gives both what was left, a join keeps the lower, a swap swaps them; traces print `ash2`; `analyze` names `ash press`, `ash walk`, `ash wait`, `lava pop` (a splitter pops a cube into lava, allowed 2026-12-18: it spends a move of ash there, or burns) and prints `ash→floor par`. `analyze` names `pool cool`, `stream cool`, `stone loaded`, `launch`, `cut`, `let back`, and `on the bed` in uses; `walls` counts sources (cut for good, pouring for good). The mine (Mine Lab, World 10, 2026-12-19, the fuse a press, **rules frozen** 2026-12-20 with the slinger, mines, charges and buried pieces; lanterns cut; DESIGN.md *World 10 reworked* and *World 10, phase 1 as built*): `N` is the powder crate's start (`Level.bomb`, ground only, one per level), `F` a fuse switch (no count), `Z` a cracked wall (at most 12, `State.opened` once blasted). A standing block kicks the crate like a stone (`KICK`; it bumps onto a fuse or the goal). A fuse is a press (the user, 2026-12-19, over the grilling's held fuse): the move that brings anything onto a bare one (any part of the block, the idle cube, a stone nudged there: `fusesHeld` read from positions, nothing in `State`) sets off every crate in that move (`FUSE`, `StepResult.fused`; staying on fires nothing more): it blasts the four tiles beside it (`BLAST`): cracked walls open, stones shatter, the block is thrown away from it by the pads' flights, so a fuse right beside the crate is a launch; a crate lost off an edge or spent in a blast is gone. The crate's start is a hatch (`}` if it starts empty, `Level.bombEmpty`): a dispense button `)` (`Tile.Dispenser`, 2026-12-20), pressed like a fuse, raises a fresh crate in it if none is out and the hatch is clear (`DISPENSE`, `StepResult.dispensed`, `bombDrop`); with no button a level has one crate. Mines `(` (DESIGN.md *World 10, the minefield*) go off with anything coming onto them or a blast beside them, chain, blast like the crate and blow their cross's plain floor out for good (`State.blown`, `holed`, `StepResult.mines`, `MINE`/`CRATE`). Charges `/` (DESIGN.md *World 10, the charge*) go off with a fuse pressed on their island or a blast beside them, blast like the crate, then drop their whole island (tiles joined edge to edge, an extended bridge included) for good (`State.dropped`, `islandOf`, `CHARGE`); their widest island never holds the goal, the hatch, a slinger or a wall no switch moves (validation). Buried pieces (DESIGN.md *Buried pieces as built*): a `buried:` line (`!buried` in a design block) gives one entry per `Z` in reading order, `-` plain, `F` a fuse, `o1`/`x0`/`O2` a switch and its color (kept out of `switches:`); once a blast opens that rubble the piece is there for good (`holed` swaps it in from `State.opened`, `unburied` shows them all for validation and the renderer), its color glowing through the cracks until then. Every pass onto a fuse fires it, so keep fuses on spurs off the route. The crate's reach (its four tiles) always glows faintly. `lint` gives kicks from the crate to each cracked wall or stone and each fuse's distance; `analyze` prints `one bomb par` and `kicks`. The slinger (phase 2, DESIGN.md *World 10, phase 2 as built*): `l`, its way from the `flow:` line in reading order; a bomb kicked into it from any side is flung its way (`StepResult.fling`, `FLING`) over gaps, lowered walls and stones, to rubble (a 3×1 tunnel across the flight, `Blast.tunnel`), the block (a blast beside it that throws it on: only ever the kicker, a recoil), anything else standing (a raised wall, low stone), which it hits and blows up against over the tile before, floor or gap (2026-12-20: a blast like the crate's; the wall stays; nothing parks), or off the map; the next move waits for a fling that hits something, not for one into nothing, and never for a blast; `flingPath` is shared by the rules and the drawn flight line; `lint` says what loads each slinger and where its line ends. Crystal pieces (World 11, Amethyst Spires, lab `crystallab`, **rules frozen** 2026-12-24; DESIGN.md *World 11: the crystal world* and *lab phase 1 as built*): `` ` `` in the grid, each one named by a `light:` line in reading order (`e>` emitter, `e>1` one that starts dark until color 1 is switched, `r1` receiver, `/` `\` mirrors, `/0` a turning one, `p^` prism, `p^2` a turning one, `w` crystal wall, `b>0` a belt that runs backward while color 0 is lit, `g` a light pane, `g*7` seven; `!light` in a design block); the light is `traceLight` in `src/game/beams.ts`, applied in `applyHolds` as receivers holding their colors. A standing block and raised walls stop a beam, low stone doesn't; a prism splits a beam into its back out of both sides, and beams into both its sides merge out of its point as one strong beam, which melts every crystal wall in its line to floor for good at the end of the move (`melt`, `State.melted`, every wall touching a struck one going with it, `wallChain`, at most 8 walls, `StepResult.melted`, 2026-12-24; on screen they evaporate and leave a flat stub); a light pane (`Tile.Pane`, 2026-12-24) is a gap that is floor only while a beam passes over it: a standing block keeps its own pane and puts out the ones beyond, a move is read on the panes lit at its start (`paned`), and a block left on a dark one falls; on screen a pane is a gap until the light has got there, so a block rolled on early falls (`fallsEarly` in main.ts, presentation only; `verify` waits for the light); `lint` gives the par as steady bridges, and a pane level is worth keeping only when that is far lower; a crystal tile (`c`, `Tile.Gem`, 2026-12-24) turns the block to clear crystal and back like a soft switch (`State.gem`, `StepResult.gemmed`): standing, a crystal block splits a beam out of both its sides, and merges beams from the west and the east at once into a strong one to the south (beams from north and south only split; a merge fed by its own split stays a split); lanes it lights by standing there go dark when it leaves, so give it something to melt or hold; a belt light turns (`b>0`, 2026-12-24: `Tile.Conveyor` with a group of 4 or more, `beltWay`) runs backward while its color is lit and pushes the way it ran as the move began, its arrows spinning round on screen; one receiver per color, and light that never settles or depends on what came before fails validation (`beamErrors`). `analyze` names `shadow`, `light`, `beam on`, `beam off`, `mirror turn`, `prism turn`, `split`, `merge`, `melt`, `pane`, `pane stand`, `gem`, `solid`, `block split`, `block merge`, `belt turn`, `belt out` and `belt back` (carried the way it was laid, or the other) and traces what is lit and `GEM`; `lint` gives the par with light-turned belts fixed each way (WARN if either is the same), flags receivers whose light never changes, pieces no beam reaches light that may as well be fixed on, and HIDDEN for any tile, or gap with floor beside it, right behind a crystal piece, or a crystal piece right behind a crystal wall, or a switch, crystal tile or goal within two tiles behind the starting block (`behindCrystal`, `behindStart`; a test holds light levels from `crystallab-11` on to it) (`scripts/design/light.ts`). Turntables (Turntable Lab, 2026-12-25, not frozen; DESIGN.md *Turntables as built*): `` ` `` named `t5,2` in the `light:` line is a turn button for the 3×3 plate whose middle tile is 5,2, turning clockwise (`t5,2-` counterclockwise; at most 4 plates, several buttons may share one). A press by any part of the block or a stone turns the plate a quarter turn with everything on it (`StepResult.cranked`, `turned`; `State.plates`, two bits a plate; `holed` gives the board as turned); a block half on, half off jams it. The coordinates are in the light line, so trimming or shifting a draft's rows or columns means changing them. Traces print `TURN(5,2 90°)` and `JAM`; `analyze` names `plate ride`, `plate spin`, `plate aim`, `plate jam` and `stone ride`; `lint` gives the par if a plate never turned and warns of a button right beside its plate (`scripts/design/plates.ts`). Portal rings (Portal Lab, 2026-12-25, not frozen; DESIGN.md *Portals as built*): `` ` `` named `o0` or `o1` in the `light:` line (its pair, exactly two rings each, at most two pairs). A block coming to rest standing on one (a roll, or a flight landing upright) comes out standing on the other, which won't send it back until it has rolled off; lying across one is floor. A stone nudged onto one rests on the other, and anything standing on a ring shuts the pair (`CORKED`). Traces print `warp-` and `THROUGH`, directions `◎`; `analyze` names `portal`, `portal flight`, `stone portal` and `corked`; `lint` gives the par with each pair shut (`scripts/design/portals.ts`). Seedlings (Seedling Lab, 2026-12-25, **rules frozen** the same day; DESIGN.md *Seedlings as built*): `` ` `` named `s` in the `light:` line. Floor until the block has rested any part on it and left, then a toppling hedge for good (once; at most 9 with the hedges, First Glade's pieces only, pad the grid round them). It shares the hedges' state (`hedgeUp`; 5 in its three bits of `State.hedges` is grown). Traces print `GROW`; `analyze` names `grow`, `grow two`, `home bridge`, `home topple` and `home bump`; `lint` gives the par with each one as plain floor and warns if it's the same (`scripts/design/seeds.ts`). In open rooms they shut nothing (a standing block topples the hedge): use lanes one tile wide. Belts a switch turns (Belt Lab, 2026-12-25, **rules frozen** the same day; DESIGN.md *Switch belts as built*): the same `b>0` in the `light:` line in a level with no crystals, its color worked by a soft or heavy switch: every press turns all belts of that color round, with that color's walls and bridges. A move is read on the belts as it began, and one that turns under the block waits for the next move. They mix with the basics, walls, ice and plain belts (`switchBeltErrors`). `analyze` names `belt turn`, `belt out` and `belt back`; `lint` gives the par with each color's belts fixed each way (WARN if either is as short) (`scripts/design/belts.ts`). A belt moves a standing block one tile, which in a lane one tile wide changes where it can stand: that is the puzzle. A diagnosis lists where each hedge
lands each way; traces print `TOPPLE` with what it bridged, or `wasted`. In `analyze`, a raised wall the solution never bumps still shows `*`: it can be doing its
job, so don't strip it the way you would an unused tile. `sim` prints bumps and knocks, and doesn't
stop at them. Chapters are registered in play order in
`src/levels/index.ts` (which also splits them into the Tutorial, the campaign, the labs and the Archive: before reworking a level, copy it word for word into its world's `old<world>.txt`, DESIGN.md *The Archive as built*; when the rework goes live, add it to `REWORKS` in `src/ui/reworks.ts`, which clears old scores on those slots once and keeps what was open open), and a new chapter needs its island colors in `ISLAND` in `src/ui/map.ts` (classes in `style.css`) its rock and emblem (`src/islands/`, `src/crests/`, hooked up in `style.css`), and its painted
backdrop in `src/ui/backdrops.ts` and its arrival's framing in `src/ui/arrivalscene.ts` (`npm test` fails without either), and its panel icon (`--crest` in style.css, the emblem's shape). A chapter with `signature: ice` enforces the one-trick guard: the optimal
solution must use ice in at least two distinct ways (`src/levels/validate.ts`).

The process that produced the Frost chapter:

1. **Start from an idea, not a search.** Each level needs one clear "aha", ideally two mechanics
   working together (e.g. a switch that also raises posts in the rink, so the way back differs from
   the way out). Single-gimmick levels on small maps playtested as "meh".
2. **Sketch a template by hand** with the fixed pieces (start island, switches, belts, bridges,
   goal island) and leave `?` cells for the search (`%` = ice or empty). Use `!switches 0 1` lines
   when switches target different bridge groups. **Run `lint` on every hand draft** before solving it:
   it shows each switch's color in reading order (a heavy switch earlier in reading order silently
   takes the first group), a belt with floor behind it, and a goal the block only reaches lying.
   With fixed pieces in place, `make` runs steps 3–5 in one go and prints a few lines per candidate;
   read its summary first and analyze only the candidates worth it.
3. **Search:** `npm run -s search -- <template> "~~~#.f" <parLo> <parHi> 1-3 4
   "slide→switch,belt→slide"`. It hill-climbs layouts with the solver and penalizes tiles the
   solution never touches; the seed range runs in parallel.
4. **Analyze:** `TRACE=1 npm run -s analyze -- <file>` prints par, explored states, dead ends,
   ice and pad uses, switch presses, the move trace, and the grid with `*` on untouched tiles.
   To check a route you have in mind, replay it with `sim` instead of tracing it by hand.
5. **Strip and judge.** For switch walls, run `walls`: fix each color down for good and up for good,
   and a color earns its place only if both change par (the search penalizes colors that don't, via
   `WALLS`; for planks, `PLANKS=8` rewards each plank whose swap to floor lowers par, or the search
   keeps planks only where they don't matter). Free-form searches with walls in the palette mostly find walls that never have to move;
   fix the idea's walls by hand instead. After stripping, `regrow` adds back the decoys that keep par
   and every moving wall: that took Double Duty (`oldfrost-13`) from 174 to 464 states.
   Remove the `*` tiles and re-analyze: a high state count that collapses when
   stripped was maze clutter, not a puzzle. Then reframe by hand, keeping decoys only if they add
   real choices (states go up, par stays).
   For pad levels, place the pads by hand from the flight geometry: a
   standing block on pad `p` lands lying on `p+4, p+5`; lying along pads `p, p+1` lands
   standing on `p+3`; lying across lands lying 2 past. Give the goal room for a two-tile
   lying approach in line, or parity can make it unreachable standing. Get the skeleton
   solvable first (a fully random template never is), then let the search shape only the
   floor of one island around fixed pads, switches and landing cells, with a floor-heavy
   palette (`"#####...<v^"`). That produced the maneuvering puzzles of wind-06…08. A belt
   pushes once per move, even after a landing, so to be fed onto a pad you must roll onto
   the last belt tile.
   For gravity levels the same applies, with two more lessons from Starfall: open `?` areas
   let the search pad par with parity shuffles (eight moves just to get upright on a ring),
   so fix the idea's skeleton and leave only small `?` patches; and check that every switch in
   the solution matters (an untouched bridge `*` means its switch press was incidental). In the
   reach map, flip-tile cells never show `S` on their own floor: a block standing there flips.
   For hard switch and hedge puzzles, lay the level out as lanes one tile wide between junctions three
   tiles apart: the block can only go junction to junction, so par is routing. `lattice` searches for
   these, counting a piece only if removing it changes the solution, and built the first `glade-12`...`20` (six now in `oldglade`). Read each
   solution before keeping it, write the story from the trace, and check the opening view: if the block or
   a wall hides what matters, flip the board north to south, since nothing behind a tall piece shows.
6. **Fix the ending.** Searches often leave 3–6 moves of shuffling around a cramped goal island.
   Put the goal in line with how the block arrives (and remove start-island busywork the same way).
7. **Name it something no level has used.** Every name is unique across all chapters, labs included (the user: reusing one is "a big no-no"); `tests/levels.test.ts` fails on a new repeat. Check `grep -h '^name:' src/levels/*.txt` before pitching names.
8. **Check the story against the trace.** Write the `name`/`idea` text from the actual solution and
   re-read it whenever the level changes (a stale "double back" description cost a playtest round).
9. **Validate and record par:** add the level to its chapter file, then
   `npm run levels:check -- --fill-par`, then `npm test`.
10. **Play it for real** (below), then hand it to the user with specific questions.

Difficulty within a chapter should climb in both par and explored states; the finale should clearly
exceed the levels before it (frost-08: 22 moves / 387 states vs the 18 / 66 of the level before it then, `oldfrost-07`).

## Verifying visually (headless Chrome)

The user playtests on Firefox (needs `webgl.force-enabled=true`); Claude verifies with Playwright's
cached Chromium, driven over the DevTools protocol by `scripts/design/play.mjs`. One command does
the build, serve, play, and cleanup:

```
SHOTS=<scratch dir> npm run verify -- frost-
```

It plays every optimal solution with real key events, reports WON/NOT WON at par, and saves start
and end screenshots to read. Controls follow the screen, so the driver asks the game which arrow
rolls which way (`window.skytumbleKeyFor`). Options for `verify`/`play.mjs`: `STEPS=1` (a shot
after every move), `PEEK_AT=n` (hold Space after move n), `ROTATE=n` (quarter turns before playing), `W=1920 H=970` (window size, default 1280×800), `QUERY=slides` (extra URL parameters for each level), `DPR=3` (shots at three times the pixel density, to crop small details with `convert -crop`), `TITLE_CHECK=1` (check when the chapter title shows, instead of playing), `FRAMES=n` (n shots during the last move, or move `FRAMES_AT`, `FRAME_MS` apart: slow the animation's constants in a throwaway build first), `PAGES='sheet=peaks&walls;sheet=peaks&walls&gray'` (screenshot each page instead of playing, as page-1.png…; `SETTLE` ms per page, default 4000; base URL is `http://localhost:<port>` with no `/skytumble`; a page starting with `/` is a path, e.g. `/sounds.html` on a dev server run with `node scripts/design/play.mjs http://localhost:<port> <any .json> <dir>`), `CDP_PORT=9334` (with `play.mjs` run directly: a second one side by side on the same server), `PAGE_JS='<js>'` (run on each page before its shot, e.g. `document.querySelector('[data-action=labs]').click()` for the Labs screen; what it returns is printed, promises awaited: `window.soundCheck` lists each sound's length, peak and laptop loudness), `MOVES='RRRRUzh'` (play these instead of the solution: U D L R, T Tab, z undo, h Hint, `{text}` types text at the `/` prompt then Enter, p Previous, n Next (`pn` reloads the level in the same page, for what carries over between levels: fresh loads hide it), r Restart, `!` sends the next key without waiting for the game to settle and the key before it doesn't wait either (`RUSH_MS`, default 60: an undo mid-animation, or `RUSH_MS=400 MOVES='L!L!LrR'` for arrows pressed during a fall); with `STEPS=1` a shot after each, which also gives animations time to finish), `HOWTO=padWalls` (open How To Play on that entry, unlocking it, and save `howto-NN.png` every `HOWTO_MS` (500) for `HOWTO_SHOTS` (16) shots; run it as `npm run verify -- none` so no level plays). For the main menu, a plain headless screenshot of `/`
with `--virtual-time-budget=20000` is enough; the sky map and other screens need the driver, to click through to them. Gotchas:

- `--virtual-time-budget` screenshots freeze CSS transitions mid-way; use the driver instead.
- To inspect a fast animation, build a throwaway copy with its constants slowed ~10× and capture
  frames mid-move; timing real-speed screenshots is unreliable.
- Things the camera can't see don't count as feedback: a belt flare hidden under the block went
  unnoticed until the block itself reacted.
- Stopping servers: `pkill -f "vite preview"` inside a command that also contains that text kills
  its own shell. Use a bracket pattern (`pkill -f "[v]ite preview --port 4179"`) in a separate
  command.

## Code map

```
src/game/      pure rules: types, rules (step: roll → slide → push → slide), solver (BFS), generator,
               lights (the Chasm's lighting and dark-fall rewind, worked out from the play so far)
src/levels/    chapter .txt files, format.ts (parser), validate.ts (checks + one-trick guard), index.ts,
               lessons.ts (the Tutorial's prompts, from the block's position and the last move),
               mechanics.ts (How To Play's entries, scenes and unlocks)
src/render/    Three.js world (tiles, animations, push cue), palette.ts (belt colors by direction),
               blocks.ts (the block's dress in each world: raw natural material, no symbols, borders or brackets; faces must survive a quarter turn), themes.ts (each chapter's look; rules in DESIGN.md's *Chapter themes*),
               scenery.ts (what a world's surroundings provide), forest.ts, frost.ts and peaks.ts (each world's
               scenery; the big clouds behind the game are `#sky` in the page), toybox.ts (Toybox's scenery), fairground.ts (its toy fair behind the board from every turn: wheels, carousels, castle, marble runs, jacks-in-the-box), splatter.ts (Splatter Studio's atelier put together, and what moves in it: the potter's wheel, mobiles, the dripping tin, dust), atelier.ts (everything standing in it, a landmark to each wall, in one mesh), atelierart.ts (what is painted flat: walls with windows and mural, the floor, the pictures, `splat`), cat.ts (its cat), toys.ts
               (its toys and plastic reflections), hollow.ts (The Hollow Deep's chasm: the wisps that alone light the drowned city, its falls), city.ts (the city itself, a landmark to each wall, in one mesh), raptor.ts (its black eagle, wisp-light in its feathers), starfall.ts (Starfall's scenery: the drifting gas, the black hole, the asteroid), planets.ts (its turning planets: painted maps wrapped onto globes in a shader), stardust.ts (flip sparkles), fliparrows.ts (flip tiles' arrows and each floor's color), aerie.ts (Windy Peaks' arches, nests and birds), gale.ts (its wind made visible: windmills, pennants, kites, petals), ridge.ts (Frost Isle's ridge, reindeer, pines and cable towers), cabin.ts (the log cabin on it), aurora.ts (its northern lights, and their glow on the snow), secret.ts (First Glade's sunbeams, the lantern-lit burrow and its path, the shy rabbits and squirrels), grove.ts (First Glade's hills, trees and butterflies; built on parts.ts, fast plain-array shapes for scenery made of many pieces), lagoon.ts (Coral Cay's sea, islands with springs and falls, gulls, boats and sea life, settled clear of the board from all four camera turns via `Scenery.frame` by the search in settle.ts, which runs on every level load, so keep it fast), lava.ts (lava, its sources and the burning block's flames), mine.ts (World 10's stand-ins: the powder crate with a flame on its lid, fuse plates, cracked walls, the reach, rubble walls of rough laid stone, slingers with their flight lines and the fling, the blast, the 3×1 tunnel and its crater), workings.ts (Copperhill Mines' timbered mine shaft: square, its cribbed walls rising out of sight, a side tunnel in every wall, lanterns lighting the timbers through shader uniforms, a lift cage, ladders, bats; `frame` sets its height from the four turns), spires.ts (Amethyst Spires' crystal clusters, geodes, mist and glints: everything sinks into the page's sky, whose gradient `SKY` repeats from style.css; `settleGeodes` floats the geodes clear of the board from all four turns), turntable.ts (a turntable's border, underside and button; the turning is `turnPlates` in world.ts), portal.ts (portals: the square frames, each pair's color and symbol, the trip's two cut-off copies and its effects; `throughPortal` in world.ts plays it), spirelife.ts (its whale, calf and geode fox), facets.ts (the flat-colored low-poly shapes they're built from), crater.ts (Cinderfall's crater: a ring of basalt sunk by `frame` until its rim shows, lava falls from pools on ledges, salamanders walking the ledges, smoke, sparks, the glow below), studio.ts (the Tutorial's dark studio)
src/ui/        progress (localStorage), map (the world picker and Labs screen in two steps: a scrolling strip of worlds
               with a crest journey bar, or the Labs' plain cards, then a world's grid of level cards),
               backdrops (each world's painted picker backdrop, layered SVG silhouettes); src/islands/ and src/crests/ hold each
               world's rock under its island and its round emblem, shared with its selector button (style.css, *The islands' emblems*),
               arrivalscene (each world's arrival, framed from its backdrop; `ARRIVAL_SHOTS`), menu (a keyboard-driven button list: main menu, Esc menu, Settings), unlock (world locks on stars), reworks (old saves carried over a level rework),
               commands, phrase and dev (the `/` prompt, hashed phrases, dev mode's corner)
src/audio/     sound (*Sound* in DESIGN.md): synth.ts (the building blocks: tones, struck bars, filtered noise, a room, rendering a
               recipe into a clip with OfflineAudioContext), shared.ts (the shared set), glade.ts (First Glade's block and world sounds, and the mechanics: every world's default), frost.ts (Frost Isle's: the ice and belts, also every world's default, the block on snow, its world sounds), peaks.ts (Windy Peaks': launch pads, every world's default, slate, the wind), starfall.ts (Starfall's: flips, ring locks and the peek, every world's default, the meadow, the black hole and the asteroid), toybox.ts (Toybox's: shapes and tubes, every world's default, plastic on the pegboard, toy buttons, brick walls, the train), splatter.ts (Splatter Studio's: splitting, joining, Tab, paint and the stencil gates, every world's default, the block on canvas, the purring cat and its meow), hollow.ts (The Hollow Deep's: the lights, timed lights running down, held switches and the rewind in the dark, every world's default, the block on stone echoing into the void, its iron tube, the void's drone), cay.ts (Coral Cay's: riding the water, the stones and the sluices, every world's default, the teak block on sand, timber piers, bamboo tubes, the lapping lagoon), cinder.ts (Cinderfall's: burning, lava sources, stones in lava and the ash coat, every world's default, the block on basalt, basalt columns, a stone lost into the crater, the molten churn), mine.ts (Copperhill Mines': the crate kicked, flung, lost and rising, fuses, blasts, mines, charges, the dispense button and buried pieces, every world's default, the block on slate, timber shoring, a stone lost down the shaft, water dripping over a far pump), crystal.ts (Amethyst Spires': a beam firing and going out, a receiver waking and going dark, a crystal wall melting, the block turning crystal and landing clear, every world's default; the block on ringing stone, its gates, singing crystals, the whale, calf and fox), portal.ts (the portals': the block and a stone going through, every world's default), sfx.ts (playing them in the game: clips rendered at idle, the volumes); sounds-page.ts is the sound sheet
src/main.ts    game controller: modes, the stack of open screens, HUD, splash, key focus sink (for Vimium)
scripts/       check-levels.ts; design/ (lib and block, mine (the crate's uses, kicks and lint), light (the crystal world's uses and lint), plates (turntables' uses and lint), portals (portal rings' uses and lint), belts (switch-turned belts' uses and lint), seeds (seedlings' uses and lint), explore, checks, analyze, sim, search, strip, plankify, lattice, make, sweep and slots, lint, walls, regrow, solutions, play, verify)
```

Rules are frozen for ice and conveyors, for walls with them, for walls with launch pads, for splitting, for paint, for splitting and paint with launch pads, for held switches, dark tiles and lights, for pushable stones, for water: currents, springs, eddies, sluices and low arches, with stones, walls, pads, splitting, held switches, shapes, belts and tubes, and for lava: pools, streams, sources and what they do to the block and stones, with split cubes and the cube switch, and for the ash coat with all of them and pads, and for the mine: the crate, fuses, cracked walls, the slinger, mines, charges and buried pieces, and for light: beams, shadows, mirrors, prisms, crystal walls, light panes, the crystal block and belts it turns, and for belts a switch turns, and for seedlings with First Glade's pieces (see DESIGN.md *Mechanics*); changing them breaks
handmade levels, which `npm test` will flag through par drift.
