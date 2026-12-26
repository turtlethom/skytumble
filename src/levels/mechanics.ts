// How To Play's entries: one per mechanic, each with a description and a little scene the block plays
// through on the real rules, over and over. Not levels anyone plays, so they aren't in a chapter file.
// Moves are written out, not solved, so a scene can show every way a mechanic behaves in one loop, mistakes
// included: standing and lying, pressed and pressed again. `[Z]` in a text is drawn as a key.
import { buryLevel, lightLevel, parseFlows, parseLamps, parseLevel } from '../game/ascii';
import { lavaOf } from '../game/rules';
import { DIR_DELTA, DIRS, Level, Move, PAINT_NAMES, Tile } from '../game/types';
import type { Chapter } from './format';

export type MechanicId =
  | 'rolling' | 'lying' | 'planks' | 'soft' | 'heavy' | 'walls'
  | 'ice' | 'belts' | 'iceWalls' | 'pads' | 'padWalls' | 'flips' | 'lockedRings' | 'shapeWalls' | 'cube' | 'tall' | 'extraHeavy' | 'hedges' | 'seedlings'
  | 'tubes' | 'split' | 'paint' | 'mixing' | 'padPaint' | 'hold' | 'lights' | 'stones' | 'water' | 'sluices' | 'arches' | 'shapesWater' | 'beltsWater' | 'tubesWater' | 'lava' | 'lavaStones' | 'lavaCut' | 'lavaBack' | 'lavaLaunch' | 'ash' | 'bomb' | 'slinger' | 'recoil' | 'mines' | 'dispenser' | 'charge' | 'buried' | 'beams' | 'mirrors' | 'prisms' | 'panes' | 'gem' | 'lightBelts' | 'turntable' | 'portal' | 'switchBelts';

export interface Mechanic {
  id: MechanicId;
  name: string;
  text: string;
  /** Always shown; the others open once a level using them has been reached. */
  basic: boolean;
  level: Level;
  /** Rolls, and `swap` (Tab) between split cubes. A roll that burns the block is shown, then taken back. */
  moves: Move[];
  /** Moves the scene pauses before, by place in `moves`, so what the last one did can be seen. */
  pauses?: number[];
  /** The scene's tubes are Coral Cay's bamboo, not the studio's glass (the user, 2026-12-21). */
  bamboo?: boolean;
}

const DIR: Record<string, Move> = { U: 'up', D: 'down', L: 'left', R: 'right', T: 'swap' };
/** Moves as letters: `UDLR` roll, `T` swaps cubes (Tab). */
const moves = (letters: string) => [...letters].map((c) => DIR[c]);
const gates = (...names: string[]) => names.map((n) => PAINT_NAMES.indexOf(n as (typeof PAINT_NAMES)[number]));

