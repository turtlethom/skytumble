import type { BlockLook } from './blocks';
/**
 * The look of a chapter's world. Themes only change how a level is drawn, never its rules.
 * The shared rules every theme follows are in DESIGN.md (*Chapter themes*).
 */
export interface Theme {
  /** Also set as `data-theme` on the page body, where the sky gradient and text colors are styled. */
  id: 'neutral' | 'night' | 'forest' | 'frost' | 'peaks' | 'toybox' | 'studio' | 'splatter' | 'hollow' | 'lagoon' | 'crater' | 'mine' | 'crystal';
  /** What surrounds the level. */
  sky: 'clouds' | 'stars' | 'forest' | 'frost' | 'peaks' | 'toybox' | 'studio' | 'splatter' | 'hollow' | 'lagoon' | 'crater' | 'mine' | 'spires';
  /**
   * The four switch colors, groups 0-3, if not orange, purple, blue and red. World 9 swaps green and white in
   * for orange and red, which would read as lava (grilling 2026-12-03).
   */
  groups?: [number, number, number, number];
  /** What the design tools call `groups` (orange, purple, blue and red without them), so a level's text names its colors right. */
  groupNames?: [string, string, string, string];
  hemi: { sky: number; ground: number; intensity: number };
  sun: { color: number; intensity: number };
  /** `grain`: wood grain in this color over the block (world 8's teak); `corners`: iron brackets on every face's corners (world 10's tool chest); `facets`: an opaque cut crystal in these shades, darkest first, its `corners` in metal (world 11); `look`: dressed in full (blocks.ts), as every world's will be. */
  block: { color: number; edge: number; roughness?: number; grain?: number; corners?: number; facets?: number[]; look?: BlockLook };
  /** Walkable ground. `detail` lists shades of one color, darkest first, painted over each tile: as soft blotches, as snow, as slate, or as holes in a pegboard, or as meadow grass (`volcanic` takes a fifth, an oxidised tint laid on in patches; `seam`, dark slate, takes a fifth and sixth, its copper and gold veins). */
  floor: { color: number; detail?: number[]; style?: 'snow' | 'slate' | 'pegboard' | 'meadow' | 'canvas' | 'flagstone' | 'sand' | 'volcanic' | 'seam' };
  /** Under the tiles: a block of soil, and rock spikes, a clump with dangling roots, icicles, jagged shards, dangling pegs, roots with glowing tips, or nothing more. */
  earth: { soil: number; hanging: number; style: 'rock' | 'roots' | 'icicles' | 'shards' | 'pegs' | 'glowroots' | 'plain' | 'drips' };
  /** Planks. `crystal`: thin cracked slats of clear crystal instead of wood (world 11). */
  fragile: { light: number; dark: number; weathered?: boolean; crystal?: boolean };
  /**
   * A finish for mechanics. Their shapes and color coding never change. `snow` is a color laid on
   * stone bases, belt rails and plank seams, never on a switch's or bridge's own color. `plastic` makes
   * the board a shiny building set: reflections, rounded edges, snap-on plates and tread belts. `rail`
   * colors belt rails and bridge corners. `bridgeGhost` is how solid a retracted bridge's fill looks, if
   * this world's background needs it fainter than usual. `tube` colors a glass tube's frame (Toybox's
   * toy blue by default); `bamboo` (Coral Cay) builds it of lashed bamboo canes instead. `iron` (The Hollow Deep) forges the goal's rim, held switches, splitters and
   * light badges in that color, and turns raised walls into iron gates in stone frames.
   */
  finish: { iron?: number; tube?: number; bamboo?: boolean; switchBase?: number; wood?: boolean; snow?: number; iceSheen?: boolean; brass?: number; padVents?: boolean; plastic?: boolean; rail?: number; bridgeGhost?: number };
  /**
   * Walls' stone, if not First Glade's dirt-grey brick. `ashlar` is big cut stones in uneven courses.
   * `snow` sits on the ledges, caps a raised wall's top and dusts low stone, but never the top of a
   * sunk wall, which has to read as stone in the snow. `deck` tints a wall's top, darker than its sides.
   */
  wall?: WallStone;
  /** Pushable stones' color, if the usual grey would melt into this floor (world 9's pale ash). */
  stone?: number;
  /** Where a pad flight lands, if this floor needs a color other than the usual deep blue. */
  landingMark?: number;
  /** Where a flip lands, sent from the ground and from the ceiling, if this floor needs other colors than the usual. */
  flipMark?: readonly [number, number];
}

