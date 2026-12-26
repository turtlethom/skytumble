import { buryLevel, lightLevel, parseFlows, parseLamps, parseLevel } from '../game/ascii';
import { Level } from '../game/types';

/**
 * Every tile in one view, for approving a theme's readability before any scenery goes on:
 * `?sheet=forest` shows bridges extended, `?sheet=forest&bridges=0` retracted. Not a puzzle.
 */
const ROWS = [
  '#o#o#o#o##f#f#f#',
  '################',
  '#x#x#x#x##~#~#~#',
  '################',
  '#X#c#n#t##^#v#<#',
  '################',
  '0011#2233##>#G##',
  '################',
  'HIJK#hijk#&&#&##',
  '################',
  'aabbddee########',
  '################',
  'S#U#R#D#L##+#C#T',
];

/** Switch target groups in reading order: all four colors of soft and heavy, then an extra-heavy. */
const SWITCH_GROUPS = [0, 1, 2, 3, 0, 1, 2, 3, 2];

export function tileSheet(bridgesOn: number): Level {
  return parseLevel(ROWS, SWITCH_GROUPS, bridgesOn);
}

/** Seedlings up close (`?sheet=forest&seeds`): sprouts beside a hedge, a fallen one's floor and a plank. Not a puzzle. */
export function seedSampleFloor(): Level {
  return lightLevel(parseLevel(['###########', '#`##`#&##f#', 'S###`######', '######o####', '###########'], [0]), 's s s');
}

/** A strip of floor for close-up samples (`?sheet=toybox&toys`, `?sheet=peaks&aerie`), beside the block. */
export function toySampleFloor(): Level {
  return parseLevel(['#############', '#############', '#############', 'S############', '#############']);
}

/**
 * A world's walls up close (`?sheet=frost&walls`), for approving their stone: two raised and two sunk
 * walls, low stone that never moves (group 1 has no switch), and the tiles walls must not be mistaken
 * for (ice, fragile, a switch) beside them. Not a puzzle.
 */
export function wallSampleFloor(): Level {
  return parseLevel([
    '##############',
    '#HH##hh##~~~##',
    '#######IIII~##',
    '#o#######I##f#',
    '###~~#######f#',
    'S##~I#IIIII###',
    '###~I#####I###',
    '##########I~~#',
  ]);
}

/**
 * Starfall's walls up close (`?sheet=night&walls`), on both floors: raised and sunk walls by flip
 * rings (a plain one, a locked orange one, an open blue one), the teal planks and moonstone switches,
 * and low stone that never moves (group 3 has no switch).
 * `&up` puts the block on the ceiling. Not a puzzle.
 */
export function starWallSampleFloor(): Level {
  return parseLevel([
    '##############',
    '#o##HH##hh##f#',
    '#######+####f#',
    'S###KKKK######',
    '####K###M##HH#',
    '##############',
    '---',
    '##############',
    '#x##JJ##jj##f#',
    '#######+####f#',
    '######KKKK####',
    '######K#q##JJ#',
    '##############',
  ], [0, 2]);
}

/**
 * Splatter Studio's tiles (`?sheet=splatter`, `&painted` coats the block orange below and green on top):
 * the paint trays, the six gate colors, water and the cutting-mat splitter, beside the switches, belts,
 * tubes, planks, walls and bridges they mix with, so paint can be judged against switch and belt colors.
 * Six gates in a north-south run, as in a corridor (one sheet each), and a seventh at a junction.
 * Not a puzzle.
 */
export function splatterSheet(painted: boolean): Level {
  const level = parseLevel(
    [
      '#o#o#o#o##x#x#x#x#',
      '##################',
      '#r#u#y##s###]#####',
      '##################',
      '.{.{.{.{.{.{..{###',
      '##################',
      '#^#v#<#>##==##ff#G',
      '##################',
      '#H#h##0011##C#####',
      '##################',
      'S#################',
    ],
    [0, 1, 2, 3, 0, 1, 2, 3],
    3,
    2,
    [1, 2, 3, 4, 5, 6, 4],
  );
  if (painted) level.startPaint = [5, 6];
  return level;
}

/**
 * The Hollow Deep's tiles (`?sheet=hollow`): dark tiles in the three light colors (no blue: it would
 * vanish in the teal haze) beside their light switches (a timed orange, a held purple, a timed red),
 * held switches as iron plates, iron gates raised and sunk, low stone, the iron seam splitter, the
 * iron-ringed goal, shape switches (cube, normal, tall) on iron plinths, frozen pools of ice, a glass tube in iron, planks, belts and a press switch to compare. The lights show lit; `&dark` leaves them
 * out, and a roll east puts the block on a dark tile in the dark (its footing glow). Not a puzzle.
 */
export function hollowSheet(): Level {
  return parseLevel(
    [
      '#o#x##O#O#O##f#f#',
      '#################',
      '#H#I#J##h##K#KK##',
      '#################',
      '#*#*#*##,,,#;;;##',
      '##########,#;#"##',
      '#]##00##G#"""#cnt',
      '#################',
      'S,,#^#v##~~~#===##',
    ],
    [0, 1, 0, 1, 2],
    1,
    2,
    [],
    parseLamps('4 held/1 6/3'),
  );
}