export const MECHANICS: Mechanic[] = [
  {
    id: 'rolling',
    name: 'Rolling and the goal',
    text: 'Roll with the arrow keys or [W] [A] [S] [D], and turn the view with [Q] and [E]. Stand the block on the goal to finish: lying across it is safe, but doesn\'t count. If any part of the block hangs over empty space, it falls. [Z] takes a move back.',
    basic: true,
    level: parseLevel(['S###', '...#', '...#', '...G']),
    moves: moves('RRDD'),
  },
  {
    id: 'lying',
    name: 'Standing and lying',
    text: 'Standing, the block covers one tile. Lying, it covers two. Rolled along its length, a lying block stands back up. Rolled sideways, it shifts one tile and stays lying, which is how you line up with a narrow path.',
    basic: true,
    level: parseLevel(['S##', '###', '###', '..G']),
    moves: moves('DRRD'),
  },
  {
    id: 'planks',
    name: 'Old planks',
    text: 'Planks break under a standing block, and it falls. They hold a block lying down, so cross them lying.',
    basic: true,
    level: parseLevel(['S....', '#fff#', '#fff#', '....G']),
    moves: moves('DRRRRD'),
  },
  {
    id: 'soft',
    name: 'Soft switches and bridges',
    text: 'A round switch answers any touch, even half a lying block. Every touch raises or lowers the bridges of its color, so a second touch undoes the first.',
    basic: true,
    // Up, down, up again, then across.
    level: parseLevel(['S#o00#G']),
    moves: moves('RLRLRRRR'),
  },
  {
    id: 'heavy',
    name: 'Heavy switches',
    text: 'An X switch only answers a block standing on it, and lying across it does nothing. Every press raises or lowers the bridges of its color.',
    basic: true,
    level: parseLevel(['####.....', '####.....', 'S#x#00##G']),
    moves: moves('RLURRDRRRR'),
  },
  {
    id: 'walls',
    name: 'Stone walls',
    text: 'A raised wall stops any roll that would land on it, even two tiles ahead, and that isn\'t a move. The thin colored line around it names its switch: every press of that color raises or lowers its walls and bridges together. A lowered wall is floor, and one that comes up under the block waits until the block moves off.',
    basic: true,
    // A bump from two tiles away; then lying across the switch and a lowered wall, one press: the wall in the
    // way sinks, the bridge comes out, and the wall under the block waits, rising once it stands up off it
    // (the user, 2026-12-21: the text said so, the scene didn't show it).
    // The waiting wall is north of the switch, so standing up it never hides it.
    level: parseLevel(['#h......', '#o......', 'S#H##00G']),
    moves: moves('RURDRRRR'),
  },
  {
    id: 'ice',
    name: 'Ice',
    text: 'A lying block fully on ice slides, until part of it leaves the ice. A standing block grips and stays put.',
    basic: false,
    // Standing on the first ice tile it grips; lying on the next two it slides.
    level: parseLevel(['S##~~~~#G']),
    moves: moves('RRRR'),
  },
  {
    id: 'belts',
    name: 'Belts',
    text: 'After each move, a block fully on belts is pushed one tile along the arrow. A block only partly on belts stays where it is, and so does one lying on two belts that disagree.',
    basic: false,
    // Pushed standing, pushed lying across two belts, then not pushed lying half on one.
    level: parseLevel(['S##>#..', '....>#>', '....>##', '......G']),
    moves: moves('RRDRD'),
  },
  {
    id: 'iceWalls',
    name: 'Walls on ice and belts',
    text: 'A slide stops on the tile before a raised wall. A lowered wall is floor, so a slide stops half on it. A belt can\'t push you into a raised wall, so you stay put on it until the wall goes down and you land on the belt again.',
    basic: false,
    // Held on the belt by the raised wall. One press lowers that wall and raises the one at the end of
    // the ice. Back on the belt, it carries you onto the lowered wall, and the slide brakes before the other.
    level: parseLevel(['S##>H~~~~~h', '...o....##G', '...#.......']),
    moves: moves('RRDURDR'),
  },
  {
    id: 'pads',
    name: 'Launch pads',
    text: 'Stand on a pad and it flings you far along its arrow, landing lying. Lie fully on two pads for a short hop. Lying half on one is safe. Marks on the floor show where a flight can land, and a landing over nothing is a fall.',
    basic: false,
    // Standing on one pad: the long fling. Lying on two: the short hop, right onto the goal.
    level: parseLevel(['S##R...###', '.........D', '.........D', '..........', '.........G']),
    moves: moves('RRRD'),
  },
  {
    id: 'padWalls',
    name: 'Walls and launch pads',
    text: 'Flights pass over walls: only the landing matters. A raised wall where a fling or a hop along two pads would land stops it short, and you stand up on the tile before the wall, falling if that tile is empty. A sideways hop that lands on a raised wall hits it and falls. A lowered wall is floor, so you land on it.',
    basic: false,
    // The fling stops short, standing on the tile before the raised wall. Back round past the switch,
    // which lowers it, and the same fling flies the full way, lying on the lowered wall, next to the goal.
    level: parseLevel(['S##R..#H#G', '...####...', '...##o#...']),
    moves: moves('RRDLLLUR'),
  },
  {
    id: 'flips',
    name: 'Flip rings',
    text: 'Arrows shoot off a flip ring toward the other floor: pink on the ground, green on the ceiling. Stand on one, or lie fully on two, and the block flips to the other floor, directly above or below, in the same pose. With nothing on the other side, it falls into the sky. Hold [Space] to look at the other floor.',
    basic: false,
    // Up standing on one ring, back down lying on two.
    level: parseLevel(['S##+##G', '---', '...#++']),
    moves: moves('RRRR'),
  },
  {
    id: 'lockedRings',
    name: 'Locked rings',
    text: 'A ring with a thin line of a switch\'s color around it can be locked: dull, with a padlock and no arrows, it won\'t flip you, and you rest on it like floor. Every press of its color opens or locks it, along with that color\'s walls and bridges. A wall never stands over or under a ring.',
    basic: false,
    // Onto the locked ring: the padlock pops and nothing happens. One press opens it, and back on it, up you go.
    level: parseLevel(['S##M#o', '---', '...###G'], [0]),
    moves: moves('RRRLRR'),
  },
  {
    id: 'shapeWalls',
    name: 'Walls and shapes',
    text: 'A raised wall stops a roll that would land any part of the block on it, so each shape is stopped from its own distance: a tall block from three tiles away, the normal block from two, a cube only from right beside it. A lying tall block can hang its middle over a gap, but not over a raised wall.',
    basic: false,
    // The normal block becomes a cube, which rolls onto the switch right beside the wall (the normal block
    // would bump two tiles short); the wall sinks and the cube rolls through to its goal.
    level: parseLevel(['S##coHC'], [0]),
    moves: moves('RRRRR'),
  },
  {
    id: 'cube',
    name: 'The cube',
    text: 'Stand on a cube switch to become a cube, which rolls one tile at a time. It\'s so light that it never breaks planks or presses heavy switches. Some goals are marked for a cube, and a normal switch turns you back.',
    basic: false,
    level: parseLevel(['S##cff#C']),
    moves: moves('RRRRRR'),
  },
  {
    id: 'tall',
    name: 'The tall block',
    text: 'Stand on a tall switch to grow. A tall block tips three tiles at a time, and lying down it rests on its two ends, so it can span a one-tile gap. Some goals are marked for a tall block.',
    basic: false,
    level: parseLevel(['S##t#.#T']),
    moves: moves('RRRR'),
  },
  {
    id: 'extraHeavy',
    name: 'Extra-heavy switches',
    text: 'A star switch only answers a tall block standing on it. Every press raises or lowers the bridges of its color.',
    basic: false,
    level: parseLevel(['S###X00#T'], [], 0, 3),
    moves: moves('RRRR'),
  },
  {
    id: 'hedges',
    name: 'Toppling hedges',
    text: 'Stand right beside a hedge and roll into it: it topples that way, and the block stays put. It lands on the next tile, and an empty tile becomes floor for good, so choose the side you knock it from. Landing on solid ground, it\'s wasted: [Z] takes it back. A lying block, or one standing two tiles away, just bumps it, and a hedge can\'t fall onto a raised wall or another hedge still up.',
    basic: false,
    // From two tiles away it holds. Then right beside it, it topples into the gap and the block walks over it.
    level: parseLevel(['##......', '##......', 'S#&.###G', '........']),
    moves: moves('RURDRRRRR'),
  },
  {
    id: 'seedlings',
    name: 'Seedlings',
    text: 'A sprout in a ring of soil is floor, standing or lying. Once no part of the block is on it, a hedge grows there and shuts the way back. The hedge is like any other: a standing block topples it, and over a gap it becomes floor, so you can grow a bridge where you need one. Each seedling grows once.',
    basic: false,
    // Stand on the sprout, roll away, come round right behind the hedge it left, and push it over the gap.
    level: lightLevel(parseLevel(['.........', '.###.....', '.###.....', 'S##`.###G', '.........']), 's'),
    moves: moves('RRULDRRRRR'),
  },
  {
    id: 'tubes',
    name: 'Glass tubes',
    text: 'A cube that rolls into an open end of a glass tube slides straight through, like ice, and stops on the first tile past the far end (off the end into nothing, it falls). Anything bigger bumps the glass, except a lying block that belts feed in along the tube: it shoots out past the far end. A row of tubes needs no ground, so it can cross a gap.',
    basic: false,
    // The cube rolls in, slides through and stops just past the far end, beside its goal.
    level: parseLevel(['S#===#C'], [], 0, 1),
    moves: moves('RRR'),
  },
  {
    id: 'split',
    name: 'Splitting',
    text: 'Stand on a splitter and the block splits in two cubes: one stays, the other pops out on the marked side and moves first. [Tab] swaps which cube you move, and never counts as a move. The cube you aren\'t moving stays put like a wall: it stops slides, flights and belt pushes, and holds a wall down under it. Roll one cube into the other to join them; only the whole block can stand on the goal, and only it presses heavy switches.',
    basic: false,
    // Split, move the new cube on, swap, and roll the other into it to join; then stand up on the goal.
    level: parseLevel(['S##]##G']),
    moves: moves('RRRTRRR'),
  },
  {
    id: 'paint',
    name: 'Paint and gates',
    text: 'A tray coats whatever part of the block rests on it: a cube all over, the half of a lying block over it, a standing block\'s bottom half. Each half keeps its color as you roll. A gate lets through only a part of exactly its color, and a standing block needs both halves in it; otherwise it holds like a raised wall. The shapes cut in a gate name its color: circle red, square blue, triangle yellow.',
    basic: false,
    // Lying across both trays, the block comes up red on the west, blue on the east, and rolls through the pair of gates.
    level: parseLevel(['Sru.', '.{{.', '.##G'], [], 0, 2, gates('red', 'blue')),
    moves: moves('RDDR'),
  },
  {
    id: 'mixing',
    name: 'Mixing and water',
    text: 'A second color mixes with the first: red and blue make purple, red and yellow orange, blue and yellow green. Any coat on a mix makes mud, which no gate takes. Water washes the part resting on it bare, so you can start again.',
    basic: false,
    // Red, then yellow: orange, through the orange gate. Washed bare, then blue, through the blue gate.
    level: parseLevel(['Sry{su{C'], [], 0, 1, gates('orange', 'blue')),
    moves: moves('RRRRRRR'),
  },
  {
    id: 'padPaint',
    name: 'Flights and paint',
    text: 'A cube on a launch pad flies like a standing block, four tiles out. A landing coats or washes like any other stop. The idle cube, or a gate holding the landing part\'s color, stops a flight short like a raised wall. And a flight tips the block over at the end, so it turns the colors round like one roll.',
    basic: false,
    // Onto the red tray by air; the next flight stops short of the purple gate. Blue below makes purple, and through.
    level: parseLevel(['SR...rR..#{#C', '.........u...'], [], 0, 1, gates('purple')),
    moves: moves('RRDURRR'),
  },
  {
    id: 'hold',
    name: 'Held switches',
    text: 'A square switch works only while something rests on it: a cube, half a lying block, or the cube you aren\'t moving. Its walls stay switched while it\'s held, and switch back the moment it\'s let go. A wall that comes up under a cube waits until the cube moves off, so park a cube on the wall before the holder leaves.',
    basic: false,
    // The new cube pops onto the held switch, which keeps the wall down; the other cube rolls onto the wall, and the holder joins it there. Letting go raises the wall behind.
    // The switch, the wall and the goal in one row across the front, so the wall hides neither the switch
    // nor the goal from the camera (north to south it hid the goal, south to north the switch).
    level: parseLevel(['S..', '#..', '#..', 'V#.', 'OHG']),
    moves: moves('DDTRDTRR'),
  },
  {
    id: 'lights',
    name: 'Dark tiles and lights',
    text: 'Dark tiles are solid, but you can\'t see them, except the one you\'re standing on. A round light switch lights its color\'s dark tiles for the number of moves on it; a square one only while something rests on it. Look as long as you like: only moves count. Fall in the dark and you go back to when the light went out. [H] shows the dark tiles too.',
    basic: false,
    // The light comes on for two moves; the rest of the path is crossed from memory.
    level: parseLevel(['S##*,,,,,G'], [], 0, 2, [], parseLamps('2')),
    moves: moves('RRRRRR'),
  },
  {
    id: 'stones',
    name: 'Pushing stones',
    text: 'A stone moves only for a standing block. Stand right beside it and roll toward it: it slides one tile and you stay where you are. Lying, or standing two tiles off, you just bump it. A stone pushed onto a switch presses it; pushed over an edge, it falls and is gone for good.',
    basic: false,
    // Nudged onto the switch, which lays the bridges; standing two tiles off only bumps it. Round by the bridges.
    level: parseLevel(['SBo###G', '###0...', '###0...']),
    moves: moves('RRDRRRURR'),
  },
  {
    id: 'water',
    name: 'Water currents',
    text: 'Water pours out of a spring and carries whatever rests wholly on it downstream, until it\'s off the water or on the calm eddy of a whirlpool. Carried into a wall or a stone, you stop against it, out in the water; carried off the edge, you fall. Half on sand and half on water, the sand holds you. A stone pushed in rides too, and lodges where something stops it: a lodged stone is floor.',
    basic: false,
    // Out of the spring: lying on the stream, carried until it's half on the bank, where it holds; then
    // stood up on the water and carried to the bank by the goal.
    level: parseLevel(['Y___###G', '####....', 'S###....'], [], 0, 2, [], [], parseFlows('>*')),
    moves: moves('RUULRR'),
  },
  {
    id: 'sluices',
    name: 'Sluice gates',
    text: 'A sluice is a gate in the water, worked by switches of its color. Raised, it stops the ride and holds you against it, out in the water; lowered, the water carries you over it. Its posts are solid: you get onto and off a gate only along the flow.',
    basic: false,
    // Into the stream lying: carried up to the raised gate and held there. Back up, stand on the switch,
    // which lowers it; back into the stream, and it carries you over the gate to the bank by the goal.
    level: parseLevel(['S###o...', 'Y_____#G'], [], 0, 2, [], [], parseFlows('> > > >H >')),
    moves: moves('RDURLDR'),
  },
  {
    id: 'arches',
    name: 'Low arches',
    text: 'A low arch is a short pipe the water runs through, too low to pass standing. Carried into it standing, you stop against it, out in the water. You can\'t tip over into it, or stand up under it: its roof is in the way. Roll back, away from it, to lie down on the water, and the current carries you under. Lying, as a cube, or as a stone, you ride straight under.',
    basic: false,
    // Stood up in the stream: carried to the arch and held against it. Rolled back, away from it, lying on
    // the water, and carried under it until half on the bank by the goal.
    level: parseLevel(['...S.....', '...#.....', '...#.....', 'Y______#G'], [], 0, 2, [], [], parseFlows('> > > > >- >')),
    moves: moves('DDLR'),
  },
  {
    id: 'shapesWater',
    name: 'Shapes in water',
    text: 'The water carries every shape. A cube rides like the block standing, and slips under a low arch; a tall block standing rides too, and stops at an arch. Lying, a tall block is carried only while all three of its tiles are on the water: with an end on the bank it holds there, so it can lie across a narrow stream from bank to bank. At a bend it follows its front end.',
    basic: false,
    // Tall: tipped over, then rolled into the stream lying along it, carried until its front end is ashore,
    // and stood up on the goal.
    level: parseLevel(['S###....', 'Y_____#T'], [], 0, 3, [], [], parseFlows('>*5')),
    moves: moves('RDR'),
  },
  {
    id: 'beltsWater',
    name: 'Belts and water',
    text: 'A belt meets the water the way a launch pad does. Pushed onto the water, you ride on at once, in the same move. Carried onto a belt, you are pushed: standing (or as a cube) you end the ride wholly on it and it sends you on, but lying you stop half on it, and a belt only pushes what it wholly carries. Still one push a move.',
    basic: false,
    // Stood up in the first stream: carried onto the belt at its end, pushed into the second, carried
    // home to the bank, and two rolls onto the goal.
    level: parseLevel(['.S......', '.#......', '.#......', 'Y____v..', 'G###___Y'], [], 0, 2, [], [], parseFlows('>*4 < < <')),
    moves: moves('DDLL'),
  },
  {
    id: 'tubesWater',
    name: 'Tubes and water',
    text: 'A bamboo tube takes whatever fits it. The water carries a cube, or a block lying along the tube, into its open end and through, out past the far end; over another stream, it rides on in the same move. A standing block doesn\'t fit: the water holds it against the tube, out on the stream, and so does a tube met side on. Tubes need no ground, so one can carry you across the sky.',
    basic: false,
    // tidelab-21: standing on the stream, held at the tube's mouth; tipped over along the stream, carried
    // through and out lying on the far shore, a roll from the goal.
    level: parseLevel(['Y_____==##G', '...#.......', '...#.......', '...S.......'], [], 0, 2, [], [], parseFlows('>*5')),
    moves: moves('UULR'),
    bamboo: true,
  },
  {
    id: 'lava',
    name: 'Lava',
    text: 'Lava burns the block if any part of it touches, even half of it lying down. Burning counts as a fall: [Z] takes the move back. Along the edge of a pool, mind which way the block will tip.',
    basic: false,
    // Down too soon: half of the block lands on lava and it burns. The move is taken back, and a roll further
    // along both halves land on floor.
    level: parseLevel(['S#####z', 'zz####G', 'zzzz##z']),
    moves: moves('RDRRDR'),
  },
  {
    id: 'lavaStones',
    name: 'Stones in lava',
    text: 'A stone pushed into lava cools into floor, safe to stand on. In a still pool it cools right where you push it. A stream carries it along first, until a wall or anything else solid stops it; the lava runs on past it. Wait for it to settle: until then the lava still burns. Carried off the edge, it\'s gone.',
    basic: false,
    // Carried down the stream to the low wall, where it cools into the crossing; the second cools in the pool.
    level: parseLevel(['S######...', '###B###...', 'E$$$$$$K..', '......#...', '......#BzG'], [], 0, 2, [], [], parseFlows('@ >*6')),
    moves: moves('RRDRDRDDRRR'),
  },
  {
    id: 'lavaCut',
    name: 'Cutting a stream',
    text: 'A stream pours out of its source. If the source has a colored collar, switches of that color cut the whole stream at once, or let it pour again. While it\'s cut, its dry bed is floor: cross it, or walk along it. One color can work two streams, so cutting one may start the other.',
    basic: false,
    // The first press cuts the near stream and starts the far one; the second swaps them back.
    level: parseLevel(['....E..E..', 'S##o$#o$#G', '....$..$..'], [0, 0], 0, 2, [], [], parseFlows('@H @h v*4')),
    moves: moves('RRRRRR'),
  },
  {
    id: 'lavaBack',
    name: 'Lava coming back',
    text: 'Lava that\'s let back fills its whole bed at once, and anything resting there burns, the block too. Off a held switch, the lava is back the moment you step off, so step off onto its bed and you burn. A stone resting on the switch holds it for you while you cross.',
    basic: false,
    // The stone nudged onto the held switch keeps the river cut, so the block can cross its dry bed.
    level: parseLevel(['..O..EE..', '..B..$$..', '..S##$$#G', '.....$$..'], [0], 0, 2, [], [], parseFlows('@H @H v*6')),
    moves: moves('URRRR'),
  },
  {
    id: 'lavaLaunch',
    name: 'Launching a stone',
    text: 'A stone pushed onto a dry bed lies there loose. Let the lava back and it carries the stone off downstream, until something stops it, and the stone cools there as floor: a way to get a stone where you could never push one.',
    basic: false,
    // Nudge the stone onto the dry bed, press: the lava carries it to the low wall, where it cools, and the block crosses on it.
    level: parseLevel(['.S##o.', '.B..#.', 'E$$$$K', '....G.'], [0], 0, 2, [], [], parseFlows('@h >*4')),
    moves: moves('DRRDD'),
  },
  {
    id: 'ash',
    name: 'The ash coat',
    text: 'An ash switch is a heavy switch: stand the block on it and it\'s crusted in ash, good for as many moves on lava as the dots on the switch show, and the same dots on the block count them down. Each move that ends with any part of the block on lava costs one, whether it covers one lava tile or two, so tumbling along the lava gets further than rolling sideways across it. Under the block the lava crusts over, and sinks again once it rolls off. With none left, the next lava burns. Standing on the switch again fills it back up, never past full. Lava cut or let back under the block costs a move too, and a split cube spends one each move it waits on lava, starting with the split itself if the splitter pops it out into lava.',
    basic: false,
    // Stood on the switch, three moves of ash: three moves ending on lava (lying across the first, standing
    // on the second, lying across the third) take it to none, and it stands on the goal.
    level: parseLevel(['S##g#zzz#G']),
    moves: moves('RRRRRR'),
  },
  {
    id: 'bomb',
    name: 'The bomb',
    text: 'The powder crate is a bomb, and the four tiles beside it glow: that is how far its blast reaches. A standing block beside it kicks it a tile, as it would nudge a stone. Press a fuse switch, with any part of the block or with a stone nudged onto it, and the bomb goes off at once: a cracked wall beside it falls for good, a stone shatters, and a block in the glow is thrown away from it, as far as a launch pad flies, so a fuse right beside the bomb is a launch. Staying on a fuse does nothing more. A bomb spent or lost over an edge is gone: some levels have a dispense button for another.',
    basic: false,
    // Lying across the fuse presses it, and the bomb blasts the cracked wall above it open; the block rolls
    // through to the goal.
    level: parseLevel(['SF##Z#G', '....N..']),
    moves: moves('RRRR'),
  },
  {
    id: 'slinger',
    name: 'The slinger',
    text: 'A slinger is a catapult arm, and its flight line is always drawn on the board. Kick the bomb into it, from any side, and it flings the bomb the way its line runs: over gaps, lowered walls and stones. If the bomb hits cracked rubble it blasts a tunnel there, three tiles wide across its flight, breaking only rubble. If it hits your block it blasts beside it and throws the block on along its line. If it hits anything else standing, a raised wall or low stone, it blows up against it, over the tile before: the wall stands, but rubble and stones beside the blast break. Off the edge of the board it is lost. The block and stones bump the slinger. Either way that bomb is spent.',
    basic: false,
    // Down beside the bomb, kick it east into the slinger: it flings it north into the rubble across the way,
    // and the 3×1 opens all three; back up and along to the goal.
    level: parseLevel(['...SZZZ##G', '...#......', '...#......', '...#Nl....'], [], 0, 2, [], [], parseFlows('^')),
    moves: moves('DDRUURRRR'),
  },
  {
    id: 'recoil',
    name: 'Flung back at you',
    text: 'Stand in a slinger\'s line, with the bomb between you and the slinger, and kick the bomb in: the slinger flings it straight back at you. It blasts on the tile beside you and throws you on along its line, as far as a launch pad flies, over any gap in between. It\'s the one way some chasms are crossed: be where the bomb is going.',
    basic: false,
    // Up the column onto the slinger's line, the bomb between the block and the slinger: kicked in, it comes
    // straight back, blows up beside the block and throws it west over the gap, lying; one roll stands it on
    // the goal (mine-10, mine-11).
    level: parseLevel(['.G##...#Nl', '.......#..', '.......#..', '.......S..'], [], 0, 2, [], [], parseFlows('<')),
    moves: moves('UURL'),
  },
  {
    id: 'mines',
    name: 'Mines',
    text: 'An iron lid in the floor is a buried mine. It blows out its own tile and the four beside it, a cross. Anything coming to rest on it sets it off: any part of the block (which falls with it), a stone nudged onto it, the bomb kicked there. It blasts as the bomb does: cracked walls beside it fall, stones shatter, and a block beside it is thrown away from it. The plain floor in its cross is gone for good; the goal, switches, fuses, slingers and the hatch stay. A blast reaching another mine sets that one off too, and the bomb as well.',
    basic: false,
    // Nudged east, the stone sets off the mine beside the cracked wall: the wall falls and the floor where the
    // stone stood is gone, so the block goes round, through the wall and on to the goal. The mine and the
    // stone are in the front row and the goal off the wall's line, so the wall hides nothing (the user,
    // 2026-12-20).
    level: parseLevel(['....G', '.####', '.##Z#', '.SB(.']),
    moves: moves('RURRRU'),
  },
  {
    id: 'dispenser',
    name: 'The dispenser',
    text: 'The bomb comes out of a hatch in the floor. A dispense button is a press: come onto it, with any part of the block or a stone nudged there, and a fresh bomb rises out of the hatch. Only one bomb is out at a time, so pressing it while one is on the board does nothing, and nothing rises while something stands on the hatch. Some levels start with the hatch empty, so the first bomb needs the button too.',
    basic: false,
    // The hatch starts empty: lie across the button and a bomb rises under the cracked wall; stand on the fuse,
    // the wall falls, and the block rolls through to the goal.
    level: parseLevel(['S)#F#Z###G', '.....}....']),
    moves: moves('RRRRRR'),
  },
  {
    id: 'charge',
    name: 'The charge',
    text: 'A crate\'s square top in the floor, with red straps crossed over it, is a charge, wired to its whole island. Press a fuse on that island and it goes off: it blasts as the bomb does, and a block beside it is thrown away from it, as far as a launch pad flies. Then the whole island drops, every tile joined to it, as far as the gaps (a bridge that is out joins the next island too). Anything still on it falls with it, so line up beside the charge before you press. A blast that reaches a charge sets it off too.',
    basic: false,
    // Stand up onto the fuse beside the charge: thrown west over the gap, the island drops behind; one roll to
    // the goal.
    level: parseLevel(['G##...F/#', '......###', '......#..', '......S..']),
    moves: moves('UUL'),
  },
  {
    id: 'buried',
    name: 'Buried pieces',
    text: 'Rubble with a color glowing through its cracks has a switch buried under it, its shape on top; a brass fuse tip poking out means a fuse. A blast that opens the rubble uncovers the piece for good, and from then on it works like any other. What a buried switch moves is in plain sight from the start, in its color.',
    basic: false,
    // Lie onto the fuse: the crate's blast opens the rubble over a switch. Roll onto it: the bridge comes out,
    // and on to the goal. The crate is in front of the rubble, so the rubble never hides it (the user, 2026-12-20).
    level: buryLevel(parseLevel(['S#F#Z#0##G', '....N.....']), 'o0'),
    moves: moves('RRRRRR'),
  },
  {
    id: 'beams',
    name: 'Light beams',
    text: 'A pink crystal shines a beam in a straight line. One with a colored line round its foot is dark until that color is switched on, and goes dark again when it\'s switched off. A receiver works its color for as long as the beam reaches it: its bridges stay out, its walls stay up or down. The beam runs at chest height, over gaps, low stone and a block lying down. A block standing in it casts a shadow, and the receiver goes dark until you move on. The light never hurts you.',
    basic: false,
    // The first roll fires the crystal, and the wall it works rises. Lying beside the beam nothing changes; standing in it the wall drops, and the block tips straight into the
    // gap and on to the goal. The wall is east of the beam and the receiver well in front, so neither hides a thing.
    level: lightLevel(parseLevel(['...`...', '.......', 'So##h#G', '.......', '.......', '...`...'], [1]), 'ev1 r0'),
    moves: moves('RRRR'),
    // A pause with the wall up before going into the beam, and one with it down before rolling on.
    pauses: [1, 2],
  },
  {
    id: 'mirrors',
    name: 'Mirrors',
    text: 'A mirror bends a beam a quarter turn, on either face. One with a colored line round its foot turns to its other slant whenever that color is switched, and sends the beam the other way. It never moves from its tile, and you can\'t roll onto it.',
    basic: false,
    // The switch turns the mirror from off the board to the receiver: the bridge comes out, and the block crosses.
    level: lightLevel(parseLevel(['`...`..', '.......', 'S#o##0G', '.......', '.......', '....`..'], [1]), 'r0 /1 e^'),
    moves: moves('RRRR'),
  },
  {
    id: 'prisms',
    name: 'Prisms',
    text: 'A prism points one way. A beam into its back splits in two, out of both sides. Beams into both sides at once merge, and leave by its point as one strong beam; with only one side lit, nothing comes out. A strong beam lights receivers like any other, and it turns crystal walls to dust for good: every one in its line, and every one touching those. A shadow in either half stops the merge.',
    basic: false,
    // One press fires both crystals; the merged beam turns the wall it strikes to dust and the one beside it goes after, and the block rolls on over where it stood.
    level: lightLevel(parseLevel(['`..`..`', '.......', '.......', 'So#``#G'], [1]), 'e>1 pv e<1 w w'),
    moves: moves('RRRR'),
  },
  {
    id: 'panes',
    name: 'Walking on light',
    text: 'An empty frame is a gap until a beam passes over it: then it fills with light, and holds you like floor. Lying down you leave the beam alone. Standing up you stop it, so your own pane holds, but every pane beyond you goes out, and stays a gap for your next roll. So you can walk toward a crystal along its light, but not away from it.',
    basic: false,
    // Toward the crystal the whole way: standing on the middle pane, the two behind go out, and come back as the block lies down.
    level: lightLevel(parseLevel(['`.G`````S'], []), 'e> g*5'),
    moves: moves('LLLL'),
  },
  {
    id: 'gem',
    name: 'Crystal block',
    text: 'A pink cut-crystal tile turns the block to clear crystal. It answers any touch, like a round switch, so the next touch turns it solid again. Standing in a beam, a crystal block splits it out of both its sides. Standing between two beams, one from the left and one from the right, it joins them into one strong beam that leaves toward the bottom of the screen as each level opens. Lying down, beams pass over it as always.',
    basic: false,
    // Solid at first, stopping the left crystal's beam. Over the tile and between the two: the strong beam brings down the walls below. Back round, solid again, and over where they stood.
    level: lightLevel(parseLevel(['`S#`#`..', '.#......', '.#......', '.###``#G'], []), 'e> c e< w w'),
    moves: moves('RRLLDDRRRR'),
  },
  {
    id: 'lightBelts',
    name: 'Belts turned by light',
    text: "A belt with colored rails belongs to the crystal of that color. While the crystal is lit, the belt runs the other way. Watch the arrows: a belt pushes you the way they pointed as you started your move, so rolling out of a beam you were blocking, you still get the push you saw.",
    basic: false,
    // Off the beam's row onto belts still running south; the light gets by, they turn, and they push it north again.
    level: lightLevel(parseLevel(['`S.`', '.`#.', '.`#.', '.`G.', '.#..'], []), 'e> r0 bv0 bv0 bv0'),
    moves: moves('DDURD'),
  },
  {
    id: 'turntable',
    name: 'Turntables',
    text: 'A steel plate, three tiles by three, that turns. Each press of its button swings it a quarter turn, always the way the arrows on its border run, and everything on it goes round too: walls, belts, stones, gaps, the button and your block. Lie on it as it turns and you end up lying the other way. A button can also stand off the plate, to turn it from a distance. Lie half on and half off as you press, and the plate jams: it stays where it is, and that press is wasted.',
    basic: false,
    // Lying across its button, the block goes round with the plate and lies the other way, and rolls off up to the goal.
    level: lightLevel(parseLevel(['.....G.', '.....#.', '.....#.', '.......', 'S###`##', '.......'], []), 't5,4-'),
    moves: moves('RRRUUU'),
  },
  {
    id: 'portal',
    name: 'Portals',
    text: 'Two square portals with the same color and symbol are a pair. Stand on either and you sink into it and rise out of the other. Lie across one and it is only floor. The one you come out of won\'t send you back until you roll off and stand on it again. A stone pushed onto a portal goes through too, and rests on the other one. While it sits there the pair goes grey and shut, and both are floor until you push it off.',
    basic: false,
    // Through the near portal, out of the far one, and on to the goal.
    level: lightLevel(parseLevel(['...`##G', '.......', '.......', 'S##`...', '.......'], []), 'o0 o0'),
    moves: moves('RRRR'),
  },
  {
    id: 'switchBelts',
    name: 'Belts turned by switches',
    text: 'A belt with colored rails belongs to the switch of that color. Every press turns all of its belts round to run the other way. The same press can move walls and bridges of that color too. A belt pushes you the way its arrows pointed as you started your move, and one that turns under you waits for your next move.',
    basic: false,
    // The belts run back toward the start. The press on the way turns them, and they carry the block on toward the goal.
    level: lightLevel(parseLevel(['S#o#``#G'], [0]), 'b<0 b<0'),
    moves: moves('RRRR'),
  },
];