export interface WallStone {
  /** `timber`: upright planks bolted together, a pier's piles rather than stone. `shoring`: a mine's cribbing, square timbers laid in courses, strapped with iron. `veined`: ashlar with seams of crystal running through it, in `veins`. */
  style: 'brick' | 'ashlar' | 'timber' | 'basalt' | 'shoring' | 'veined';
  /** The crystal seams' shades, for `veined`. */
  veins?: string[];
  shades: string[];
  mortar: string;
  deck: number;
  snow?: number;
  /** The tiny grains flecked over the stone, dark then light, if not granite's grey. */
  flecks?: [string, string];
  /** A plastic building brick instead of stone: glossy, with studs on top in this color. */
  studs?: number;
}

/** The ground and block every world starts from until it restyles them. */
const SKY_ISLAND = {
  block: { color: 0xf0c987, edge: 0x8a6436 },
  floor: { color: 0x86d07a },
  earth: { soil: 0x9a6b4b, hanging: 0x7d5a44, style: 'rock' },
  fragile: { light: 0xe2b26f, dark: 0xb98545 },
  finish: {},
} satisfies Partial<Theme>;

/** The plain sky-island look: labs, Easy and Medium, and chapters whose world isn't built yet. */
export const NEUTRAL: Theme = {
  ...SKY_ISLAND,
  id: 'neutral',
  sky: 'clouds',
  hemi: { sky: 0xcfe8ff, ground: 0x8a7a66, intensity: 1.4 },
  sun: { color: 0xfff4e0, intensity: 2.2 },
};

/** Starfall: a tiny storybook meadow adrift in open space. The grass stays well above the sky's brightness, so gaps read. */
const NIGHT: Theme = {
  id: 'night',
  sky: 'stars',
  hemi: { sky: 0xd6dcf5, ground: 0x8f93bd, intensity: 1.7 },
  sun: { color: 0xf1f2fb, intensity: 2 },
  block: { color: 0xdfe1ec, edge: 0x5d6284, roughness: 0.9, look: 'moonrock' },
  floor: { color: 0x8e9ae0, detail: [0x7884d2, 0x8e9ae0, 0xa0acea, 0xb4bef2], style: 'meadow' },
  earth: { soil: 0x2b2f66, hanging: 0x8fa6e8, style: 'glowroots' },
  fragile: { light: 0x1f6f78, dark: 0x185a62, weathered: true },
  finish: { switchBase: 0xd7dbea, rail: 0xd7dbea },
  // Dusk moss (chosen 2026-11-19 over moss, dark moss, blue moss and sandstone): a grey-purple stone of
  // the night itself, far darker than the grass and dull beside the bright violet rings. Dark meteorite
  // was dropped: a sunk wall's dark top read as a gap, where gaps show the darkened Earth.
  wall: {
    style: 'ashlar',
    shades: ['#545468', '#5b5b70', '#636378', '#4e4e62', '#69697e', '#58586c'],
    mortar: '#2c2c3a',
    deck: 0xb0aeb8,
    flecks: ['#25252f', '#c4c8b8'],
  },
  // Deeper than the usual, to hold up on this grass.
  flipMark: [0x7a1496, 0x0a5f66],
};