/**
 * Coral Cay's tiles (world 8, `?sheet=lagoon`): currents with a bend, a whirlpool round a sand islet with its eddy,
 * two springs (one current pours off the board's edge, under a low arch), sluice gates raised (orange) and lowered (blue),
 * stones, then the pieces that share its levels: soft, heavy and held switches, timber walls raised and
 * sunk, low stone, bridges, a pad, a splitter, and the late ingredients (shape switches, a belt, a tube).
 * Not a puzzle: the two cubes a split makes can't be merged after a shape switch reshapes one (validation
 * keeps splitters and shape switches apart; *Idea backlog*, merging reshaped cubes).
 */
export function lagoonSheet(): Level {
  return parseLevel(
    [
      '#o#o#x#O###B#B#R##',
      '##################',
      'Y_____######Y_____',
      '#####_##___#######',
      '#####_##_#_#######',
      '########___#######',
      '##################',
      '#H#i#J##KKK##0011#',
      '##################',
      'S##]##c#n#t##>#=#G',
    ],
    [0, 1, 0, 2],
    2,
    2,
    [],
    [],
    parseFlows('> >H > >i v > > >- > > v > > v v ^ v ^ o <'),
  );
}

/**
 * The lava world's tiles (`?sheet=crater`, `&bridges=0` retracts the bridges): still pools, a stream pouring
 * and one cut (its dry bed), two stones, raised and sunk basalt walls in all four switch colors (green, purple,
 * blue and white here), a held switch, bridges, planks, the pieces later batches bring (a pad, the splitter,
 * shape switches, belts, a tube), ash switches (2026-12-10) and the goal. The green switch at the top left
 * lets the cut stream back. Not a puzzle.
 */
export function craterSheet(bridgesOn: number): Level {
  return parseLevel(
    [
      '#o#o#o#o##x#O##B#B',
      '##################',
      'E$$$$$###E$$$$$###',
      '###########ggg####',
      '#zz####zzz########',
      '#zz#####z#########',
      '##################',
      '#H#I#J#K##h#i#j#k#',
      '##################',
      '0011#2233##f#f##U#',
      '##################',
      'S##]##c#n##>#=#<#G',
    ],
    [0, 1, 2, 3, 2, 3],
    bridgesOn,
    2,
    [],
    [],
    parseFlows('@ >*5 @h >*5'),
  );
}

/**
 * World 10's tiles (`?sheet=mine`, Copperhill Mines): switches in its four colors and stones, walls of timber shoring
 * raised and sunk and the low kind, bridges, planks; then the mine's own pieces: the crate in its hatch with its reach
 * glowing, the dispense button, a fuse, a mine, a charge, a slinger aimed east, and three cracked walls, plain, over a
 * purple switch and over a fuse. Not a puzzle (`&bridges=0` retracts the bridges).
 */
export function mineSheet(bridgesOn: number): Level {
  const level = parseLevel(
    [
      '#o#o#o#o##x#O##B#B',
      '##################',
      '#H#I#J#K##h#i#j#k#',
      '##################',
      '0011#2233##f#f####',
      '##################',
      '#)##N###F#(#/#####',
      '##################',
      '#Z#Z#Z###l########',
      '##################',
      'S#######c#n#######',
      '#################G',
    ],
    [0, 1, 2, 3, 2, 3],
    bridgesOn,
    2,
    [],
    [],
    parseFlows('>'),
  );
  return buryLevel(level, '- o1 F');
}

/**
 * World 11's pieces (`?sheet=crystal`, the crystal world, before its scenery): every piece in play, wired so one move
 * shows the light working. The block starts standing in the top beam, its shadow keeping the orange receiver dark; lie
 * it down and the beam passes over it, the orange wall sinks, the next beam reaches the green receiver, and green turns
 * the mirror below, which sends that beam north and leaves the prism's split (and the blue receiver) dark. Along the way:
 * a light pane over a gap, a fixed mirror, a crystal wall stopping a beam, two beams merging in a prism into a strong one
 * that lights the red receiver, and red turning a second prism. The chain runs on: with blue dark, the blue wall rises
 * into one of the merging beams, red goes dark, and that prism turns back and splits its beam again. Planks and a
 * green bridge lie along the front. Not a puzzle.
 */
export function crystalSheet(): Level {
  const level = parseLevel(
    [
      '`#S###``###',
      '###########',
      '`##H#`#`###',
      '#########``',
      '`##`#####I#',
      '#####`#####',
      '#`#`####`##',
      '###########',
      '`####`##J#`',
      '#ff#11####G',
    ],
    [],
    0,
  );
  return lightLevel(level, 'e> r0 r1 e> g / p<3 e< e> \\1 r3 w pv r2 e> p^ e<');
}