/** The mechanics a player meets in this level, among those that have to be unlocked. */
export function mechanicsIn(level: Level): MechanicId[] {
  const tiles = [...level.tiles, ...(level.ceiling?.tiles ?? [])];
  const groups = [...level.groups, ...(level.ceiling?.groups ?? [])];
  const found = new Set<MechanicId>();
  if (level.startShape && tiles.some((t) => t === Tile.WallUp || t === Tile.WallDown)) found.add('shapeWalls');
  if (level.startShape === 1) found.add('cube');
  if (level.startShape === 3) found.add('tall');
  const walls = tiles.some((t) => t === Tile.WallUp || t === Tile.WallDown);
  tiles.forEach((t, i) => {
    if (walls && (t === Tile.Ice || t === Tile.Conveyor)) found.add('iceWalls');
    if (walls && t === Tile.Pad) found.add('padWalls');
    if (walls && (t === Tile.ShapeSwitch || t === Tile.ExtraHeavy)) found.add('shapeWalls');
    if (t === Tile.Ice) found.add('ice');
    else if (t === Tile.Conveyor) found.add('belts');
    else if (t === Tile.Pad) found.add('pads');
    else if (t === Tile.Flip || t === Tile.FlipLocked) {
      found.add('flips');
      if (groups[i] >= 0) found.add('lockedRings');
    }
    else if (t === Tile.ExtraHeavy) found.add('extraHeavy');
    else if (t === Tile.Hedge) found.add('hedges');
    else if (t === Tile.Seedling) found.add('seedlings');
    else if (t === Tile.ShapeSwitch && groups[i] === 1) found.add('cube');
    else if (t === Tile.ShapeSwitch && groups[i] === 3) found.add('tall');
  });
  // Splatter Studio, and Toybox's tubes.
  if (tiles.includes(Tile.Door)) found.add('tubes');
  if (tiles.includes(Tile.Splitter)) found.add('split');
  const trays = new Set(tiles.flatMap((t, i) => (t === Tile.Tray ? [groups[i]] : [])));
  const paints = trays.size > 0 || tiles.includes(Tile.Gate) || tiles.includes(Tile.Wash) || !!level.startPaint;
  if (paints) found.add('paint');
  // Two colors of tray (or water, which only matters once coats can pile up) is where mixing starts.
  if (trays.size > 1 || tiles.includes(Tile.Wash)) found.add('mixing');
  if (tiles.includes(Tile.Pad) && (paints || tiles.includes(Tile.Splitter))) found.add('padPaint');
  // The Chasm.
  if (tiles.includes(Tile.HoldSwitch)) found.add('hold');
  if (tiles.includes(Tile.Dark) || tiles.includes(Tile.Lamp)) found.add('lights');
  // Tide Lab.
  if (level.stones?.length) found.add('stones');
  if (tiles.some((t) => t === Tile.Water || t === Tile.Arch || t === Tile.SluiceUp || t === Tile.SluiceDown)) found.add('water');
  if (tiles.some((t) => t === Tile.SluiceUp || t === Tile.SluiceDown)) found.add('sluices');
  if (tiles.includes(Tile.Arch)) found.add('arches');
  const shaped = !!level.startShape || tiles.some((t) => t === Tile.ShapeSwitch || t === Tile.ExtraHeavy);
  if (shaped && found.has('water')) found.add('shapesWater');
  if (found.has('water') && tiles.includes(Tile.Conveyor)) found.add('beltsWater');
  if (found.has('water') && tiles.includes(Tile.Door)) found.add('tubesWater');
  // Lava Lab.
  if (tiles.includes(Tile.Lava)) found.add('lava');
  if (found.has('lava') && level.stones?.length) found.add('lavaStones');
  const sources = new Set(tiles.flatMap((t, i) => (t === Tile.Vent ? [lavaOf(groups[i]).color] : [])));
  sources.delete(null);
  if (sources.size) found.add('lavaCut');
  if (tiles.some((t, i) => t === Tile.HoldSwitch && sources.has(groups[i]))) found.add('lavaBack');
  // A stone where a press can let a stream back can be loaded and launched. A stream only held cut
  // (lavalab-04) wants its stone on the switch instead.
  const pressed = tiles.some((t, i) => (t === Tile.SoftSwitch || t === Tile.HeavySwitch || t === Tile.ExtraHeavy) && sources.has(groups[i]));
  if (pressed && level.stones?.length) found.add('lavaLaunch');
  if (tiles.includes(Tile.Ash)) found.add('ash');
  // The mine.
  if (level.bomb) found.add('bomb');
  if (tiles.includes(Tile.Slinger)) found.add('slinger');
  // The recoil: two tiles of ground straight out along a slinger's line, for the bomb and the block kicking it in.
  level.tiles.forEach((t, i) => {
    if (t !== Tile.Slinger) return;
    const { dx, dy } = DIR_DELTA[DIRS[level.groups[i]]];
    const [x, y] = [i % level.width, Math.floor(i / level.width)];
    const ground = (k: number) => {
      const [gx, gy] = [x + dx * k, y + dy * k];
      return gx >= 0 && gy >= 0 && gx < level.width && gy < level.height && level.tiles[gy * level.width + gx] !== Tile.Empty;
    };
    if (ground(1) && ground(2)) found.add('recoil');
  });
  if (level.mines?.length) found.add('mines');
  if (tiles.includes(Tile.Dispenser)) found.add('dispenser');
  if (level.charges?.length) found.add('charge');
  if (level.cracks?.some((c) => c.under)) found.add('buried');
  // The crystal world.
  if (tiles.includes(Tile.Emitter)) found.add('beams');
  if (tiles.includes(Tile.Mirror)) found.add('mirrors');
  if (tiles.includes(Tile.Prism)) found.add('prisms');
  if (tiles.includes(Tile.Pane)) found.add('panes');
  if (tiles.includes(Tile.Gem)) found.add('gem');
  if (tiles.some((t, i) => t === Tile.Conveyor && level.groups[i] >= 4)) found.add(tiles.includes(Tile.Receiver) ? 'lightBelts' : 'switchBelts');
  if (level.plates?.length) found.add('turntable');
  if (tiles.includes(Tile.Portal)) found.add('portal');
  return [...found];
}

/**
 * Where How To Play files each entry (the user's call, 2026-11-29): the basics under the Tutorial, every
 * other entry under the first of these chapters with a level that uses it, or null if none does.
 */
export function introducedIn(m: Mechanic, chapters: Chapter[]): Chapter | null {
  return chapters.find((c) => c.levels.some((h) => mechanicsIn(h.level).includes(m.id))) ?? null;
}