/** First Glade: a sunny storybook forest. */
const FOREST: Theme = {
  id: 'forest',
  sky: 'forest',
  hemi: { sky: 0xe6f5ff, ground: 0x7d8f60, intensity: 1.5 },
  sun: { color: 0xfff0cf, intensity: 2.4 },
  // Pale, smooth stone: well above the walls' dirt-grey brick and clear of every switch color.
  block: { color: 0xc0966b, edge: 0x4f3a2c, roughness: 0.9, look: 'planks' },
  floor: { color: 0x5fa04a, detail: [0x4f8f3f, 0x5fa04a, 0x6cae55, 0x78b85f] },
  earth: { soil: 0x5d432e, hanging: 0x6d4c33, style: 'roots' },
  fragile: { light: 0xa89c86, dark: 0x857a68, weathered: true },
  finish: { switchBase: 0x9aa58a, wood: true },
};

/** Frost Isle: a pink-gold alpine dawn. */
const FROST: Theme = {
  id: 'frost',
  sky: 'frost',
  // Dusk, but the board stays bright: it's the ice that has to read (2026-12-26).
  hemi: { sky: 0xe4ecff, ground: 0xb4c0e6, intensity: 1.7 },
  sun: { color: 0xf4f1ff, intensity: 1.95 },
  block: { color: 0x3d4d6b, edge: 0x1f2a40, roughness: 0.6, look: 'icy' },
  // Shades well below white: this light would otherwise clip them all to one flat color.
  floor: { color: 0xeee7dc, detail: [0xdfd6cb, 0xeee7dc, 0xf6f0e7, 0xfefbf5], style: 'snow' },
  earth: { soil: 0x7f93ab, hanging: 0xb5d8ef, style: 'icicles' },
  fragile: { light: 0x5f4d40, dark: 0x4a3c32, weathered: true },
  finish: { switchBase: 0x8d95a6, snow: 0xf1eee8, iceSheen: true },
  // Dark blue-grey granite: far below the snow, and nothing like ice, which is pale and glassy.
  wall: {
    style: 'ashlar',
    shades: ['#5d6776', '#66707f', '#6f7988', '#58616f', '#77818f', '#626b79'],
    mortar: '#363c47',
    deck: 0xa9adb6,
    snow: 0xf1eee8,
  },
};

/** Windy Peaks: bright grey stone in a strong wind. The slate stays sunlit, so the world doesn't feel heavy. */
const PEAKS: Theme = {
  id: 'peaks',
  sky: 'peaks',
  hemi: { sky: 0xeef0f2, ground: 0x9a8f88, intensity: 1.6 },
  sun: { color: 0xfff0d6, intensity: 2.4 },
  block: { color: 0xc8c5be, edge: 0x55534e, roughness: 0.9, look: 'windworn' },
  floor: { color: 0x6a7c98, detail: [0x5b6d89, 0x6a7c98, 0x7789a5, 0x8799b4], style: 'slate' },
  earth: { soil: 0x525a6b, hanging: 0x5f6778, style: 'shards' },
  fragile: { light: 0xd2cec4, dark: 0xaeaaa0, weathered: true },
  finish: { switchBase: 0x94969a, brass: 0xdcae50, padVents: true },
  // Rust-brown ironstone (approved 2026-11-08 over dark basalt): a warm hue far from the blue slate, and
  // well below the pale block, so a raised wall never reads as a standing block.
  wall: {
    style: 'ashlar',
    shades: ['#6b4a3a', '#74503e', '#7d5a45', '#654537', '#84604a', '#6f4d3c'],
    mortar: '#3b2a22',
    deck: 0xb3a196,
  },
  landingMark: 0x5cc8ff,
};

/** Toybox: a shiny plastic building set in a playroom in the clouds, at a pastel sunset. */
const TOYBOX: Theme = {
  id: 'toybox',
  sky: 'toybox',
  hemi: { sky: 0xf3e2f0, ground: 0xb18f9c, intensity: 0.9 },
  sun: { color: 0xffe6d0, intensity: 1.95 },
  block: { color: 0xf5c518, edge: 0x7f5a05, roughness: 0.2, look: 'bricks' },
  floor: { color: 0xa04a46, detail: [0x5e2522, 0xa04a46, 0xb86660], style: 'pegboard' },
  earth: { soil: 0x7c3733, hanging: 0xcfc2a6, style: 'pegs' },
  fragile: { light: 0xa98a60, dark: 0x93754e },
  finish: { switchBase: 0xdcd1b8, plastic: true },
  // Glossy light grey building bricks with studs (chosen 2026-11-19 over teal, which sat near the blue
  // switch color): neutral against every switch color, far from the red floor, the yellow block and
  // the ivory switch bases, and well below the block in black and white.
  wall: {
    style: 'brick',
    shades: ['#a9adb3', '#b1b5bb', '#a3a7ad', '#b6babf', '#acb0b6', '#a6aab0'],
    mortar: '#7d828a',
    deck: 0xb9bcc2,
    flecks: ['#9a9ea4', '#c4c7cc'],
    studs: 0xb3b7bd,
  },
};

/** The Tutorial: a plain dark studio in the block's own slate, with nothing to look at but the rule being taught. */
const STUDIO: Theme = {
  id: 'studio',
  sky: 'studio',
  hemi: { sky: 0xe4e9f5, ground: 0x59627c, intensity: 1.7 },
  sun: { color: 0xf4f6fc, intensity: 1.8 },
  // A light edge, or the block's sides melt into the page at the board's edge.
  block: { color: 0x3b4560, edge: 0xaab3c7, look: 'plain' },
  floor: { color: 0x98a2b8 },
  earth: { soil: 0x4c5570, hanging: 0x4c5570, style: 'plain' },
  fragile: { light: 0xc99f63, dark: 0xa77f48 },
  // The usual fill makes a retracted bridge look like a tile you could stand on.
  finish: { switchBase: 0xc9cfdc, bridgeGhost: 0.12 },
};

/**
 * Splatter Studio: a painter's atelier at golden hour (look session 2026-11-20; the room, 2026-12-26). Stretched canvas
 * floors on wooden frames, paint dripping down the sides and from underneath in off-palette browns,
 * ochres, creams and greys, and a carved plaster block. The room is warm; the board is lit near-neutral
 * so paint reads true.
 */
const SPLATTER: Theme = {
  id: 'splatter',
  sky: 'splatter',
  hemi: { sky: 0xf4efe6, ground: 0x8c7b67, intensity: 1.05 },
  sun: { color: 0xfff7ec, intensity: 1.9 },
  block: { color: 0x9b9893, edge: 0x4e4c48, roughness: 0.95, look: 'plaster' },
  floor: { color: 0xeee5d1, detail: [0xd6c9ae, 0xe6dcc6, 0xf3ecdc], style: 'canvas' },
  earth: { soil: 0x8f6c47, hanging: 0x7b6650, style: 'drips' },
  fragile: { light: 0xcfae80, dark: 0xa8865a },
  // Tubes framed in dark walnut, like the paintings' frames, not Toybox's toy blue (the user's call, 2026-11-22).
  finish: { switchBase: 0xd9d0c0, tube: 0x5e3f26 },
};

/**
 * The Hollow Deep (world 7, look session 2026-11-24): eerie ruins over a bottomless chasm at a cold teal
 * twilight. Weathered grey stone over broken stone, a pale bone block, iron gates, plates and seams.
 * The tile sheet stage: no cliffs, mist or wisps yet. The board stays lit well enough to read; the gloom
 * is in the backdrop.
 */
const HOLLOW: Theme = {
  id: 'hollow',
  sky: 'hollow',
  // Near-neutral on the board, only a breath of teal: the twilight lives in the backdrop, so the bone
  // block and the light colors read true (a teal light turned the block mint).
  hemi: { sky: 0xc8d8d5, ground: 0x141c1d, intensity: 1.0 },
  sun: { color: 0xe8f0ec, intensity: 1.45 },
  block: { color: 0xeedcbc, edge: 0x6b5a42, roughness: 0.9, look: 'limestone' },
  // Dark stone (the user, 2026-11-24: "eerie wilderness rather than an abyss"): the bone block and the
  // lights carry the brightness now.
  floor: { color: 0x5f6462, detail: [0x464b4a, 0x575c5a, 0x666b69, 0x777c79], style: 'flagstone' },
  earth: { soil: 0x2e3335, hanging: 0x3a3f42, style: 'shards' },
  fragile: { light: 0x75665a, dark: 0x5a4e44, weathered: true },
  // Ice glows a touch on its own (iceSheen), so the frozen pools read in the dusk.
  // Tubes framed in weathered iron like the gates, a shade lighter so they hold against the void (Toybox's
  // toy blue clashed with the cold stone and read as a blue wall's color).
  finish: { switchBase: 0x44494c, iron: 0x3a4044, tube: 0x566066, iceSheen: true },
  // Dark weathered ashlar for the gates' frames and for low stone that never moves: well below the floor.
  wall: {
    style: 'ashlar',
    shades: ['#35393c', '#3b3f42', '#414548', '#313538', '#46494c', '#383c3f'],
    mortar: '#16181a',
    deck: 0x6c7174,
    flecks: ['#1c1f21', '#80868a'],
  },
};

/**
 * Coral Cay, world 8, the water world (grilling 2026-11-27, session 2): sunny lagoon islands floating high
 * over a bright sea. Golden sand, darker than Frost's snow; a driftwood block (dark teak until 2026-12-26); turquoise raised water in gray
 * stone banks; every wall a weathered timber pier, so gray on the sand is only ever a pushable stone or the
 * water's stonework (the user, 2026-11-27: "go with piers"). The tile sheet stage: no palms, waterfalls or
 * sea life yet.
 */
const LAGOON: Theme = {
  id: 'lagoon',
  sky: 'lagoon',
  hemi: { sky: 0xe4f6ff, ground: 0x9c8a62, intensity: 1.45 },
  sun: { color: 0xfff0d4, intensity: 2.25 },
  block: { color: 0xefe4cf, edge: 0x5d4326, roughness: 0.9, look: 'driftwood' },
  floor: { color: 0xdfb874, detail: [0xbf9150, 0xcfa564, 0xdfb874, 0xecca8c], style: 'sand' },
  earth: { soil: 0xb98a58, hanging: 0xa27548, style: 'rock' },
  fragile: { light: 0xcdb48c, dark: 0x9d8660, weathered: true },
  // A bamboo tube instead of blue glass and plastic (the user, 2026-11-29: "more in line with coral cay's
  // biome. like a sand tube or something tropical").
  finish: { switchBase: 0xe9dcc0, bamboo: true },
  wall: {
    style: 'timber',
    shades: ['#8b7559', '#7f6a50', '#957f62', '#74614a', '#887058', '#7b684f'],
    mortar: '#33281d',
    deck: 0x6e5a44,
    flecks: ['#4a3b2b', '#a8957a'],
  },
};

/**
 * World 9, the lava world (grilling 2026-12-03): a volcano crater. Volcanic rock floor, grey and maroon, so the red block and
 * the dark dry beds read; walls of dark basalt columns (the user's pick, 2026-12-05); green and white switches
 * in place of orange and red. Its surroundings are crater.ts (2026-12-09).
 */
const CRATER: Theme = {
  id: 'crater',
  sky: 'crater',
  hemi: { sky: 0xf2e6da, ground: 0x4a3a34, intensity: 1.35 },
  sun: { color: 0xffe6cc, intensity: 2.1 },
  // Red scoria, the only red thing in the crater (2026-12-27; dark teak and a crackled cooled lava were both lost against the rock).
  block: { color: 0xd6453c, edge: 0x4a1416, roughness: 0.9, look: 'scoria' },
  // Volcanic rock, a mid warm grey (the user, 2026-12-05: pale ash "just looks like a lab floor"), oxidised in
  // patches of the maroon round a source's rim (the user, 2026-12-06: "I really like the maroonish color").
  floor: { color: 0x7a716c, detail: [0x4e4643, 0x6a625d, 0x7b736e, 0x938a84, 0x6b3a2f], style: 'volcanic' },
  earth: { soil: 0x3f2b28, hanging: 0x33221f, style: 'shards' },
  fragile: { light: 0xb89a78, dark: 0x8a6e52, weathered: true },
  // Switches sit in dark maroon rock rings, so the white one holds on the floor.
  // Tubes framed in dark maroon-rusted iron: Toybox's blue would read as a blue switch's color.
  finish: { switchBase: 0x46292a, tube: 0x5e3029 },
  // Stones of pale pumice, well above the rock and the basalt walls.
  stone: 0xc4b8a8,
  groups: [0x3fbf5f, 0xb57edc, 0x4fc3f7, 0xf4f1ea],
  groupNames: ['green', 'purple', 'blue', 'white'],
  wall: {
    style: 'basalt',
    // Basalt greys with two columns in four oxidised maroon.
    shades: ['#3d3a3c', '#4a2c29', '#36333a', '#55332e', '#403c3e', '#4c2d2b'],
    mortar: '#141213',
    deck: 0x2e2b2d,
    flecks: ['#1e1c1d', '#6a6466'],
  },
};

/**
 * World 10, the mine: Copperhill Mines (the user took Claude's four picks, 2026-12-20: "go with your picks, build the tile
 * sheet"). Dark slate floor with thin copper and gold veins; walls of timber shoring strapped with iron, so the
 * cracked walls are the only rock walls and read as the ones a blast opens; a pale ash block with iron corners, like
 * a tool chest, light on the slate and nothing like the crate's brown. Green, purple, blue and white switches, as in
 * Cinderfall: orange would read as the crate's fire.
 */
const MINE: Theme = {
  id: 'mine',
  sky: 'mine',
  // Lantern light: warm from above, the rock's dark warm grey bounced from below.
  hemi: { sky: 0xffe8c4, ground: 0x3c3430, intensity: 1.45 },
  sun: { color: 0xffe0b4, intensity: 2.1 },
  block: { color: 0xdccaa4, edge: 0x3a3632, roughness: 0.75, grain: 0xb39a70, corners: 0x3e3b38 },
  floor: { color: 0x5b5753, detail: [0x3b3835, 0x4c4946, 0x5b5753, 0x726d68, 0xc27a42, 0xe3bd55], style: 'seam' },
  earth: { soil: 0x2f2925, hanging: 0x2a2420, style: 'shards' },
  fragile: { light: 0xb9a07e, dark: 0x86704f, weathered: true },
  // Switches in dark iron rings, so the white one holds on the slate; tubes framed in the same iron.
  finish: { switchBase: 0x2e2c2a, tube: 0x3e3b38 },
  // Pale limestone, above the slate and apart from the rubble's warm greys.
  stone: 0xc9c2b4,
  groups: [0x3fbf5f, 0xb57edc, 0x4fc3f7, 0xf4f1ea],
  groupNames: ['green', 'purple', 'blue', 'white'],
  wall: {
    style: 'shoring',
    // Weathered timbers, grey-brown and duller than the crate's warm planks.
    shades: ['#6d5a46', '#76624b', '#64523f', '#7e6a52', '#6a5745', '#5f4e3d'],
    mortar: '#16110d',
    deck: 0x3a3027,
    flecks: ['#3a2d21', '#9a8670'],
  },
};

/**
 * World 11, the crystal world (settled 2026-12-21): open sky among crystal spires (spires.ts),
 * a mauve stone floor the gold beams read on, pale stone walls with crystal seams, and a
 * block of opaque blue crystal with metal corners (matte: glossy, a face flashed white mid-roll), apart from the beams' gold, so a beam running over a lying block
 * shows against it. Green for purple among the switches, which sat too close to the world's own pinks and purples (the
 * user, 2026-12-23).
 */
const CRYSTAL: Theme = {
  id: 'crystal',
  sky: 'spires',
  hemi: { sky: 0xdcecff, ground: 0x7c7890, intensity: 1.35 },
  sun: { color: 0xfff6e6, intensity: 2.1 },
  block: { color: 0x5f6f96, edge: 0x2c3352, roughness: 0.9, corners: 0xdccfe4, facets: [0x44528a, 0x53639c, 0x6476b0, 0x7a8dc6, 0x9aabdc] },
  floor: { color: 0xbfb3cb, detail: [0xa596b6, 0xb3a5c1, 0xbfb3cb, 0xd6c3d8] },
  earth: { soil: 0x75658a, hanging: 0x9a5fb4, style: 'shards' },
  fragile: { light: 0xf4c6e6, dark: 0xc79be0, crystal: true },
  finish: {},
  groups: [0xf4a940, 0x3fbf5f, 0x4fc3f7, 0xef6f6c],
  groupNames: ['orange', 'green', 'blue', 'red'],
  wall: {
    style: 'veined',
    // Pale stone, lighter than the floor and far from the crystal walls' violet.
    shades: ['#d6cdd8', '#cbc1cf', '#ddd5de', '#c4b9c9', '#d1c8d6', '#c9bccb'],
    mortar: '#85788f',
    deck: 0xa89bb2,
    flecks: ['#8d8098', '#f3edf5'],
    veins: ['#e07cc4', '#a566d8', '#f2a6da'],
  },
};

/** Chapters with a world of their own; any other chapter uses NEUTRAL. */
export const CHAPTER_THEMES: Record<string, Theme> = {
  tutorial: STUDIO,
  glade: FOREST,
  frost: FROST,
  wind: PEAKS,
  star: NIGHT,
  toy: TOYBOX,
  paint: SPLATTER,
  hollow: HOLLOW,
  cay: LAGOON,
  cinder: CRATER,
  // World 10's batches, staged among the labs until its chapter joins the campaign.
  mine: MINE,
  // A lab, but walls and hedges are for this world, and a green hedge has to read on its grass.
  gladelab: FOREST,
  seedlab: FOREST,
  // Frost Isle's walls are granite in the snow, and they have to be judged there.
  frostlab: FROST,
  beltlab: FROST,
  // The Archive's levels keep their world's look.
  oldglade: FOREST,
  oldfrost: FROST,
  // Windy Peaks' ironstone walls, judged on its slate.
  peakslab: PEAKS,
  // Starfall's dusk-moss walls with flip rings, on its two floors.
  starlab: NIGHT,
  // Toybox's grey brick walls with shapes, on its pegboard.
  toylab: TOYBOX,
  // Splatter Studio's labs, judged on its canvas.
  splitlab: SPLATTER,
  paintlab: SPLATTER,
  // The Hollow Deep's lab: the readability test bed for its look.
  chasmlab: HOLLOW,
  // World 11, Amethyst Spires: staged among the labs until its scenery is built.
  crystal: CRYSTAL,
  // The crystal world's lab, in its settled palette (the sky and scenery still to come).
  crystallab: CRYSTAL,
};

/** Every theme by id, so `?theme=forest` can preview one on any level or on the tile sheet. */
export const THEMES: Record<string, Theme> = { neutral: NEUTRAL, night: NIGHT, forest: FOREST, frost: FROST, peaks: PEAKS, toybox: TOYBOX, studio: STUDIO, splatter: SPLATTER, hollow: HOLLOW, lagoon: LAGOON, crater: CRATER, mine: MINE, crystal: CRYSTAL };

/** The theme for a handmade level, from the chapter in its id (`star-03` is in `star`). */
export function themeForLevel(id: string): Theme {
  return CHAPTER_THEMES[id.split('-')[0]] ?? NEUTRAL;
}

/** A handmade level's four switch colors for its preview; undefined where its world uses the usual ones. */
export function previewColors(id: string): string[] | undefined {
  return themeForLevel(id).groups?.map((c) => `#${c.toString(16).padStart(6, '0')}`);
}
