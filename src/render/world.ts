import * as THREE from 'three';
import { ashMoves, blockCells, crossOf, holed, paned, unburied, widestIsland, blockLength, bridgeOut, lavaAt, CarriedStone, flightLandings, flowAt, groupAt, hedgeFell, hedgeUp, isBridge, isCurrent, isSluice, isSolid, isWall, lavaOf, lavaRuns, layerView, Motion, ringLocked, sluiceUp, StepResult, tileAt as levelTileAt, onPlate, turnCell, turnDir, turnsOf, wallUp } from '../game/rules';
import { beltWay, hasPanes } from '../game/beams';
import { LAVA_DRAIN, LAVA_TOP, LAVA_RIDE_MS_PER_TILE, VENT_DRAIN, LavaSide, SMOKE_MS, Smoke, lavaMaterials, makeFlames, makeLava, makeShore, makeSmoke, makeVent, playFlames, resetLava, updateLava } from './lava';
import { Block, DIR_DELTA, DIRS, Dir, Level, Paint, State, Tile } from '../game/types';
import { lampOf } from '../game/ascii';
import { blockGeometry, blockMap, blockGlow, selfLit } from './blocks';
import { ForestScenery } from './forest';
import { ShyAnimals } from './secret';
import { FrostScenery } from './frost';
import { CONVEYOR_COLORS, cssColor } from './palette';
import { PeaksScenery } from './peaks';
import { Scenery, softDot } from './scenery';
import { makeAerieCloseUp } from './aerie';
import { FLIP_COLORS, FLIP_MARKS, makeFlipArrows, moveFlipArrows } from './fliparrows';
import { Stardust } from './stardust';
import { ReindeerCloseUp } from './ridge';
import { StarfallScenery } from './starfall';
import { StudioScenery } from './studio';
import { SplatterScenery } from './splatter';
import { HollowScenery } from './hollow';
import { batsCloseUp } from './bats';
import { Raptor, raptorFlare } from './raptor';
import { salamanderCloseUp } from './salamander';
import { LagoonScenery } from './lagoon';
import { CraterScenery } from './crater';
import { WorkingsScenery } from './workings';
import { SpiresScenery, makeSpireLifeCloseUp } from './spires';
import { StudioCat } from './cat';
import { NEUTRAL, Theme, WallStone } from './themes';
import { ToyboxScenery } from './toybox';
import { makeToySamples, plasticEnvironment } from './toys';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SoundId, StopSound } from '../audio/sfx';
import { HOLE_TIP_S } from '../audio/shared';
import { BEAM_Y, CrystalView, makeCrystalWall, makeEmitter, makeGemTile, makeMirror, makePane, makePrism, makeReceiver } from './crystal';
import { Portals } from './portal';
import { makeBorder, makeCrankButton, makeUnderside, PLATE_STEEL } from './turntable';
import { MineView, makeCrackedWall, makeDispenseButton, makeFusePlate, makeChargeLid, makeHatch, makeMineLid, makeSlinger } from './mine';

const COLORS = {
  hole: 0x1d1a2b,
  goal: 0xffd36b,
  cloud: 0xffffff,
  ice: 0xbfe6ff,
  iceEdge: 0x8fc1e6,
  glint: 0xffffff,
  belt: 0x4a5266,
  rail: 0x8a93a8,
  padStone: 0xdfe5ec,
  padRim: 0xa9b4c2,
  padVent: 0x7c8797,
  /** Pad arrows, gusts and landing marks share one colour so a mark reads as "a pad sends you here". */
  wind: 0x5cc8ff,
  /** Landing marks: a deeper blue of the same hue, so they hold up on grass. */
  mark: 0x1f8fe0,
  /** A flip tile's dark stone; its glow is its floor's color (fliparrows.ts). */
  flipStone: 0x2c2650,
  /** A locked flip ring: gone dull, with no glow and no arrows. */
  flipLocked: 0x4c4766,
  /** The padlock's shackle, and a lock for a ring under low stone that never moves. */
  lockMetal: 0xcfd3df,
  lockStone: 0x8a8a9a,
  /** The landing preview: the block's footprint where a flip would leave it. */
  preview: 0xcbb2ff,
  /** The splitter's stand-in marks (dashed cut line and wedge), and the marker over the active cube. */
  splitMat: 0x2b3038,
  /** An ash switch's rim: pale old ash, so the black ash on it stands out from the floor. */
  ashRim: 0x9d968e,
  /** Water in a wash tile: pale, so it never reads as blue paint. */
  wash: 0xd8f1f6,
  /** The pale glow under a block standing on a dark tile in the dark. */
  footGlow: 0xd6fff6,
  /** A light switch's stone (a stand-in until the Chasm's look). */
  lampStone: 0x5a5866,
  splitMark: 0xffffff,
  activeMarker: 0xffffff,
  /** The slide preview (a setting): where a slide would leave the block. A deep blue that reads on ice, snow and grass. */
  slidePreview: 0x1f7ae0,
  /** Shape switches: a stone disc like the other switches, with a bar in the block's own color. */
  shapeStone: 0xc9c2b4,
  shapeBar: 0xd9a95f,
  /** Toybox's tread belts: the molded body, and the links. */
  treadBody: 0x35323c,
};


/** Height of the ceiling layer's walking surface above the ground's. */
const CEIL_H = 4;
/** How quickly the camera swings for a peek, roughly. */
const TURN_RATE = 9;
/** Full frame rate for this long after a key or the mouse, so camera turns and peeks finish smoothly. */
const ACTIVE_MS = 1500;
/** Frame rate for the ambient motion while nothing else happens. */
const IDLE_FPS = 30;
/** After this long with no input, stop drawing (and pause the page's clouds) until something wakes it. */
const SLEEP_MS = 60_000;
/** How see-through a glass tube's blue panels get while the block is inside it (1 is solid). */
const TUBE_CLEAR = 0.16;
/** A slide braked by a wall inside a tube ends in a knock: the block rebounds this far and back. */
const KNOCK_BACK = 0.09;
const KNOCK_MS = 170;
/** A bump inside a tube is a shove against the glass, this far and back, instead of a tip through it. */
const TUBE_SHOVE = 0.06;
/** A flip: long enough to see the planet and moon trade places. */
const FLIP_MS = 800;
/** How close to a floor's own view the turn must be for that floor's soil and roots to show. */
const FLIP_SOIL_BACK = 0.1;
/** Stardust released per step along the flip's path (one step per 60th of its length), and sparks per ring. */
const TRAIL_STEPS = 60;
const TRAIL_MOTES = 2;
const BURST_SPARKS = 16;
const BURST_MS = 560;
const LANDING_PULSE_MS = 650;
/** The other floor's shadow: how far above your floor it lies, its darkness, and its softness. */
const SHADOW_LIFT = 0.02;
const SHADOW_OPACITY = 0.16;
/**
 * While peeking: how much of your own floor stays visible, how thin it's pressed as it lies on the floor
 * you're viewing, how far in front of that floor it sits, and how fast the block's outline blinks.
 */
const PEEK_GHOST = 0.24;
const PEEK_GHOST_THICKNESS = 0.02;
const PEEK_GHOST_LIFT = 0.03;
const PEEK_BLINK_MS = 340;
/** Flat footprints (the peek's block outline, the flip landing preview): just clear of belt rails, border thickness, and inset from the tile's edge. */
const FOOTPRINT_LIFT = 0.05;
const FOOTPRINT_BORDER = 0.07;
const FOOTPRINT_INSET = 0.02;
const PEEK_AXIS = new THREE.Vector3();
const SHADOW_PX = 32;
const SHADOW_BLUR = 5;
/** The other floor's bridges, as squares in their switch's color: extended, retracted, and the pulse on a change. */
const BRIDGE_ON_OPACITY = 0.9;
const BRIDGE_OFF_OPACITY = 0.35;
const BRIDGE_PULSE_MS = 1400;

/** Each bridge group gets its own colour so you can see which switch drives which bridge. */
const GROUP_COLORS = [0xf4a940, 0xb57edc, 0x4fc3f7, 0xef6f6c];

export const ROLL_MS = 170;
/** Dark tiles fading in as a light comes on, or out as it goes. */
const LIGHT_FADE_MS = 320;
/** How much a dark tile shows while the Hint key reveals them. */
const DARK_REVEAL = 0.45;
/** A wall rising or sinking: as quick as a roll, so it never holds up the next one for long. */
const WALL_MS = 170;
/** A raised wall's height: the normal block standing. */
const WALL_HEIGHT = 1.92;
const WALL_WIDTH = 0.84;
const WALL_NOTCH = 0.26;
const WALL_MERLON = 0.27;
/** How far a sunk wall's top stands above the ground: barely, so it reads as flush. */
const WALL_FLUSH = 0.02;
const WALL_DECK_TINT = 0xa39b8e;
/** A wall that never moves: under half a lying block, or a maze of them hides the lane behind each one. */
const LOW_WALL_HEIGHT = 0.42;
/** A bump: the whole tip and settle, and the part of it where the block arrives. */
const BUMP_MS = 260;
const BUMP_TOUCH = 0.3;
/** How far the top of the block travels before it touches a wall, and how far it pushes into a hedge. */
const BUMP_ROOM = 0.09;
const BUMP_INTO_LEAVES = 0.3;
/** The sine of the steepest tip, for something two tiles away. */
const BUMP_MAX_SIN = 0.6;
const BUMP_SHAKE = 0.04;
const BUMP_SHAKE_MS = 170;
const HEDGE_HEIGHT = 1.12;
const HEDGE_HALF = 0.42;
const HEDGE_FALL_MS = 300;
/** A seedling shooting up into a hedge. */
const HEDGE_GROW_MS = 320;
const HEDGE_CRUMPLE_ANGLE = 1.35;
/** Falling into a gap: the whole fall, the part spent tipping over, and how far it then drops to sit level with the floor. */
const HEDGE_BRIDGE_MS = 420;
const HEDGE_TIP_SHARE = 0.7;
const HEDGE_DROP = 0.9;
const PUSH_MS = 230;
/** How far (radians) the block's top lags behind during a belt push. */
const PUSH_LEAN = 0.32;
/** Belt flare: each chevron's glow, and the delay per tile as it ripples along the belt. */
const FLARE_MS = 380;
const FLARE_STEP_MS = 70;
/** Ice slides start fast and glide to a stop: a base time plus a little per tile. */
const SLIDE_MS_BASE = 90;
const SLIDE_MS_PER_TILE = 75;
/** A slide's glass tone starts fading this far through the slide (it eases out, so most of the way is covered) and ends this long after it stops. */
const SLIDE_FADE_FROM = 0.45;
const SLIDE_FADE_TAIL_S = 0.12;
/** A turntable's quarter turn, how high it lifts on the way, and the shudder of a jammed one. */
const PLATE_TURN_MS = 420;
const PLATE_LIFT = 0.22;
const PLATE_JAM_MS = 280;
/** A trip through a portal, into one and out of the other at once: the block's, and a stone's, which is half as tall. */
const WARP_MS = 240;
const WARP_STONE_MS = 170;
/** Conveyor chevrons travel one tile length per this many ms. */
const BELT_MS = 1100;
/** A belt light turns, spinning its arrows round. */
const BELT_TURN_MS = 170;
/** A belt a switch turns starts this long after the press, so the press doesn't cover its sound (the user, 2026-12-25). */
const BELT_TURN_WAIT_MS = 60;
/** The square of its color that spreads from it as it finishes. */
const BELT_PULSE_MS = 300;
/**
 * Falls (`World.fall`): gravity (tiles per second squared); how fast a block half on starts tipping over the edge,
 * how fast it tips faster, how far it turns before letting go (radians), and how much of its spin it keeps as it
 * slides off the corner; how much further a roll off turns over its edge before letting go; how fast a block slid or
 * pushed off noses down; the wobble of a block whose floor went from under it; how long it falls free before it's
 * gone; and how far under the floor a tile's slab and earth reach, which a falling block never passes through.
 */
const FALL_GRAVITY = 36;
const FALL_TIP_SPIN = 1.5;
const FALL_TIP_ACCEL = 30;
const FALL_TIP_SWEEP = 1.35;
const FALL_TIP_DAMP = 0.45;
const FALL_ROLL_SWEEP = 0.5;
/** Rolled off, it spins on at this share of the roll's speed: the whole roll's speed was a turn and a half on the way down. */
const FALL_ROLL_DAMP = 0.4;
/** Half over a hole: how long it takes to stand up in it, eased in and out (ms). */
const FALL_HOLE_MS = HOLE_TIP_S * 1000;
const FALL_NOSE_ACCEL = 9;
const FALL_WOBBLE = 0.8;
const FALL_FREE_MS = 800;
const FALL_BOARD_DEPTH = 1.6;
/** Launch-pad flights: a base time plus a little per tile, and how high the arc rises. */
const FLY_MS_BASE = 260;
const FLY_MS_PER_TILE = 55;
const FLY_ARC_BASE = 1.1;
const FLY_ARC_PER_TILE = 0.3;
/** A flight's air fades out over this long as the block lands. */
const FLIGHT_FADE_S = 0.08;
/**
 * A flight that hits a wall: how far through its tip it gets when it meets the wall (a fling, a
 * crash, a hop along the pads), its pace against a free flight, the settle, and for a crash the bounce
 * (with how far it drops meanwhile) and the speed the fall carries on at.
 */
const FLY_WALL_TIP_FLING = 0.55;
const FLY_WALL_TIP_CRASH = 0.45;
const FLY_WALL_TIP_HOP = 0.75;
/** How far past the stop tile's center a fling gets as it hits the wall (tiles). */
const FLY_WALL_FLING_REACH = 0.3;
const FLY_WALL_PACE = 0.75;
const FLY_WALL_KNOCK_MS = 280;
const FLY_WALL_CRASH_MS = 150;
const FLY_WALL_CRASH_DROP = 0.4;
const FLY_WALL_FALL_SPEED = 5;
/** The block's half width and half height (its box is 0.98 by 1.96). */
const BLOCK_HALF_W = 0.49;
const BLOCK_HALF_H = 0.98;
/** Gust streaks drift across a pad once per this many ms. */
const GUST_MS = 900;
/** Camera framing: elevation (rise per unit of ground distance), the closest it comes, and how much
 * of the screen the island may fill (vertically less, to keep clear of the HUD bars). */
const CAM_RISE = 1.12;
const CAM_MIN_DIST = 18;
const FIT_X = 0.86;
const FIT_Y = 0.72;
/** Hover height of the goal marker: its tip stays above a standing block's top (y = 2). */
const MARKER_Y = 2.45;
/** A won block fills the goal's hole: its top rests this far above the floor, its bottom at the hole's depth. */
const GOAL_FILL_TOP = 0;
/** The rim's opening, as a share of a tile: the block slims to it as it sinks. */
const GOAL_OPENING = 0.8;
/** How long the block takes to turn the goal's gold once flush, and how much of the rim's glow it takes on. */
const GOLD_MS = 360;
const GOLD_GLOW = 0.35;
const GOAL_DEPTH = 0.55;

interface Tween {
  start: number;
  duration: number;
  update: (t: number) => void;
  resolve: () => void;
}

/** Stones riding a current or a lava stream. */
interface StoneFlight {
  hurry: boolean;
  lava: boolean;
  tweens: Tween[];
  /** The cells each stone still has to cover, the one it's on first. */
  ahead: { x: number; y: number }[][];
  /** The cell each stone is mostly on now. */
  on: { x: number; y: number }[];
  /** When the last of them settles (`performance.now()`). */
  ends: number;
  done: Promise<void>;
}

interface TileView {
  obj: THREE.Object3D;
  baseY: number;
}

interface BridgeView {
  tile: Tile;
  group: number;
  x: number;
  y: number;
  slab: THREE.Object3D;
  /** Whether it's out, or on its way out. */
  out: boolean;
  /** Bumped by every change, so one still waiting for its light gives way to the next. */
  turn: number;
}

interface WallView {
  layer: number;
  x: number;
  y: number;
  tile: Tile;
  group: number;
  pillar: THREE.Object3D;
  /** Whether the wall is showing raised, which waits for the block to move off its tile. */
  up: boolean;
  /** As a bridge's. */
  turn: number;
}

/** A lava tile or a source. */
interface LavaView {
  x: number;
  y: number;
  group: number;
  lava: THREE.Object3D;
  /** Whether its lava shows: it waits for the block and the idle cube to leave its tile. */
  on: boolean;
  /** A source, whose lava sinks into its basin after the stream has drained. */
  vent?: boolean;
  /** Counts its moves, so a source still sinking stops when it's let pour again or the board is reset. */
  turn?: number;
}

interface HedgeView {
  x: number;
  y: number;
  layer: number;
  group: number;
  bush: THREE.Object3D;
  /** A seedling's: the sprout that shows until its hedge grows, and the mat of leaves that comes with the hedge. */
  sprout?: THREE.Object3D;
  flat?: THREE.Object3D;
  /** Counts what happens to it, so a hedge still growing stops for a topple, an undo or a restart. */
  turn: number;
}

/** The worlds with surroundings of their own, built the first time one opens. */
const SCENERY: Partial<Record<Theme['sky'], () => Scenery>> = {
  forest: () => new ForestScenery(),
  frost: () => new FrostScenery(),
  peaks: () => new PeaksScenery(),
  toybox: () => new ToyboxScenery(),
  stars: () => new StarfallScenery(),
  studio: () => new StudioScenery(),
  splatter: () => new SplatterScenery(),
  hollow: () => new HollowScenery(),
  lagoon: () => new LagoonScenery(),
  crater: () => new CraterScenery(),
  mine: () => new WorkingsScenery(),
  spires: () => new SpiresScenery(),
};

/** Three.js view of a level. Holds no game rules: the controller tells it what happened. */
export class World {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
  /** A scratch camera for working out where the real one is heading. */
  private probe = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
  private viewShift = 0;
  private sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
  private levelGroup = new THREE.Group();
  private theme: Theme = NEUTRAL;
  /** The current world's surroundings, and every world's built so far. */
  private scenery: Scenery | null = null;
  private sceneries = new Map<Theme['sky'], Scenery>();
  /** What shiny plastic reflects, drawn the first time a plastic world opens. */
  private plasticEnv: THREE.Texture | null = null;
  /** A light kept opposite the camera, so flat plastic shows a soft highlight from every view. */
  private sheen = new THREE.DirectionalLight(0xfff0e2, 0.34);
  private blockMat = new THREE.MeshStandardMaterial({ color: NEUTRAL.block.color, roughness: 0.55 });
  private blockEdgeMat = new THREE.LineBasicMaterial({ color: NEUTRAL.block.edge });
  /** After a split: the idle cube, in a dimmed copy of the block's material. */
  private twinMat = new THREE.MeshStandardMaterial({ color: NEUTRAL.block.color, roughness: 0.55 });
  private twin!: THREE.Mesh;
  /** Pushable stones, a pool of meshes on the ground's frame; `showStones` places them from a state. */
  private stoneMeshes: THREE.Mesh[] = [];
  /** The mine's bomb, fuse plates and cracked walls (World 10); null in a level without them. */
  private mine: MineView | null = null;
  /** The crystal world's pieces and beams (World 11), in levels that have any. */
  private crystal: CrystalView | null = null;
  /** Bridges and walls waiting for the light, or the dark, to reach their receiver (`answerLight`), and the cells they're on. */
  private lateGates: { cells: Set<string>; tween: Tween }[] = [];
  private stoneMat = new THREE.MeshStandardMaterial({ color: STONE_COLOR, roughness: 0.92, flatShading: true });
  private stoneGeom = makeStoneGeometry();
  /** Bumped by every sync, so a stone still falling from before an undo stops moving its mesh. */
  private stoneEpoch = 0;
  /**
   * Stones still riding from earlier nudges. They ride on while the block rolls elsewhere (the user, 2026-11-28:
   * the block waiting for one to settle was "quite pronounced" in Maelstrom), and nothing crosses their way
   * until they have settled (the user, 2026-12-04; `stonesInWay`).
   */
  private stoneFlights: StoneFlight[] = [];
  /** Smoke still rising off beds just cut. */
  private smokes: Smoke[] = [];
  /** A small arrow bobbing over the cube the arrows move, while the block is split. */
  private activeMarker!: THREE.Mesh;
  /** A bright square on the floor around the cube the arrows move. */
  private activeRing!: THREE.Group;
  private split = false;
  /** Paint coats over the block's two halves (local +y, then −y) and over the idle cube. */
  private coats!: [THREE.Mesh, THREE.Mesh];
  /**
   * The ash coat: one shell over the whole block, not a coat per half (the user, 2026-12-15: a cube is the block
   * squashed to half height, so its sides showed both halves' dice, four dots for two). Its sides carry one die
   * per square of the block (`ashShellGeometry`).
   */
  private ashShell!: THREE.Mesh;
  private twinCoat!: THREE.Mesh;
  /** Old colors fading out over new coats, after a tray. */
  private fades: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
    /** The paint the next placement of the block shows; a roll carries the old coats until it lands. */
  private blockPaint: [Paint, Paint] | undefined;
  /** While the marker hops to the other cube after a swap: where from, and when it started. */
  private markerHop: { from: THREE.Vector3; start: number } | null = null;
  /**
   * The mine: what holds a fuse down now, for the icon over it (the user, 2026-12-19: "an indicator over the
   * block too indicating that the block or whatever is holding the fuse"): the block, a stone's cell, or none.
   */
  /**
   * One group per layer. The ceiling's is mirrored (scale y −1) at CEIL_H, so every tile, mark and
   * animation is built and played exactly as on the ground and comes out upside down.
   */
  private layerGroups = [new THREE.Group(), new THREE.Group()];
  /** The block's parent per layer, with the same transform as the layer, so rolls work up there too. */
  private frames = [new THREE.Group(), new THREE.Group()];
  /** Materials per layer with their own opacity, so a layer can fade to a ghost or vanish. */
  private layerMats: { mat: THREE.Material; opacity: number; transparent: boolean }[][] = [[], []];
  private layerAlpha = [1, 1];
  /**
   * Per layer, the shadow the *other* floor casts on this one: a soft dark patch on this floor's
   * tiles wherever the other floor has a tile directly over (or under) them. Same transform as the layer.
   */
  private blueprints = [new THREE.Group(), new THREE.Group()];
  private bpAlpha = 0;
  private bpMats: THREE.MeshBasicMaterial[] = [];
  private level: Level | null = null;
  /** Bridge groups as last drawn, so a change can pulse the bridges it moved on the other floor. */
  private bridgeMask = 0;
  /** Landing previews currently shown (each drawn twice: on your floor and on the other floor). */
  private previews: THREE.Object3D[] = [];
  private slidePreviews: THREE.Object3D[] = [];
  /** Dirt and hanging rock per layer: hidden when you see a layer from behind, where it's only clutter. */
  private earths: THREE.Object3D[][] = [[], []];
  private flipGlows: THREE.MeshStandardMaterial[] = [];
  /**
   * Every flip ring, with its padlock (if a switch can lock it) and the landing mark over it on
   * the other floor. Locked, a ring has no glow and no arrows, shows its padlock and loses its mark.
   */
  private lockAt = new THREE.Vector3();
  private rings: { layer: number; x: number; y: number; glow: THREE.MeshStandardMaterial; shine: THREE.Object3D[]; lock: THREE.Object3D | null; mark: THREE.Object3D | null; locked: boolean }[] = [];
  private hasCeiling = false;
  /** The layer the block is on, and the one being looked at (differs while peeking). */
  private layer = 0;
  private peeking = false;
  /** Stands in for the block while peeking: where it would be on the floor you're looking at. */
  private peekOutline: THREE.Group;
  /** Per layer, how far its ghost has moved onto the other floor: 0 in its own place, 1 lying flat on the other. */
  private ghostShift = [0, 0];
  /** A flip turning the camera over: it sets the view itself, in step with the block. Cleared if a new level or state arrives. */
  private flipTurn: symbol | null = null;
  private stardust = new Stardust();
  private sampleBirds: THREE.Group[] = [];
  private sampleUpdate: ((seconds: number) => void) | null = null;
  /** 0 = camera above looking down, 1 = below looking up; eased toward its target. */
  private side = 0;
  private moonlight = new THREE.DirectionalLight(0xbcc8ff, 0);
  private stars: THREE.Points;
  private hemi = new THREE.HemisphereLight(0xcfe8ff, 0x8a7a66, 1.4);
  private clouds: THREE.Group[] = [];
  private block: THREE.Mesh<THREE.BufferGeometry>;
  private tiles = new Map<number, TileView>();
  private switches = new Map<number, THREE.Object3D>();
  /** Held switches by the same key as `switches`: sunk while something rests on them. */
  private holdSwitches = new Map<number, { obj: THREE.Object3D; down: boolean }>();
  /** The Chasm's dark tiles: unseen until lit (or rested on); `fade` is how much shows, 0-1. */
  private darkTiles: DarkTileView[] = [];
  /** Light switches: a glowing wisp, and for a timed one a label counting its moves of light. */
  private lampViews: { layer: number; x: number; y: number; color: number; timer: number; glow: THREE.MeshStandardMaterial; label: LampLabel | null; lit: boolean; left?: number; wisp: THREE.Object3D; halo: THREE.Sprite | null; base: number; phase: number }[] = [];
  private bridges: BridgeView[] = [];
  private walls: WallView[] = [];
  /** Stencil gates: the sheet that sinks while a block of the gate's color stands in it. */
  private gates: { layer: number; x: number; y: number; sheet: THREE.Group; down: boolean }[] = [];
  /** Pad landing marks by cell, and the level and color they are drawn for (see showLandings). */
  private landingMarks = new Map<number, THREE.Object3D>();
  /** Counts changes to the marks, so one still waiting for dust gives way to a newer one. */
  private marksTurn = 0;
  private marksFor: { level: Level; color?: number } | null = null;
  /** Set by a crash into a wall: how fast the block is already falling when fall() takes over. */
  private fallSpeed = 0;
  /** Walls that never move, per layer, gathered while building the tiles. */
  private lowWalls: { x: number; y: number; edge: boolean }[][] = [[], []];
  /** Hedges by cell, in the same key as switches. */
  private hedges = new Map<number, HedgeView>();
  /** The hedge lying across each gap one has been knocked into, built when first needed. */
  private fallen = new Map<number, THREE.Object3D>();
  private goalMarker: THREE.Object3D | null = null;
  /** After a win: the block's parts turned gold, with the materials to give back. */
  private golden: { mesh: THREE.Mesh; was: THREE.Material }[] | null = null;
  /** Each goal's gold cap, shown once the block seats in it. */
  private goalCaps: THREE.Mesh[] = [];
  /** Conveyor chevrons, each with a phase offset so they stream along the belt; cell keys as for switches. */
  private chevrons: {
    obj: THREE.Object3D;
    phase: number;
    cell: number;
    mat: THREE.MeshStandardMaterial;
    dir: Dir;
    /** 0–1 flare while the belt is shoving the block. */
    boost: number;
  }[] = [];
  /** Belts that light turns, by cell key: `run` is what spins round as one starts running the other way. */
  private turners = new Map<number, { group: number; run: THREE.Group; way: number; turn: number }>();
  /** Launch-pad arrows by cell key (y * 10000 + x), so a launch can flash them. */
  private padArrows = new Map<number, { mat: THREE.MeshStandardMaterial; boost: number }>();
  /** Wind streaks drifting over each pad along its arrow. */
  private gusts: { obj: THREE.Mesh; phase: number }[] = [];
  private lavas: LavaView[] = [];
  /** The block's charring material and its flames, while it burns. */
  private burning: { mat: THREE.MeshStandardMaterial; flames: THREE.Group; clipped: THREE.Material[]; scale: THREE.Vector3; crumbs?: THREE.InstancedMesh } | null = null;
  /** Ash crusts on lava under a part of the block or the idle cube that spent its coat there (the ash coat). */
  private crusts: { x: number; y: number; obj: THREE.Group }[] = [];
  /** Ash switches by cell, to dip when pressed; and the block's ash (moves on lava left), as shown. */
  private ashSwitches = new Map<string, THREE.Group>();
  private blockAsh: number | undefined;
  /** Counts the block's changes to clear crystal and back (`State.gem`), so an undo stops one still going. */
  private gemTurn = 0;
  private gemTiles = new Map<number, THREE.Mesh>();
  /** The solid block's face pattern, to go back to from clear crystal. */
  private solidMap: THREE.Texture | null = null;
  /** The block's shape with one picture on every face; a dressed one's has ends and sides of their own (blocks.ts). */
  private plainBlock!: THREE.BufferGeometry;
  /**
   * The coats changing (`wearCoat`), by which cube, with a token that a newer change or a fresh placing bumps to
   * stop it; and the idle cube's ash, as shown.
   */
  private wearing = { block: false, twin: false };
  private wearTokens = { block: 0, twin: 0 };
  private twinAsh = 0;
  /** The board's parts that never move, merged once the island is up (`batchStill`), and what they hide. */
  private stillBatch: { merged: THREE.Mesh[]; hidden: THREE.Mesh[] } | null = null;
  /**
   * The turntables (Turntable Lab): each one's turning pivot, and what stands on it by its cell on the level as written,
   * so everything found by cell can be filed again under the cell it has turned to (`placePlates`).
   */
  private plates: { pivot: THREE.Group; views: { x: number; y: number; tile?: TileView; sw?: THREE.Object3D; button?: THREE.Object3D; wall?: WallView; chevrons: { view: World['chevrons'][number]; dir: Dir }[] }[] }[] = [];
  private platesNow = 0;
  /** Turn buttons, by the same key as `switches`. */
  private cranks = new Map<number, THREE.Object3D>();
  /** The portals (Portal Lab), made afresh for each level. */
  private portals = new Portals();
  /** Bumped by every sync, so a turn an undo cut short stops where it is. */
  private plateEpoch = 0;
  /** Bumped by every `setLevel`, so an old level's intro doesn't batch the new one's rising tiles. */
  private builds = 0;
  /** A coat, a crust and a puff kept for good, so their shaders stay compiled (`warmLava`). */
  private lavaKeeper: THREE.Group | null = null;
  /** Eddies' swirls turning. The stream's streaks scroll in shared textures (`STREAM`), so tiles need no list. */
  private swirls: THREE.Object3D[] = [];
  /** Resting half on a current: the way it flows and the wet cell, where foam churns against the block. */
  private waterRest: { dx: number; dz: number; wet: [number, number]; sides: [boolean, boolean] } | null = null;
  private foam = makeFoam();
  /** While a ride is playing, the foam rides along as a wake at the block's front. */
  private riding = false;
  /** Stones lodged in the water, flush with the floor: a pool placed from the state. */
  private lodgedMeshes: THREE.Mesh[] = [];
  private tweens: Tween[] = [];
  /**
   * Glass tube tiles on the ground, with their blue panels' materials: while the block is in one, its
   * panels fade to clear glass so a block stuck inside never vanishes (the user's call, 2026-11-20).
   */
  private tubes: { x: number; y: number; mats: THREE.MeshStandardMaterial[]; fade: number }[] = [];
  private blockBox = new THREE.Box3();
  private tubeAt = new THREE.Vector3();
  private last = performance.now();
  /**
   * Frames that came late (over 50 ms after the one before), for the frame-rate readout: how late, what the frame
   * itself cost (all of it, and the draw), what the game did since the frame before (`note`), and whether shaders
   * or textures were made then. Kept only while the readout is open (`watchHitches`).
   */
  hitches: string[] = [];
  private watching = false;
  private notes: string[] = [];
  private lastFrameAt = 0;
  private counts = { programs: 0, textures: 0, geometries: 0 };
  /**
   * The frame log (2026-12-15, the user: "is there a way we can have a log going so i can provide it to you"): on
   * the dev server, while the readout is open, late frames and a line a second go to perf.log at the project's root
   * (vite.config.ts). `ring` keeps the last frames as [start, gap from the frame before, frame's work, draw].
   */
  private ring: number[][] = [];
  private logLines: string[] = [];
  private second = { start: 0, frames: 0, worstGap: 0, worstWork: 0, late: 0 };
  private lastStart = 0;
  /**
   * Idle rendering (the user's call, 2026-11-20: the game ate CPU when left open). Full frame rate while
   * something moves or for a moment after input; then the ambient motion runs at IDLE_FPS; after
   * SLEEP_MS with no input nothing is drawn and the page's clouds pause, until a key, the mouse or an
   * animation wakes it.
   */
  private lastInput = performance.now();
  private asleep = false;
  /** Frames actually drawn, for the play driver's frame-rate check. */
  drawn = 0;
  /** Told when the scene falls asleep or wakes, so the page can pause its own animations. */
  onSleep?: (asleep: boolean) => void;
  /** Sounds a mechanic makes as its animation starts (the game decides whether they're heard: scenes are silent). */
  sound: (id: SoundId, delay?: number, rate?: number) => StopSound = () => () => {};
  /** Something in the scenery made its sound (the whale's breath); set by the game. */
  cue: (sound: string, into?: number) => boolean = () => true;
  /** The launch pad's air while the block flies. */
  private flightSound: StopSound = () => {};
  /**
   * A move that ends in a fall, set by `prepareFall` before it plays: where the block ends, which cells around it
   * are solid, and whether it ends wholly over nothing (then its last roll, slide, push, ride or flight keeps its
   * speed into the fall instead of easing to a stop).
   */
  private falling: { block: Block; solid: (x: number, y: number) => boolean; off: boolean } | null = null;
  /** The minefield's tiles a blast can blow out (cell keys): never merged into the still board. */
  private blowable = new Set<number>();
  /** How the block was moving as the move hands over to its fall (in its floor's frame): velocity, spin, the edge it turned about. */
  private momentum: { v: THREE.Vector3; w: THREE.Vector3; dir: Dir; pivot?: THREE.Vector3; nose?: boolean } | null = null;

  private center = new THREE.Vector3();
  private viewSize = 10;
  private camIndex = 0;
  private camAngle = 0;
  /** Corners of the island's bounding box, which the camera keeps on screen. */
  private bounds: THREE.Vector3[] = [];
  /** Camera distance that fits the island, per 90° camera position; and the eased current one. */
  private fitDist = [20, 20, 20, 20];
  private camDist = 20;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    // A burning block sinks into the lava, cut off at its surface.
    this.renderer.localClippingEnabled = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene.add(this.hemi);
    // A light from below for the ceiling's walking side, which faces down; on only with a ceiling.
    this.moonlight.position.set(0, -30, 10);
    this.scene.add(this.moonlight, this.moonlight.target);
    this.stars = makeStars();
    this.stars.visible = false;
    // Behind Starfall's planets.
    this.stars.renderOrder = -9;
    this.scene.add(this.stars);
    this.layerGroups[1].position.y = CEIL_H;
    this.layerGroups[1].scale.y = -1;
    this.frames[1].position.y = CEIL_H;
    this.frames[1].scale.y = -1;
    this.blueprints[1].position.y = CEIL_H;
    this.blueprints[1].scale.y = -1;
    this.scene.add(...this.blueprints);
    this.levelGroup.add(...this.layerGroups);
    this.scene.add(...this.frames);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun, this.sun.target, this.levelGroup);
    this.sheen.visible = false;
    this.scene.add(this.sheen, this.sheen.target);

    const geom = new THREE.BoxGeometry(0.98, 1.96, 0.98);
    this.plainBlock = geom;
    selfLit(this.blockMat);
    selfLit(this.twinMat);
    this.block = new THREE.Mesh<THREE.BufferGeometry>(geom, this.blockMat);
    this.block.castShadow = true;
    this.block.add(new THREE.LineSegments(new THREE.EdgesGeometry(geom), this.blockEdgeMat));
    this.frames[0].add(this.block);
    this.twin = new THREE.Mesh(geom, this.twinMat);
    this.twin.castShadow = true;
    this.twin.add(new THREE.LineSegments(new THREE.EdgesGeometry(geom), this.blockEdgeMat));
    this.twin.scale.set(1, 0.5, 1);
    this.twin.visible = false;
    this.frames[0].add(this.twin);
    this.frames[0].add(this.foam);
    // Paint coats: a shell a hair bigger than each half, so the block's own color never shows through.
    const half = new THREE.BoxGeometry(1.004, 0.985, 1.004);
    const coat = (parent: THREE.Object3D, y: number) => {
      const m = new THREE.Mesh(half, paintMaterial(1));
      m.position.y = y;
      m.visible = false;
      parent.add(m);
      return m;
    };
    this.coats = [coat(this.block, 0.49), coat(this.block, -0.49)];
    this.ashShell = new THREE.Mesh(ashShellGeometry(2), paintMaterial(1));
    this.ashShell.visible = false;
    this.block.add(this.ashShell);
    this.twinCoat = new THREE.Mesh<THREE.BufferGeometry>(TWIN_PAINT, paintMaterial(1, true));
    this.twinCoat.visible = false;
    this.twin.add(this.twinCoat);
    const arrowGeom = new THREE.ConeGeometry(0.36, 0.7, 4).rotateX(Math.PI);
    this.activeMarker = new THREE.Mesh(
      arrowGeom,
      new THREE.MeshStandardMaterial({ color: COLORS.activeMarker, emissive: COLORS.activeMarker, emissiveIntensity: 0.6, roughness: 0.4 }),
    );
    this.activeMarker.add(new THREE.LineSegments(new THREE.EdgesGeometry(arrowGeom), new THREE.LineBasicMaterial({ color: 0x1d2330 })));
    this.activeMarker.visible = false;
    this.frames[0].add(this.activeMarker);
    this.activeRing = makeFootprint(
      new THREE.MeshBasicMaterial({ color: COLORS.activeMarker, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ color: COLORS.activeMarker, transparent: true, opacity: 1, depthWrite: false }),
    );
    setFootprint(this.activeRing, 1.4, 1.4);
    this.activeRing.visible = false;
    this.frames[0].add(this.activeRing);

    this.peekOutline = makeFootprint(
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }),
    );
    this.peekOutline.visible = false;
    this.scene.add(this.stardust.points);

    this.makeClouds();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    const wake = () => (this.lastInput = performance.now());
    for (const ev of ['keydown', 'keyup', 'pointerdown', 'pointermove', 'wheel', 'resize', 'focus']) window.addEventListener(ev, wake, { passive: true });
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** Whether to draw this frame: always while busy, at IDLE_FPS while idle, never while asleep. */
  private shouldDraw(now: number): boolean {
    const quiet = now - this.lastInput;
    const busy = this.tweens.length > 0 || quiet < ACTIVE_MS;
    const asleep = !busy && quiet > SLEEP_MS;
    if (asleep !== this.asleep) {
      this.asleep = asleep;
      this.onSleep?.(asleep);
    }
    if (busy) return true;
    // A little slack, so a 60 Hz screen draws every other frame rather than drifting between rates.
    return !asleep && now - this.last >= 1000 / IDLE_FPS - 4;
  }

  /** Camera position in 90° steps; 0 looks north. */
  get cameraIndex(): number {
    return this.camIndex;
  }

  rotateCamera(delta: number): void {
    this.camIndex = (((this.camIndex + delta) % 4) + 4) % 4;
  }

  /** Hold to look at the layer you're not on. */
  setPeek(on: boolean): boolean {
    const was = this.peeking;
    this.peeking = on && this.hasCeiling;
    return was !== this.peeking;
  }

  get twoLayers(): boolean {
    return this.hasCeiling;
  }

  /**
   * Show where flips would leave the block: one flat footprint per move that flips, at the spot
   * it ends on the other floor. Each is drawn twice: flat on your floor, cell for cell under (or
   * over) the landing like the shadow, and on the other floor itself, for when you peek.
   */
  showFlipPreviews(blocks: Block[]): void {
    for (const p of this.previews) p.removeFromParent();
    this.previews = [];
    if (!this.hasCeiling) return;
    for (const b of blocks) {
      for (const parent of [this.blueprints[this.layer], this.layerGroups[1 - this.layer]]) {
        const n = blockLength(b);
        // Your own floor's copy lies on the dark flip tiles, which need the pale violet.
        const color = parent === this.blueprints[this.layer] ? COLORS.preview : (this.theme.flipMark ?? FLIP_MARKS)[this.layer];
        const footprint = makeFootprint(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
        setFootprint(footprint, b.o === 'X' ? n : 1, b.o === 'Y' ? n : 1);
        const center = blockPosition(b);
        footprint.position.set(center.x, FOOTPRINT_LIFT, center.z);
        parent.add(footprint);
        this.previews.push(footprint);
      }
    }
  }

  /**
   * The slide setting: one flat footprint per move that slides, where the move would leave the
   * block, on the floor you're on.
   */
  showSlidePreviews(blocks: Block[]): void {
    for (const p of this.slidePreviews) p.removeFromParent();
    this.slidePreviews = [];
    const color = COLORS.slidePreview;
    for (const b of blocks) {
      const n = blockLength(b);
      const footprint = makeFootprint(
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false }),
      );
      setFootprint(footprint, b.o === 'X' ? n : 1, b.o === 'Y' ? n : 1);
      const center = blockPosition(b);
      footprint.position.set(center.x, FOOTPRINT_LIFT, center.z);
      this.layerGroups[this.layer].add(footprint);
      this.slidePreviews.push(footprint);
    }
  }

  /**
   * The grid direction that moves the block toward a screen direction (0 up, 1 right, 2 down,
   * 3 left), worked out from where the camera is heading, so controls stay screen-relative
   * however the view is rotated or turned over.
   */
  gridDirForScreen(screen: number): Dir {
    const probe = this.probe;
    probe.aspect = this.camera.aspect;
    probe.updateProjectionMatrix();
    this.placeCamera(this.camIndex * (Math.PI / 2), this.fitDist[this.camIndex], this.sideTarget(), probe);
    const planeY = this.layer ? CEIL_H : 0;
    const origin = new THREE.Vector3(this.center.x, planeY, this.center.z).project(probe);
    const [wx, wy] = [[0, 1], [1, 0], [0, -1], [-1, 0]][screen];
    let best: Dir = 'up';
    let bestDot = -Infinity;
    for (const d of DIRS) {
      const { dx, dy } = DIR_DELTA[d];
      const p = new THREE.Vector3(this.center.x + dx, planeY, this.center.z + dy).project(probe);
      const vx = (p.x - origin.x) * probe.aspect;
      const vy = p.y - origin.y;
      const dot = (vx * wx + vy * wy) / Math.hypot(vx, vy);
      if (dot > bestDot) [best, bestDot] = [d, dot];
    }
    return best;
  }

  // -------------------------------------------------------------------------
  // Level construction.

  /** Build a level. The island rises into place once `ready` resolves, so a title covering it can lift first. */
  setLevel(level: Level, state: State, theme: Theme, ready: Promise<void> = Promise.resolve()): Promise<void> {
    this.flipTurn = null;
    this.builds++;
    this.unbatchStill();
    this.layerGroups.forEach((g) => g.clear());
    this.tiles.clear();
    this.layerMats = [[], []];
    this.earths = [[], []];
    this.level = level;
    this.flipGlows = [];
    this.rings = [];
    this.hasCeiling = !!level.ceiling;
    this.applyTheme(theme);
    this.switches.clear();
    this.cranks.clear();
    this.portals.dispose();
    this.portals = new Portals();
    this.frames[0].add(this.portals.group);
    this.plates = [];
    this.platesNow = 0;
    this.ashSwitches.clear();
    this.holdSwitches.clear();
    this.gemTiles.clear();
    this.darkTiles = [];
    this.lampViews = [];
    this.bridges = [];
    this.walls = [];
    this.gates = [];
    this.tubes = [];
    this.lowWalls = [[], []];
    this.hedges.clear();
    this.fallen.clear();
    this.goalMarker = null;
    this.clearGold();
    this.goalCaps = [];
    this.chevrons = [];
    this.turners.clear();
    this.padArrows.clear();
    this.gusts = [];
    this.swirls = [];
    resetStream();
    resetLava();
    this.clearSmoke();
    this.lavas = [];
    this.waterRest = null;
    this.mine?.dispose();
    this.mine = level.bomb || level.cracks || level.mines || level.charges ? new MineView(level, (ms, f) => this.tween(ms, f), (id, delay, rate) => void this.sound(id, delay, rate)) : null;
    if (this.mine) this.frames[0].add(this.mine.group);
    this.crystal?.dispose();
    this.crystal = CrystalView.wanted(level) ? new CrystalView(level, (ms, f) => this.tween(ms, f), (id, delay) => this.sound(id, delay)) : null;
    this.lateGates = [];
    if (this.crystal) this.frames[0].add(this.crystal.group);

    const layers = this.hasCeiling ? [0, 1] : [0];
    for (const layer of layers) {
      const view = layerView(level, layer);
      for (let y = 0; y < level.height; y++) {
        for (let x = 0; x < level.width; x++) {
          const i = y * level.width + x;
          const obj = this.buildTile(view.tiles[i], view.groups[i], x, y, layer);
          if (!obj) continue;
          obj.position.set(x, 0, y);
          this.layerGroups[layer].add(obj);
          this.tiles.set(this.cellKey(layer, x, y, level.width, level.height), { obj, baseY: 0 });
        }
      }
    }
    // The minefield: the plain floor in each mine's cross can blow out, so it stays out of the merged board.
    this.blowable.clear();
    for (const m of level.mines ?? []) {
      for (const [x, y] of crossOf(m)) {
        if (x < 0 || y < 0 || x >= level.width || y >= level.height || level.tiles[y * level.width + x] !== Tile.Floor) continue;
        if (level.bomb?.x === x && level.bomb.y === y) continue;
        const key = this.cellKey(0, x, y, level.width, level.height);
        const view = this.tiles.get(key);
        if (!view) continue;
        this.blowable.add(key);
        this.mine?.addCell(x, y, view.obj);
      }
    }
    // A charge's island can drop whole, every tile on it as far as its bridges ever reach.
    for (const c of level.charges ?? []) {
      for (const i of widestIsland(level, c)) {
        const [x, y] = [i % level.width, Math.floor(i / level.width)];
        const key = this.cellKey(0, x, y, level.width, level.height);
        const view = this.tiles.get(key);
        if (!view || this.blowable.has(key)) continue;
        this.blowable.add(key);
        this.mine?.addCell(x, y, view.obj);
      }
    }
    for (const layer of layers) {
      if (!this.lowWalls[layer].length) continue;
      const mass = makeLowWalls(this.lowWalls[layer], theme);
      this.layerGroups[layer].add(mass);
      // Below every cell's key, so it joins the island's rise as one piece.
      this.tiles.set(-1 - layer, { obj: mass, baseY: 0 });
    }
    // Landing marks ride on their tiles, so they rise in with the island and fall with a broken tile:
    // blue where a pad flight can land, the flip tile's own color where a flip lands (on the other floor, over it).
    const tileAt = (layer: number, x: number, y: number) => this.tiles.get(this.cellKey(layer, x, y, level.width, level.height));
    for (const layer of layers) {
      const view = layerView(level, layer);
      view.tiles.forEach((t, i) => {
        if (t !== Tile.Flip && t !== Tile.FlipLocked) return;
        const [x, y] = [i % level.width, Math.floor(i / level.width)];
        const mark = makeLandingMark((theme.flipMark ?? FLIP_MARKS)[layer]);
        tileAt(1 - layer, x, y)?.obj.add(mark);
        const ring = this.rings.find((r) => r.layer === layer && r.x === x && r.y === y);
        if (ring) ring.mark = mark;
      });
    }
    this.buildPlates(level);
    if (this.portals.any) this.portals.prepare([this.block, new THREE.Mesh(this.stoneGeom, this.stoneMat)], this.frames[0].localToWorld(new THREE.Vector3()).y);
    this.landingMarks.clear();
    this.marksFor = { level, color: theme.landingMark };
    this.showLandings(state);
    this.showLocks(state);
    for (const layer of layers) {
      this.layerGroups[layer].traverse((o) => {
        if (o.userData.earth) this.earths[layer].push(o);
        const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
        // A goal's gold cap fades itself in at the win, after which the level is over.
        if (mat && !Array.isArray(mat) && !mat.userData.ownFade) {
          // A material kept between levels may still be faded out from the last one: read its true values.
          const kept = mat.userData.keptBetweenLevels;
          this.layerMats[layer].push({ mat, opacity: kept ? 1 : mat.opacity, transparent: kept ? false : mat.transparent });
        }
      });
    }
    this.layer = state.layer ?? 0;
    this.buildBlueprints(state.bridges);
    this.bpAlpha = this.bpTarget();
    this.side = this.sideTarget();
    this.layerAlpha = [0, 1].map((l) => this.alphaTarget(l));
    this.applyLayerAlpha();

    // Frame the tiles themselves, not the grid: a wide, shallow level shouldn't be framed as a square.
    const xs: number[] = [];
    const zs: number[] = [];
    for (const layer of layers) {
      layerView(level, layer).tiles.forEach((t, i) => {
        if (t === Tile.Empty) return;
        xs.push(i % level.width);
        zs.push(Math.floor(i / level.width));
      });
    }
    for (const p of level.plates ?? []) xs.push(p.x - 1, p.x + 1), zs.push(p.y - 1, p.y + 1);
    const [minX, maxX, minZ, maxZ] = [Math.min(...xs) - 0.5, Math.max(...xs) + 0.5, Math.min(...zs) - 0.5, Math.max(...zs) + 0.5];
    this.center.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    this.viewSize = Math.max(maxX - minX, maxZ - minZ, 6);
    this.bounds = [];
    // Leave headroom for the tallest block the level can make (a tall block stands three high).
    const canBeTall = level.startShape === 3 || level.tiles.some((t, i) => t === Tile.ShapeSwitch && level.groups[i] === 3);
    // Two floors show one at a time (a peek turns the camera to the other side), so each is framed like
    // one floor: making room for both floors' full height framed short boards from far off (chasmlab-05).
    const ys = this.hasCeiling ? [-0.6, 2.6] : [-0.6, canBeTall ? 3 : 2];
    for (const x of [minX, maxX]) for (const z of [minZ, maxZ]) for (const y of ys) this.bounds.push(new THREE.Vector3(x, y, z));
    this.fitCamera();
    this.camDist = this.fitDist[this.camIndex];
    // Spread clouds below and around the islands, scaled to the level.
    for (const c of this.clouds) {
      const r = c.userData.radius + this.viewSize * 0.4;
      c.position.set(
        this.center.x + Math.cos(c.userData.angle) * r,
        -c.userData.depth,
        this.center.z + Math.sin(c.userData.angle) * r,
      );
    }
    const cells = (tile: Tile) =>
      level.tiles.flatMap((t, i) => (t === tile ? [{ x: i % level.width, z: Math.floor(i / level.width) }] : []));
    const solid = level.tiles.flatMap((t, i) => (t !== Tile.Empty && !isBridge(t) ? [{ x: i % level.width, z: Math.floor(i / level.width) }] : []));
    this.scenery?.place(this.center, this.viewSize, { ice: cells(Tile.Ice), pads: cells(Tile.Pad), solid });
    this.frameScenery();
    this.stars.position.copy(this.center);
    this.moonlight.target.position.copy(this.center);
    this.moonlight.position.copy(this.center).add(new THREE.Vector3(-8, -30, 12));
    this.fitShadows(level);
    this.syncState(state);
    // The crate comes up out of its hatch in the intro: unseen until then.
    this.mine?.hideUntilRise();
    if (level.tiles.includes(Tile.Lava) || level.tiles.includes(Tile.Vent)) this.warmLava();
    else this.lavaKeeper?.removeFromParent();
    // The board's shaders compiled now, while it's built, not on the first frame that draws it (2026-12-15, the
    // frame log: a level's first frame compiled 17 shaders in 200 ms).
    const t = performance.now();
    this.renderer.compile(this.scene, this.camera);
    this.event(`level shaders ${Math.round(performance.now() - t)} ms`);
    return ready.then(() => this.intro());
  }

  /** Stand the three sample toys on the current floor, for `?sheet=toybox&toys`. */
  showToySamples(): void {
    this.layerGroups[0].add(makeToySamples(this.center));
  }

  /** Windy Peaks' structures and birds close up on a strip of floor, for `?sheet=peaks&aerie`, without the ones around the board. */
  showAerie(): void {
    const { group, birds, update } = makeAerieCloseUp(this.center);
    this.layerGroups[0].add(group);
    this.sampleBirds = birds;
    this.sampleUpdate = update;
    if (this.scenery instanceof PeaksScenery) this.scenery.aerie.group.visible = false;
  }

  /** First Glade's rabbits and squirrels up close (`?sheet=forest&warren`): rabbits hopping about, squirrels out all the time. */
  showWarren(): void {
    const { x, z } = this.center;
    const patch = (spots: [number, number][]) => ({ spots: spots.map(([a, b]): [number, number] => [x + a, z + b]), ground: () => 0, size: 2 });
    const patches = [patch([[-3.4, 1], [-0.6, 1.2], [-0.8, -1], [-3.2, -1]]), patch([[0.9, -1], [2.8, 0.9], [0.8, 1.2]])];
    // One runs its round on the floor, never hiding; the other's stops are all one spot, so it stays to be looked at.
    const spots: [number, number][][] = [[[3.6, 1.3], [5.8, 1.2], [5.6, -0.4], [3.6, -0.2]], [[4.8, -1.6], [4.9, -1.6], [4.8, -1.5], [4.8, -1.6]]];
    const nooks = spots.map((stops) => ({
      stops: stops.map(([a, b]): [number, number] => [x + a, z + b]),
      foot: (a: number, b: number) => new THREE.Vector3(a, 0, b),
      hide: 0,
      size: 2,
    }));
    const animals = new ShyAnimals(patches, nooks);
    this.layerGroups[0].add(animals.group);
    this.sampleUpdate = (s) => animals.update(s);
  }

  /** Frost Isle's reindeer up close on a strip of floor, for `?sheet=frost&summit`, without the ridge. */
  showReindeer(): void {
    const sample = new ReindeerCloseUp(this.center);
    this.layerGroups[0].add(sample.group);
    this.sampleUpdate = (s) => sample.update(s);
    if (this.scenery instanceof FrostScenery) this.scenery.ridge.group.visible = false;
  }

  /** Amethyst Spires' whale, calf and the armadillo's island up close (`?sheet=crystal&whale`), without the spires. */
  showWhales(): void {
    const { group, update } = makeSpireLifeCloseUp();
    group.position.copy(this.center);
    this.layerGroups[0].add(group);
    this.sampleUpdate = (s) => update(s, this.renderer.domElement.height);
    if (this.scenery) this.scenery.group.visible = false;
  }

  /** Splatter Studio's cat up close (`?sheet=splatter&cat`), beside the block, for approving it. */
  showCatCloseUp(): void {
    const cat = new StudioCat();
    cat.group.scale.setScalar(0.5);
    cat.group.position.set(this.center.x + 2, 0, this.center.z);
    cat.group.rotation.y = -Math.PI / 2 + 0.4;
    this.layerGroups[0].add(cat.group);
    this.sampleUpdate = (s) => cat.update(s);
  }

  /** Cinderfall's salamanders up close, walking the floor (`?sheet=crater&salamander`), for approving them. */
  showSalamanders(): void {
    const animals = salamanderCloseUp(this.center);
    this.layerGroups[0].add(animals.group);
    let last = 0;
    this.sampleUpdate = (s) => {
      animals.update(s, last ? s - last : 0);
      last = s;
    };
  }

  /** Copperhill Mines' bats up close, flying and asleep (`?sheet=mine&bats`), for approving them. */
  showBats(): void {
    const bats = batsCloseUp(this.center);
    this.layerGroups[0].add(bats.group);
    this.sampleUpdate = (s) => bats.update(s);
  }

  /** The Hollow Deep's hunter up close (`?sheet=hollow&raptor`), circling the block and flaring each time round, for approving it. */
  showRaptorCloseUp(): void {
    const plumage = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const raptor = new Raptor(plumage);
    this.layerGroups[0].add(raptor.group);
    this.sampleUpdate = (s) => {
      const a = s * 0.5;
      raptor.group.position.set(this.center.x + Math.cos(a) * 3, 2.4, this.center.z + Math.sin(a) * 2.4);
      raptor.group.rotation.set(0, Math.PI - a, 0.2, 'YXZ');
      const k = (s / 6) % 1;
      const flare = raptorFlare(k);
      plumage.color.setRGB(0.3 + flare * 0.3, 0.32 + flare * 0.5, 0.33 + flare * 0.46);
      raptor.update(k, flare);
    };
  }

  /** What the last frame cost, for the frame-rate readout. */
  get renderStats(): { calls: number; triangles: number } {
    return this.renderer.info.render;
  }

  /** Tile map key: one per layer cell. Switch, pad and belt maps use `layer * 1e8 + y * 10000 + x`. */
  private cellKey(layer: number, x: number, y: number, width: number, height: number): number {
    return (layer * height + y) * width + x;
  }

  private buildTile(tile: Tile, group: number, x: number, y: number, layer = 0): THREE.Object3D | null {
    if (tile === Tile.Empty) return null;
    const cell = layer * 1e8 + y * 10000 + x;
    const g = new THREE.Group();
    // Deterministic per-cell variation so islands look natural.
    const jitter = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;

    if (isWall(tile)) {
      // No switch in this level means it never moves: low enough to see over, with no color to name.
      // They're all drawn as one mass, since a maze has dozens, with soil only at the island's edge.
      if (!this.hasSwitch(group)) {
        this.lowWalls[layer].push({ x, y, edge: this.onIslandEdge(layer, x, y) });
        return null;
      }
      const view = this.theme.finish.iron !== undefined
        ? makeGate(this.groupColor(group), wallStone(this.theme), this.theme.finish.iron)
        : makeWall(this.groupColor(group), wallStone(this.theme));
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), view.frame, view.pillar);
      this.walls.push({ layer, x, y, tile, group, pillar: view.pillar, up: true, turn: 0 });
      return g;
    }

    if (tile === Tile.Hedge) {
      const { bush, flat } = makeHedge(jitter);
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), flat, bush);
      this.hedges.set(cell, { x, y, layer, group, bush, turn: 0 });
      return g;
    }

    if (tile === Tile.Seedling) {
      const { bush, flat } = makeHedge(jitter);
      const sprout = makeSprout(jitter);
      bush.visible = flat.visible = false;
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), flat, bush, sprout);
      this.hedges.set(cell, { x, y, layer, group, bush, sprout, flat, turn: 0 });
      return g;
    }

    if (isBridge(tile)) {
      const color = this.groupColor(group);
      const ghost = box(0.94, 0.04, 0.94, color, { transparent: true, opacity: this.theme.finish.bridgeGhost ?? 0.4 });
      ghost.position.y = -0.1;
      // A retracted bridge keeps its group's color at the edges, so it still names its switch on a pale sky.
      for (const [dx, dz, w, d] of [[0, -0.44, 0.94, 0.06], [0, 0.44, 0.94, 0.06], [-0.44, 0, 0.06, 0.82], [0.44, 0, 0.06, 0.82]]) {
        const edge = box(w, 0.045, d, rimColor(color, 0.8), { transparent: true, opacity: 0.85 });
        edge.position.set(dx, -0.1, dz);
        g.add(edge);
      }
      // The slab's body is the rim: a darker shade of the group's color around a bright plate.
      const { plastic, switchBase } = this.theme.finish;
      const slab = box(0.96, 0.16, 0.96, rimColor(color), { roughness: plastic ? 0.3 : 0.7 });
      slab.position.y = -0.08;
      const plate = box(0.84, 0.01, 0.84, color, { roughness: plastic ? 0.5 : 0.7 });
      plate.position.y = 0.085;
      slab.add(plate);
      if (this.theme.finish.wood) {
        // Plank seams across the plate, in the same hue so the group's color still reads first.
        for (const z of [-0.14, 0.14]) {
          const seam = box(0.84, 0.004, 0.025, rimColor(color, 0.75), { roughness: 0.9 });
          seam.position.set(0, 0.092, z);
          slab.add(seam);
        }
      }
      const brass = this.theme.finish.brass ?? this.theme.finish.rail;
      if (brass !== undefined) {
        // Small brass or stone corners on the slab, clear of the group's color in the middle.
        for (const [dx, dz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
          const corner = box(0.11, 0.008, 0.11, brass, { metalness: 0.15, roughness: 0.5 });
          corner.position.set(dx, 0.085, dz);
          slab.add(corner);
        }
      }
      if (plastic && switchBase !== undefined) {
        // Ivory pegs at the corners, snapping the slab to its neighbors.
        const peg = new THREE.MeshStandardMaterial({ color: switchBase, roughness: 0.3 });
        for (const [dx, dz] of [[-0.39, -0.39], [0.39, -0.39], [-0.39, 0.39], [0.39, 0.39]]) {
          const stud = new THREE.Mesh(pegGeometry, peg);
          stud.position.set(dx, 0.095, dz);
          slab.add(stud);
        }
      }
      g.add(ghost, slab);
      this.bridges.push({ tile, group, x, y, slab, out: true, turn: 0 });
      return g;
    }

    if (tile === Tile.Fragile) {
      const { light, dark, weathered, crystal } = this.theme.fragile;
      if (crystal) {
        g.add(...crystalSlats(light, dark, jitter));
        return g;
      }
      if (this.theme.finish.plastic) {
        // Three thin slats on a flimsy frame: still planks, but molded and snapped together.
        for (let p = -1; p <= 1; p++) {
          const slat = rounded(0.31, 0.055, 0.96, p === 0 ? dark : light, 0.02, { roughness: 0.3 });
          slat.position.set(p * 0.32, -0.03, 0);
          g.add(slat);
        }
        const frame = rimColor(dark, 0.62);
        for (const z of [-0.36, 0.36]) {
          const bar = box(0.9, 0.03, 0.05, frame, { roughness: 0.35 });
          bar.position.set(0, -0.07, z);
          g.add(bar);
        }
        return g;
      }
      for (let p = -1; p <= 1; p++) {
        const plank = box(0.3, 0.12, 0.96, p === 0 ? dark : light);
        plank.position.set(p * 0.32, -0.06, 0);
        g.add(plank);
        if (weathered) {
          // Worn grain along each plank: this wood has seen better days.
          for (const [dz, len] of [[-0.22, 0.34], [0.2, 0.42]]) {
            const grain = box(0.03, 0.004, len, rimColor(p === 0 ? dark : light, 0.68), { roughness: 1 });
            grain.position.set(p * 0.32 + (dz > 0 ? 0.05 : -0.05), 0.002, dz);
            g.add(grain);
          }
        }
      }
      const { snow } = this.theme.finish;
      if (snow !== undefined) {
        // A little snow caught in the seams between the planks.
        for (const x of [-0.16, 0.16]) {
          const seam = box(0.05, 0.006, 0.9, snow, { roughness: 1 });
          seam.position.set(x, 0.002, 0);
          g.add(seam);
        }
      }
      return g;
    }

    if (tile === Tile.Goal) {
      const pit = box(0.9, 0.5, 0.9, COLORS.hole);
      pit.position.y = -0.35;
      g.add(pit);
      const { wood, plastic, iron } = this.theme.finish;
      if (iron !== undefined) {
        // The Hollow Deep: an iron ring round the hole with a thin gold inlay on top, so the goal keeps its gold.
        const ironMat = new THREE.MeshStandardMaterial({ color: iron, roughness: 0.5, metalness: 0.5 });
        const gold = new THREE.MeshStandardMaterial({ color: COLORS.goal, emissive: COLORS.goal, emissiveIntensity: 0.5, roughness: 0.6 });
        for (const [dx, dz, w, d] of [[0, -0.44, 0.96, 0.08], [0, 0.44, 0.96, 0.08], [-0.44, 0, 0.08, 0.96], [0.44, 0, 0.08, 0.96]]) {
          const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), ironMat);
          edge.position.set(dx, -0.1, dz);
          edge.receiveShadow = true;
          const inlay = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w - 0.1 : 0.035, 0.01, w > d ? 0.035 : d - 0.1), gold);
          inlay.position.set(dx, 0.004, dz);
          g.add(edge, inlay);
        }
        for (const rx of [-0.44, 0.44]) {
          for (const rz of [-0.44, 0.44]) {
            const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshStandardMaterial({ color: rimColor(iron, 1.5), roughness: 0.5, metalness: 0.5 }));
            rivet.position.set(rx, 0.01, rz);
            rivet.scale.y = 0.6;
            g.add(rivet);
          }
        }
      }
      const rim = new THREE.MeshStandardMaterial({
        color: COLORS.goal,
        emissive: COLORS.goal,
        emissiveIntensity: wood ? 0.3 : plastic ? 0.2 : 0.6,
        roughness: wood ? 0.8 : plastic ? 0.22 : 1,
      });
      for (const [dx, dz, w, d] of iron !== undefined ? [] : [[0, -0.44, 0.96, 0.08], [0, 0.44, 0.96, 0.08], [-0.44, 0, 0.08, 0.96], [0.44, 0, 0.08, 0.96]]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), rim);
        edge.position.set(dx, -0.1, dz);
        edge.receiveShadow = true;
        g.add(edge);
      }
      if (wood || this.theme.finish.brass !== undefined) {
        // Darker joints at the corners: a framed wooden edge, or brass fittings.
        for (const dx of [-0.44, 0.44]) {
          for (const dz of [-0.44, 0.44]) {
            const joint = box(0.09, 0.006, 0.09, this.theme.finish.brass ?? rimColor(COLORS.goal, 0.62), { roughness: 0.9 });
            joint.position.set(dx, 0.002, dz);
            g.add(joint);
          }
        }
      }
      // Once the block seats, a gold cap fades in over the whole tile, hiding the rim's joints and the seam
      // round the block: the goal finished, one clean gold tile (the user, 2026-12-18). Lit like the rim.
      const cap = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: COLORS.goal,
          emissive: COLORS.goal,
          emissiveIntensity: iron !== undefined ? 0.5 : (rim.emissiveIntensity as number),
          roughness: iron !== undefined ? 0.6 : (rim.roughness as number),
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      (cap.material as THREE.Material).userData.ownFade = true;
      cap.position.y = 0.008;
      cap.visible = false;
      cap.receiveShadow = true;
      this.goalCaps.push(cap);
      g.add(cap);
      // A goal marked for a cube or a tall block carries the shape switches' sign on its rim: the
      // same bar (a nub for the cube, three long for tall) inlaid on two opposite edges.
      if (group === 1 || group === 3) {
        const len = group === 1 ? 0.16 : 0.5;
        for (const side of [-1, 1]) {
          const bar = box(len, 0.06, 0.12, plastic ? rimColor(COLORS.goal, 0.5) : COLORS.shapeBar, { roughness: plastic ? 0.25 : 0.5 });
          bar.position.set(0, 0.03, side * 0.44);
          g.add(bar);
        }
      }
      // A square pyramid hovering point-down over the hole: "drop in here", in the tiles' own shape.
      const marker = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 0.56, 4),
        new THREE.MeshStandardMaterial({
          color: COLORS.goal,
          emissive: COLORS.goal,
          emissiveIntensity: 0.45,
          roughness: 0.35,
          metalness: 0.2,
          flatShading: true,
        }),
      );
      marker.rotation.x = Math.PI;
      const spinner = new THREE.Group();
      spinner.add(marker);
      spinner.position.y = MARKER_Y;
      this.goalMarker = spinner;
      g.add(spinner);
      return g;
    }

    if (tile === Tile.Spring) {
      // A spring (stand-in look for Tide Lab): a low basin of dark wet stone brimming with water that
      // spills over a lowered rim on the side the current leaves, so it can't be taken for a pushable
      // stone. The spill is nearly the basin's width (the user, 2026-11-27: "make the stream coming out
      // of it a bit wider"). Built facing +x, then turned to the current. It stands on a tile of its own
      // stone ("make the tile under the water source block the same color as the source block itself").
      const base = box(0.98, 0.18, 0.98, SPRING_STONE, { roughness: 0.6 });
      base.position.y = -0.09;
      g.add(base, earth(jitter, this.theme));
      const mats = streamMaterials();
      const face = new THREE.Group();
      face.rotation.y = group >= 0 ? BELT_ROTATION[DIRS[group]] : 0;
      for (const [dx, dz, w, d, h] of [[0, -0.38, 0.9, 0.14, 0.34], [0, 0.38, 0.9, 0.14, 0.34], [-0.38, 0, 0.14, 0.62, 0.34], [0.38, 0, 0.14, 0.62, group >= 0 ? 0.07 : 0.34]]) {
        const wall = box(w, h, d, SPRING_STONE, { roughness: 0.6 });
        wall.position.set(dx, h / 2, dz);
        face.add(wall);
      }
      const pool = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.26, 0.64), mats.body);
      pool.position.y = 0.16;
      const swirl = new THREE.Mesh(SPRING_SWIRL, mats.swirl);
      swirl.rotation.x = -Math.PI / 2;
      swirl.position.y = 0.295;
      g.add(pool, swirl);
      this.swirls.push(swirl);
      if (group >= 0) {
        // The water tumbling over the low sill and down into the current, as wide as the basin.
        const spill = new THREE.Group();
        spill.position.set(0.46, 0.115, 0);
        spill.rotation.z = -0.83;
        const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, SPRING_SPILL), mats.surface);
        const lip = new THREE.Mesh(new THREE.PlaneGeometry(0.48, SPRING_SPILL), mats.fast);
        lip.rotation.x = -Math.PI / 2;
        lip.position.y = 0.032;
        spill.add(sheet, lip);
        face.add(spill);
      }
      g.add(face);
      return g;
    }

    if (tile === Tile.Lava || tile === Tile.Vent) {
      const { dir, color } = lavaOf(group);
      const turn = dir === 4 ? null : BELT_ROTATION[DIRS[dir]];
      g.add(still(earth(jitter, this.theme)));
      if (tile === Tile.Vent) {
        const { body, lava } = makeVent(color === null ? null : this.groupColor(color), turn ?? 0, x * 7 + y * 13);
        g.add(body);
        this.lavas.push({ x, y, group, lava, on: true, vent: true });
        return g;
      }
      const { bed, lava } = makeLava(x, y, turn);
      g.add(still(bed), lava);
      // Lava no switch can cut never moves.
      if (color === null) still(lava);
      this.lavas.push({ x, y, group, lava, on: true });
      if (this.level) {
        const view = layerView(this.level, layer);
        const side = (dx: number, dz: number): LavaSide => {
          const t = levelTileAt(view, x + dx, y + dz);
          if (t === Tile.Empty) return 'air';
          if (t === Tile.Lava) return 'lava';
          if (t !== Tile.Vent) return 'land';
          const out = DIR_DELTA[DIRS[lavaOf(groupAt(view, x + dx, y + dz)).dir]];
          // Its mouth, or the corner of one pouring into the tile next to this: two sources side by side feed one river.
          const [mx, mz] = [dx + out.dx, dz + out.dy];
          return (mx === 0 && mz === 0) || (dx !== 0 && dz !== 0 && Math.abs(mx) + Math.abs(mz) === 1) ? 'lava' : 'land';
        };
        const shore = makeShore(x, y, side, dir === 4 ? null : DIR_DELTA[DIRS[dir]]);
        // The shore is floor: this world's own, in the same material as the tiles beside it.
        const top = floorTile(jitter, this.theme, layer);
        top.geometry = shore.top;
        top.position.set(0, 0, 0);
        top.rotation.set(0, 0, 0);
        const slope = new THREE.Mesh(shore.slope, new THREE.MeshStandardMaterial({ color: rimColor(this.theme.earth.soil, 0.6), roughness: 1, side: THREE.DoubleSide }));
        g.add(still(top), still(slope));
        const mats = lavaMaterials();
        for (const sheet of shore.spill) {
          lava.add(new THREE.Mesh(sheet, mats.runoff));
          if (color === null) continue;
          // Under the glow, the same runoff gone cold, for while the stream is cut.
          const crust = new THREE.Mesh(sheet, mats.crust);
          crust.scale.set(0.985, 0.96, 0.985);
          crust.position.y = -0.04;
          g.add(still(crust));
        }
        if (shore.fall) lava.add(new THREE.Mesh(shore.fall, mats.fall));
      }
      return g;
    }

    if (tile === Tile.Water || isSluice(tile) || tile === Tile.Arch) {
      // Water (stand-in look for Tide Lab, redone at the user's call 2026-11-27: "it should look like a
      // stream that pushes the block", not belts): a body of water filling the tile edge to edge, its top a
      // little under the banks, with two layers of pale streaks drifting downstream at different speeds,
      // so neighbouring tiles read as one current. Where a current runs off the board it pours over.
      const dir = tile === Tile.Water || tile === Tile.Arch ? group : group >> 2;
      const mats = streamMaterials();
      const body = new THREE.Mesh(WATER_BODY, mats.body);
      body.position.y = WATER_TOP - 0.11;
      g.add(body, earth(jitter, this.theme));
      if (dir === 4) {
        const swirl = new THREE.Mesh(EDDY_SWIRL, mats.swirl);
        swirl.rotation.x = -Math.PI / 2;
        swirl.position.y = WATER_TOP + 0.004;
        g.add(swirl);
        this.swirls.push(swirl);
      } else {
        const surface = new THREE.Group();
        surface.rotation.y = BELT_ROTATION[DIRS[dir]];
        for (const [mat, y] of [[mats.slow, 0.003], [mats.fast, 0.006]] as const) {
          const sheet = new THREE.Mesh(WATER_SURFACE, mat);
          sheet.rotation.x = -Math.PI / 2;
          sheet.position.y = WATER_TOP + y;
          surface.add(sheet);
        }
        g.add(surface);
      }
      if (this.level) {
        const view = layerView(this.level, layer);
        const near = (dx: number, dz: number) => levelTileAt(view, x + dx, y + dz);
        const empty = (dx: number, dz: number) => near(dx, dz) === Tile.Empty;
        // Where the current runs off the board it pours over the edge instead of having a bank.
        const pour = dir === 4 ? null : DIR_DELTA[DIRS[dir]];
        const isPour = (dx: number, dz: number) => !!pour && pour.dx === dx && pour.dy === dz && empty(dx, dz);
        // A spring pouring into this tile spills over its side, so that side has no bank either.
        const fed = (dx: number, dz: number) => {
          if (near(dx, dz) !== Tile.Spring) return false;
          const out = groupAt(view, x + dx, y + dz);
          return out >= 0 && out < 4 && DIR_DELTA[DIRS[out]].dx === -dx && DIR_DELTA[DIRS[out]].dy === -dz;
        };
        // A bank on every side but another current's (the user, 2026-11-27: "i want there to be an edge as
        // well if it's next to a block ... i just don't want there to be edges next to another current
        // tile"), all in the one gray stone ("let's just make the edges that grayish color that is used for
        // the rest of the edges, because the gate looks off"); null where there's none.
        const shore = (dx: number, dz: number): number | null => {
          const t = near(dx, dz);
          if (isCurrent(t) || isPour(dx, dz) || fed(dx, dz)) return null;
          return BANK_STONE;
        };
        const bank = (dx: number, dz: number) => shore(dx, dz) !== null;
        const corner = (sx: number, sz: number): number | null => {
          const t = near(sx, sz);
          return isCurrent(t) ? null : BANK_STONE;
        };
        g.add(waterBanks(shore, corner, bankMaterial));
        if (pour && isPour(pour.dx, pour.dy)) {
          // Over the edge: a sheet of water falling from the downstream side, fading out below, as wide as
          // the channel between its banks. It hangs just clear of the water's side face, which it would
          // otherwise z-fight with as the camera turns (the flicker the user saw at the stream's end).
          const fall = new THREE.Group();
          fall.rotation.y = BELT_ROTATION[DIRS[dir]] + Math.PI / 2;
          for (const mat of [mats.fallBody, mats.fall]) fall.add(new THREE.Mesh(WATERFALL, mat));
          const [ax, az] = pour.dx !== 0 ? [0, 1] : [1, 0];
          const lo = -0.5 + (bank(-ax, -az) ? BANK_WIDTH : 0);
          const hi = 0.5 - (bank(ax, az) ? BANK_WIDTH : 0);
          const mid = (lo + hi) / 2;
          fall.scale.x = hi - lo;
          fall.position.set(pour.dx * 0.515 + ax * mid, WATER_TOP, pour.dy * 0.515 + az * mid);
          g.add(fall);
        }
      }
      if (isSluice(tile)) {
        // A sluice gate across the current: two stone posts with caps in the wall's color, and the gate
        // between them, which sinks under the water when it's lowered.
        const color = this.groupColor(group & 3);
        const across = dir === 2 || dir === 3 ? 'z' : 'x';
        const stone = STONE_COLOR;
        // The posts are thin stone plates on the tile's two sides, in the hair of space between a block in
        // the channel and one on the tile beside it (each 0.98 wide), so neither passes through them (the
        // user, 2026-11-27: "the block looks like it phases through it", then, of a block lying beside
        // the gate: "maybe we should make the posts flatter in width"). They're deep along the flow so
        // they still read as posts, and rise from the banks' foot.
        const postH = SLUICE_POST_TOP - BANK_BOTTOM;
        const [px, pz] = across === 'x' ? [SLUICE_POST_T, SLUICE_POST_D] : [SLUICE_POST_D, SLUICE_POST_T];
        for (const side of [-1, 1]) {
          const post = box(px, postH, pz, stone, { roughness: 0.9 });
          const cap = box(across === 'x' ? px : px + 0.03, 0.08, across === 'z' ? pz : pz + 0.03, color, { roughness: 0.6 });
          cap.position.y = postH / 2 + 0.03;
          post.add(cap);
          post.position.set(across === 'x' ? side * 0.5 : 0, (SLUICE_POST_TOP + BANK_BOTTOM) / 2, across === 'z' ? side * 0.5 : 0);
          g.add(post);
        }
        const span = 1 - SLUICE_POST_T;
        const gate = new THREE.Group();
        const slab = box(across === 'x' ? span : 0.12, 0.82, across === 'z' ? span : 0.12, stone, { roughness: 0.85 });
        slab.position.y = 0.41;
        const band = box(across === 'x' ? span : 0.14, 0.08, across === 'z' ? span : 0.14, color, { roughness: 0.6 });
        band.position.y = 0.82;
        gate.add(slab, band);
        g.add(gate);
        this.walls.push({ layer, x, y, tile, group, pillar: gate, up: true, turn: 0 });
      }
      if (tile === Tile.Arch) {
        // A low arch, drawn as a pipe through the current (the user, 2026-11-29: "having the sides be closed
        // off ... almost like a sewage pipe", in the banks' gray): solid sides down into the water, where
        // the rules put its piers, under a rounded roof just clear of a lying block, open at both ends.
        // Beside another arch the side between them is left out, one wide culvert over both lanes.
        // Built with the flow along local z, then turned to the current.
        const view = this.level ? layerView(this.level, layer) : null;
        const alongX = dir === 2 || dir === 3;
        const pipe = new THREE.Group();
        pipe.rotation.y = alongX ? Math.PI / 2 : 0;
        // Local +x is grid +x when the flow runs north-south, grid -y when it runs east-west.
        const joined = (s: number) => !!view && levelTileAt(view, x + (alongX ? 0 : s), y + (alongX ? -s : 0)) === Tile.Arch;
        const stone = bankMaterial(BANK_STONE);
        // A flat roof (the user, 2026-11-29: "not be so rounded, more square"), dark underneath.
        const roof = new THREE.Mesh(new THREE.BoxGeometry(1 + SLUICE_POST_T, PIPE_ROOF, PIPE_LEN), PIPE_OUTSIDE);
        roof.position.y = PIPE_SPRING + PIPE_ROOF / 2;
        const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(1 - SLUICE_POST_T, PIPE_LEN - 0.01), PIPE_INSIDE);
        ceiling.rotation.x = -Math.PI / 2;
        ceiling.position.y = PIPE_SPRING - 0.002;
        pipe.add(roof, ceiling);
        // Each side wall has two small square windows (the user, 2026-11-29: "tiny squares on the side of it
        // to see inside a bit"), at a lying block's height: built as the strips around them.
        const slab = (x0: number, y0: number, y1: number, z0: number, z1: number, mat: THREE.Material, t = SLUICE_POST_T) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(t, y1 - y0, z1 - z0), mat);
          m.position.set(x0, (y0 + y1) / 2, (z0 + z1) / 2);
          pipe.add(m);
        };
        const L = PIPE_LEN / 2;
        const [w0, w1] = [PIPE_WINDOW_Y, PIPE_WINDOW_Y + PIPE_WINDOW];
        const holes = PIPE_WINDOWS_Z.map((z) => [z - PIPE_WINDOW / 2, z + PIPE_WINDOW / 2]);
        for (const side of [-1, 1]) {
          if (joined(side)) continue;
          const x0 = side * 0.5;
          slab(x0, BANK_BOTTOM, w0, -L, L, stone);
          slab(x0, w1, PIPE_SPRING, -L, L, stone);
          const edges = [-L, ...holes.flat(), L];
          for (let i = 0; i < edges.length; i += 2) slab(x0, w0, w1, edges[i], edges[i + 1], stone);
          // The dark band down each open end of the wall.
          for (const e of [-1, 1]) slab(x0, BANK_BOTTOM, PIPE_SPRING + PIPE_ROOF, e * (L - PIPE_BAND / 2) - PIPE_BAND / 2, e * (L - PIPE_BAND / 2) + PIPE_BAND / 2, PIPE_INSIDE_FRONT, SLUICE_POST_T + 0.006);
        }
        // ...and across the roof at each open end.
        for (const e of [-1, 1]) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(1 + SLUICE_POST_T + 0.006, PIPE_ROOF + 0.006, PIPE_BAND), PIPE_INSIDE_FRONT);
          band.position.set(0, PIPE_SPRING + PIPE_ROOF / 2, e * (L - PIPE_BAND / 2));
          pipe.add(band);
        }
        g.add(pipe);
      }
      return g;
    }

    if (tile === Tile.Ice) {
      // A touch of its own light in a world with a sheen, so warm sun doesn't gray it.
      const ice = box(0.98, 0.18, 0.98, COLORS.ice, {
        roughness: 0.08,
        metalness: 0.1,
        ...(this.theme.finish.iceSheen ? { emissive: COLORS.ice, emissiveIntensity: 0.16 } : {}),
      });
      ice.position.y = -0.09;
      g.add(ice, earth(jitter, this.theme));
      if (this.theme.finish.iron !== undefined) {
        // The Hollow Deep: a frozen pool set in the weathered stone, a thin stone rim round the ice.
        const rim = this.theme.floor.detail?.[0] ?? this.theme.floor.color;
        for (const [dx, dz, w, d] of [[0, -0.455, 0.98, 0.07], [0, 0.455, 0.98, 0.07], [-0.455, 0, 0.07, 0.84], [0.455, 0, 0.07, 0.84]]) {
          const edge = box(w, 0.03, d, rim, { roughness: 1 });
          edge.position.set(dx, 0.008, dz);
          g.add(edge);
        }
      }
      const sheen = this.theme.finish.iceSheen;
      if (sheen) {
        // A faint deeper edge, enough to set ice off from a pale floor without framing it like a window.
        for (const [dx, dz, w, d] of [[0, -0.475, 0.98, 0.03], [0, 0.475, 0.98, 0.03], [-0.475, 0, 0.03, 0.92], [0.475, 0, 0.03, 0.92]]) {
          const edge = box(w, 0.006, d, COLORS.iceEdge, { roughness: 0.2 });
          edge.position.set(dx, 0.002, dz);
          g.add(edge);
        }
      }
      // Diagonal glints so ice reads as slick even without reflections.
      // With a sheen, each tile gets its own glints, so a sheet of ice doesn't look like rows of windows.
      const shift = sheen ? (jitter - 0.5) * 0.14 : 0;
      const slant = sheen && Math.floor(jitter * 64) % 2 === 1 ? -1 : 1;
      const glints = sheen
        ? [[-0.2 + shift, 0.3 + jitter * 0.22], [0.03 + shift, 0.62 - jitter * 0.2], [0.23 + shift, 0.2 + jitter * 0.18]]
        : [[-0.18, 0.5], [0.16, 0.3]];
      for (const [off, len] of glints) {
        const glint = box(len, 0.01, sheen ? 0.075 : 0.05, COLORS.glint, { transparent: true, opacity: sheen ? 0.95 : 0.7, roughness: 0.1 });
        glint.rotation.y = (slant * Math.PI) / 4;
        glint.position.set(off, 0.005, slant * off * (sheen ? 0.9 : 0.6));
        g.add(glint);
      }
      return g;
    }

    if (tile === Tile.Conveyor) {
      const { plastic, switchBase } = this.theme.finish;
      const belt = box(0.98, 0.18, 0.98, plastic ? COLORS.treadBody : COLORS.belt, { roughness: plastic ? 0.4 : 0.9 });
      belt.position.y = -0.09;
      g.add(belt, earth(jitter, this.theme));
      // Chevrons are built pointing +x (right), then the whole belt top turns to face its arrow.
      const dir = DIRS[group & 3];
      // A belt that light turns wears its crystal's color, rails and arrows (World 11, 2026-12-24).
      const lightColor = group >= 4 ? this.groupColor((group >> 2) - 1) : null;
      const run = new THREE.Group();
      const top = new THREE.Group();
      top.rotation.y = BELT_ROTATION[dir];
      top.add(run);
      if (lightColor !== null) this.turners.set(cell, { group, run, way: group & 3, turn: 0 });
      if (plastic) {
        // Tank-tread links that scroll with the arrows, between ivory rails.
        const tread = new THREE.Mesh(treadGeometry, treadMaterial());
        tread.rotation.x = -Math.PI / 2;
        tread.position.y = 0.006;
        tread.receiveShadow = true;
        run.add(tread);
      }
      for (const side of [-1, 1]) {
        const { brass } = this.theme.finish;
        const rail = lightColor !== null ? box(0.98, 0.07, 0.1, lightColor, { roughness: 0.45 }) : plastic && switchBase !== undefined
          ? box(0.98, 0.05, 0.08, switchBase, { roughness: 0.3 })
          : box(0.98, 0.05, 0.08, brass ?? this.theme.finish.rail ?? COLORS.rail, brass === undefined ? {} : { metalness: 0.15, roughness: 0.5 });
        rail.position.set(0, 0.02, side * 0.44);
        top.add(rail);
        if (this.theme.finish.snow !== undefined) {
          const dust = box(0.98, 0.012, 0.055, this.theme.finish.snow, { roughness: 1 });
          dust.position.set(0, 0.05, side * 0.44);
          top.add(dust);
        }
      }
      for (const phase of [0, 0.5]) {
        const chevron = makeChevron(lightColor ?? CONVEYOR_COLORS[dir]);
        run.add(chevron);
        this.chevrons.push({ obj: chevron, phase, cell, mat: chevron.userData.mat, dir, boost: 0 });
      }
      g.add(top);
      return g;
    }

    if (tile === Tile.Pad) {
      const stone = box(0.98, 0.18, 0.98, COLORS.padRim, { roughness: 0.9 });
      stone.position.y = -0.09;
      const plate = box(0.82, 0.04, 0.82, COLORS.padStone, { roughness: 0.6 });
      plate.position.y = 0.01;
      g.add(stone, plate, earth(jitter, this.theme));
      const dir = DIRS[group];
      const top = new THREE.Group();
      top.rotation.y = BELT_ROTATION[dir];
      const mat = new THREE.MeshStandardMaterial({ color: COLORS.wind, emissive: COLORS.wind, emissiveIntensity: 0.35 });
      const arrow = new THREE.Mesh(arrowGeometry(), mat);
      arrow.position.y = 0.03;
      arrow.receiveShadow = true;
      top.add(arrow);
      if (this.theme.finish.padVents) {
        // Carved slots along the plate's edges, as if air rushes up through the stone.
        for (const z of [-0.33, 0.33]) {
          for (const x of [-0.25, 0, 0.25]) {
            const vent = box(0.17, 0.006, 0.05, COLORS.padVent, { roughness: 1 });
            vent.position.set(x, 0.03, z);
            top.add(vent);
          }
        }
      }
      // Two thin streaks drift over the pad along its arrow: wind you can see.
      for (const [phase, z] of [[0, -0.22], [0.5, 0.2]]) {
        const streak = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 0.02, 0.035),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }),
        );
        streak.position.set(0, 0.3, z);
        top.add(streak);
        this.gusts.push({ obj: streak, phase });
      }
      g.add(top);
      this.padArrows.set(cell, { mat, boost: 0 });
      return g;
    }

    if (tile === Tile.Door) {
      // Tubes in a row along their axis join into one: no end frame where the next segment continues.
      const view = this.level ? layerView(this.level, layer) : null;
      const joins = (dx: number, dy: number) =>
        !!view && levelTileAt(view, x + dx, y + dy) === Tile.Door && view.groups[(y + dy) * view.width + x + dx] === group;
      const [back, ahead] = group === 1 ? [joins(0, -1), joins(0, 1)] : [joins(-1, 0), joins(1, 0)];
      const tube = this.theme.finish.bamboo
        ? makeBambooTube(group, !back, !ahead)
        : makeTube(group, !!this.theme.finish.plastic, !back, !ahead, this.theme.finish.tube ?? TUBE_TRIM);
      g.add(tube);
      if (layer === 0) this.tubes.push({ x, y, mats: tube.userData.panels, fade: 1 });
      return g;
    }

    if (tile === Tile.Flip || tile === Tile.FlipLocked) {
      const stone = box(0.98, 0.18, 0.98, COLORS.flipStone, { roughness: 0.7 });
      stone.position.y = -0.09;
      g.add(stone, earth(jitter, this.theme));
      // A ring a switch opens and locks has a thin line of its color around it, as walls do.
      const lockColor = this.ringLockColor(tile, group);
      if (lockColor !== null && lockColor !== COLORS.lockStone) {
        for (const [dx, dz, w, d] of [[0, -0.45, 0.9, 0.05], [0, 0.45, 0.9, 0.05], [-0.45, 0, 0.05, 0.85], [0.45, 0, 0.05, 0.85]]) {
          const edge = box(w, 0.012, d, lockColor, { roughness: 0.6 });
          edge.position.set(dx, 0.006, dz);
          edge.castShadow = false;
          g.add(edge);
        }
      }
      // A glowing ring with light welling up in it, and arrows shooting off to the other floor: "gravity turns here".
      const glow = new THREE.MeshStandardMaterial({ color: FLIP_COLORS[layer], emissive: FLIP_COLORS[layer], emissiveIntensity: 0.8 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 36), glow);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.03;
      const well = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: footGlowTexture(), color: FLIP_COLORS[layer], transparent: true, opacity: 0.9, depthWrite: false }));
      well.position.y = 0.012;
      const arrows = makeFlipArrows(FLIP_COLORS[layer]);
      g.add(ring, well, arrows);
      this.flipGlows.push(glow);
      // Locked, it shows a padlock in its switch's color.
      const lock = lockColor === null ? null : makePadlock(lockColor);
      if (lock) {
        lock.position.y = 0.04;
        lock.scale.setScalar(1.3);
        lock.visible = false;
        g.add(lock);
      }
      this.rings.push({ layer, x, y, glow, shine: [well, arrows], lock, mark: null, locked: false });
      return g;
    }

    if (tile === Tile.ShapeSwitch) {
      // Same language as the other switches: a grass tile with a low stone disc. On it, a raised bar
      // in the block's own color whose length says the shape: a nub for the cube, two for normal,
      // three for tall.
      const grass = floorTile(jitter, this.theme, layer);
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.4, 0.06, 28),
        new THREE.MeshStandardMaterial({ color: COLORS.shapeStone, roughness: 0.7 }),
      );
      disc.position.y = 0.03;
      disc.receiveShadow = true;
      const { plastic, switchBase, iron } = this.theme.finish;
      if ((plastic && switchBase !== undefined) || iron !== undefined) {
        // The same length-says-the-shape sign, as a small model of the block on a peg: clipped on in
        // Toybox; in The Hollow Deep, carved in the block's bone on a riveted iron plinth.
        const base = iron ?? switchBase!;
        const mat = disc.material as THREE.MeshStandardMaterial;
        mat.color.set(base);
        mat.roughness = iron !== undefined ? 0.5 : 0.3;
        if (iron !== undefined) {
          mat.metalness = 0.5;
          for (let k = 0; k < 4; k++) {
            const a = Math.PI / 4 + (k * Math.PI) / 2;
            const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: rimColor(iron, 1.5), roughness: 0.5, metalness: 0.5 }));
            rivet.position.set(Math.cos(a) * 0.3, 0.065, Math.sin(a) * 0.3);
            rivet.scale.y = 0.6;
            g.add(rivet);
          }
        }
        const peg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 0.12, 14),
          new THREE.MeshStandardMaterial({ color: rimColor(base, 0.78), roughness: mat.roughness, metalness: mat.metalness }),
        );
        peg.position.y = 0.11;
        const modelLen = [0, 0.22, 0.44, 0.66][group];
        const model = rounded(modelLen, 0.15, 0.22, this.theme.block.color, 0.03, { roughness: iron !== undefined ? 0.7 : 0.2 });
        model.position.y = 0.235;
        model.castShadow = true;
        // A groove between each cube-sized part, so the model counts out its length.
        for (let k = 1; k < group; k++) {
          const groove = box(0.016, 0.154, 0.224, this.theme.block.edge, { roughness: 0.4 });
          groove.position.x = -modelLen / 2 + (k * modelLen) / group;
          model.add(groove);
        }
        g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), disc, peg, model);
        return g;
      }
      const len = [0, 0.14, 0.3, 0.46][group];
      const bar = box(len, 0.07, 0.14, COLORS.shapeBar, { roughness: 0.5 });
      bar.position.y = 0.095;
      bar.castShadow = true;
      g.add(grass, earth(jitter, this.theme), disc, bar);
      return g;
    }

    if (tile === Tile.Tray) {
      // A stand-in until the studio's look: a dark rim around a sunken square of wet paint.
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme));
      const rim = box(0.9, 0.05, 0.9, COLORS.splitMat, { roughness: 0.7 });
      rim.position.y = 0.025;
      // Its own copy: wet paint is glossier than the coat on a block.
      const wet = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.02, 0.74), paintMaterial(group as Paint).clone());
      wet.position.y = 0.05;
      (wet.material as THREE.MeshStandardMaterial).roughness = 0.25;
      g.add(rim, wet);
      return g;
    }

    if (tile === Tile.Ash) {
      // An ash switch (the user's second version, 2026-12-10): a heavy switch, so the heavy switch's X, in
      // black ash on a pale rim (black since 2026-12-27, like the coat it gives).
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme));
      const sw = new THREE.Group();
      for (const angle of [Math.PI / 4, -Math.PI / 4]) {
        const edge = box(0.9, 0.06, 0.32, COLORS.ashRim, { roughness: 0.9 });
        edge.rotation.y = angle;
        edge.position.y = -0.015;
        const bar = new THREE.Mesh(ASH_BAR, ashMaterial());
        bar.rotation.y = angle;
        bar.castShadow = bar.receiveShadow = true;
        sw.add(edge, bar);
      }
      // Where the arms cross, a plate of crust with the dots it gives: the moves on lava a press fills to.
      const side = ashMaterial();
      const plate = new THREE.Mesh(ASH_PLATE, [side, side, ashFace(this.level ? ashMoves(this.level) : 3), side, side, side]);
      plate.position.y = 0.07;
      plate.castShadow = plate.receiveShadow = true;
      sw.add(plate);
      sw.position.y = 0.05;
      g.add(sw);
      this.ashSwitches.set(`${x},${y}`, sw);
      return g;
    }

    if (tile === Tile.Wash) {
      // A stand-in: a tray of pale water with a few bubbles, so it never reads as blue paint.
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme));
      const rim = box(0.9, 0.05, 0.9, COLORS.splitMat, { roughness: 0.7 });
      rim.position.y = 0.025;
      const water = box(0.74, 0.02, 0.74, COLORS.wash, { roughness: 0.1 });
      water.position.y = 0.05;
      g.add(rim, water);
      for (const [bx, bz, r] of [[-0.2, -0.15, 0.06], [0.18, 0.1, 0.08], [-0.05, 0.22, 0.05], [0.22, -0.22, 0.04]]) {
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.85 }));
        bubble.position.set(bx, 0.06, bz);
        bubble.scale.y = 0.5;
        g.add(bubble);
      }
      return g;
    }

    if (tile === Tile.Gate) {
      // A stencil gate (the user's pick): sheets in the gate's color with a block-shaped hole cut out,
      // held by short posts. In a straight run, one sheet across the middle; where the gate is open on
      // both axes (a corner or junction), a sheet on every open side, so the block always passes through
      // one (the user saw a block slide along a single sheet at 04's junction). Low, so it hides nothing.
      // The sheets sink into the floor while a block of the gate's color is on the tile (setGates).
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme));
      const mat = paintMaterial(group as Paint);
      const postMat = new THREE.MeshStandardMaterial({ color: COLORS.splitMat, roughness: 0.7 });
      const sheet = new THREE.Group();
      const posts = new Set<string>();
      // A sheet along x (spanning east-west) or along z, centered at (cx, cz): one panel with its color's
      // shapes cut out (stencilGeometry), so the gate names its color, and its primaries, without color.
      const stencil = (alongX: boolean, cx: number, cz: number) => {
        const h = 0.6;
        const panel = new THREE.Mesh(stencilGeometry(group as Paint), mat);
        panel.position.set(cx, 0.4, cz);
        if (!alongX) panel.rotation.y = Math.PI / 2;
        panel.castShadow = true;
        sheet.add(panel);
        // A rail along the top, wider than the sheet, so an edge-on gate still shows a bar of color.
        const rail = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.9 : 0.18, 0.07, alongX ? 0.18 : 0.9), mat);
        rail.position.set(cx, 0.4 + h / 2 + 0.035, cz);
        rail.castShadow = true;
        sheet.add(rail);
        for (const e of [-0.47, 0.47]) posts.add(`${(cx + (alongX ? e : 0)).toFixed(2)},${(cz + (alongX ? 0 : e)).toFixed(2)}`);
        // A flat plate on the floor where it sinks, painted and cut with the same shapes, so the gate's
        // color and shapes show from above even when the camera sees the sheet edge-on, and while it's down.
        const plate = new THREE.Mesh(stencilGeometry(group as Paint, 0.02), mat);
        plate.rotation.set(-Math.PI / 2, 0, alongX ? 0 : Math.PI / 2);
        plate.position.set(cx, 0.012, cz);
        plate.receiveShadow = true;
        g.add(plate);
      };
      const open = this.gateOpenings(layer, x, y);
      const bothAxes = (open.n || open.s) && (open.e || open.w);
      if (!bothAxes) stencil(!(open.e || open.w), 0, 0);
      else {
        if (open.n) stencil(true, 0, -0.45);
        if (open.s) stencil(true, 0, 0.45);
        if (open.w) stencil(false, -0.45, 0);
        if (open.e) stencil(false, 0.45, 0);
      }
      for (const key of posts) {
        const [px, pz] = key.split(',').map(Number);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), postMat);
        post.position.set(px, 0.4, pz);
        post.castShadow = true;
        g.add(post);
      }
      g.add(sheet);
      this.gates.push({ layer, x, y, sheet, down: false });
      return g;
    }

    if (tile === Tile.Splitter) {
      // A stand-in until Splatter Studio's look (a cutting mat): a dashed cut line across the tile and
      // a wedge pointing to the side the second cube appears on.
      // A dark mat over the whole tile, so it never reads as floor, with bold white marks. In Splatter
      // Studio it's a green cutting mat with a light grid (the look session's pick).
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme));
      const { dx, dy } = DIR_DELTA[DIRS[group]];
      const studio = this.theme.id === 'splatter';
      const iron = this.theme.finish.iron;
      if (iron !== undefined) {
        // The Hollow Deep: a riveted iron plate split by a dark seam, with a pale arrow toward the split side.
        const half = (sign: number) => {
          const p = box(dx ? 0.44 : 0.9, 0.05, dx ? 0.9 : 0.44, iron, { roughness: 0.5, metalness: 0.5 });
          p.position.set(dx ? sign * 0.23 : 0, 0.025, dx ? 0 : sign * 0.23);
          p.receiveShadow = true;
          return p;
        };
        const seam = box(dx ? 0.03 : 0.9, 0.03, dx ? 0.9 : 0.03, 0x0c0e0f, { roughness: 1 });
        seam.position.y = 0.012;
        g.add(half(-1), half(1), seam);
        for (const [rx, rz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: rimColor(iron, 1.5), roughness: 0.5, metalness: 0.5 }));
          rivet.position.set(rx * 0.38, 0.055, rz * 0.38);
          rivet.scale.y = 0.6;
          g.add(rivet);
        }
        const arrow = new THREE.Mesh(
          new THREE.ConeGeometry(0.17, 0.26, 3).rotateX(Math.PI / 2).scale(1, 0.12, 1),
          new THREE.MeshStandardMaterial({ color: COLORS.splitMark, roughness: 0.5 }),
        );
        arrow.rotation.y = Math.atan2(dx, dy);
        arrow.position.set(dx * 0.24, 0.06, dy * 0.24);
        g.add(arrow);
        return g;
      }
      const mat = studio
        ? new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.92), new THREE.MeshStandardMaterial({ map: cuttingMatTexture(), roughness: 0.75 }))
        : box(0.92, 0.04, 0.92, COLORS.splitMat, { roughness: 0.8 });
      mat.position.y = 0.02;
      mat.receiveShadow = true;
      g.add(mat);
      // The cut line runs across the split, a little toward the far side from the arrow.
      for (let k = 0; k < 3; k++) {
        const along = -0.3 + k * 0.3;
        const dash = box(dx ? 0.08 : 0.18, 0.02, dx ? 0.18 : 0.08, COLORS.splitMark, { roughness: 0.5 });
        dash.position.set(dx ? -dx * 0.12 : along, 0.05, dx ? along : -dy * 0.12);
        g.add(dash);
      }
      // A flat arrow toward the side the second cube appears on.
      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.2, 0.3, 3).rotateX(Math.PI / 2).scale(1, 0.12, 1),
        new THREE.MeshStandardMaterial({ color: COLORS.splitMark, roughness: 0.5 }),
      );
      arrow.rotation.y = Math.atan2(dx, dy);
      arrow.position.set(dx * 0.22, 0.06, dy * 0.22);
      g.add(arrow);
      return g;
    }

    if (tile === Tile.Dark) {
      // A stand-in until the Chasm's look: a floor tile over nothing (no soil under it), with a thin line
      // in its light's color, fading in only while lit or rested on (setLights). Its own materials, so
      // it fades on its own; applyLayerAlpha multiplies the fade in through `tubeFade`.
      const color = this.groupColor(group);
      g.add(floorTile(jitter, this.theme, layer));
      // A glowing border in the light's color (the user's call, 2026-11-24, over a tint across the stone):
      // unlit by the scene, so it shines on dark stone and the hidden path stands apart from floor.
      const edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.25) });
      for (const [dx, dz, w, d] of [[0, -0.445, 0.9, 0.06], [0, 0.445, 0.9, 0.06], [-0.445, 0, 0.06, 0.83], [0.445, 0, 0.06, 0.83]]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.014, d), edgeMat);
        edge.position.set(dx, 0.007, dz);
        g.add(edge);
      }
      // A pale glow spreading from under a block that rests on it in the dark; it joins the tile's fade.
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: footGlowTexture(), color: COLORS.footGlow, transparent: true, opacity: 0.95, depthWrite: false }));
      glow.position.y = 0.006;
      glow.visible = false;
      g.add(glow);
      const mats: THREE.Material[] = [];
      g.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || Array.isArray(mesh.material)) return;
        // A floor material shared between levels holds whatever fade its floor last had (out, while the camera
        // is on the other floor), so start the copy from its true values: copying a faded one left the tile
        // body unseen for the whole level, its outline alone showing (hollow-10, entered from another level).
        const kept = mesh.material.userData.keptBetweenLevels;
        const opacity = kept ? 1 : mesh.material.opacity;
        const transparent = kept ? false : mesh.material.transparent;
        mesh.material = mesh.material.clone();
        mesh.material.userData = { tubeFade: 0 };
        mesh.material.opacity = opacity;
        mesh.material.transparent = transparent;
        mesh.material.depthWrite = true;
        mesh.castShadow = false;
        mats.push(mesh.material);
      });
      g.visible = false;
      this.darkTiles.push({ layer, x, y, color: group, obj: g, mats, fade: 0, target: 0, gen: 0, glow });
      return g;
    }

    if (tile === Tile.Fuse) {
      // A fuse switch (the mine): a dark plate with a coiled fuse round a powder flame.
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), makeFusePlate());
      return g;
    }

    if (tile === Tile.Crank) {
      const button = makeCrankButton(this.level!.plates![group].way);
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), button);
      this.cranks.set(y * 10000 + x, button);
      return g;
    }

    if (tile === Tile.Portal) {
      g.add(earth(jitter, this.theme), this.portals.add(x, y, group));
      return g;
    }

    if (tile === Tile.Dispenser) {
      // A dispense button: a square iron plate with a crate rising on it.
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), makeDispenseButton());
      return g;
    }

    if (tile === Tile.Charge) {
      // A charge (World 10): a crate's square top buried in its island; the whole island drops when it goes.
      const lid = makeChargeLid();
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), lid);
      this.mine?.addCharge(x, y, lid);
      return g;
    }

    if (tile === Tile.Mine) {
      // A mine (the minefield): a domed iron lid flush with the floor; it and its cross blow out for good.
      const lid = makeMineLid();
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), lid);
      this.mine?.addMine(group, x, y, lid);
      this.mine?.addCell(x, y, g);
      return g;
    }

    const bomb = this.level?.bomb;
    if (tile === Tile.Floor && layer === 0 && bomb && bomb.x === x && bomb.y === y) {
      // The crate's dispenser: a hatch it rises out of.
      const hatch = makeHatch(this.theme.floor.color);
      g.add(hatch.group);
      this.mine?.addHatch(hatch.shutters);
      return g;
    }

    if (tile === Tile.Pane) {
      // No ground under it: out of the light it's a gap in a frame.
      const p = makePane();
      g.add(p.group);
      this.crystal?.addPane(x, y, p);
      return g;
    }

    if (tile === Tile.Gem) {
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme));
      const piece = makeGemTile();
      g.add(piece.group);
      this.gemTiles.set(y * 10000 + x, piece.gem);
      return g;
    }

    if (tile === Tile.Emitter || tile === Tile.Receiver || tile === Tile.Mirror || tile === Tile.Prism || tile === Tile.CrystalWall) {
      // The crystal world (World 11): stand-in pieces for its tile sheet, the beams drawn by `CrystalView`.
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme));
      if (tile === Tile.Emitter) {
        const e = makeEmitter(group & 3, group >> 2 ? this.groupColor((group >> 2) - 1) : null);
        g.add(e.group);
        this.crystal?.addEmitter(group, e.mat);
      }
      else if (tile === Tile.CrystalWall) {
        const w = makeCrystalWall(jitter);
        g.add(w.group);
        this.crystal?.addWall(x, y, w);
      }
      else if (tile === Tile.Receiver) {
        const r = makeReceiver(this.groupColor(group));
        g.add(r.group);
        this.crystal?.addReceiver(x, y, r);
      } else {
        const color = tile === Tile.Mirror ? (group >> 1) - 1 : (group >> 2) - 1;
        const piece = (tile === Tile.Mirror ? makeMirror : makePrism)(color < 0 ? null : this.groupColor(color));
        g.add(piece.group);
        this.crystal?.addTurner(tile, group, piece.turn);
      }
      return g;
    }

    if (tile === Tile.Slinger) {
      // A slinger (the mine, phase 2): a catapult arm on a timber frame, cocked toward its way.
      const { group: frame, arm } = makeSlinger(DIRS[group]);
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), frame);
      this.mine?.addSlinger(x, y, DIRS[group], arm);
      return g;
    }

    if (tile === Tile.Cracked) {
      // A cracked wall: a squat split rock that a blast beside it knocks down for good. A piece buried under it
      // (World 10, phase 3) is built whole beneath, and shows on the rubble's face until the wall comes down.
      const under = layer === 0 ? this.level?.cracks?.[group]?.under : undefined;
      if (under) {
        const kind = under.tile === Tile.Fuse ? 'fuse' : under.tile === Tile.HoldSwitch ? 'held' : under.tile === Tile.HeavySwitch ? 'heavy' : 'press';
        const piece = this.buildTile(under.tile, under.group, x, y, layer)!;
        const wall = makeCrackedWall(jitter, { kind, color: kind === 'fuse' ? 0 : this.groupColor(under.group) });
        piece.add(wall);
        this.mine?.addCrack(group, x, y, piece, wall);
        return piece;
      }
      const wall = makeCrackedWall(jitter);
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme), wall);
      this.mine?.addCrack(group, x, y, g, wall);
      return g;
    }

    if (tile === Tile.Lamp) {
      // A stand-in: a low stone with a glowing wisp in its light's color. A timed light has a round stone
      // and a label counting its moves of light; a held one a square stone, the held switch's shape.
      const { color: c, timer } = lampOf(group);
      const color = this.groupColor(c);
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme));
      const stoneMat = new THREE.MeshStandardMaterial({ color: COLORS.lampStone, roughness: 0.8 });
      const stone = timer
        ? new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.08, 24), stoneMat)
        : new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.76), stoneMat);
      stone.position.y = 0.04;
      stone.receiveShadow = true;
      const rim = timer
        ? new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 28), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }))
        : new THREE.Mesh(squareRingGeometry(0.3, 0.05), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.09;
      const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, roughness: 0.4 });
      const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 12), glow);
      wisp.position.y = 0.2;
      g.add(stone, rim, wisp);
      const iron = this.theme.finish.iron;
      let halo: THREE.Sprite | null = null;
      if (iron !== undefined) {
        // The Hollow Deep: a will-o'-wisp floating over a carved plinth, with a soft halo, bobbing (frame()).
        const plinth = timer
          ? new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.26, 8), stoneMat)
          : new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.26, 0.4), stoneMat);
        plinth.position.y = 0.17;
        plinth.castShadow = true;
        g.add(plinth);
        rim.position.y = 0.31;
        rim.scale.setScalar(0.62);
        wisp.position.y = 0.66;
        wisp.scale.setScalar(1.5);
        halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: footGlowTexture(), color, transparent: true, opacity: 0.25, depthWrite: false }));
        halo.scale.setScalar(1.3);
        halo.position.y = 0.66;
        g.add(halo);
      }
      const label = timer ? new LampLabel(color, iron) : null;
      if (label) {
        label.sprite.position.y = iron !== undefined ? 1.12 : 0.62;
        label.set(timer, false);
        g.add(label.sprite);
      }
      this.lampViews.push({ layer, x, y, color: c, timer, glow, label, lit: false, wisp, halo, base: wisp.position.y, phase: jitter * Math.PI * 2 });
      return g;
    }

    if (tile === Tile.HoldSwitch) {
      // A square button in its group's color with corner brackets: "keep something on me". It sinks
      // while held and rises when let go (setHolds); a press switch is round and springs back.
      const color = this.groupColor(group);
      g.add(floorTile(jitter, this.theme, layer), earth(jitter, this.theme));
      const iron = this.theme.finish.iron;
      if (iron !== undefined) {
        // The Hollow Deep: a riveted square iron plate set in the floor, its color in an inset panel.
        const bed = box(0.82, 0.04, 0.82, 0x1b1f21, { roughness: 1 });
        bed.position.y = 0.02;
        g.add(bed);
        const plate = new THREE.Group();
        const ironMat = { roughness: 0.5, metalness: 0.5 };
        plate.add(box(0.74, 0.08, 0.74, iron, ironMat));
        const inset = box(0.46, 0.04, 0.46, color, { roughness: 0.5 });
        inset.position.y = 0.04;
        plate.add(inset);
        for (const [rx, rz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: rimColor(iron, 1.5), ...ironMat }));
          rivet.position.set(rx * 0.29, 0.045, rz * 0.29);
          rivet.scale.y = 0.6;
          plate.add(rivet);
        }
        plate.position.y = 0.06;
        plate.traverse((o) => (o.castShadow = true));
        g.add(plate);
        this.holdSwitches.set(cell, { obj: plate, down: false });
        return g;
      }
      // A dark bed where the world's floor is pale (world 9), so a white held switch still shows its edge.
      if (this.theme.finish.switchBase !== undefined && !this.theme.finish.plastic) {
        const bed = box(0.84, 0.03, 0.84, this.theme.finish.switchBase, { roughness: 1 });
        bed.position.y = 0.015;
        bed.receiveShadow = true;
        g.add(bed);
      }
      const sw = new THREE.Group();
      const edge = box(0.7, 0.07, 0.7, rimColor(color), { roughness: 0.6 });
      edge.position.y = -0.01;
      const plate = box(0.6, 0.1, 0.6, color, { roughness: 0.4 });
      sw.add(edge, plate);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        for (const along of [0, 1]) {
          // Out at the tile's corners, past a stone's foot, so a stone sunk into the switch still shows its color.
          const bar = box(along ? 0.24 : 0.07, 0.05, along ? 0.07 : 0.24, rimColor(color, 0.4), { roughness: 0.6 });
          bar.position.set(sx * 0.455 - (along ? sx * 0.085 : 0), -0.02, sz * 0.455 - (along ? 0 : sz * 0.085));
          g.add(bar);
        }
      }
      sw.position.y = 0.05;
      sw.traverse((o) => (o.castShadow = true));
      g.add(sw);
      this.holdSwitches.set(cell, { obj: sw, down: false });
      return g;
    }

    g.add(still(floorTile(jitter, this.theme, layer)), still(earth(jitter, this.theme)));

    const isSwitch = tile === Tile.ExtraHeavy || tile === Tile.SoftSwitch || tile === Tile.HeavySwitch;
    if (isSwitch && this.theme.finish.switchBase !== undefined) {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.43, 0.46, 0.04, 28),
        new THREE.MeshStandardMaterial({ color: this.theme.finish.switchBase, roughness: this.theme.finish.plastic ? 0.3 : 1 }),
      );
      base.position.y = 0.02;
      base.receiveShadow = true;
      g.add(base);
      if (this.theme.finish.brass !== undefined) {
        const ring = new THREE.Mesh(brassRingGeometry, new THREE.MeshStandardMaterial({ color: this.theme.finish.brass, metalness: 0.15, roughness: 0.5 }));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.04;
        g.add(ring);
      }
      if (this.theme.finish.snow !== undefined) {
        // Small drifts on the stone's rim, clear of the switch's own color.
        const mat = new THREE.MeshStandardMaterial({ color: this.theme.finish.snow, roughness: 1 });
        for (const a of [0.9, 3.4]) {
          const drift = new THREE.Mesh(driftGeometry, mat);
          drift.position.set(Math.cos(a + jitter * 6) * 0.385, 0.035, Math.sin(a + jitter * 6) * 0.385);
          drift.rotation.y = -(a + jitter * 6);
          // Long along the rim, so it reads as a drift and not a stud.
          drift.scale.set(0.055, 0.03, 0.17);
          g.add(drift);
        }
      }
    }

    if (tile === Tile.ExtraHeavy) {
      // The heavy switch's cross, chunkier and with a third bar: it takes more weight.
      const color = this.groupColor(group);
      const sw = new THREE.Group();
      for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
        const edge = box(0.84, 0.08, 0.24, rimColor(color), { roughness: 0.6 });
        edge.rotation.y = angle;
        edge.position.y = -0.03;
        const bar = box(0.78, 0.14, 0.18, color, { roughness: 0.4 });
        bar.rotation.y = angle;
        sw.add(edge, bar);
      }
      sw.position.y = 0.07;
      sw.traverse((o) => (o.castShadow = true));
      g.add(sw);
      this.switches.set(cell, sw);
      return g;
    }

    if (tile === Tile.SoftSwitch || tile === Tile.HeavySwitch) {
      const color = this.groupColor(group);
      const sw = new THREE.Group();
      if (tile === Tile.SoftSwitch) {
        const edge = new THREE.Mesh(
          new THREE.CylinderGeometry(0.345, 0.385, 0.07, 24),
          new THREE.MeshStandardMaterial({ color: rimColor(color), roughness: 0.6 }),
        );
        edge.position.y = -0.01;
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.3, 0.34, 0.1, 24),
          new THREE.MeshStandardMaterial({ color, roughness: 0.4 }),
        );
        sw.add(edge, disc);
      } else {
        for (const angle of [Math.PI / 4, -Math.PI / 4]) {
          const edge = box(0.84, 0.06, 0.24, rimColor(color), { roughness: 0.6 });
          edge.rotation.y = angle;
          edge.position.y = -0.015;
          const bar = box(0.78, 0.1, 0.18, color, { roughness: 0.4 });
          bar.rotation.y = angle;
          sw.add(edge, bar);
        }
      }
      sw.position.y = 0.05;
      sw.traverse((o) => (o.castShadow = true));
      g.add(sw);
      this.switches.set(cell, sw);
    }
    return g;
  }

  private fitShadows(level: Level): void {
    const s = Math.max(level.width, level.height) * 0.75 + 3;
    const cam = this.sun.shadow.camera;
    cam.left = -s;
    cam.right = s;
    cam.top = s;
    cam.bottom = -s;
    cam.near = 1;
    cam.far = s * 6;
    cam.updateProjectionMatrix();
    this.sun.target.position.copy(this.center);
    this.sun.position.copy(this.center).add(new THREE.Vector3(-s * 0.8, s * 2, s * 1.1));
  }

  private makeClouds(): void {
    const mat = new THREE.MeshLambertMaterial({ color: COLORS.cloud, flatShading: true, transparent: true, opacity: 0.92 });
    for (let i = 0; i < 16; i++) {
      const cloud = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + Math.random() * 0.6, 1), mat);
        puff.position.set(p * 0.75 - puffs * 0.35, Math.random() * 0.35, Math.random() * 0.6);
        cloud.add(puff);
      }
      cloud.userData.angle = (i / 16) * Math.PI * 2;
      cloud.userData.radius = 8 + Math.random() * 16;
      cloud.userData.depth = 5 + Math.random() * 7;
      cloud.userData.speed = 0.15 + Math.random() * 0.25;
      this.clouds.push(cloud);
      this.scene.add(cloud);
    }
  }

  // -------------------------------------------------------------------------
  // State display.

  /** Snap everything to a state with no animation (load, undo, restart). */
  syncState(state: State): void {
    this.flipTurn = null;
    this.showLandings(state);
    this.fallSpeed = 0;
    this.layer = state.layer ?? 0;
    this.buildBlueprints(state.bridges);
    this.frames[this.layer].add(this.block);
    this.blockPaint = state.paint;
    this.blockAsh = state.ash;
    this.setGem(!!state.gem, false);
    this.stopWear();
    this.placeBlock(state.block);
    this.block.visible = true;
    this.showPair(state);
    this.plateEpoch++;
    // A trip an undo or a restart cut short.
    this.portals.park();
    this.portals.dim();
    // A turn an undo cut short left its stones on the plate.
    if (this.plates.length) for (const m of this.stoneMeshes) this.frames[0].add(m);
    this.placePlates(state.plates ?? 0);
    this.showStones(state);
    this.mine?.sync(state);
    this.setWater(state);
    this.setGates(state, false);
    this.setHolds(state, false);
    this.goalMarker?.scale.setScalar(1);
    for (const view of this.tiles.values()) {
      view.obj.position.y = view.baseY;
      view.obj.rotation.set(0, 0, 0);
    }
    for (const b of this.bridges) {
      const on = bridgeOut(b.tile, b.group, state.bridges);
      b.out = on;
      b.turn++;
      b.slab.visible = on;
      b.slab.scale.set(1, 1, 1);
    }
    this.clearBurn();
    this.clearGold();
    this.clearSmoke();
    this.clearCrusts();
    this.growCrusts(restingOnLava(this.level, state), false);
    // The coat shows a worn-through crust over lava, so it follows the crusts.
    this.showCoats(state.block);
    for (const v of this.lavas) {
      v.turn = (v.turn ?? 0) + 1;
      v.on = this.lavaShows(v, state);
      v.lava.visible = v.on;
      v.lava.position.y = 0;
    }
    for (const w of this.walls) {
      w.up = this.wallShows(w, state);
      w.turn++;
      w.pillar.visible = w.up;
      w.pillar.scale.y = 1;
      w.pillar.position.set(0, 0, 0);
    }
    for (const h of this.hedges.values()) {
      h.turn++;
      h.bush.visible = hedgeUp(h.sprout ? Tile.Seedling : Tile.Hedge, h.group, state.hedges ?? 0);
      if (h.sprout && h.flat) {
        h.flat.visible = h.bush.visible || !!hedgeFell(h.group, state.hedges ?? 0);
        h.flat.scale.set(1, 1, 1);
        h.sprout.visible = !h.flat.visible;
      }
      h.bush.position.set(0, 0, 0);
      h.bush.quaternion.identity();
      h.bush.scale.set(1, 1, 1);
    }
    for (const key of this.fallen.keys()) this.showFallen(key, false);
    for (const h of this.hedges.values()) {
      const fell = hedgeFell(h.group, state.hedges ?? 0);
      if (!fell || !this.level) continue;
      const [x, y] = [h.x + DIR_DELTA[fell].dx, h.y + DIR_DELTA[fell].dy];
      if (levelTileAt(layerView(this.level, h.layer), x, y) === Tile.Empty) this.layFallen(h.layer, x, y);
    }
  }

  /**
   * Seedlings the block has just rolled off shoot up into hedges (Seedling Lab): up first, then out, a little past
   * full size and back. Nothing waits for it, and a topple meanwhile finds the hedge full grown.
   */
  growSeeds(cells: { x: number; y: number }[]): void {
    if (cells.length) this.sound('hedgeGrow');
    for (const c of cells) {
      const h = this.hedges.get(this.layer * 1e8 + c.y * 10000 + c.x);
      if (!h?.sprout || !h.flat) continue;
      const turn = ++h.turn;
      const [sprout, flat] = [h.sprout, h.flat];
      h.bush.visible = flat.visible = true;
      h.bush.scale.set(0.3, 0.05, 0.3);
      void this.tween(HEDGE_GROW_MS, (t) => {
        if (h.turn !== turn) return;
        const wide = 0.3 + 0.7 * easeOutBack(Math.max((t - 0.2) / 0.8, 0));
        h.bush.scale.set(wide, Math.max(easeOutBack(Math.min(t / 0.85, 1)), 0.05), wide);
        flat.scale.set(wide, 1, wide);
        if (t > 0.35) sprout.visible = false;
      });
    }
  }

  /** A fallen hedge across this empty tile. It joins the tile map, since it's as good as floor now. */
  private layFallen(layer: number, x: number, y: number): void {
    if (!this.level) return;
    const key = this.cellKey(layer, x, y, this.level.width, this.level.height);
    if (!this.fallen.has(key)) {
      const obj = makeFallenHedge(Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1);
      obj.position.set(x, 0, y);
      this.layerGroups[layer].add(obj);
      this.fallen.set(key, obj);
    }
    this.showFallen(key, true);
  }

  private showFallen(key: number, on: boolean): void {
    const obj = this.fallen.get(key);
    if (!obj) return;
    obj.visible = on;
    if (on) this.tiles.set(key, { obj, baseY: 0 });
    else this.tiles.delete(key);
  }

  /** Whether this tile has empty sky beside it, or the edge of the grid. */
  private onIslandEdge(layer: number, x: number, y: number): boolean {
    const level = this.level;
    if (!level) return true;
    const view = layerView(level, layer);
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => levelTileAt(view, x + dx, y + dy) === Tile.Empty);
  }

  private hasSwitch(group: number): boolean {
    const level = this.level;
    if (!level) return false;
    const presses = (t: Tile) => t === Tile.SoftSwitch || t === Tile.HeavySwitch || t === Tile.ExtraHeavy || t === Tile.HoldSwitch || t === Tile.Receiver;
    // A buried switch (World 10, phase 3) counts: its walls are in plain sight from the start.
    const open = unburied(level);
    return [open, ...(level.ceiling ? [level.ceiling] : [])].some((l) => l.tiles.some((t, i) => presses(t) && l.groups[i] === group));
  }

  /** A wall due up stays down while the block is on its tile, and comes up when the block moves off. */
  private wallShows(w: WallView, state: State): boolean {
    if (!this.level) return false;
    const up = isSluice(w.tile) ? sluiceUp(w.tile, w.group, state.bridges, this.level.bridgesOn) : wallUp(w.tile, w.group, state.bridges, this.level.bridgesOn);
    if (!up) return false;
    // A wall that comes up under the block, under the idle cube after a split, or under a stone (stones on
    // one floor, Coral Cay 2026-11-27) waits until it moves off.
    const on = (state.layer ?? 0) === w.layer && blockCells(state.block).some(([x, y]) => x === w.x && y === w.y);
    const idle = state.other?.x === w.x && state.other?.y === w.y;
    const stone = w.layer === 0 && !!state.stones?.includes(w.y * this.level.width + w.x);
    return !on && !idle && !stone;
  }

  /** Raise and lower walls to match this state. Call it after every move: one may have been waiting for the block to leave. */
  /**
   * Blue marks where pad flights land, as the walls stand in `state`: a raised wall on a landing moves
   * the mark to where the flight stops short, or takes it away if the flight would crash. Marks ride on
   * their tiles, made the first time a cell needs one and hidden when it doesn't. With crystal walls turning to
   * dust, the marks change once they've gone (the user, 2026-12-24: "those should appear after").
   */
  private showLandings(state: State, animate = false): void {
    const level = this.marksFor?.level;
    if (!level) return;
    const turn = ++this.marksTurn;
    const ms = animate ? this.crystal?.allClearIn() ?? 0 : 0;
    if (ms > 0) {
      void this.tween(ms, (t) => t >= 1 && turn === this.marksTurn && this.showLandings(state));
      return;
    }
    // The board as it stands: what's melted, blown out or dropped changes where a flight ends.
    const board = holed(level, state);
    const want = new Set<number>();
    for (const layer of level.ceiling ? [0, 1] : [0]) {
      for (const { x, y } of flightLandings(layerView(board, layer), state)) {
        const key = this.cellKey(layer, x, y, level.width, level.height);
        const tile = this.tiles.get(key);
        if (!tile) continue;
        want.add(key);
        if (!this.landingMarks.has(key)) {
          const mark = makeLandingMark(this.marksFor!.color);
          // Clear of the cut shards a crystal wall leaves.
          if (layer === 0 && levelTileAt(level, x, y) === Tile.CrystalWall) mark.position.y = 0.03;
          tile.obj.add(mark);
          this.landingMarks.set(key, mark);
        }
      }
    }
    for (const [key, mark] of this.landingMarks) mark.visible = want.has(key);
  }

  /**
   * The color of a ring's padlock: its switch's color, or stone grey for a ring locked for good (no
   * switch opens it); null for a ring that is never locked.
   */
  private ringLockColor(tile: Tile, group: number): number | null {
    if (group < 0) return null;
    if (this.hasSwitch(group)) return this.groupColor(group);
    return tile === Tile.FlipLocked ? COLORS.lockStone : null;
  }

  /** Lock and unlock rings to match the switches in `state`: a locked ring goes dull, shows its padlock and loses its landing mark. */
  private showLocks(state: State): { locked: boolean; opened: boolean } {
    const level = this.level;
    const changed = { locked: false, opened: false };
    if (!level) return changed;
    for (const r of this.rings) {
      const locked = !!r.lock && ringLocked(level, state, r.x, r.y, r.layer);
      if (locked !== r.locked) changed[locked ? 'locked' : 'opened'] = true;
      r.locked = locked;
      if (r.lock) r.lock.visible = r.locked;
      if (r.mark) r.mark.visible = !r.locked;
      for (const o of r.shine) o.visible = !r.locked;
      const color = r.locked ? COLORS.flipLocked : FLIP_COLORS[r.layer];
      r.glow.color.set(color);
      r.glow.emissive.set(r.locked ? 0x000000 : FLIP_COLORS[r.layer]);
    }
    return changed;
  }

  /**
   * The block came to rest on locked rings: a padlock in their switch's color pops up over it,
   * shakes and fades, since the ring's own padlock is under the block.
   */
  fizzle(block: Block): void {
    const cells = blockCells(block).map(([x, y]) => ({ x, y }));
    const level = this.level;
    const ring = this.rings.find((r) => r.layer === this.layer && r.locked && cells.some((c) => c.x === r.x && c.y === r.y));
    if (!ring || !level) return;
    const view = layerView(level, ring.layer);
    const i = ring.y * level.width + ring.x;
    const color = this.ringLockColor(view.tiles[i], view.groups[i]);
    if (color === null) return;
    this.sound('ringRattle');
    const lock = makePadlock(color, true);
    const [x, z] = [cells.reduce((a, c) => a + c.x, 0) / cells.length, cells.reduce((a, c) => a + c.y, 0) / cells.length];
    const top = block.o === 'S' ? blockLength(block) : 1;
    lock.position.set(x, top + 0.25, z);
    // Turned to face the camera: rotating about the vertical isn't changed by the ceiling's mirror.
    const parent = this.layerGroups[this.layer];
    const at = parent.localToWorld(lock.position.clone());
    lock.rotation.y = Math.atan2(this.camera.position.x - at.x, this.camera.position.z - at.z);
    parent.add(lock);
    const mats: THREE.Material[] = [];
    lock.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) mats.push(m);
    });
    const y0 = lock.position.y;
    void this.tween(750, (t) => {
      lock.position.y = y0 + 0.35 * easeOut(Math.min(t * 2, 1));
      lock.scale.setScalar(1 + 0.9 * easeOutBack(Math.min(t * 2.5, 1)));
      lock.rotation.z = t < 0.5 ? Math.sin(t * Math.PI * 8) * 0.25 * (1 - t * 2) : 0;
      const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      for (const m of mats) m.opacity = fade;
      if (t === 1) {
        lock.removeFromParent();
        lock.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        mats.forEach((m) => m.dispose());
      }
    });
  }

  /** Whether a lava tile's lava shows: its source runs. Let back onto the block, it comes in round it, and the block burns. */
  private lavaShows(v: LavaView, state: State): boolean {
    return !!this.level && lavaRuns(v.group, state.bridges, this.level.bridgesOn);
  }

  /** Drain the streams this state has cut and fill the ones it lets run, all along their length at once. */
  private setLava(state: State): Promise<void> {
    const changes = this.lavas.filter((v) => v.on !== this.lavaShows(v, state));
    if (changes.length === 0) return Promise.resolve();
    const from = new Map<LavaView, number>();
    for (const v of changes) {
      v.on = !v.on;
      v.lava.visible = true;
      v.turn = (v.turn ?? 0) + 1;
      from.set(v, v.lava.position.y);
    }
    if (changes.some((v) => v.vent && !v.on)) this.sound('lavaCut');
    if (changes.some((v) => v.vent && v.on)) this.sound('lavaPour');
    // A source cut sinks a moment after its stream, unwaited for (the user, 2026-12-04), and smokes once it's empty.
    const sinking = changes.filter((v) => v.vent && !v.on);
    const now = changes.filter((v) => !sinking.includes(v));
    this.smokeOff(now.filter((v) => !v.on));
    for (const v of sinking) {
      const turn = v.turn;
      const y = from.get(v)!;
      void this.tween(LAVA_MS + VENT_SINK_MS, (t) => {
        if (v.turn !== turn) return;
        const k = Math.max((t * (LAVA_MS + VENT_SINK_MS) - LAVA_MS) / VENT_SINK_MS, 0);
        v.lava.position.y = y + (-VENT_DRAIN - y) * (k * k * (3 - 2 * k));
        if (t === 1) {
          v.lava.visible = false;
          this.smokeOff([v]);
        }
      });
    }
    return this.tween(LAVA_MS, (t) => {
      for (const v of now) {
        const y = from.get(v)!;
        const to = v.on ? 0 : -LAVA_DRAIN;
        v.lava.position.y = y + (to - y) * (v.on ? easeOut(t) : t);
        if (t === 1) v.lava.visible = v.on;
      }
    });
  }

  /** The rock smokes for a moment where its lava has just drained. Nothing waits for it. */
  private smokeOff(cells: { x: number; y: number }[]): void {
    if (!cells.length) return;
    this.note('smoke');
    const smoke = makeSmoke(cells);
    this.smokes.push(smoke);
    this.frames[0].add(smoke.mesh);
    smoke.play(0, this.camera);
    void this.tween(SMOKE_MS, (t) => {
      if (this.smokes.includes(smoke)) smoke.play(t, this.camera);
    }).then(() => {
      if (!this.smokes.includes(smoke)) return;
      this.smokes = this.smokes.filter((s) => s !== smoke);
      smoke.dispose();
    });
  }

  /** An undo, a restart or a new level takes the smoke with it. */
  private clearSmoke(): void {
    for (const s of this.smokes) s.dispose();
    this.smokes = [];
  }

  async setWalls(state: State): Promise<void> {
    await Promise.all([this.setLava(state), this.moveWalls(state)]);
  }

  private moveWalls(state: State): Promise<void> {
    this.setWater(state);
    this.showLandings(state, true);
    const rings = this.showLocks(state);
    if (rings.locked) this.sound('ringLock');
    if (rings.opened) this.sound('ringOpen');
    const changes = this.walls.filter((w) => w.up !== this.wallShows(w, state));
    if (changes.length === 0) return Promise.resolve();
    for (const w of changes) {
      w.up = !w.up;
      w.turn++;
    }
    return this.answerLight(changes, (now) => this.slideWalls(now));
  }

  private slideWalls(changes: WallView[]): Promise<void> {
    const turns = changes.map((w) => w.turn);
    for (const w of changes) w.pillar.visible = true;
    if (changes.some((w) => w.up)) this.sound('wallUp');
    if (changes.some((w) => !w.up)) this.sound('wallDown');
    if (changes.some((w) => isSluice(w.tile))) this.sound('sluice');
    return this.tween(WALL_MS, (t) => {
      for (const [i, w] of changes.entries()) {
        if (w.turn !== turns[i]) continue;
        w.pillar.scale.y = Math.max(w.up ? easeOutBack(t) : 1 - easeOut(t), 0.001);
        if (t === 1) {
          w.pillar.visible = w.up;
          w.pillar.scale.y = 1;
        }
      }
    });
  }

  /**
   * Rolling into a wall or a hedge: the block tips until it touches, then settles back where it was.
   * A knocked hedge goes over as the block reaches it.
   */
  async bump(from: Block, hit: { x: number; y: number }, dir: Dir, knocked: boolean, bridged?: { x: number; y: number }): Promise<void> {
    this.rushGates([[hit.x, hit.y]]);
    if (this.inTube(from)) {
      // Inside a glass tube there's no room to tip: the block shoves against the glass (or the wall
      // ahead, which shakes) and settles back, instead of leaning through the tube's side.
      const { dx, dy } = DIR_DELTA[dir];
      const wall = this.walls.find((w) => w.layer === this.layer && w.x === hit.x && w.y === hit.y);
      const at = blockPosition(from);
      let touched = false;
      await this.tween(BUMP_MS, (t) => {
        const s = TUBE_SHOVE * Math.sin(Math.PI * t ** 0.6);
        this.block.position.set(at.x + dx * s, at.y, at.z + dy * s);
        if (!touched && t >= BUMP_TOUCH) {
          touched = true;
          this.sound('bump');
          if (wall) void this.shake(wall.pillar, dx, dy);
        }
      });
      this.placeBlock(from);
      return;
    }
    const { pivot, axis, angle } = this.tipPivot(from, dir);
    const { dx, dy } = DIR_DELTA[dir];
    const cells = blockCells(from);
    const lead = Math.max(...cells.map(([x, y]) => x * dx + y * dy));
    const tiles = hit.x * dx + hit.y * dy - lead - 1;
    const height = from.o === 'S' ? blockLength(from) : 1;
    const room = tiles + (knocked ? BUMP_INTO_LEAVES : BUMP_ROOM);
    const lean = Math.sign(angle) * Math.asin(Math.min(room / height, BUMP_MAX_SIN));

    const frame = this.frames[this.layer];
    const key = this.layer * 1e8 + hit.y * 10000 + hit.x;
    const hedge = this.hedges.get(key);
    const wall = this.walls.find((w) => w.layer === this.layer && w.x === hit.x && w.y === hit.y);
    let fell: Promise<void> = Promise.resolve();
    let touched = false;
    frame.add(pivot);
    pivot.attach(this.block);
    await this.tween(BUMP_MS, (t) => {
      // Quick to reach it, slower to settle back.
      pivot.rotation[axis] = lean * Math.sin(Math.PI * t ** 0.6);
      if (touched || t < BUMP_TOUCH) return;
      touched = true;
      // The block's tap: on stone, or into the leaves of a hedge (which, knocked over, makes its own sound).
      this.sound(hedge ? (knocked ? 'hedgeTip' : 'hedgeBrush') : 'bump');
      if (knocked && hedge) fell = this.fellHedge(hedge, dx, dy, bridged);
      else if (hedge) void this.shake(hedge.bush, dx, dy);
      else if (wall) void this.shake(wall.pillar, dx, dy);
      else if (this.layer === 0) this.shakeStone(hit, dx, dy);
    });
    frame.attach(this.block);
    frame.remove(pivot);
    this.placeBlock(from);
    await fell;
  }

  /**
   * A raised wall kept a belt from pushing: the belt flares under the block, which doesn't move. A slide
   * a wall stopped on ice shows nothing more, since any reaction there delays the next move (playtest
   * 2026-11-07). Inside a glass tube it knocks (the user's call, 2026-11-20): the block rebounds off the
   * wall and settles against it, and the wall shakes, so being stuck in there reads as stuck.
   */
  async hold(b: Block, h: { x: number; y: number; dir: Dir; belt: boolean }): Promise<void> {
    if (h.belt) return this.flareBelts(b, h.dir);
    if (!this.inTube(b)) return;
    const { dx, dy } = DIR_DELTA[h.dir];
    const wall = this.walls.find((w) => w.layer === this.layer && w.x === h.x && w.y === h.y);
    if (wall) void this.shake(wall.pillar, dx, dy);
    const at = blockPosition(b);
    await this.tween(KNOCK_MS, (t) => {
      const back = KNOCK_BACK * Math.sin(Math.PI * t) * (1 - t * 0.4);
      this.block.position.set(at.x - dx * back, at.y, at.z - dy * back);
    });
    this.placeBlock(b);
  }

  /**
   * The hedge goes over on its far edge and leaves the mat that was under it. Over a gap it falls all
   * the way and drops into the gap, level with the floor. Onto anything else it crumples where it falls.
   */
  private fellHedge(h: HedgeView, dx: number, dy: number, bridged?: { x: number; y: number }): Promise<void> {
    if (h.sprout && h.flat) {
      // Pushed while it was still growing: it's a whole hedge from here.
      h.turn++;
      h.bush.scale.set(1, 1, 1);
      h.flat.scale.set(1, 1, 1);
      h.sprout.visible = false;
    }
    const axis = new THREE.Vector3(dy, 0, -dx);
    const edge = new THREE.Vector3(dx * HEDGE_HALF, 0, dy * HEDGE_HALF);
    const lean = (a: number) => {
      h.bush.quaternion.setFromAxisAngle(axis, a);
      h.bush.position.copy(edge).add(edge.clone().negate().applyAxisAngle(axis, a));
    };
    if (!bridged) {
      this.sound('hedgeLost');
      return this.tween(HEDGE_FALL_MS, (t) => {
        const e = easeIn(t);
        lean(HEDGE_CRUMPLE_ANGLE * e);
        h.bush.scale.y = 1 - 0.85 * e;
        if (t === 1) h.bush.visible = false;
      });
    }
    let landed = false;
    return this.tween(HEDGE_BRIDGE_MS, (t) => {
      lean((Math.PI / 2) * easeIn(Math.min(t / HEDGE_TIP_SHARE, 1)));
      const drop = Math.max((t - HEDGE_TIP_SHARE) / (1 - HEDGE_TIP_SHARE), 0);
      if (drop > 0 && !landed) {
        landed = true;
        this.sound('hedgeLand');
      }
      h.bush.position.y -= HEDGE_DROP * easeOut(drop);
      if (t === 1) {
        h.bush.visible = false;
        this.layFallen(h.layer, bridged.x, bridged.y);
      }
    });
  }

  /** A small shove away from the block, so what stopped it visibly took the hit. */
  private shake(obj: THREE.Object3D, dx: number, dy: number): Promise<void> {
    return this.tween(BUMP_SHAKE_MS, (t) => {
      const s = BUMP_SHAKE * Math.sin(t * Math.PI);
      obj.position.set(dx * s, 0, dy * s);
    });
  }

  /** The idle cube and the marker after a split; the moving cube glows a little, the idle one is dimmed. */
  private showPair(state: State): void {
    this.split = !!state.other;
    this.twin.visible = this.split;
    if (state.other) {
      this.twin.rotation.set(0, 0, 0);
      this.twin.scale.set(1, 0.5, 1);
      this.twin.position.copy(blockPosition({ x: state.other.x, y: state.other.y, o: 'S', n: 1 }));
    }
    this.activeMarker.visible = this.split;
    this.activeRing.visible = this.split;
    this.showTwinCoat(state);
    this.blockMat.emissive.set(this.split ? this.theme.block.color : 0x000000);
    this.blockMat.emissiveIntensity = this.split ? 0.18 : 0;
  }

  /**
   * Resting half on a current, the block holds still while the water fights it: foam piles up against its
   * upstream side, spray hops off it, and rings slide past its sides downstream (the user's call,
   * 2026-11-27: foam rather than a lean). Not for a block that's falling.
   */
  private setWater(state: State): void {
    this.waterRest = null;
    const level = this.level;
    if (!level || (state.layer ?? 0) !== 0 || state.other) return;
    const cells = blockCells(state.block);
    if (cells.some(([x, y]) => levelTileAt(level, x, y) === Tile.Empty)) return;
    const flows = cells.map(([x, y]) => flowAt(level, state, x, y));
    const wet = flows.findIndex((f) => f !== null);
    if (wet < 0 || flows.every((f) => f !== null)) return;
    const { dx, dy } = DIR_DELTA[DIRS[flows[wet]!]];
    const [wx, wy] = cells[wet];
    // Rings only slide past sides that are water: across a current, one side is the block's dry half.
    const water = (x: number, y: number) => isCurrent(levelTileAt(level, x, y));
    this.waterRest = { dx, dz: dy, wet: cells[wet], sides: [water(wx + dy, wy - dx), water(wx - dy, wy + dx)] };
  }

  private updateFoam(now: number): void {
    if (this.riding) return;
    const rest = this.waterRest;
    this.foam.visible = !!rest && this.tweens.length === 0;
    if (!this.foam.visible || !rest) return;
    const [wx, wz] = rest.wet;
    this.foam.position.set(wx, WATER_TOP + 0.01, wz);
    // Local +x runs downstream.
    this.foam.rotation.y = -Math.atan2(rest.dz, rest.dx);
    this.churnFoam(now / 1000, 1, rest.sides);
  }

  /**
   * The foam's motion, in the group's frame (+x downstream, the block's face at x = −0.5): the crest
   * jostles against the face, spray hops up off it, and rings drift past the sides and spread.
   */
  private churnFoam(t: number, size: number, sides: [boolean, boolean] = [true, true]): void {
    const { crest, spray, rings, wake } = this.foam.userData as FoamParts;
    crest.forEach((c, i) => {
      c.position.y = 0.02 + Math.abs(Math.sin(t * 9 + i * 1.7)) * 0.06 * size;
      const k = (0.85 + Math.sin(t * 7 + i * 2.3) * 0.3) * size;
      c.scale.set(k, k * 0.6, k);
    });
    wake.forEach((r, i) => {
      const k = (t * 0.8 + i / wake.length) % 1;
      r.position.set(0.55 + k * 0.9, 0, ((i % 3) - 1) * (0.15 + k * 0.3));
      r.scale.setScalar((0.5 + k * 1.6) * size);
      (r.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.8;
    });
    spray.forEach((d, i) => {
      const k = (t * 1.9 + i / spray.length) % 1;
      d.position.set(-0.62 + k * 0.25, Math.sin(k * Math.PI) * 0.32 * size, d.userData.z as number);
      d.visible = k < 0.95;
    });
    rings.forEach((r, i) => {
      const k = (t * 0.9 + i / rings.length) % 1;
      const side = i % 2 ? 1 : -1;
      r.visible = sides[i % 2];
      r.position.set(-0.45 + k * 1.3, 0, side * (0.52 + k * 0.25));
      r.scale.setScalar((0.6 + k * 1.4) * size);
      (r.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
    });
  }

  /** Place the stones still on the board; the rest of the pool hides. */
  private showStones(state: State): void {
    // A ride an undo or a restart took back is over.
    for (const f of this.stoneFlights) for (const tw of f.tweens) tw.start = -Infinity;
    this.stoneFlights = [];
    this.stoneEpoch++;
    const cells = state.stones ?? [];
    const width = this.level?.width ?? 1;
    this.portals.shut((x, y) => cells.includes(y * width + x));
    while (this.stoneMeshes.length < cells.length) {
      const m = new THREE.Mesh(this.stoneGeom, this.stoneMat);
      m.castShadow = true;
      m.receiveShadow = true;
      this.frames[0].add(m);
      this.stoneMeshes.push(m);
    }
    const lodged = state.lodged ?? [];
    while (this.lodgedMeshes.length < lodged.length) {
      const m = new THREE.Mesh(this.stoneGeom, this.stoneMat);
      m.receiveShadow = true;
      this.frames[0].add(m);
      this.lodgedMeshes.push(m);
    }
    this.lodgedMeshes.forEach((m, i) => {
      const c = lodged[i];
      m.visible = c !== undefined;
      if (c !== undefined) m.position.set(c % width, LODGED_Y, Math.floor(c / width));
    });
    this.stoneMeshes.forEach((m, i) => {
      const c = cells[i];
      m.userData.lodged = false;
      m.visible = c !== undefined;
      if (c === undefined) return;
      m.position.set(c % width, this.stoneY({ x: c % width, y: Math.floor(c / width) }), Math.floor(c / width));
      m.rotation.set(0, 0, 0);
    });
  }

  /** A resting stone's height: sunk into a held switch under it (ground only, like stones). */
  private stoneY(at: { x: number; y: number }): number {
    return this.holdSwitches.has(at.y * 10000 + at.x) ? STONE_Y - STONE_SINK : STONE_Y;
  }

  private stoneMesh(at: { x: number; y: number }): THREE.Mesh | undefined {
    return this.stoneMeshes.find((m) => m.visible && !m.userData.lodged && Math.round(m.position.x) === at.x && Math.round(m.position.z) === at.y);
  }

  /** A stone that stopped a roll rocks a little away from the block. */
  private shakeStone(at: { x: number; y: number }, dx: number, dy: number): void {
    const m = this.stoneMesh(at);
    if (!m) return;
    const epoch = this.stoneEpoch;
    void this.tween(BUMP_SHAKE_MS, (t) => {
      if (epoch !== this.stoneEpoch) return;
      const s = BUMP_SHAKE * Math.sin(t * Math.PI);
      m.position.set(at.x + dx * s, this.stoneY(at), at.y + dy * s);
    });
  }

  /** A tween of the stones in flight: a short one once the flight is hurried. */
  private stoneTween(flight: StoneFlight, duration: number, update: (t: number) => void): Promise<void> {
    return new Promise((resolve) => {
      const tw: Tween = { start: performance.now(), duration: flight.hurry ? Math.min(duration, STONE_RUSH_MS) : duration, update, resolve };
      this.tweens.push(tw);
      flight.tweens.push(tw);
    });
  }

  /** Stones setting off together: they're in flight until every one of them has settled. */
  private launchStones(rides: { m: THREE.Mesh; s: CarriedStone }[]): Promise<void> {
    const lava = rides.some(({ s }) => this.inLava(s));
    const ms = Math.max(0, ...rides.map(({ s }) => this.stonePace(s) * (s.path.length - 1) + (s.lodged ? LODGE_MS : 0)));
    const flight: StoneFlight = { hurry: false, lava, tweens: [], ahead: rides.map(({ s }) => s.path), on: rides.map(({ s }) => s.path[0]), ends: performance.now() + ms, done: Promise.resolve() };
    this.stoneFlights.push(flight);
    flight.done = Promise.all(rides.map(({ m, s }, i) => this.carryStone(m, s, flight, i))).then(() => {
      this.stoneFlights = this.stoneFlights.filter((f) => f !== flight);
    });
    return flight.done;
  }

  private inLava(s: CarriedStone): boolean {
    return !!this.level && levelTileAt(this.level, s.path[0].x, s.path[0].y) === Tile.Lava;
  }

  private stonePace(s: CarriedStone): number {
    return this.inLava(s) ? LAVA_RIDE_MS_PER_TILE : RIDE_MS_PER_TILE;
  }

  /** When every stone in flight has got where it ends, at its own pace. */
  async stoneArrival(): Promise<void> {
    await Promise.all(this.stoneFlights.map((f) => f.done));
  }

  /** Resolves once no crystal wall is still turning to dust on these cells: the block doesn't roll through one (the user, 2026-12-24). */
  async crystalsClear(cells: [number, number][]): Promise<void> {
    const ms = this.crystal?.clearIn(cells) ?? 0;
    if (ms > 0) await this.tween(ms, () => {});
  }

  /** The light panes the light hasn't got to yet, and how long until each holds the block. */
  panesAwaited(): { cell: number; ms: number }[] {
    return this.crystal?.panesAwaited() ?? [];
  }

  /** When every light pane the light is on its way to holds (a How To Play scene waits for it, a player has to). */
  async panesFilled(): Promise<void> {
    const ms = Math.max(0, ...this.panesAwaited().map((p) => p.ms));
    if (ms > 0) await this.tween(ms, () => {});
  }

  /**
   * How long until these cells are clear of stones still riding: a stone's way is closed from where it is now to
   * where it ends, until it has settled there. 0 when none of them is in the way.
   */
  stonesInWay(cells: [number, number][]): number {
    const inWay = this.stoneFlights.filter((f) => f.ahead.some((path) => path.some((c) => cells.some(([x, y]) => c.x === x && c.y === y))));
    return Math.max(0, ...inWay.map((f) => Math.max(f.ends - performance.now(), 1)));
  }

  /** The cells stones still riding will end on, but haven't reached: whatever they cross is as it was before. */
  stonesAwaited(): { x: number; y: number }[] {
    return this.stoneFlights.flatMap((f) => f.ahead.flatMap((path, i) => {
      const end = path[path.length - 1];
      return f.on[i].x === end.x && f.on[i].y === end.y ? [] : [end];
    }));
  }

  /** Whether a stone still riding is on any of these cells now. */
  stoneRidingOn(cells: { x: number; y: number }[]): boolean {
    return this.stoneFlights.some((f) => f.on.some((c) => cells.some((d) => d.x === c.x && d.y === c.y)));
  }

  /** Whether every stone has settled. */
  stonesSettled(): boolean {
    return !this.stoneFlights.length;
  }

  /**
   * Stones riding lava get there almost at once, from where they are: only for a press that changes the streams
   * under them, or for a key pressed while the move shown waits for them. Water is quick enough as it is.
   */
  rushStones(): void {
    const now = performance.now();
    for (const flight of this.stoneFlights) {
      if (flight.hurry || !flight.lava) continue;
      flight.hurry = true;
      for (const tw of flight.tweens) {
        const done = (now - tw.start) / tw.duration;
        if (done >= 1) continue;
        // The same point of the same ride, with the rest of it squeezed into the short time left.
        tw.duration = Math.min(tw.duration, STONE_RUSH_MS / (1 - done));
        tw.start = now - done * tw.duration;
      }
      flight.ends = now + 2 * STONE_RUSH_MS;
    }
  }

  /**
   * A nudge: the block leans into the stone and settles back, and the stone grinds one tile on from
   * the moment they touch. Over the edge, it tips off and falls without holding up the next move.
   * Into a current, the stone rides on without holding up the next move either: the promise settles
   * once the block is back in place, and `arrived` runs when the stone gets where it ends (not after
   * an undo or a reload). Returns whether the stone is still riding.
   */
  async nudge(from: Block, n: NonNullable<StepResult['nudged']>, dir: Dir, arrived?: () => void): Promise<boolean> {
    const m = this.stoneMesh(n.from);
    if (m) this.sound('stoneNudge');
    const { pivot, axis, angle } = this.tipPivot(from, dir);
    const { dx, dy } = DIR_DELTA[dir];
    const lean = Math.sign(angle) * NUDGE_LEAN;
    const frame = this.frames[this.layer];
    const epoch = this.stoneEpoch;
    frame.add(pivot);
    pivot.attach(this.block);
    const slideStone = (t: number) => {
      if (!m || epoch !== this.stoneEpoch) return;
      const e = Math.min(Math.max((t - NUDGE_TOUCH) / (1 - NUDGE_TOUCH), 0), 1);
      const k = 1 - (1 - e) ** 3;
      // Up out of a held switch it leaves as it starts; down into one it reaches as it stops.
      const y = STONE_Y + (this.stoneY(n.from) - STONE_Y) * (1 - Math.min(e / 0.25, 1)) + (this.stoneY(n.through ?? n.to) - STONE_Y) * Math.max((e - 0.75) / 0.25, 0);
      m.position.set(n.from.x + dx * k, y, n.from.y + dy * k);
    };
    await this.tween(NUDGE_MS, (t) => {
      pivot.rotation[axis] = lean * Math.sin(Math.PI * Math.min(t / (2 * NUDGE_TOUCH + 0.2), 1));
      slideStone(t);
    });
    frame.attach(this.block);
    frame.remove(pivot);
    this.placeBlock(from);
    // Onto a portal ring: through it, and out of the other.
    if (m && n.through && epoch === this.stoneEpoch) {
      this.sound('portalStone');
      await this.throughPortal(m, STONE_HEIGHT, WARP_STONE_MS, n.through, n.to, () => epoch === this.stoneEpoch);
      if (epoch === this.stoneEpoch) m.position.set(n.to.x, this.stoneY(n.to), n.to.y);
    }
    if (epoch === this.stoneEpoch) this.portals.shut((x, y) => !!this.stoneMesh({ x, y }));
    // Into a current or lava: it rides tile by tile, then lodges flush in it or goes over the edge. Pushed
    // into still lava, or stopped where it went in, it sinks there without riding.
    const path = n.ride ?? (n.lodged ? [n.to] : []);
    if (m && (path.length > 1 || n.lodged) && epoch === this.stoneEpoch) {
      void this.launchStones([{ m, s: { path, lost: !!n.lost, lodged: !!n.lodged } }]).then(() => {
        if (epoch === this.stoneEpoch) arrived?.();
      });
      return true;
    }
    if (m && n.lost) this.dropStone(m, dx, dy);
    return false;
  }

  /** One stone's ride down a current or a lava stream, and how it ends: lodged flush, over the edge, or ashore. */
  private async carryStone(m: THREE.Mesh, stone: CarriedStone, flight: StoneFlight, index: number): Promise<void> {
    const { path, lost, lodged } = stone;
    const epoch = this.stoneEpoch;
    const segs = path.length - 1;
    const end = path[segs];
    const water = !this.inLava(stone);
    const rapids = segs > 0 ? this.sound(water ? 'waterRide' : 'lavaChurn') : null;
    if (segs > 0) {
      await this.stoneTween(flight, this.stonePace(stone) * segs, (t) => {
        if (epoch !== this.stoneEpoch) return;
        const at = Math.min(t * segs, segs - 1e-6);
        const i = Math.floor(at);
        const k = at - i;
        flight.ahead[index] = path.slice(i);
        flight.on[index] = path[Math.round(at)];
        m.position.set(path[i].x + (path[i + 1].x - path[i].x) * k, STONE_Y + Math.sin(at * Math.PI * 2) * 0.04, path[i].y + (path[i + 1].y - path[i].y) * k);
        m.rotation.set(Math.sin(at * 4.1) * 0.08, 0, Math.sin(at * 3.3) * 0.08);
      });
    }
    rapids?.(RAPIDS_FADE_S);
    if (epoch !== this.stoneEpoch) return;
    if (lost) {
      const last = segs > 0 ? DIR_DELTA[dirBetween(path[segs - 1], end)] : { dx: 0, dy: 0 };
      this.dropStone(m, last.dx, last.dy);
      return;
    }
    m.position.set(end.x, lodged ? STONE_Y : this.stoneY(end), end.y);
    m.rotation.set(0, 0, 0);
    if (!lodged) return;
    this.sound(water ? 'stoneLodge' : 'stoneCool');
    m.userData.lodged = true;
    await this.stoneTween(flight, LODGE_MS, (t) => {
      if (epoch === this.stoneEpoch) m.position.y = STONE_Y + (LODGED_Y - STONE_Y) * easeOut(t);
    });
  }

  /** Lava coming back under the stones on its bed: they're all carried off together. */
  pourStones(stones: CarriedStone[]): Promise<void> {
    // Found before any of them moves: one may be carried to where another lay.
    const rides = stones.flatMap((s) => {
      const m = this.stoneMesh(s.path[0]);
      return m ? [{ m, s }] : [];
    });
    return this.launchStones(rides);
  }

  /** Stones whose bridge went in drop through the gap, without holding up the next move. */
  sinkStones(cells: { x: number; y: number }[]): void {
    for (const c of cells) {
      const m = this.stoneMesh(c);
      if (m) this.dropStone(m, 0, 0);
    }
  }

  private dropStone(m: THREE.Mesh, dx: number, dy: number): void {
    this.sound('stoneLost');
    const epoch = this.stoneEpoch;
    const start = m.position.clone();
    const spin = m.rotation.clone();
    void this.tween(STONE_FALL_MS, (t) => {
      if (epoch !== this.stoneEpoch) return;
      m.position.set(start.x + dx * t * 0.6, start.y - 12 * t * t, start.z + dy * t * 0.6);
      m.rotation.set(spin.x + dy * t * 2.4, spin.y, spin.z - dx * t * 2.4);
      if (t === 1) m.visible = false;
    });
  }

  // The mine (World 10): what main.ts plays for the bomb's part of a move.
  /**
   * The block kicks the bomb: it leans into the crate as into a stone (the user, 2026-12-20: "the block should
   * have a bump animation on the bomb its pushing"), and the crate slides off at the moment they touch.
   */
  async bombKick(block: Block, dir: Dir, m: { from: { x: number; y: number }; to: { x: number; y: number }; lost: boolean }): Promise<void> {
    let kicked: Promise<void> = Promise.resolve();
    const lean = this.leanInto(block, dir, () => (kicked = this.mine?.kick(m.from, m.to, m.lost) ?? Promise.resolve()));
    await lean;
    await kicked;
  }

  /** The block leans into what it pushes and settles back; `touched` runs as they meet. */
  private async leanInto(from: Block, dir: Dir, touched: () => void): Promise<void> {
    const { pivot, axis, angle } = this.tipPivot(from, dir);
    const lean = Math.sign(angle) * NUDGE_LEAN;
    const frame = this.frames[this.layer];
    frame.add(pivot);
    pivot.attach(this.block);
    let met = false;
    await this.tween(NUDGE_MS, (t) => {
      pivot.rotation[axis] = lean * Math.sin(Math.PI * Math.min(t / (2 * NUDGE_TOUCH + 0.2), 1));
      if (!met && t >= NUDGE_TOUCH) (met = true), touched();
    });
    if (!met) touched();
    frame.attach(this.block);
    frame.remove(pivot);
    this.placeBlock(from);
  }

  /**
   * A bomb kicked into a slinger and flung along its line, on its own (play goes on); a blast where it lands
   * plays as it gets there. Resolves then: a recoil's throw waits for it.
   */
  bombFling(block: Block, dir: Dir, kick: { from: { x: number; y: number }; to: { x: number; y: number } }, f: NonNullable<StepResult['fling']>, blast: StepResult['blast']): { leaned: Promise<void>; flown: Promise<void> } {
    const hide = (c: { x: number; y: number }) => {
      const m = this.stoneMesh(c);
      if (m) m.visible = false;
    };
    // The block leans into the crate first; the fling starts as they touch. `leaned` settles once the block is
    // back in place (a move never starts mid-lean), `flown` when the fling ends.
    let flew!: () => void;
    const flown = new Promise<void>((done) => (flew = done));
    const leaned = this.leanInto(block, dir, () => {
      void (this.mine?.fling(kick, f, blast ? () => void this.mine?.blast(blast, hide, false) : undefined) ?? Promise.resolve()).then(flew);
    });
    return { leaned, flown };
  }

  bombSink(): Promise<void> {
    return this.mine?.sink() ?? Promise.resolve();
  }

  bombDrop(at: { x: number; y: number }, afterBlast = true): Promise<void> {
    return this.mine?.drop(at, afterBlast ? undefined : 200) ?? Promise.resolve();
  }

  /** The blast: resolves as the throw should start; stones beside it shatter, and the fuse's icon goes. */
  bombBlast(b: NonNullable<StepResult['blast']>): Promise<void> {
    return (
      this.mine?.blast(b, (c) => {
        const m = this.stoneMesh(c);
        if (m) m.visible = false;
      }) ?? Promise.resolve()
    );
  }

  /** The minefield's part of a move: its mines going off in turn, resolving as the throw or fall should start. */
  mineBlasts(blasts: NonNullable<StepResult['mines']>): Promise<void> {
    return (
      this.mine?.mineBlasts(blasts, (c) => {
        const m = this.stoneMesh(c);
        if (m) m.visible = false;
      }) ?? Promise.resolve()
    );
  }

  /** The crate's reach and the slingers' flight lines, for the state now on screen. */
  bombReach(state: State): void {
    this.mine?.showReach(state);
  }

  /** A swap: the marker hops to the other cube, and the glow and dimming change places. */
  swapCubes(state: State): void {
    this.markerHop = { from: this.activeMarker.position.clone(), start: performance.now() };
    this.blockPaint = state.paint;
    this.blockAsh = state.ash;
    this.stopWear();
    this.placeBlock(state.block);
    this.showPair(state);
  }

  /**
   * A split: the block shrinks to a cube and the second cube slides out to the marked side. The one
   * that slides out moves first, so the moving block's mesh is the one that slides; the idle cube
   * stays on the splitter.
   */
  async splitApart(before: Block, state: State): Promise<void> {
    this.sound('split');
    const from = blockPosition({ x: before.x, y: before.y, o: 'S', n: 1 });
    const to = blockPosition(state.block);
    this.twin.visible = true;
    this.twin.rotation.set(0, 0, 0);
    this.twin.position.copy(from);
    this.showTwinCoat(state);
    await this.tween(380, (t) => {
      const e = easeOutBack(t);
      const half = 1 - 0.5 * Math.min(1, e);
      this.twin.scale.set(1, half, 1);
      this.twin.position.y = 0.98 * half;
      this.block.scale.set(1, half, 1);
      this.block.position.set(from.x + (to.x - from.x) * e, 0.98 * half, from.z + (to.z - from.z) * e);
    });
    this.blockPaint = state.paint;
    this.blockAsh = state.ash;
    this.stopWear();
    this.placeBlock(state.block);
    this.showPair(state);
  }

  /** A join: the two cubes press together, then stand as one lying block over their tiles. */
  async joinCubes(state: State): Promise<void> {
    this.sound('join');
    const a = this.block.position.clone();
    const b = this.twin.position.clone();
    await this.tween(200, (t) => {
      const squeeze = 0.06 * Math.sin(t * Math.PI);
      this.block.position.lerpVectors(a, b, squeeze);
      this.twin.position.lerpVectors(b, a, squeeze);
    });
    this.blockPaint = state.paint;
    this.blockAsh = state.ash;
    this.stopWear();
    this.placeBlock(state.block);
    this.showPair(state);
  }

  /** The idle cube, left on a current, rides on once the way is clear: it bobs along like the block does. */
  async rideTwin(motions: Motion[]): Promise<void> {
    const stop = motions.length ? this.sound('waterRide') : null;
    for (const m of motions) {
      const start = blockPosition(m.from);
      const end = blockPosition(m.to);
      const tiles = Math.abs(m.to.x - m.from.x) + Math.abs(m.to.y - m.from.y);
      await this.tween(RIDE_MS_PER_TILE * tiles, (t) => {
        this.twin.position.lerpVectors(start, end, t);
        this.twin.position.y += Math.sin(t * tiles * Math.PI * 2) * RIDE_BOB * Math.min(t * tiles, 1, (1 - t) * tiles * 2);
      });
      this.twin.position.copy(end);
    }
    if (stop) (stop(RAPIDS_FADE_S), this.sound('waterSettle'));
  }

  /**
   * The rapids, held while the block rides the water (the user, 2026-12-19: "there should be sound as the block or
   * the stone is being carried by water"): started by the first ride of a move, kept through its bends (a ride
   * motion follows straight on), and faded with a lap once nothing follows.
   */
  private rapids: { stop: (fade?: number) => void; timer: number } | null = null;
  private rapidsOn(): void {
    if (this.rapids) clearTimeout(this.rapids.timer);
    else this.rapids = { stop: this.sound('waterRide'), timer: 0 };
  }
  private rapidsOff(): void {
    const r = this.rapids;
    if (!r) return;
    clearTimeout(r.timer);
    r.timer = window.setTimeout(() => {
      if (this.rapids !== r) return;
      this.rapids = null;
      r.stop(RAPIDS_FADE_S);
      this.sound('waterSettle');
    }, 50);
  }

  /** A press took the floor from under the idle cube: it falls. */
  async dropTwin(): Promise<void> {
    const start = this.twin.position.clone();
    await this.tween(900, (t) => {
      this.twin.position.set(start.x, start.y - 14 * t * t, start.z);
      this.twin.rotation.set(t * 1.5, 0, t * 1.1);
    });
    this.twin.visible = false;
    this.activeMarker.visible = false;
    this.activeRing.visible = false;
  }

  /** Which sides of a gate open onto floor, ignoring other gates (a two-tile gate side by side). */
  private gateOpenings(layer: number, x: number, y: number): { n: boolean; s: boolean; e: boolean; w: boolean } {
    const level = this.level;
    if (!level) return { n: true, s: true, e: false, w: false };
    const view = layerView(level, layer);
    const open = (cx: number, cy: number) => levelTileAt(view, cx, cy) !== Tile.Empty && levelTileAt(view, cx, cy) !== Tile.Gate;
    return { n: open(x, y - 1), s: open(x, y + 1), e: open(x + 1, y), w: open(x - 1, y) };
  }

  /** Sink the sheets of gates these blocks will rest on, as a move starts, so nothing passes through them. */
  openGates(blocks: Block[]): void {
    const cells = new Set(blocks.flatMap((b) => blockCells(b).map(([x, y]) => `${x},${y}`)));
    this.moveGates((g) => g.down || (g.layer === this.layer && cells.has(`${g.x},${g.y}`)), true);
  }

  /** Gates down where a block (or the idle cube) rests, up everywhere else. */
  setGates(state: State, animate = true): void {
    const cells = new Set(blockCells(state.block).map(([x, y]) => `${x},${y}`));
    if (state.other) cells.add(`${state.other.x},${state.other.y}`);
    this.moveGates((g) => g.layer === (state.layer ?? 0) && cells.has(`${g.x},${g.y}`), animate);
  }

  private moveGates(down: (g: { layer: number; x: number; y: number; down: boolean }) => boolean, animate: boolean): void {
    const changes = this.gates.filter((g) => down(g) !== g.down);
    for (const g of changes) {
      g.down = !g.down;
      g.sheet.visible = true;
      if (!animate) {
        g.sheet.position.y = g.down ? -0.8 : 0;
        g.sheet.visible = !g.down;
      }
    }
    if (!animate || !changes.length) return;
    if (changes.some((g) => g.down)) this.sound('gateDown');
    if (changes.some((g) => !g.down)) this.sound('gateUp');
    void this.tween(GATE_MS, (t) => {
      for (const g of changes) {
        const e = easeOut(t);
        g.sheet.position.y = g.down ? -0.8 * e : -0.8 * (1 - e);
        if (t === 1) g.sheet.visible = !g.down;
      }
    });
  }

    /** The paint to show from the next placement on (the end of a roll, a slide, a sync). */
  carryPaint(p: [Paint, Paint] | undefined): void {
    this.blockPaint = p;
  }

  /**
   * A tray painted the block: the new coats go on at once and the old colors (or the bare block) fade
   * out over them, under a slight swell. It never holds up the next move (the user's call): a roll
   * started mid-fade carries the fading shells along, and they clear when it lands.
   */
  paintBlock(state: State, washed = false): void {
    const b = state.block;
    const was = this.blockPaint ?? [0, 0];
    const now = state.paint ?? [0, 0];
    const changed = now.filter((c, i) => c !== was[i]);
    if (washed) this.sound('wash');
    else if (changed.includes(7)) this.sound('paintMud');
    else if (changed.some((c) => c >= 4)) this.sound('paintMix');
    else if (changed.length) this.sound('paint');
    const before = coatColors(b, this.blockPaint);
    this.blockPaint = state.paint;
    this.showCoats(b);
    const after = coatColors(b, state.paint);
    const fades: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
    after.forEach((c, i) => {
      if (c === before[i]) return;
      const mat = (before[i] ? paintMaterial(before[i]) : this.blockMat).clone();
      mat.transparent = true;
      const fade = new THREE.Mesh(fadeGeometry, mat);
      fade.position.y = this.coats[i].position.y;
      this.block.add(fade);
      fades.push(fade);
    });
    this.fades.push(...fades);
    void this.tween(PAINT_FADE_MS, (t) => {
      const s = 1 + 0.06 * Math.sin(t * Math.PI);
      for (const f of fades) {
        f.material.opacity = 1 - easeOut(t);
        f.scale.set(s, 1, s);
      }
    }).then(() => this.clearFades(fades));
  }

  /** Take fading coats off the block: when they finish, or early, when the block is placed anew. */
  private clearFades(which = this.fades.slice()): void {
    for (const f of which) {
      if (!f.parent) continue;
      f.removeFromParent();
      f.material.dispose();
    }
    this.fades = this.fades.filter((f) => !which.includes(f));
  }

  /** Turn the block to clear crystal or back, with the crystal tile under it dipping. Nothing waits for it. */
  turnGem(state: State, cells: { x: number; y: number }[]): void {
    this.sound(state.gem ? 'gemOn' : 'gemOff');
    this.setGem(!!state.gem, true);
    for (const { x, y } of cells) {
      const gem = this.gemTiles.get(y * 10000 + x);
      if (gem) void this.tween(GEM_MS, (t) => gem.scale.set(1, 1 - 0.7 * Math.sin(Math.PI * Math.min(1, t * 1.4)), 1));
    }
  }

  /** The block's look: solid, or clear crystal the light shows through. A change whitens it, swaps it at its brightest, and clears. */
  private setGem(on: boolean, animate: boolean): void {
    const turn = ++this.gemTurn;
    const m = this.blockMat;
    const show = (clear: boolean) => {
      const { color, corners, facets, look } = this.theme.block;
      const map = clear ? crystalBlockMap(GEM_FACETS, corners) : this.solidMap;
      if (m.map === map && m.transparent === clear) return;
      m.map = map;
      m.color.set(clear || facets || look ? 0xffffff : color);
      m.transparent = clear;
      m.opacity = clear ? GEM_OPACITY : 1;
      m.needsUpdate = true;
    };
    const glow = (k: number) => {
      m.emissive.set(k > 0 ? 0xffd6f0 : 0x000000);
      m.emissiveIntensity = k;
    };
    const rest = on ? GEM_GLOW : 0;
    if (!animate) {
      show(on);
      glow(rest);
      return;
    }
    const from = on ? 0 : GEM_GLOW;
    void this.tween(GEM_MS, (t) => {
      if (turn !== this.gemTurn) return;
      if (t >= 0.4) show(on);
      glow(t < 0.4 ? from + (0.95 - from) * (t / 0.4) : 0.95 + (rest - 0.95) * ((t - 0.4) / 0.6));
    });
  }

  /** Which coat shows which half: the halves' order depends on how the block lies (see State.paint). */
  private showCoats(b: Block): void {
    // Ash covers the whole block, crumbling as its moves on lava run out (never with paint). Resting on lava
    // with none left, the last of it holds on, worn through and with no dots, until the block rolls off.
    if (this.wearing.block) return;
    const onCrust = blockCells(b).some(([x, y]) => this.crusts.some((c) => c.x === x && c.y === y));
    if ((this.blockAsh || onCrust) && this.level) {
      for (const coat of this.coats) coat.visible = false;
      this.ashShell.geometry = ashShellGeometry(blockLength(b));
      this.ashShell.visible = true;
      this.ashShell.scale.set(1, 1, 1);
      this.ashShell.material = ashCoatMaterial(this.blockAsh ?? 0, false);
      return;
    }
    this.ashShell.visible = false;
    coatColors(b, this.blockPaint).forEach((c, i) => {
      const coat = this.coats[i];
      coat.visible = c > 0;
      coat.scale.set(1, 1, 1);
      if (c) coat.material = paintMaterial(c);
    });
  }

  /**
   * Ash coats spent on lava (the user, 2026-12-10): the crust fades off the block as the lava under it crusts
   * over into a black ash platform the block stands on. Nothing waits for it.
   */
  spendAsh(state: State, cells: { x: number; y: number }[]): void {
    this.note(`ash ${this.blockAsh ?? 0}→${state.ash ?? 0}`);
    this.sound('ashSpend');
    const [block, twin] = [this.blockAsh ?? 0, this.twinAsh];
    this.blockAsh = state.ash;
    this.growCrusts(cells, true);
    if (block !== state.ash) this.wearCoat('block', state.ash ?? 0, 'pop');
    else this.showCoats(state.block);
    // The idle cube spends on lava too; with none left its coat comes off (it burns next).
    const other = state.otherAsh ?? 0;
    if (state.other && twin && other !== twin) this.wearCoat('twin', other, other ? 'pop' : 'off');
    else if (!this.wearing.twin) this.showTwinCoat(state);
    this.twinAsh = other;
  }

  /**
   * An ash switch pressed (2026-12-10): it dips, a puff of ash goes up, and the block is crusted in ash all
   * over, its counter full. Nothing waits for it.
   */
  coatAsh(state: State, at: { x: number; y: number }): void {
    this.note('ash press');
    this.sound('ashOn');
    // A bare block's coat settles onto it; a worn one bumps to its new count.
    const before = this.blockAsh ?? 0;
    const bare = !this.ashShell.visible;
    this.blockAsh = state.ash;
    if (before !== state.ash || bare) this.wearCoat('block', state.ash ?? 0, bare ? 'on' : 'pop');
    this.smokeOff([at]);
    const sw = this.ashSwitches.get(`${at.x},${at.y}`);
    if (!sw) return;
    const base = 0.05;
    void this.tween(260, (t) => {
      sw.position.y = base - 0.035 * Math.sin(t * Math.PI);
    });
  }

  /**
   * At the start of a move: crusts nothing will rest on afterwards crack and sink back into the lava, as the
   * block rolls off them. Nothing waits for it.
   */
  leaveCrusts(after: State): void {
    if (!this.crusts.length || !this.level) return;
    const keep = restingOnLava(this.level, after);
    const going = this.crusts.filter((c) => !keep.some((k) => k.x === c.x && k.y === c.y));
    // A block worn through rolls off its last crust: what was left of the coat flakes off in a puff.
    if (!after.ash && this.ashShell.visible && !after.paint && going.length) {
      this.wearCoat('block', 0, 'off');
      this.smokeOff(going.map(({ x, y }) => ({ x, y })));
    }
    this.crusts = this.crusts.filter((c) => !going.includes(c));
    if (going.length) this.note('crust sinks');
    for (const c of going) {
      const plates = c.obj.children as THREE.Mesh[];
      const start = plates.map((p) => p.position.clone());
      void this.tween(CRUST_SINK_MS, (t) => {
        const e = easeIn(t);
        plates.forEach((p, i) => {
          // Each plate tips outward over its own crack and goes under.
          p.position.set(start[i].x * (1 + 0.2 * e), start[i].y - 0.3 * e, start[i].z * (1 + 0.2 * e));
          p.rotation.set(Math.sign(start[i].z) * 0.3 * e, 0, -Math.sign(start[i].x) * 0.3 * e);
          (p.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7 * e;
        });
        if (t === 1) disposeCrust(c.obj);
      });
    }
  }

  /** Crusts on these lava cells, grown from the glowing lava (`grow`) or there at once. */
  private growCrusts(cells: { x: number; y: number }[], grow: boolean): void {
    for (const { x, y } of cells) {
      if (this.crusts.some((c) => c.x === x && c.y === y)) continue;
      const open = (cx: number, cy: number) => {
        const t = this.level ? levelTileAt(this.level, cx, cy) : Tile.Empty;
        return t === Tile.Empty || t === Tile.Lava || t === Tile.Vent;
      };
      this.note('crust');
      const obj = makeCrust({ e: open(x + 1, y), w: open(x - 1, y), s: open(x, y + 1), n: open(x, y - 1) }, this.lavaSurface());
      obj.position.set(x, 0, y);
      this.frames[0].add(obj);
      this.crusts.push({ x, y, obj });
      if (!grow) continue;
      this.smokeOff([{ x, y }]);
      const plates = obj.children as THREE.Mesh[];
      void this.tween(CRUST_GROW_MS, (t) => {
        if (!obj.parent) return;
        const e = easeOut(t);
        obj.scale.set(0.55 + 0.45 * e, 1, 0.55 + 0.45 * e);
        // The lava's own glow cools to black ash.
        for (const p of plates) (p.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.9 * (1 - e);
      });
    }
  }

  /** A clipping plane at the lava's surface: what's under it isn't drawn. */
  private lavaSurface(layer = 0): THREE.Plane {
    const y = this.frames[layer].localToWorld(new THREE.Vector3(0, LAVA_TOP, 0)).y;
    return new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
  }

  private clearCrusts(): void {
    for (const c of this.crusts) disposeCrust(c.obj);
    this.crusts = [];
  }

  /**
   * The coat changes over a third of a second (the user, 2026-12-12: the shader wear was too much and froze the
   * game when moves were pressed fast, but a straight swap was too sudden): the old count's embers dim out, then
   * the coat bumps out and back with the new count's embers glowing up (`pop`); a bare block's coat settles on
   * from a little bigger as its embers light (`on`); at the last the embers go out and the coat bumps and is gone
   * (`off`, with the smoke puff). Only the coat's size and its glow's strength move, so nothing new is built or
   * compiled. Never waits; a new change, a swap, a split, a join or a fresh placing stops it where it is.
   */
  private wearCoat(which: 'block' | 'twin', left: number, kind: 'pop' | 'on' | 'off'): void {
    if (!this.level) return;
    resetCoatGlows();
    const token = ++this.wearTokens[which];
    this.wearing[which] = true;
    const meshes = which === 'block' ? [this.ashShell] : [this.twinCoat];
    if (which === 'block') {
      // A coat going on: the block's paint halves give way to the one shell, fitted to its shape.
      for (const coat of this.coats) coat.visible = false;
      this.ashShell.geometry = ashShellGeometry(THREE.MathUtils.clamp(Math.round(this.block.scale.y * 2), 1, 3));
    }
    const dim = which === 'twin';
    const old = meshes[0].visible ? (meshes[0].material as THREE.MeshStandardMaterial) : null;
    const next = ashCoatMaterial(left, dim);
    const dimOut = kind === 'on' || !old?.userData.glow ? 0 : ASH_DIM_MS;
    const total = dimOut + (kind === 'on' ? ASH_COAT_MS : ASH_POP_MS);
    for (const m of meshes) m.visible = true;
    void this.tween(total, (t) => {
      if (token !== this.wearTokens[which]) return;
      const ms = t * total;
      if (ms < dimOut && old) {
        // The old embers dim out.
        old.emissiveIntensity = old.userData.glow * (1 - ms / dimOut);
        for (const m of meshes) m.material = old;
        return;
      }
      if (old) old.emissiveIntensity = old.userData.glow;
      const u = Math.min((ms - dimOut) / (total - dimOut), 1);
      for (const m of meshes) m.material = next;
      next.emissiveIntensity = kind === 'off' ? 0 : next.userData.glow * easeOut(Math.min(u * 1.6, 1));
      const size = kind === 'on' ? 1 + 0.14 * (1 - easeOut(u)) : 1 + 0.07 * Math.sin(Math.min(u * (kind === 'off' ? 2 : 1), 1) * Math.PI);
      for (const m of meshes) m.scale.setScalar(size);
      if (kind === 'off' && u >= 0.5) for (const m of meshes) m.visible = false;
      if (t < 1) return;
      next.emissiveIntensity = next.userData.glow;
      this.wearing[which] = false;
      for (const m of meshes) m.scale.setScalar(1);
    });
  }

  /** Stop the coats wearing, before the block or the cubes are shown anew. */
  private stopWear(): void {
    resetCoatGlows();
    for (const m of [...this.coats, this.ashShell, this.twinCoat]) m.scale.setScalar(1);
    this.wearTokens.block++;
    this.wearTokens.twin++;
    this.wearing = { block: false, twin: false };
  }

  /** The idle cube's coat: its paint or its ash, darker. */
  private showTwinCoat(state: State): void {
    this.twinAsh = state.otherAsh ?? 0;
    if (state.otherAsh && this.level) {
      this.twinCoat.visible = true;
      this.twinCoat.geometry = ashShellGeometry(1);
      this.twinCoat.material = ashCoatMaterial(state.otherAsh, true);
      return;
    }
    this.twinCoat.visible = !!state.otherPaint;
    this.twinCoat.geometry = TWIN_PAINT;
    if (state.otherPaint) this.twinCoat.material = paintMaterial(state.otherPaint, true);
  }

  private placeBlock(b: Block): void {
    // A fade from a tray belongs to the pose it started in.
    this.clearFades();
    this.showCoats(b);
    this.block.rotation.set(0, 0, 0);
    // The mesh is a normal block (two tiles long); stretch it along its length for other shapes.
    this.block.scale.set(1, blockLength(b) / 2, 1);
    this.block.position.copy(blockPosition(b));
    if (b.o === 'X') this.block.rotation.z = Math.PI / 2;
    else if (b.o === 'Y') this.block.rotation.x = Math.PI / 2;
  }

  /** Tip the block over its leading bottom edge. */
  async roll(from: Block, to: Block, dir: Dir): Promise<void> {
    this.waterRest = null;
    // The cube glides into or out of a glass tube instead of tipping, so its corner never rises
    // through the tube's roof.
    if (blockLength(from) === 1 && (this.inTube(from) || this.inTube(to))) {
      const start = this.block.position.clone();
      const end = blockPosition(to);
      await this.tween(ROLL_MS, (t) => this.block.position.lerpVectors(start, end, easeInOut(t)));
      this.placeBlock(to);
      return;
    }
    const { pivot, axis, angle } = this.tipPivot(from, dir);

    // Pivot inside the block's layer frame, so a roll on the ceiling plays mirrored.
    const frame = this.frames[this.layer];
    frame.add(pivot);
    pivot.attach(this.block);
    // Rolling off into nothing, it doesn't slow to land: it tips on over the edge at full speed (`fall`).
    const over = this.intoFall(to);
    const ease = over ? easeInOn : easeInOut;
    await this.tween(ROLL_MS, (t) => (pivot.rotation[axis] = angle * ease(t)));
    frame.attach(this.block);
    frame.remove(pivot);
    this.placeBlock(to);
    if (over) {
      const { dx, dy } = DIR_DELTA[dir];
      this.momentum = { v: new THREE.Vector3(), w: new THREE.Vector3(dy, 0, -dx).multiplyScalar(Math.PI / 2 / (ROLL_MS / 1000)), dir, pivot: pivot.position.clone() };
    }
  }

  /** Before a move that ends in a fall plays: what it falls from, so its animations can carry on into the fall. */
  prepareFall(level: Level | null, state: State, from: State): void {
    this.momentum = null;
    if (!level) return void (this.falling = null);
    const view = layerView(holed(level, state), state.layer ?? 0);
    // Light panes hold only if they were lit as the move began and still are at its end (World 11).
    const panes = hasPanes(level) ? [paned(level, from), paned(level, state)] : [];
    const solid = (x: number, y: number) => isSolid(view, x, y, state.bridges, state.hedges ?? 0) && panes.every((b) => levelTileAt(view, x, y) !== Tile.Pane || levelTileAt(b, x, y) === Tile.Floor);
    this.falling = { block: state.block, solid, off: blockCells(state.block).every(([x, y]) => !solid(x, y)) };
  }

  /** Whether a motion ending at `to` is the one that goes off into nothing. */
  private intoFall(to: Block): boolean {
    const f = this.falling?.off ? this.falling.block : null;
    return !!f && f.x === to.x && f.y === to.y && f.o === to.o && blockLength(f) === blockLength(to);
  }

  /**
   * Fade each ground tube tile the block's body overlaps to clear glass, and back once it leaves, so a
   * block sliding through or stuck inside always shows. Follows the mesh, so it tracks mid-slide. It runs
   * before applyLayerAlpha, which writes every tile material's opacity each frame.
   */
  private updateTubeGlass(dt: number): void {
    if (!this.tubes.length) return;
    const box = this.layer === 0 ? this.blockBox.setFromObject(this.block) : null;
    const k = Math.min(1, dt * 12);
    for (const t of this.tubes) {
      // The tile's centre in world space, through the block's own frame (tiles sit at their grid square).
      const at = this.frames[0].localToWorld(this.tubeAt.set(t.x, 0, t.y));
      const inside = !!box && box.max.x > at.x - 0.4 && box.min.x < at.x + 0.4 && box.max.z > at.z - 0.4 && box.min.z < at.z + 0.4 && box.min.y < at.y + 1;
      const fade = t.fade + ((inside ? TUBE_CLEAR : 1) - t.fade) * k;
      if (Math.abs(fade - t.fade) < 1e-4 && (fade === 1 || inside)) continue;
      t.fade = Math.abs(fade - 1) < 0.005 ? 1 : fade;
      // applyLayerAlpha, later in the frame, multiplies this in and sets transparency to match.
      for (const m of t.mats) m.userData.tubeFade = t.fade;
    }
  }

  /**
   * A slide that passes through a tube: how far along it (0 to 1) the block's last part leaves the tube, or
   * null if it never enters one.
   */
  private tubeSpan(m: Motion, tiles: number): { out: number } | null {
    const { dx, dy } = DIR_DELTA[m.dir];
    let last = -1;
    for (let i = 0; i <= tiles; i++) if (this.inTube({ ...m.from, x: m.from.x + dx * i, y: m.from.y + dy * i })) last = i;
    if (last < 0) return null;
    return { out: Math.min(1, (last + 0.5) / Math.max(tiles, 1)) };
  }

  /** Whether any part of the block is in a glass tube on its floor. */
  private inTube(b: Block): boolean {
    if (!this.level) return false;
    const view = layerView(this.level, this.layer);
    return blockCells(b).some(([x, y]) => levelTileAt(view, x, y) === Tile.Door);
  }

  /** The block's leading bottom edge for a tip in this direction, and the quarter turn that would lay it over. */
  private tipPivot(from: Block, dir: Dir): { pivot: THREE.Object3D; axis: 'x' | 'z'; angle: number } {
    const cells = blockCells(from);
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const minX = Math.min(...xs) - 0.5;
    const maxX = Math.max(...xs) + 0.5;
    const minZ = Math.min(...ys) - 0.5;
    const maxZ = Math.max(...ys) + 0.5;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;

    const pivot = new THREE.Object3D();
    let axis: 'x' | 'z';
    let angle: number;
    if (dir === 'right') [pivot.position.x, pivot.position.z, axis, angle] = [maxX, cz, 'z', -Math.PI / 2];
    else if (dir === 'left') [pivot.position.x, pivot.position.z, axis, angle] = [minX, cz, 'z', Math.PI / 2];
    else if (dir === 'down') [pivot.position.x, pivot.position.z, axis, angle] = [cx, maxZ, 'x', Math.PI / 2];
    else [pivot.position.x, pivot.position.z, axis, angle] = [cx, minZ, 'x', -Math.PI / 2];
    return { pivot, axis, angle };
  }

  /** Carry the block without turning it: a glide that eases to a stop on ice, a steady shove on a belt. */
  async move(m: Motion): Promise<void> {
    this.rushGates(blockCells(m.to));
    if (m.kind === 'fly') return this.fly(m);
    if (m.kind === 'flip') return this.flip(m);
    if (m.kind === 'warp') return this.warp(m);
    if (m.kind === 'push') {
      this.flareBelts(m.from, m.dir);
      this.sound('beltPush');
    }
    const start = blockPosition(m.from);
    const end = blockPosition(m.to);
    const tiles = Math.abs(m.to.x - m.from.x) + Math.abs(m.to.y - m.from.y);
    if (m.kind === 'slide') {
      // The ice sings while the block slides, and fades out as it slows to a stop. Through a tube (which moves
      // the same way), the pipe rushes instead, and pops as the block leaves its far mouth.
      const ms = SLIDE_MS_BASE + SLIDE_MS_PER_TILE * tiles;
      const tube = this.tubeSpan(m, tiles);
      const stop = this.sound(tube ? 'tubeRide' : 'iceSlide');
      let popped = !tube;
      // A tube's run of notes plays out whole; only the ice's shimmer fades with the slide.
      let fading = !!tube;
      // Off the end of the ice into nothing, it's still going when it leaves.
      const over = this.intoFall(m.to);
      const ease = over ? easeOutSome : easeOut;
      if (over) this.momentum = { v: end.clone().sub(start).multiplyScalar(EASE_OUT_SOME_END / (ms / 1000)), w: new THREE.Vector3(), dir: m.dir, nose: true };
      await this.tween(ms, (t) => {
        this.block.position.lerpVectors(start, end, ease(t));
        if (!popped && ease(t) >= tube!.out) (popped = true), this.sound('tubePop');
        if (!fading && t >= SLIDE_FADE_FROM) {
          fading = true;
          stop(((1 - t) * ms) / 1000 + SLIDE_FADE_TAIL_S);
        }
      });
      if (!fading) stop(SLIDE_FADE_TAIL_S);
    } else if (m.kind === 'ride') {
      // Carried by the current: it bobs and rocks as it goes, as if floating, and settles at the end.
      const base = this.block.quaternion.clone();
      const { dx, dy } = DIR_DELTA[m.dir];
      const pitch = new THREE.Vector3(dy, 0, -dx).normalize();
      const roll = new THREE.Vector3(dx, 0, dy).normalize();
      const q = new THREE.Quaternion();
      const lead = m.from.o === 'S' ? 0.5 : (m.from.o === 'X') === (dx !== 0) ? 1 : 0.5;
      this.riding = true;
      this.rapidsOn();
      this.foam.visible = true;
      // Turned round (+x upstream), the crest sits ahead of the block's front, like a bow wave.
      this.foam.rotation.y = -Math.atan2(dy, dx) + Math.PI;
      if (this.intoFall(m.to)) this.momentum = { v: end.clone().sub(start).multiplyScalar(1000 / (RIDE_MS_PER_TILE * tiles)), w: new THREE.Vector3(), dir: m.dir, nose: true };
      await this.tween(RIDE_MS_PER_TILE * tiles, (t) => {
        const settle = Math.min(t * tiles, 1, (1 - t) * tiles * 2);
        this.block.position.lerpVectors(start, end, t);
        // The wake: foam pushed ahead of the block's front edge, pulsing as it goes.
        this.foam.position.set(this.block.position.x + dx * (lead - 0.5), WATER_TOP + 0.01, this.block.position.z + dy * (lead - 0.5));
        this.churnFoam(performance.now() / 1000, 0.9);
        this.block.position.y += Math.sin(t * tiles * Math.PI * 2) * RIDE_BOB * settle;
        q.setFromAxisAngle(pitch, Math.sin(t * tiles * Math.PI * 2 + 0.6) * RIDE_PITCH * settle);
        const r = new THREE.Quaternion().setFromAxisAngle(roll, Math.sin(t * tiles * Math.PI * 1.3) * RIDE_ROLL * settle);
        this.block.quaternion.copy(base).premultiply(q).premultiply(r);
      });
      this.block.position.copy(end);
      this.block.quaternion.copy(base);
      this.riding = false;
      this.rapidsOff();
      this.foam.visible = false;
    } else {
      // Dragged from below, the block's top lags behind and then swings upright: a push you can see
      // even though the block hides the belt it's on.
      // It tips on its trailing bottom edge, so the leading edge lifts instead of sinking into the belt.
      const { dx, dy } = DIR_DELTA[m.dir];
      const axis = new THREE.Vector3(-dy, 0, dx).normalize();
      const lying = m.from.o !== 'S';
      const alongLength = (m.from.o === 'X' && dx !== 0) || (m.from.o === 'Y' && dy !== 0);
      const n = blockLength(m.from);
      const halfAlong = alongLength ? 0.49 * n : 0.49;
      if (this.intoFall(m.to)) this.momentum = { v: end.clone().sub(start).multiplyScalar(0.6 / (PUSH_MS / 1000)), w: new THREE.Vector3(), dir: m.dir, nose: true };
      const toPivot = new THREE.Vector3(-dx * halfAlong, lying ? -0.49 : -0.49 * n, -dy * halfAlong);
      const base = this.block.quaternion.clone();
      const lean = new THREE.Quaternion();
      // Into a snug glass tube the block glides in flat: a lean would lift its leading edge into the roof.
      const tilt = this.inTube(m.to) ? 0 : PUSH_LEAN;
      await this.tween(PUSH_MS, (t) => {
        lean.setFromAxisAngle(axis, tilt * Math.sin(t * Math.PI));
        this.block.quaternion.copy(base).premultiply(lean);
        this.block.position
          .lerpVectors(start, end, easeInOut(t))
          .add(toPivot)
          .sub(toPivot.clone().applyQuaternion(lean));
      });
    }
    this.placeBlock(m.to);
  }

  /**
   * A launch-pad flight: the pad flashes, the block arcs through the air and makes its one
   * roll's worth of tumble on the way, landing exactly as a roll would leave it.
   */
  /** Through a portal: the block sinks into the one it stands on and rises out of the other as it goes. */
  private async warp(m: Motion): Promise<void> {
    const epoch = this.plateEpoch;
    this.sound('portal');
    await this.throughPortal(this.block, 1.96, WARP_MS, m.from, m.to, () => epoch === this.plateEpoch);
    if (epoch === this.plateEpoch) this.placeBlock(m.to);
  }

  /** Show something this tall going through a portal; it's hidden for its two copies, one in each portal, until it's out. */
  private async throughPortal(o: THREE.Mesh, height: number, ms: number, from: { x: number; y: number }, to: { x: number; y: number }, live: () => boolean): Promise<void> {
    o.visible = false;
    this.portals.light(from, to);
    this.portals.ripple(from);
    let out = false;
    await this.tween(ms, (t) => {
      if (!live()) return;
      this.portals.carry(o, height, from, to, t);
      if (!out && t > 0.8) (out = true), this.portals.ripple(to);
    });
    if (!live()) return;
    this.portals.park();
    o.visible = true;
  }

  private async fly(m: Motion): Promise<void> {
    const pads = blockCells(m.from)
      .map(([x, y]) => this.padArrows.get(this.layer * 1e8 + y * 10000 + x))
      .filter((p) => p !== undefined);
    void this.tween(500, (t) => pads.forEach((p) => (p.boost = Math.sin(t * Math.PI))));
    // The pad's air, held for the flight: it fades as the block lands, or cuts at a wall it hits.
    this.flightSound = this.sound('padLaunch');

    const start = blockPosition(m.from);
    const end = blockPosition(m.to);
    const tiles = Math.hypot(end.x - start.x, end.z - start.z);
    const arc = FLY_ARC_BASE + FLY_ARC_PER_TILE * tiles;
    const { dx, dy } = DIR_DELTA[m.dir];
    // The same tip as roll(): +y leans toward the flight direction.
    const tumble = new THREE.Quaternion();
    const axis = new THREE.Vector3(dy, 0, -dx);
    const base = this.block.quaternion.clone();
    const turn = (a: number) => this.block.quaternion.copy(base).premultiply(tumble.setFromAxisAngle(axis, a));
    if (m.wall) return this.flyIntoWall(m, start, end, turn);
    const ms = FLY_MS_BASE + FLY_MS_PER_TILE * tiles;
    // Landing on nothing, it carries on down its arc, still turning (`fall`).
    const over = this.intoFall(m.to);
    if (over) this.momentum = { v: end.clone().sub(start).setY(-4 * arc).multiplyScalar(1000 / ms), w: axis.clone().normalize().multiplyScalar(Math.PI / 2 / (ms / 1000)), dir: m.dir };
    await this.tween(ms, (t) => {
      this.block.position.lerpVectors(start, end, t);
      this.block.position.y += arc * 4 * t * (1 - t);
      turn((Math.PI / 2) * (over ? t : easeInOut(t)));
    });
    this.flightSound(FLIGHT_FADE_S);
    this.placeBlock(m.to);
  }

  /**
   * A flight a raised wall got in the way of: it tumbles as usual until its leading edge meets the
   * wall's face, the wall shakes, and the block is knocked to `to`. A fling stopped short rocks back
   * upright; a hop along the pads finishes tipping up against the wall; a crash bounces back and is
   * already dropping when the fall takes over. The contact comes from the block's real size at its
   * tilt for a hop or a crash, so no part of it passes into the wall or the floor; a fling keeps the
   * harder hit the user preferred (peakslab-06), mid-tumble against the wall.
   */
  private async flyIntoWall(m: Motion, start: THREE.Vector3, end: THREE.Vector3, turn: (a: number) => void): Promise<void> {
    const { dx, dy } = DIR_DELTA[m.dir];
    const ahead = new THREE.Vector3(dx, 0, dy);
    const crash = m.to.o !== 'S';
    const upright = m.from.o === 'S' && !crash;
    const final = upright ? 0 : Math.PI / 2;
    // The block's half sizes along the flight and upright, before it turns.
    const lyingAlong = m.from.o !== 'S' && (m.from.o === 'X') === (dy === 0);
    const [a, b] = m.from.o === 'S' ? [BLOCK_HALF_W, BLOCK_HALF_H] : lyingAlong ? [BLOCK_HALF_H, BLOCK_HALF_W] : [BLOCK_HALF_W, BLOCK_HALF_W];
    const reach = (θ: number) => a * Math.abs(Math.cos(θ)) + b * Math.abs(Math.sin(θ));
    const rise = (θ: number) => a * Math.abs(Math.sin(θ)) + b * Math.abs(Math.cos(θ));
    const face = (m.wall!.x * dx + m.wall!.y * dy) - 0.5;
    // Keep the leading edge at or before the wall's face, and (unless it's falling) the block above the floor.
    const fit = (pos: THREE.Vector3, θ: number, floor: boolean) => {
      const over = pos.dot(ahead) + reach(θ) - face;
      if (over > 0) pos.addScaledVector(ahead, -over);
      if (floor) pos.y = Math.max(pos.y, rise(θ));
    };
    // A fling comes down hard against the wall: mid-tumble, on the floor, its body meeting the wall
    // (the look the user chose). A hop or a crash meets the wall's face exactly with its leading edge,
    // since a lying block tipping up would otherwise pass right into it.
    const θc = (Math.PI / 2) * (upright ? FLY_WALL_TIP_FLING : crash ? FLY_WALL_TIP_CRASH : FLY_WALL_TIP_HOP);
    const contact = end.clone();
    if (upright) contact.addScaledVector(ahead, FLY_WALL_FLING_REACH);
    else {
      contact.addScaledVector(ahead, face - reach(θc) - contact.dot(ahead));
      contact.y = Math.max(end.y, rise(θc));
    }
    const tiles = Math.hypot(contact.x - start.x, contact.z - start.z);
    const arc = FLY_ARC_BASE + FLY_ARC_PER_TILE * tiles;
    // Quicker than a free flight, and picking up speed into the wall, so the hit reads as an impact.
    await this.tween((FLY_MS_BASE + FLY_MS_PER_TILE * tiles) * FLY_WALL_PACE, (t) => {
      const θ = θc * t;
      this.block.position.lerpVectors(start, contact, t * (0.6 + 0.4 * t));
      this.block.position.y += arc * 4 * t * (1 - t) * (1 - 0.35 * t);
      if (!upright) fit(this.block.position, θ, false);
      turn(θ);
    });
    const wall = this.walls.find((w) => w.layer === this.layer && w.x === m.wall!.x && w.y === m.wall!.y);
    if (wall) void this.shake(wall.pillar, dx, dy);
    this.flightSound(0.03);
    this.sound('padWall');
    if (crash) {
      await this.tween(FLY_WALL_CRASH_MS, (t) => {
        const θ = θc + (final - θc) * t;
        this.block.position.lerpVectors(contact, end, easeOut(t));
        this.block.position.y -= FLY_WALL_CRASH_DROP * t * t;
        fit(this.block.position, θ, false);
        turn(θ);
      });
      this.fallSpeed = FLY_WALL_FALL_SPEED;
      return;
    }
    // Settles: a fling rocks back upright with the slightest overshoot away from the wall; a hop
    // tips the rest of the way up against it, without overshooting into it.
    await this.tween(FLY_WALL_KNOCK_MS, (t) => {
      const θ = upright ? θc * (1 - easeOutBack(t)) : θc + (final - θc) * easeInOut(t);
      this.block.position.lerpVectors(contact, end, easeInOut(t));
      if (!upright) fit(this.block.position, θ, true);
      turn(θ);
    });
    this.placeBlock(m.to);
  }

  /**
   * Gravity flips: the block falls "up" to the other layer, turning over on the way, while the camera
   * turns with it and the planet and moon trade places. The ring bursts, stardust marks the way, and
   * a pulse on the tiles says where you landed.
   */
  private async flip(m: Motion): Promise<void> {
    const from = this.layer;
    this.layer = 1 - from;
    this.sound(from === 0 ? 'flipUp' : 'flipDown');
    // A flip onto nothing falls straight away from the board (the user, 2026-12-19, of `star-01`'s wrong ring: "it
    // falls straight down, not flinging across the stage"): the roll onto the ring matched the fall's end (same cell
    // and pose, the other floor), and its spin carried over.
    this.momentum = null;
    const open = this.rings.filter((r) => !r.locked).map((r) => r.glow);
    void this.tween(500, (t) => open.forEach((g) => (g.emissiveIntensity = 0.8 + 2 * Math.sin(t * Math.PI))));
    this.flipBurst(m.from, from);
    // The landing spot in the old frame's coordinates: the frames mirror each other about CEIL_H / 2.
    const target = blockPosition(m.to);
    const start = this.block.position.clone();
    const end = new THREE.Vector3(target.x, CEIL_H - target.y, target.z);
    const base = this.block.quaternion.clone();
    const turn = new THREE.Quaternion();
    const axis = new THREE.Vector3(1, 0, 0);
    const token = Symbol('flip');
    this.flipTurn = token;
    const sideFrom = this.side;
    const sideTo = this.peeking ? from : this.layer;
    const worldY = (y: number) => (from ? CEIL_H - y : y);
    const [spanX, spanZ] = [m.from.o === 'X' ? blockLength(m.from) : 1, m.from.o === 'Y' ? blockLength(m.from) : 1];
    let emitted = 0;
    await this.tween(FLIP_MS, (t) => {
      const e = easeInOut(t);
      this.block.position.lerpVectors(start, end, e);
      turn.setFromAxisAngle(axis, Math.PI * e);
      this.block.quaternion.copy(base).premultiply(turn);
      // A trail along the path walked so far, however few frames there have been to draw it.
      for (; emitted / TRAIL_STEPS <= t; emitted++) {
        const s = easeInOut(emitted / TRAIL_STEPS);
        const born = performance.now() / 1000 - (t - emitted / TRAIL_STEPS) * (FLIP_MS / 1000);
        for (let i = 0; i < TRAIL_MOTES; i++) {
          this.stardust.emit(
            THREE.MathUtils.lerp(start.x, end.x, s) + (Math.random() - 0.5) * spanX,
            worldY(THREE.MathUtils.lerp(start.y, end.y, s)) + (Math.random() - 0.5) * 0.9,
            THREE.MathUtils.lerp(start.z, end.z, s) + (Math.random() - 0.5) * spanZ,
            (Math.random() - 0.5) * 0.7,
            (Math.random() - 0.5) * 0.7,
            (Math.random() - 0.5) * 0.7,
            born,
          );
        }
      }
      if (this.flipTurn !== token) return;
      this.side = THREE.MathUtils.lerp(sideFrom, sideTo, e);
      // The floors trade places as the view passes edge-on, when neither faces you.
      const incoming = THREE.MathUtils.smoothstep(e, 0.38, 0.62);
      this.layerAlpha[this.layer] = incoming;
      this.layerAlpha[from] = 1 - incoming;
    });
    if (this.flipTurn === token) this.flipTurn = null;
    this.frames[this.layer].add(this.block);
    this.placeBlock(m.to);
    this.landingPulse(m.to);
  }

  /** A ring of light thrown out from each flip tile under the block, with a scatter of sparks. */
  private flipBurst(block: Block, layer: number): void {
    const now = performance.now() / 1000;
    this.stardust.tint(FLIP_COLORS[layer]);
    for (const [x, y] of blockCells(block)) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.34, 0.5, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: FLIP_COLORS[layer], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      );
      ring.position.set(x, 0.09, y);
      this.frames[layer].add(ring);
      void this.tween(BURST_MS, (t) => {
        ring.scale.setScalar(1 + easeOut(t) * 2.6);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t) * (1 - t);
      }).then(() => {
        ring.removeFromParent();
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
      });
      const planeY = layer ? CEIL_H - 0.1 : 0.1;
      for (let i = 0; i < BURST_SPARKS; i++) {
        const a = (i / BURST_SPARKS) * Math.PI * 2 + Math.random() * 0.4;
        const speed = 1.6 + Math.random() * 1.6;
        this.stardust.emit(x + Math.cos(a) * 0.3, planeY, y + Math.sin(a) * 0.3, Math.cos(a) * speed, (layer ? -1 : 1) * Math.random() * 0.9, Math.sin(a) * speed, now);
      }
    }
  }

  /** A soft flash in the color of the flip tile that sent it, spreading from under the block, so you see at once where you landed. */
  private landingPulse(block: Block): void {
    const level = this.level;
    if (!level) return;
    const { x, z } = blockPosition(block);
    const n = blockLength(block);
    const onTile = blockCells(block).some(([cx, cy]) => cx >= 0 && cy >= 0 && cx < level.width && cy < level.height && this.tiles.has(this.cellKey(this.layer, cx, cy, level.width, level.height)));
    if (!onTile) return;
    const material = () => new THREE.MeshBasicMaterial({ color: FLIP_COLORS[1 - this.layer], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const [fill, edge] = [material(), material()];
    const pulse = makeFootprint(fill, edge);
    const [w, d] = [block.o === 'X' ? n : 1, block.o === 'Y' ? n : 1];
    setFootprint(pulse, w, d);
    pulse.position.set(x, FOOTPRINT_LIFT, z);
    this.frames[this.layer].add(pulse);
    void this.tween(LANDING_PULSE_MS, (t) => {
      // It grows outward past the block, which would otherwise hide most of it.
      const spread = easeOut(t);
      pulse.scale.set(1 + (spread * 1.3) / w, 1, 1 + (spread * 1.3) / d);
      fill.opacity = 0.7 * (1 - t) * (1 - t);
      edge.opacity = 1 - t;
    }).then(() => {
      pulse.removeFromParent();
      fill.dispose();
      edge.dispose();
    });
  }

  /** Set a belt that light turns straight to the way it runs. */
  private faceBelt(cell: number, way: number): void {
    const b = this.turners.get(cell);
    if (!b) return;
    b.turn++;
    b.way = way;
    b.run.rotation.y = way === (b.group & 3) ? 0 : Math.PI;
    b.run.scale.setScalar(1);
    for (const c of this.chevrons) if (c.cell === cell) c.dir = DIRS[way];
  }

  /**
   * Turn every belt whose switch was pressed, or whose crystal lit or went dark, as the light gets there: its arrows
   * spin round in place and a square of its color spreads from it (the user, 2026-12-25; the whole top lifting out of
   * the floor was tried and dropped). Nothing waits for it.
   */
  private turnBelts(state: State, animate: boolean): void {
    if (!this.turners.size) return;
    const waits = new Set<number>();
    for (const [cell, b] of this.turners) {
      const way = beltWay(b.group, state.bridges, this.level!.bridgesOn);
      if (!animate) {
        this.faceBelt(cell, way);
        continue;
      }
      if (way === b.way) continue;
      const turn = ++b.turn;
      b.way = way;
      const wait = this.crystal ? this.crystal.gateDelay((b.group >> 2) - 1) : BELT_TURN_WAIT_MS;
      waits.add(wait);
      const from = b.run.rotation.y;
      const to = way === (b.group & 3) ? 0 : Math.PI;
      const [cx, cz] = [cell % 10000, Math.floor((cell % 1e8) / 10000)];
      const color = this.groupColor((b.group >> 2) - 1);
      let landed = false;
      const span = wait + BELT_TURN_MS;
      void this.tween(span, (t) => {
        if (turn !== b.turn) return;
        const k = Math.max(0, t * span - wait) / BELT_TURN_MS;
        const swing = Math.sin(Math.PI * Math.min(1, k));
        b.run.rotation.y = from + (to - from) * easeOut(k);
        // Drawn in as they swing, so the arrows stay clear of the rails.
        b.run.scale.setScalar(1 - 0.25 * swing);
        if (k >= 1 && !landed) {
          landed = true;
          this.beltPulse(cell, cx, cz, color);
        }
        for (const c of this.chevrons) {
          if (c.cell !== cell) continue;
          c.boost = 1.6 * swing;
          if (k > 0.5) c.dir = DIRS[way];
        }
      });
    }
    for (const wait of waits) this.sound('beltTurn', wait / 1000);
  }

  /** A belt done turning: its arrows flare, and a square of its color spreads from the tile. */
  private beltPulse(cell: number, x: number, z: number, color: number): void {
    // Faded, not added to what's behind: added light over the sky's clear canvas shows as black.
    const material = () => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const [fill, edge] = [material(), material()];
    const pulse = makeFootprint(fill, edge);
    setFootprint(pulse, 1, 1);
    pulse.position.set(x, FOOTPRINT_LIFT + 0.05, z);
    this.frames[this.layer].add(pulse);
    const lit = this.chevrons.filter((c) => c.cell === cell);
    void this.tween(BELT_PULSE_MS, (t) => {
      const spread = 1 + easeOut(t) * 0.9;
      pulse.scale.set(spread, 1, spread);
      fill.opacity = 0.4 * (1 - t) * (1 - t);
      edge.opacity = 0.95 * (1 - t);
      for (const c of lit) c.boost = 1.6 * (1 - t);
    }).then(() => {
      pulse.removeFromParent();
      fill.dispose();
      edge.dispose();
    });
  }

  /** Light up the whole belt run the block is on, rippling away from it in the push direction. */
  private flareBelts(b: Block, dir: Dir): void {
    // A belt still turning as it shoves shows the way it shoves.
    for (const [x, y] of blockCells(b)) this.faceBelt(y * 10000 + x, DIRS.indexOf(dir));
    const byCell = new Map(this.chevrons.filter((c) => c.dir === dir).map((c) => [c.cell, c] as const));
    const depth = new Map<number, number>();
    const queue = blockCells(b).map(([x, y]) => this.layer * 1e8 + y * 10000 + x).filter((k) => byCell.has(k));
    queue.forEach((k) => depth.set(k, 0));
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i];
      for (const n of [k + 1, k - 1, k + 10000, k - 10000]) {
        if (byCell.has(n) && !depth.has(n)) {
          depth.set(n, depth.get(k)! + 1);
          queue.push(n);
        }
      }
    }
    const lit = this.chevrons.filter((c) => depth.has(c.cell));
    const span = Math.max(0, ...depth.values()) * FLARE_STEP_MS + FLARE_MS;
    void this.tween(span, (t) => {
      const now = t * span;
      for (const c of lit) {
        const local = (now - depth.get(c.cell)! * FLARE_STEP_MS) / FLARE_MS;
        c.boost = local > 0 && local < 1 ? Math.sin(local * Math.PI) : 0;
      }
    });
  }

  /** A shape switch changed the block: it squashes or stretches to its new length, with a little bounce. */
  async reshape(from: Block, to: Block): Promise<void> {
    const [a, b] = [blockLength(from), blockLength(to)];
    if (a !== b) this.sound(b > a ? 'shapeGrow' : 'shapeShrink');
    await this.tween(360, (t) => {
      const e = easeOutBack(t);
      const n = a + (b - a) * e;
      this.block.scale.set(1 + 0.12 * Math.sin(t * Math.PI), n / 2, 1 + 0.12 * Math.sin(t * Math.PI));
      this.block.position.y = n / 2;
    });
    this.placeBlock(to);
  }

  pressSwitches(cells: { x: number; y: number }[]): void {
    const view = this.level && layerView(this.level.plates ? holed(this.level, { plates: this.platesNow }) : this.level, this.layer);
    const heavy = cells.some(({ x, y }) => view && [Tile.HeavySwitch, Tile.ExtraHeavy].includes(levelTileAt(view, x, y)));
    if (cells.some(({ x, y }) => this.switches.has(this.layer * 1e8 + y * 10000 + x))) this.sound(heavy ? 'heavySwitch' : 'switch');
    for (const { x, y } of cells) {
      const sw = this.switches.get(this.layer * 1e8 + y * 10000 + x);
      if (sw) void this.tween(260, (t) => (sw.scale.y = 1 - Math.sin(t * Math.PI) * 0.7));
    }
  }

  /** Move each turntable's tiles onto a pivot that turns, and lay its border. */
  private buildPlates(level: Level): void {
    this.plates = (level.plates ?? []).map((p, k) => {
      const pivot = new THREE.Group();
      pivot.position.set(p.x, 0, p.y);
      this.layerGroups[0].add(pivot);
      const views: World['plates'][number]['views'] = [];
      for (let y = p.y - 1; y <= p.y + 1; y++) {
        for (let x = p.x - 1; x <= p.x + 1; x++) {
          const tile = this.tiles.get(this.cellKey(0, x, y, level.width, level.height));
          if (!tile) continue;
          tile.obj.children.filter((o) => o.userData.earth).forEach((o) => o.removeFromParent());
          // Its floor in steel, so the tiles that will turn are told from the ground at a glance.
          tile.obj.children.forEach((o) => o.position.y === -0.09 && ((o as THREE.Mesh).material = PLATE_STEEL));
          tile.obj.add(makeUnderside());
          tile.obj.position.set(x - p.x, tile.obj.position.y, y - p.y);
          pivot.add(tile.obj);
          const cell = y * 10000 + x;
          views.push({
            x, y, tile, sw: this.switches.get(cell), button: this.cranks.get(cell),
            wall: this.walls.find((w) => w.layer === 0 && w.x === x && w.y === y),
            chevrons: this.chevrons.filter((c) => c.cell === cell).map((view) => ({ view, dir: view.dir })),
          });
        }
      }
      const border = makeBorder(p.way);
      pivot.add(border);
      // Below every cell's key (-1 and -2 are the low walls'), so it rises with the island.
      this.tiles.set(-3 - k, { obj: border, baseY: 0 });
      return { pivot, views };
    });
  }

  /** Stand the turntables as far round as this, and file what's on them under the cells it's on now. */
  private placePlates(turns: number): void {
    const level = this.level;
    if (!level?.plates) return;
    this.platesNow = turns;
    const cellAt = (c: { x: number; y: number }) => c.y * 10000 + c.x;
    this.plates.forEach((plate, i) => {
      const p = level.plates![i];
      const k = turnsOf(turns, i);
      plate.pivot.position.y = 0;
      plate.pivot.rotation.y = (-p.way * k * Math.PI) / 2;
      for (const map of [this.switches, this.cranks]) for (const key of [...map.keys()]) if (onPlate(p, key % 10000, Math.floor(key / 10000))) map.delete(key);
      for (let y = p.y - 1; y <= p.y + 1; y++) for (let x = p.x - 1; x <= p.x + 1; x++) this.tiles.delete(this.cellKey(0, x, y, level.width, level.height));
      for (const v of plate.views) {
        const to = turnCell(p, v.x, v.y, k);
        if (v.tile) this.tiles.set(this.cellKey(0, to.x, to.y, level.width, level.height), v.tile);
        if (v.sw) this.switches.set(cellAt(to), v.sw);
        if (v.button) this.cranks.set(cellAt(to), v.button);
        if (v.wall) [v.wall.x, v.wall.y] = [to.x, to.y];
        for (const c of v.chevrons) {
          c.view.cell = cellAt(to);
          c.view.dir = DIRS[turnDir(p, DIRS.indexOf(c.dir), k)];
          c.view.mat.color.set(CONVEYOR_COLORS[c.view.dir]);
          c.view.mat.emissive.set(CONVEYOR_COLORS[c.view.dir]);
        }
      }
    });
  }

  /**
   * Turn buttons pressed (Turntable Lab): each plate lifts a little clear, swings a quarter turn with the block and any
   * stones on it, and settles. One jammed on a block lying half off it strains and stays.
   */
  async turnPlates(result: StepResult): Promise<void> {
    const level = this.level;
    if (!level?.plates || !result.turned) return;
    const epoch = this.plateEpoch;
    for (const c of result.cranked ?? []) {
      const b = this.cranks.get(c.y * 10000 + c.x);
      if (b) void this.tween(260, (t) => (b.scale.y = 1 - Math.sin(t * Math.PI) * 0.7));
    }
    this.sound('switch');
    const swings = result.turned.map(async ({ plate, jammed }) => {
      const p = level.plates![plate];
      const { pivot } = this.plates[plate];
      const start = pivot.rotation.y;
      if (jammed) {
        this.sound('ringRattle');
        await this.tween(PLATE_JAM_MS, (t) => {
          if (epoch === this.plateEpoch) pivot.rotation.y = start - p.way * 0.05 * Math.sin(t * Math.PI * 3) * (1 - t);
        });
        return;
      }
      this.sound('plateTurn');
      const on = (o: THREE.Object3D) => o.visible && onPlate(p, Math.round(o.position.x), Math.round(o.position.z));
      // A lying block's middle is on a tile edge, so ask by its cells: turned, it's still on the plate.
      const riders = [...(onPlate(p, result.state.block.x, result.state.block.y) ? [this.block] : []), ...this.stoneMeshes.filter(on)];
      riders.forEach((o) => pivot.attach(o));
      await this.tween(PLATE_TURN_MS, (t) => {
        if (epoch !== this.plateEpoch) return;
        pivot.rotation.y = start - (p.way * Math.PI * easeInOut(t)) / 2;
        pivot.position.y = PLATE_LIFT * Math.sin(Math.PI * t) ** 0.6;
      });
      if (epoch === this.plateEpoch) riders.forEach((o) => this.frames[0].attach(o));
    });
    await Promise.all(swings);
    if (epoch !== this.plateEpoch) return;
    this.placePlates(result.state.plates ?? 0);
    this.placeBlock(result.state.block);
    this.showStones(result.state);
  }

  /**
   * Sink the held switches something rests on, and raise the ones let go. Stones hold too (on the ground; the
   * crate never does, as in `applyHolds`): the plate under a stone used to stay up,
   * hidden, so a stone holding walls from far off read as nothing (the user, 2026-12-21, Sinkhole).
   */
  setHolds(state: State, animate = true): void {
    this.crystal?.sync(state, animate);
    this.turnBelts(state, animate);
    const layer = state.layer ?? 0;
    const w = this.level?.width ?? 1;
    const resting = new Set([
      ...[...blockCells(state.block), ...(state.other ? [[state.other.x, state.other.y]] : [])].map(([x, y]) => layer * 1e8 + y * 10000 + x),
      ...(state.stones ?? []).map((i) => Math.floor(i / w) * 10000 + (i % w)),
    ]);
    for (const [key, h] of this.holdSwitches) {
      const down = resting.has(key);
      if (down === h.down) continue;
      h.down = down;
      const [from, to] = down ? [1, 0.35] : [0.35, 1];
      const show = (t: number) => (h.obj.scale.y = from + (to - from) * t);
      if (!animate) show(1);
      else {
        this.sound(down ? 'holdDown' : 'holdUp');
        void this.tween(160, (t) => show(easeOut(t)));
      }
    }
  }

  /**
   * Show what's lit: dark tiles of a lit color, and any a block rests on, fade in; the rest fade out.
   * `left` is each timed light's moves of light (in `lampsOf` order: ground then ceiling, reading order),
   * shown on its label; `reveal` (the Hint key) shows every dark tile faintly.
   */
  setLights(lit: number, left: number[], state: State, reveal = false, animate = true): void {
    const layer = state.layer ?? 0;
    const resting = new Set([...blockCells(state.block), ...(state.other ? [[state.other.x, state.other.y]] : [])].map(([x, y]) => `${layer},${x},${y}`));
    // Compared with where each tile is heading, not where its fade is now: an undo, Tab or the Hint key
    // during a fade used to leave the older fade running to the wrong end (lit tiles left dark).
    const changes: { tile: DarkTileView; from: number; to: number; gen: number }[] = [];
    for (const d of this.darkTiles) {
      const isLit = !!((lit >> d.color) & 1);
      const rested = resting.has(`${d.layer},${d.x},${d.y}`);
      const to = isLit || rested ? 1 : reveal ? DARK_REVEAL : 0;
      d.glow.visible = rested && !isLit;
      if (to === d.target && (animate || to === d.fade)) continue;
      d.target = to;
      changes.push({ tile: d, from: d.fade, to, gen: ++d.gen });
    }
    const show = (d: DarkTileView, f: number) => {
      d.fade = f;
      d.obj.visible = f > 0.01;
      for (const m of d.mats) m.userData.tubeFade = f;
    };
    if (!animate) changes.forEach((c) => show(c.tile, c.to));
    else if (changes.length) {
      void this.tween(LIGHT_FADE_MS, (t) => {
        for (const c of changes) if (c.tile.gen === c.gen) show(c.tile, c.from + (c.to - c.from) * easeOut(t));
      });
    }
    // Timed lights count down in order; held ones glow while held.
    const timed = this.lampViews.slice().sort((a, b) => a.layer - b.layer || a.y - b.y || a.x - b.x);
    let kindled = false;
    let dimmed = false;
    let ticked = false;
    timed.forEach((v, i) => {
      const was = v.lit;
      const wasLeft = v.left;
      v.lit = !!((lit >> v.color) & 1) && (v.timer === 0 || left[i] > 0);
      v.left = v.lit ? left[i] : 0;
      if (animate && v.lit !== was) (v.lit ? (kindled = true) : (dimmed = true));
      // A timed light's last two moves: a heartbeat as it runs down.
      else if (animate && v.lit && v.timer > 0 && v.left !== wasLeft && v.left <= 2) ticked = true;
      // Out, a wisp is a dull ember; lit, it blazes with its halo.
      v.glow.emissiveIntensity = v.lit ? 1.6 : v.halo ? 0.08 : 0.25;
      if (v.halo) v.halo.material.opacity = v.lit ? 0.9 : 0.08;
      v.label?.set(v.lit ? left[i] : v.timer, v.lit);
      // Over a block resting on the lamp, so the count never hides behind it.
      const on = resting.has(`${v.layer},${v.x},${v.y}`);
      if (v.label) v.label.sprite.position.y = on ? (state.other || state.block.n === 1 ? 1.45 : 2.45) : v.halo ? 1.12 : 0.62;
    });
    if (kindled) this.sound('lightOn');
    if (dimmed) this.sound('lightOut');
    if (ticked && !kindled && !dimmed) this.sound('lightTick');
  }

  setBridges(mask: number): Promise<void> {
    this.buildBlueprints(mask, mask ^ this.bridgeMask);
    const changes = this.bridges.filter((b) => b.out !== bridgeOut(b.tile, b.group, mask));
    if (changes.length === 0) return Promise.resolve();
    for (const b of changes) {
      b.out = !b.out;
      b.turn++;
    }
    return this.answerLight(changes, (now) => this.slideBridges(now));
  }

  /**
   * Run a change of bridges or walls: at once, but for those a receiver works, which answer when the light (or the
   * dark) gets to it. Those never hold up the next move: they run on by themselves, and one the block is about to
   * need hurries (`rushGates`).
   */
  private answerLight<T extends { x: number; y: number; group: number; turn: number }>(changes: T[], run: (now: T[]) => Promise<void>): Promise<void> {
    const late = new Map<number, T[]>();
    const now: T[] = [];
    for (const c of changes) {
      const ms = this.crystal?.gateDelay(c.group) ?? 0;
      if (ms > 0) late.set(ms, [...(late.get(ms) ?? []), c]);
      else now.push(c);
    }
    for (const [ms, gates] of late) {
      const turns = gates.map((g) => g.turn);
      const wait = this.tween(ms, () => {});
      const entry = { cells: new Set(gates.map((g) => `${g.x},${g.y}`)), tween: this.tweens[this.tweens.length - 1] };
      this.lateGates.push(entry);
      void wait.then(() => {
        this.lateGates = this.lateGates.filter((e) => e !== entry);
        const still = gates.filter((g, i) => g.turn === turns[i]);
        if (still.length) void run(still);
      });
    }
    return now.length ? run(now) : Promise.resolve();
  }

  /** The block is on its way to these cells: a bridge or wall there still waiting for its light answers now. */
  private rushGates(cells: [number, number][]): void {
    for (const e of this.lateGates) if (cells.some(([x, y]) => e.cells.has(`${x},${y}`))) e.tween.start = -Infinity;
  }

  private slideBridges(changes: BridgeView[]): Promise<void> {
    const turns = changes.map((b) => b.turn);
    for (const b of changes) b.slab.visible = true;
    if (changes.some((b) => b.out)) this.sound('bridgeOut');
    if (changes.some((b) => !b.out)) this.sound('bridgeIn');
    return this.tween(260, (t) => {
      for (const [i, b] of changes.entries()) {
        if (b.turn !== turns[i]) continue;
        const on = b.out;
        const s = on ? easeOut(t) : 1 - easeOut(t);
        b.slab.scale.set(Math.max(s, 0.001), 1, Math.max(s, 0.001));
        if (t === 1) b.slab.visible = on;
      }
    });
  }

  /**
   * The block touched lava: it flares up and chars, in well under a second. It's wood, so the whole block goes,
   * whichever half touched. Wholly on lava, it sinks away; partly on the board, it burns up where it is and
   * crumbles to ash (the user, 2026-12-19: the half on the board sinking "just looks like phasing through the stage").
   */
  async burn(block: Block, burned: { x: number; y: number }[] = blockCells(block).map(([x, y]) => ({ x, y }))): Promise<void> {
    this.clearBurn();
    this.sound('burn');
    const cells = blockCells(block);
    const [w, d] = [block.o === 'X' ? cells.length : 1, block.o === 'Y' ? cells.length : 1];
    const height = block.o === 'S' ? blockLength(block) : 1;
    const mat = (this.block.material as THREE.MeshStandardMaterial).clone();
    const from = mat.color.clone();
    const char = new THREE.Color(0x1c1210);
    const flames = makeFlames();
    const start = this.block.position.clone();
    const rot = this.block.rotation.clone();
    flames.position.set(start.x, 0, start.z);
    this.frames[this.layer].add(flames);
    // It sinks into the lava (the user, 2026-12-10), cut off at the surface so nothing shows below it: the
    // block, its edges and its coats (wholly on lava; partly on the board it crumbles where it is, below).
    const plane = this.lavaSurface(this.layer);
    const clipped: THREE.Material[] = [];
    const clip = (o: THREE.Mesh | THREE.LineSegments) => {
      if (Array.isArray(o.material)) return;
      const m = o.material.clone();
      m.clippingPlanes = [plane];
      o.material = m;
      clipped.push(m);
    };
    mat.clippingPlanes = [plane];
    this.block.material = mat;
    for (const child of this.block.children) if ((child as THREE.Mesh).isMesh || (child as THREE.LineSegments).isLineSegments) clip(child as THREE.Mesh);
    const deep = height + 0.2;
    const scale = this.block.scale.clone();
    this.burning = { mat, flames, clipped, scale };
    if (burned.length < cells.length) {
      // Partly on the board (the user, 2026-12-19: "have the block start burning turning to black and then crumbling
      // away"): it chars black, glowing from inside, then breaks into charred chunks that tumble down onto the board,
      // turning to grey ash and fading. Chunks over the lava drop into it, cut off at its surface.
      const lava = new Set(burned.map(({ x, y }) => `${x},${y}`));
      const crumbs = makeCrumbs(start, w, d, height, (x, z) => lava.has(`${Math.round(x)},${Math.round(z)}`), plane);
      this.frames[this.layer].add(crumbs.mesh);
      this.burning.crumbs = crumbs.mesh;
      const split = 0.4;
      const black = new THREE.Color(0x050404);
      await this.tween(BURN_CRUMBLE_MS, (t) => {
        if (this.burning?.mat !== mat) return;
        if (t < split) {
          const u = t / split;
          mat.color.lerpColors(from, black, Math.min(u * 2, 1));
          mat.emissive.setHex(0xff5a14);
          mat.emissiveIntensity = 0.35 * Math.max(1 - u * 2.2, 0) + 0.06 * Math.min(u * 2, 1) * (0.5 + 0.5 * Math.sin(t * 90));
        } else {
          this.block.visible = false;
          crumbs.mesh.visible = true;
          crumbs.play(((t - split) * BURN_CRUMBLE_MS) / 1000, (t - split) / (1 - split));
        }
        playFlames(flames, Math.min(t * 1.5, 1), w, d, height);
      });
        } else {
      await this.tween(BURN_MS, (t) => {
        if (this.burning?.mat !== mat) return;
        mat.color.lerpColors(from, char, Math.min(t * 1.6, 1));
        mat.emissive.setHex(0xff5a14);
        mat.emissiveIntensity = 0.9 * Math.sin(Math.min(t * 1.3, 1) * Math.PI);
        const e = easeIn(Math.max((t - 0.15) / 0.85, 0));
        this.block.position.set(start.x, start.y - deep * e, start.z);
        this.block.rotation.copy(rot);
        playFlames(flames, t, w, d, height);
      });
    }
    if (this.burning?.mat !== mat) return;
    this.block.visible = false;
    this.clearBurn();
  }

  /** Put the block's own material back, and the flames away. */
  private clearBurn(): void {
    if (!this.burning) return;
    const { mat, flames, clipped, scale, crumbs } = this.burning;
    this.burning = null;
    if (crumbs) {
      crumbs.removeFromParent();
      crumbs.geometry.dispose();
      (crumbs.material as THREE.Material).dispose();
    }
    this.block.material = this.blockMat;
    this.block.scale.copy(scale);
    mat.dispose();
    // The edges and coats get their own materials back (the coats are set afresh with the block).
    for (const child of this.block.children) {
      const o = child as THREE.Mesh;
      if (clipped.includes(o.material as THREE.Material)) o.material = o.isMesh ? this.blockMat : this.blockEdgeMat;
    }
    for (const m of clipped) m.dispose();
    flames.removeFromParent();
    for (const f of flames.children) ((f as THREE.Mesh).material as THREE.Material).dispose();
  }

  /**
   * The block going over, carrying on from how it got there (the user, 2026-12-19: a lying block rolling off
   * tipped sideways, and one half on the board fell through it). Rolling off, it keeps turning over the same edge;
   * half on, it tips over the edge between its halves, the half over nothing going down; sliding, pushed, riding
   * or flung off, it keeps its speed out over the edge and noses down; with the floor gone from under it (a
   * bridge in, a plank breaking), it drops with a slight wobble. Then it falls free under gravity, still turning,
   * and never passes through the board: a corner that would is slid back out the way it was going.
   */
  /** `onDrop` runs as it starts to drop: at once, or once it has stood up in a hole (its fall sound waits for that). */
  async fall(level: Level, block: Block, broke?: { x: number; y: number }, onDrop?: () => void): Promise<void> {
    const key = (x: number, y: number) => this.cellKey(this.layer, x, y, level.width, level.height);
    // A tile breaking moves as a whole: show the board's own pieces again, in case it was merged.
    if (broke) this.unbatchStill();
    if (broke) this.sound('plankBreak');
    const tile = broke ? this.tiles.get(key(broke.x, broke.y)) : undefined;
    const f = this.falling;
    const mo = this.momentum;
    this.falling = null;
    this.momentum = null;
    const solid = f && !broke ? f.solid : () => false;
    const p0 = this.block.position.clone();
    const q0 = this.block.quaternion.clone();
    // A crash into a wall is already falling when this starts.
    const speed = this.fallSpeed;
    this.fallSpeed = 0;

    // Which way is off the board, the edge it turns about, and how it turns.
    let out: THREE.Vector3 | null = null;
    let pivot: THREE.Vector3 | null = null;
    let axis = new THREE.Vector3(1, 0, 0);
    let spin0 = 0;
    let sweep = 0;
    let tipAccel = 0;
    let damp = 1;
    const cells = blockCells(block);
    const on = cells.map(([x, y]) => solid(x, y));
    if (on.some(Boolean) && on.some((o) => !o) && cells.length > 1) {
      // Half on: tip over the edge between a solid cell and one over nothing, toward the side with more over nothing.
      const along = new THREE.Vector3(cells[1][0] - cells[0][0], 0, cells[1][1] - cells[0][1]);
      let best = -1;
      let side = 1;
      let at = 0;
      for (let i = 0; i + 1 < cells.length; i++) {
        if (on[i] === on[i + 1]) continue;
        const s = on[i] ? 1 : -1;
        const beyond = (s > 0 ? on.slice(i + 1) : on.slice(0, i + 1)).filter((o) => !o).length;
        if (beyond > best) [best, side, at] = [beyond, s, i];
      }
      pivot = new THREE.Vector3((cells[at][0] + cells[at + 1][0]) / 2, 0, (cells[at][1] + cells[at + 1][1]) / 2);
      out = along.multiplyScalar(side);
      axis = new THREE.Vector3(0, 1, 0).cross(out);
      [spin0, sweep, tipAccel, damp] = [FALL_TIP_SPIN, FALL_TIP_SWEEP, FALL_TIP_ACCEL, FALL_TIP_DAMP];
    } else if (mo?.pivot) {
      // Rolled off: on over the same edge.
      out = new THREE.Vector3(DIR_DELTA[mo.dir].dx, 0, DIR_DELTA[mo.dir].dy);
      pivot = mo.pivot;
      axis = mo.w.clone().normalize();
      [spin0, sweep, tipAccel, damp] = [mo.w.length(), FALL_ROLL_SWEEP, FALL_TIP_ACCEL, FALL_ROLL_DAMP];
    } else if (mo) out = new THREE.Vector3(DIR_DELTA[mo.dir].dx, 0, DIR_DELTA[mo.dir].dy);

    // A hole: the board goes on past what it's over, the way it's going, so it can't carry on over the far side
    // (the user, lab-01). Half on, it tips its loose end in, catches on the far rim, stands up and drops through;
    // otherwise it drops straight down.
    const inBlock = (x: number, y: number) => cells.some(([a, b]) => a === x && b === y);
    const beside = (x: number, y: number, dx: number, dy: number) => !inBlock(x + dx, y + dy) && solid(x + dx, y + dy);
    const dir = out;
    const hole = !!dir && cells.some(([x, y], i) => !on[i] && beside(x, y, Math.round(dir.x), Math.round(dir.z)));
    if (hole && !(pivot && on.some(Boolean))) [out, pivot] = [null, null];
    const walled = cells.some(([x, y], i) => !on[i] && DIRS.some((d) => beside(x, y, DIR_DELTA[d].dx, DIR_DELTA[d].dy)));

    // Its box, for keeping it out of the board.
    const half = new THREE.Vector3(0.49 * this.block.scale.x, 0.98 * this.block.scale.y, 0.49 * this.block.scale.z);
    const corner = new THREE.Vector3();
    let pushed = 0;
    const keepOut = (p: THREE.Vector3, q: THREE.Quaternion) => {
      if (!out) return;
      let lift = 0;
      for (let c = 0; c < 8; c++) {
        corner.set(c & 1 ? half.x : -half.x, c & 2 ? half.y : -half.y, c & 4 ? half.z : -half.z).applyQuaternion(q).add(p);
        // Only a corner below the floor's top: the ones resting on it, or lifting off it, are fine.
        if (corner.y > -0.01 || corner.y < -FALL_BOARD_DEPTH) continue;
        const cx = Math.round(corner.x);
        const cz = Math.round(corner.z);
        if (!solid(cx, cz)) continue;
        // Tipping into a hole, a corner that reaches the far side rests on its rim.
        if (hole) {
          lift = Math.max(lift, -corner.y);
          continue;
        }
        // Out of that cell the way it's going.
        const need = (cx * out.x + cz * out.z + 0.5) - (corner.x * out.x + corner.z * out.z) + 0.01;
        pushed = Math.max(pushed, need);
      }
      p.addScaledVector(out, pushed);
      p.y += lift;
    };

    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const turn = new THREE.Quaternion();
    let pr = p0.clone();
    let qr = q0.clone();
    let v = hole ? new THREE.Vector3(0, Math.min(mo?.v.y ?? 0, 0) - speed, 0) : mo && !pivot ? mo.v.clone() : new THREE.Vector3(0, -speed, 0);
    let w = mo && !pivot && !hole ? mo.w.clone() : new THREE.Vector3();
    if (pivot && hole) {
      // Into a hole: it stands up over it, its loose end dipping in and its far side coming to rest on the
      // hole's rim, then slips down through. Eased in and out, and lifted onto the rim smoothly: the rim lifts
      // it most just before it's upright (and not at all once it is, which made it drop a tile in one frame,
      // the user's flicker), so it rises to that and stays there until it slips down.
      const P = pivot;
      const pose = (u: number) => {
        turn.setFromAxisAngle(axis, (u * Math.PI) / 2);
        p.copy(p0).sub(P).applyQuaternion(turn).add(P);
        q.copy(q0).premultiply(turn);
        const y = p.y;
        keepOut(p, q);
        return y;
      };
      let stand = 0;
      for (let i = 1; i <= 90; i++) stand = Math.max(stand, -pose(i / 90) + p.y);
      this.sound('tipIn');
      await this.tween(FALL_HOLE_MS, (t) => {
        const u = (1 - Math.cos(Math.PI * t)) / 2;
        const y = pose(u);
        const k = Math.min(Math.max((u - 0.4) / 0.6, 0), 1);
        p.y = Math.max(p.y, y + stand * k * k * (3 - 2 * k));
        this.block.position.copy(p);
        this.block.quaternion.copy(q);
      });
      pr = this.block.position.clone();
      qr = this.block.quaternion.clone();
      v.set(0, 0, 0);
      w.set(0, 0, 0);
      onDrop?.();
    } else if (pivot) {
      onDrop?.();
      // Turning over the edge, faster as it goes, until it's past where it can hold on.
      const t1 = (-spin0 + Math.sqrt(spin0 * spin0 + 2 * tipAccel * sweep)) / tipAccel;
      const P = pivot;
      await this.tween(t1 * 1000, (t) => {
        const s = t * t1;
        const θ = spin0 * s + 0.5 * tipAccel * s * s;
        turn.setFromAxisAngle(axis, θ);
        p.copy(p0).sub(P).applyQuaternion(turn).add(P);
        q.copy(q0).premultiply(turn);
        keepOut(p, q);
        this.block.position.copy(p);
        this.block.quaternion.copy(q);
      });
      turn.setFromAxisAngle(axis, sweep);
      pr = p0.clone().sub(P).applyQuaternion(turn).add(P);
      qr = q0.clone().premultiply(turn);
      const rate = spin0 + tipAccel * t1;
      v = axis.clone().multiplyScalar(rate).cross(pr.clone().sub(P));
      w = axis.clone().multiplyScalar(rate * damp);
    } else onDrop?.();
    // Slid, pushed or carried off, its front goes over first: it noses down as it falls.
    const nose = mo?.nose && out && !hole ? new THREE.Vector3(0, 1, 0).cross(out) : null;
    // With nothing to carry on from, a slight wobble as it drops, if no board beside it would catch it.
    const wobble = !mo && !pivot && !walled && !hole ? new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize().multiplyScalar(FALL_WOBBLE) : null;
    if (wobble) w.copy(wobble);
    const spin = w.length();
    const spinAxis = spin > 0 ? w.clone().normalize() : new THREE.Vector3(1, 0, 0);
    const noseTurn = new THREE.Quaternion();
    await this.tween(FALL_FREE_MS, (t) => {
      const s = (t * FALL_FREE_MS) / 1000;
      p.copy(pr).addScaledVector(v, s);
      p.y -= 0.5 * FALL_GRAVITY * s * s;
      q.copy(qr).premultiply(turn.setFromAxisAngle(spinAxis, spin * s));
      if (nose) q.premultiply(noseTurn.setFromAxisAngle(nose, 0.5 * FALL_NOSE_ACCEL * s * s));
      if (!hole) keepOut(p, q);
      this.block.position.copy(p);
      this.block.quaternion.copy(q);
      if (tile) {
        const drop = p0.y - p.y;
        tile.obj.position.y = tile.baseY - drop * 0.9;
        tile.obj.rotation.x = spinAxis.x * spin * s * 0.5;
      }
    });
    this.block.visible = false;
  }

  /**
   * The block sinks into the goal until it fills the hole: its top settles just above the floor
   * and it stays there, like a peg pushed into its socket. (The part below the floor is squashed
   * into the hole's depth, so nothing pokes out under the island.)
   */
  /** The block sinks into the goal; `onFlush` runs as its top comes level with the goal (the win's sound). */
  async win(onFlush?: () => void): Promise<void> {
    const height = 1.96 * this.block.scale.y;
    const [top0, bottom0] = [height, 0];
    const [top1, bottom1] = [GOAL_FILL_TOP, -GOAL_DEPTH];
    const marker = this.goalMarker;
    let under = false;
    this.crystal?.sink(false);
    await this.tween(650, (t) => {
      const e = easeIn(t);
      const top = top0 + (top1 - top0) * e;
      if (!under && top < BEAM_Y) (under = true), this.crystal?.sink(true);
      const bottom = bottom0 + (bottom1 - bottom0) * e;
      this.block.position.y = (top + bottom) / 2;
      this.block.scale.y = (top - bottom) / 1.96;
      // Slim down to slot inside the glowing rim's opening.
      const fit = 1 - (1 - GOAL_OPENING) * e;
      this.block.scale.x = fit;
      this.block.scale.z = fit;
      // The marker swells briefly, then shrinks away as the block sinks.
      if (marker) marker.scale.setScalar(Math.max((1 - t) * (1 + Math.sin(t * Math.PI) * 0.5), 0.001));
    });
    onFlush?.();
    // A little settle, so it reads as filling the hole rather than stopping; meanwhile the block warms to the
    // goal rim's gold (the user, 2026-12-18), as if it became part of the goal.
    const gold = this.goldBlock(GOLD_MS); // first: it clears any gold left from before, caps included
    const at = this.block.getWorldPosition(new THREE.Vector3());
    const cap = this.goalCaps.reduce<THREE.Mesh | null>((best, c) => (!best || c.getWorldPosition(new THREE.Vector3()).distanceTo(at) < best.getWorldPosition(new THREE.Vector3()).distanceTo(at) ? c : best), null);
    if (cap) cap.visible = true;
    const capMat = cap?.material as THREE.MeshStandardMaterial | undefined;
    await Promise.all([
      this.tween(160, (t) => (this.block.position.y = (top1 + bottom1) / 2 - 0.03 * Math.sin(t * Math.PI))),
      gold,
      this.tween(GOLD_MS, (t) => capMat && (capMat.opacity = easeOut(t))),
    ]);
  }

  /** Turn every part of the block (its body, edges and coats) the goal's gold, with a little of its glow. */
  private goldBlock(ms: number): Promise<void> {
    this.clearGold();
    const gold = new THREE.Color(COLORS.goal);
    const parts: { mesh: THREE.Mesh; was: THREE.Material; mat: THREE.MeshStandardMaterial; from: THREE.Color; glow: THREE.Color }[] = [];
    this.block.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const was = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (!mesh.isMesh || !was?.color) return;
      const mat = was.clone();
      mesh.material = mat;
      parts.push({ mesh, was, mat, from: mat.color.clone(), glow: mat.emissive ? mat.emissive.clone().multiplyScalar(mat.emissiveIntensity ?? 1) : new THREE.Color() });
    });
    this.golden = parts.map(({ mesh, was }) => ({ mesh, was }));
    return this.tween(ms, (t) => {
      const e = easeOut(t);
      for (const p of parts) {
        p.mat.color.copy(p.from).lerp(gold, e);
        if (p.mat.emissive) {
          p.mat.emissiveIntensity = 1;
          p.mat.emissive.copy(p.glow).lerp(gold, e * GOLD_GLOW);
        }
      }
    });
  }

  /** The block's own materials back, after a win turned it gold. */
  private clearGold(): void {
    for (const cap of this.goalCaps) {
      cap.visible = false;
      (cap.material as THREE.MeshStandardMaterial).opacity = 0;
    }
    if (!this.golden) return;
    for (const { mesh, was } of this.golden) {
      (mesh.material as THREE.Material).dispose();
      mesh.material = was;
    }
    this.golden = null;
  }

  /** Drop the block onto the board from above, as it arrives in a level. */
  dropBlock(): Promise<void> {
    const y = this.block.position.y;
    this.block.position.y = y + 8;
    let landed = false;
    return this.tween(520, (t) => {
      this.block.position.y = y + 8 * (1 - easeOutBounce(t));
      // The landing sound starts at the first hit and carries the bounces in time (DROP_BOUNCES).
      if (!landed && t >= BOUNCE_HIT) (landed = true), this.sound('arrive');
    });
  }

  /** Jump every animation in progress to its end, for when what's on screen is about to be replaced. */
  finishAnimations(): void {
    for (const tw of this.tweens) tw.start = -Infinity;
  }

  /** Islands rise into place and the block drops in from above. */
  private intro(): Promise<void> {
    const views = [...this.tiles.entries()];
    const final = this.block.position.clone();
    const width = this.level?.width ?? 1;
    const stones = this.stoneMeshes.filter((m) => m.visible);
    const tileAnim = this.tween(700, (t) => {
      for (const [i, view] of views) {
        const delay = ((i * 7919) % 97) / 97 * 0.4;
        const local = Math.min(Math.max((t - delay) / 0.6, 0), 1);
        view.obj.position.y = view.baseY - 6 * (1 - easeOut(local));
      }
      // A stone rises with the tile under it (the same delay as that tile's key).
      for (const m of stones) {
        const i = this.cellKey(0, Math.round(m.position.x), Math.round(m.position.z), width, this.level?.height ?? 1);
        const delay = ((i * 7919) % 97) / 97 * 0.4;
        const local = Math.min(Math.max((t - delay) / 0.6, 0), 1);
        m.position.y = this.stoneY({ x: Math.round(m.position.x), y: Math.round(m.position.z) }) - 6 * (1 - easeOut(local));
      }
    });
    let landed = false;
    const blockAnim = this.tween(950, (t) => {
      const local = Math.min(Math.max((t - 0.45) / 0.55, 0), 1);
      this.block.position.y = final.y + 8 * (1 - easeOutBounce(local));
      this.mine?.introDrop(local);
      // The landing sound starts at the first hit and carries the bounces in time (DROP_BOUNCES).
      if (!landed && local >= BOUNCE_HIT) (landed = true), this.sound('arrive');
    });
    const build = this.builds;
    return Promise.all([tileAnim, blockAnim]).then(() => {
      if (build !== this.builds) return;
      this.batchStill();
      this.crystal?.ignite();
    });
  }

  /**
   * Merge the board's parts that never move (soil, floor tops, lava beds and banks, lava nothing can cut) into one
   * mesh per look, once the island has risen (2026-12-12: Cinderfall drew 700-800 meshes a frame, one per piece
   * of every tile, against 100-200 in other worlds, and the user's Firefox stalled for half a second at a time).
   * Only on tiles that never move or hide as a whole, and only on one floor (a second floor's soil comes and goes
   * as the camera turns over). The pieces stay, hidden, so `unbatchStill` can show them again.
   */
  private batchStill(): void {
    const level = this.level;
    if (!level || this.hasCeiling || this.stillBatch) return;
    const root = this.layerGroups[0];
    root.updateMatrixWorld(true);
    const toRoot = root.matrixWorld.clone().invert();
    const sets = new Map<string, { mat: THREE.Material; cast: boolean; receive: boolean; geos: THREE.BufferGeometry[] }>();
    const hidden: THREE.Mesh[] = [];
    const seen = new Set<THREE.Object3D>();
    for (const [key, view] of this.tiles) {
      if (key < 0 || key >= level.width * level.height || !STILL_TILES.has(level.tiles[key]) || this.blowable.has(key)) continue;
      // A turntable's tiles turn.
      if (view.obj.parent !== root) continue;
      view.obj.traverse((part) => {
        if (!part.userData.still) return;
        part.traverseVisible((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh || seen.has(mesh) || Array.isArray(mesh.material)) return;
          seen.add(mesh);
          const mat = mesh.material as THREE.Material;
          if (mat.transparent || !mesh.geometry.attributes.position) return;
          const look = `${materialLook(mat)}|${geometryShape(mesh.geometry)}|${mesh.castShadow}|${mesh.receiveShadow}`;
          let set = sets.get(look);
          if (!set) sets.set(look, (set = { mat, cast: mesh.castShadow, receive: mesh.receiveShadow, geos: [] }));
          set.geos.push(mesh.geometry.clone().applyMatrix4(toRoot.clone().multiply(mesh.matrixWorld)));
          hidden.push(mesh);
        });
      });
    }
    const merged: THREE.Mesh[] = [];
    for (const set of sets.values()) {
      const geo = mergeGeometries(set.geos.map((g) => (g.groups.length ? (g.clearGroups(), g) : g)));
      set.geos.forEach((g) => g.dispose());
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, set.mat);
      mesh.castShadow = set.cast;
      mesh.receiveShadow = set.receive;
      mesh.matrixAutoUpdate = false;
      mesh.userData.batch = true;
      root.add(mesh);
      merged.push(mesh);
    }
    // Hide only what made it into a merged mesh.
    for (const m of hidden) m.visible = false;
    this.stillBatch = { merged, hidden };
  }

  /** Show the board's pieces again and drop their merged copies. */
  private unbatchStill(): void {
    if (!this.stillBatch) return;
    for (const m of this.stillBatch.merged) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    for (const m of this.stillBatch.hidden) m.visible = true;
    this.stillBatch = null;
  }

  // -------------------------------------------------------------------------
  // Loop.

  /**
   * Keep what lava levels show only now and then (the coat, a crust, a puff of smoke) drawn out of sight: three.js
   * frees a shader once no material uses it, so each crust or puff after the last had sunk or faded stalled a
   * frame compiling it again (the user: 60 fps down to 22 while moving with the ash coat, 2026-12-12). Drawn for
   * real, not through `renderer.compile`, which skips the crust's clipping plane and so builds the wrong shader.
   */
  private warmLava(): void {
    if (!this.lavaKeeper) {
      this.lavaKeeper = new THREE.Group();
      const crust = makeCrust({ e: true, w: true, s: true, n: true }, this.lavaSurface());
      const parts = [new THREE.Mesh(fadeGeometry, ashCoatMaterial(0, false)), crust, makeSmoke([{ x: 0, y: 0 }]).mesh];
      for (const o of parts) {
        o.traverse((m) => (m.frustumCulled = false));
        this.lavaKeeper.add(o);
      }
      // Far under the board and shrunk to nothing: the crust's plates are under the lava's clipping plane, the
      // puff's quads are all at one point, the coats a thousandth of their size.
      this.lavaKeeper.scale.setScalar(0.001);
      this.lavaKeeper.position.set(0, -4, 0);
    }
    // Every count's dots uploaded now, so a count first shown mid-move doesn't wait for its texture.
    if (this.level) {
      for (let n = 0; n <= ashMoves(this.level); n++) {
        for (const dim of [false, true]) {
          const mat = ashCoatMaterial(n, dim);
          this.renderer.initTexture(mat.map!);
          this.renderer.initTexture(mat.emissiveMap!);
        }
      }
    }
    this.frames[0].add(this.lavaKeeper);
  }


  /** The shader programs compiled so far, by material type and cache key (for the driver's checks). */
  programs(): string[] {
    return (this.renderer.info.programs ?? []).map((p) => `${p.name} ${p.cacheKey}`);
  }

  /** Visible meshes per top-level group, most first: where a frame's draw calls go. */
  drawsBy(): string[] {
    const counts = new Map<string, number>();
    const walk = (o: THREE.Object3D, top: string) => {
      if (!o.visible) return;
      if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) {
        const m = (o as THREE.Mesh).material;
        const g = (o as THREE.Mesh).geometry;
        const kind = `${g?.type}:${(Array.isArray(m) ? m[0] : m)?.type}`;
        const key = `${top} ${kind} ${o === this.block || this.block.children.includes(o) ? 'block' : ''}`;
        counts.set(key, (counts.get(key) ?? 0) + (Array.isArray(m) ? m.length : 1));
      }
      for (const c of o.children) walk(c, top);
    };
    const name = (o: THREE.Object3D, i: number) => o.name || `${o.type}#${i}`;
    this.scene.children.forEach((c, i) => {
      if (c === this.frames[0] || c.children.includes(this.frames[0])) {
        const f = c === this.frames[0] ? c : this.frames[0];
        f.children.forEach((g, j) => walk(g, `frame/${name(g, j)}(${g.children.length})`));
      } else if (c.children.length < 40) c.children.forEach((g, j) => walk(g, `${name(c, i)}/${name(g, j)}(${g.children.length})`));
      else walk(c, name(c, i));
    });
    // The biggest groups' children, by what they hold.
    const big: string[] = [];
    const meshes = (o: THREE.Object3D) => { let n = 0; o.traverseVisible((m) => { if ((m as THREE.Mesh).isMesh) n++; }); return n; };
    this.scene.traverse((o) => {
      if (o.children.length >= 20) {
        const kids = new Map<string, number>();
        for (const c of o.children) {
          const k = `${c.type}(${c.children.length}) ${(c as THREE.Mesh).geometry?.type ?? ''} at y≈${c.position.y.toFixed(1)}`;
          kids.set(k, (kids.get(k) ?? 0) + meshes(c));
        }
        big.push(`[${o.type} ${o.children.length} kids, parent ${o.parent?.type}] ` + [...kids].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${v}:${k}`).join(' | '));
      }
    });
    return [...[...counts].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`), ...big];
  }

  private tween(duration: number, update: (t: number) => void): Promise<void> {
    return new Promise((resolve) => {
      this.tweens.push({ start: performance.now(), duration, update, resolve });
    });
  }

  /** Record late frames from now on (the frame-rate readout is open), or stop. */
  watchHitches(on: boolean): void {
    this.watching = on;
    this.hitches = [];
    this.notes = [];
    this.lastFrameAt = 0;
    this.lastStart = 0;
    this.ring = [];
    this.second = { start: performance.now(), frames: 0, worstGap: 0, worstWork: 0, late: 0 };
    if (!on) return this.flushLog();
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const c = this.renderer.domElement;
    this.log(`=== ${new Date().toISOString()} ${location.search} · ${navigator.userAgent} · ${gpu} · canvas ${c.width}x${c.height} at ${devicePixelRatio}x`);
  }

  /** Something the hitch record should name if the next frame comes late. */
  note(what: string): void {
    if (this.watching) this.notes.push(`${what}@${Math.round(performance.now() % 100000)}`);
  }

  /** A line in the frame log as it happens (keys, moves), with the time, so a late reaction shows. */
  event(what: string): void {
    if (this.watching) this.log(`${Math.round(performance.now() % 100000)} · ${what}`);
  }

  /** Game work done between frames (a move's rules, the dev corner): named if it took long enough to matter. */
  work(what: string, ms: number): void {
    if (ms >= 2) this.note(`${what} ${ms.toFixed(1)}ms`);
  }

  private log(line: string): void {
    if (!import.meta.env.DEV) return;
    this.logLines.push(line);
  }

  private flushLog(): void {
    if (!this.logLines.length) return;
    const body = this.logLines.join('\n') + '\n';
    this.logLines = [];
    void fetch('/__perflog', { method: 'POST', body, keepalive: true }).catch(() => {});
  }

  private frame(): void {
    const now = performance.now();
    if (!this.shouldDraw(now)) {
      this.lastFrameAt = 0;
      return;
    }
    if (this.watching) this.frameTimed(now);
    else this.frameDrawn(now);
  }

  private frameTimed(now: number): void {
    const late = this.lastFrameAt ? now - this.lastFrameAt : 0;
    const gap = this.lastStart ? now - this.lastStart : 0;
    this.lastStart = now;
    const before = this.notes.splice(0);
    const t0 = performance.now();
    this.frameDrawn(now);
    const work = performance.now() - t0;
    this.ring = [...this.ring.slice(-23), [now, gap, work, this.drawMs]];
    const sec = this.second;
    sec.frames++;
    sec.worstGap = Math.max(sec.worstGap, gap);
    sec.worstWork = Math.max(sec.worstWork, work);
    if (now - sec.start >= 1000) {
      const { calls, triangles } = this.renderer.info.render;
      this.log(`${Math.round(now % 100000)} · ${Math.round((sec.frames * 1000) / (now - sec.start))} fps · worst gap ${Math.round(sec.worstGap)} ms · worst frame ${Math.round(sec.worstWork)} ms · late frames ${sec.late} · ${calls} draws · ${Math.round(triangles / 1000)}k tris · ${this.tweens.length} tweens`);
      this.flushLog();
      this.second = { start: now, frames: 0, worstGap: 0, worstWork: 0, late: 0 };
    }
    const { programs, memory } = this.renderer.info;
    const counts = { programs: programs?.length ?? 0, textures: memory.textures, geometries: memory.geometries };
    const made = (['programs', 'textures', 'geometries'] as const).filter((k) => counts[k] !== this.counts[k]).map((k) => `${k} ${this.counts[k]}→${counts[k]}`);
    this.counts = counts;
    if (late > 50 || work > 30) {
      const line = `late ${Math.round(late)} ms · frame ${Math.round(work)} ms (draw ${Math.round(this.drawMs)}) · ${[...before, ...made].join(', ') || 'nothing new'}`;
      this.hitches = [...this.hitches.slice(-5), line];
      console.warn(`[hitch] ${line}`);
      sec.late++;
      // The frames before it, oldest first: when each started, the gap before it, its work and its draw.
      const frames = this.ring.map(([t, g, w, d]) => `${Math.round(t % 100000)}:${Math.round(g)}/${Math.round(w)}/${Math.round(d)}`).join(' ');
      this.log(`HITCH at ${Math.round(now % 100000)} · ${line}\n  frames (start:gap/work/draw) ${frames}`);
    }
    this.lastFrameAt = performance.now();
  }

  private drawMs = 0;

  private frameDrawn(now: number): void {
    this.drawn++;
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;

    // An update can start another tween, which lands in the fresh list and runs from the next frame.
    const running = this.tweens;
    this.tweens = [];
    const unfinished = running.filter((tw) => {
      const t = Math.min((now - tw.start) / tw.duration, 1);
      tw.update(t);
      if (t >= 1) tw.resolve();
      return t < 1;
    });
    this.tweens.unshift(...unfinished);

    if (this.activeMarker.visible) {
      // Bob over the moving cube; after a swap, hop there in an arc first.
      // The block is reparented to a pivot mid-roll, so follow its world position.
      const p = this.frames[0].worldToLocal(this.block.getWorldPosition(new THREE.Vector3()));
      const target = new THREE.Vector3(p.x, 0.98 + 0.85 + 0.1 * Math.sin(now / 260), p.z);
      const hop = this.markerHop;
      const t = hop ? Math.min((now - hop.start) / 220, 1) : 1;
      if (hop && t < 1) this.activeMarker.position.lerpVectors(hop.from, target, easeOut(t)).add(new THREE.Vector3(0, 0.5 * Math.sin(t * Math.PI), 0));
      else {
        this.markerHop = null;
        this.activeMarker.position.copy(target);
      }
      this.activeMarker.rotation.y = now / 700;
      this.activeRing.position.set(p.x, FOOTPRINT_LIFT, p.z);
    }

    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > this.center.x + 30) c.position.x = this.center.x - 30;
    }
    this.dressBlock();
    this.scenery?.update(now / 1000, dt, this.renderer.domElement.height, this.camera);
    this.sampleUpdate?.(now / 1000);
    for (const bird of this.sampleBirds) (bird.userData.flap as (s: number) => void)(now / 1000);
    this.stardust.update(now / 1000, this.renderer.domElement.height, this.camera.fov);
    for (const c of this.chevrons) {
      // Each chevron travels across the tile, growing in at the back and shrinking out at the front.
      const p = (now / BELT_MS + c.phase) % 1;
      c.obj.position.x = (p - 0.5) * 0.56;
      c.obj.scale.setScalar(Math.max(Math.sin(p * Math.PI), 0.001) * (1 + c.boost * 0.35));
      c.mat.emissiveIntensity = 0.5 + c.boost * 2.2;
    }
    // Every tread is turned to face its arrow, so one scroll moves them all the right way.
    treadScroll.x = -((now / BELT_MS) % 1);
    for (const p of this.padArrows.values()) p.mat.emissiveIntensity = 0.35 + p.boost * 1.6;
    if (STREAM) {
      // The streaks drift downstream: every current tile shares these textures, turned to its flow.
      STREAM.slow.map!.offset.x = -((now / STREAM_SLOW_MS) % 1);
      STREAM.fast.map!.offset.x = -((now / STREAM_FAST_MS) % 1);
    }
    updateLava(now);
    this.portals.update(dt);
    for (const sw of this.swirls) sw.rotation.z = (now / EDDY_MS) * Math.PI * 2;
    this.updateFoam(now);
    for (const g of this.gusts) {
      // Each streak drifts along the arrow, fading in at the back and out at the front.
      const p = (now / GUST_MS + g.phase) % 1;
      g.obj.position.x = (p - 0.5) * 0.7;
      (g.obj.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * 0.75;
    }
    this.updateTubeGlass(dt);
    // The Hollow Deep's wisps bob over their plinths, with their haloes.
    for (const v of this.lampViews) {
      if (!v.halo) continue;
      const y = v.base + Math.sin(now / 700 + v.phase) * 0.05;
      v.wisp.position.y = y;
      v.halo.position.y = y;
    }
    if (this.goalMarker) {
      this.goalMarker.rotation.y += dt * 0.8;
      this.goalMarker.position.y = MARKER_Y + Math.sin(now / 520) * 0.1;
    }

    // Gravity: the camera turns over (or swings for a peek), and each layer fades as it gets in the way.
    const k = Math.min(1, dt * TURN_RATE);
    if (!this.flipTurn) {
      this.side += (this.sideTarget() - this.side) * k;
      this.layerAlpha = this.layerAlpha.map((a, l) => a + (this.alphaTarget(l) - a) * k);
    }
    this.applyLayerAlpha();
    this.updatePeekGhost(k);
    this.updatePeekOutline(now);
    moveFlipArrows((now / 1000) % 3600);
    for (const g of this.flipGlows) g.emissiveIntensity += (0.8 + Math.sin(now / 400) * 0.25 - g.emissiveIntensity) * 0.1;
    // Ring padlocks turn to face the camera, so they read as padlocks from every side and from below.
    for (const r of this.rings) {
      if (!r.lock?.visible) continue;
      const at = r.lock.getWorldPosition(this.lockAt);
      r.lock.rotation.y = Math.atan2(this.camera.position.x - at.x, this.camera.position.z - at.z);
    }
    this.bpAlpha += (this.bpTarget() - this.bpAlpha) * k;
    for (const m of this.bpMats) m.opacity = m.userData.opacity * this.bpAlpha;
    this.blueprints.forEach((g, l) => (g.visible = l === this.layer && this.bpAlpha > 0.01));

    // Ease the camera toward its 90° snap, taking the short way round.
    const target = this.camIndex * (Math.PI / 2);
    let diff = target - this.camAngle;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.camAngle += diff * Math.min(1, dt * 10);
    this.camDist += (this.fitDist[this.camIndex] - this.camDist) * Math.min(1, dt * 6);
    this.placeCamera(this.camAngle, this.camDist);

    if (this.sheen.visible) {
      // Mirror the camera across the vertical through the board's center: its highlight lands mid-board.
      const { x, y, z } = this.camera.position;
      this.sheen.position.set(2 * this.center.x - x, y, 2 * this.center.z - z);
      this.sheen.target.position.copy(this.center);
    }
    const d0 = performance.now();
    this.renderer.render(this.scene, this.camera);
    this.drawMs = performance.now() - d0;
  }

  private resize(): void {
    const el = this.renderer.domElement.parentElement!;
    this.renderer.setSize(el.clientWidth, el.clientHeight);
    this.camera.aspect = el.clientWidth / el.clientHeight;
    this.applyViewShift();
    this.camera.updateProjectionMatrix();
    if (this.bounds.length) {
      this.fitCamera();
      this.frameScenery();
    }
  }

  /** Show the scenery the camera's four resting turns (Scenery.frame). */
  private frameScenery(): void {
    if (!this.scenery?.frame || !this.bounds.length) return;
    const views = [0, 1, 2, 3].map((i) => {
      const cam = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect, this.camera.near, this.camera.far);
      this.placeCamera((i * Math.PI) / 2, this.fitDist[i], 0, cam);
      return cam;
    });
    this.scenery.frame(views, this.bounds);
  }

  /** Slide the whole picture sideways by a fraction of the screen's width, to make room beside the island for a menu. */
  setViewShift(fraction: number): void {
    this.viewShift = fraction;
    this.applyViewShift();
    this.camera.updateProjectionMatrix();
  }

  private applyViewShift(): void {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement.parentElement!;
    if (this.viewShift) this.camera.setViewOffset(w, h, -this.viewShift * w, 0, w, h);
    else this.camera.clearViewOffset();
  }

  /**
   * Look down at the island's centre from `angle` around it, `dist` away along the view line.
   * `side` turns the view over: 0 looks down at the ground, 1 looks up at the ceiling, the camera
   * swinging over the top on the way (a half turn about the horizontal axis across the view).
   */
  private placeCamera(angle: number, dist: number, side = this.side, cam = this.camera): void {
    const dir = new THREE.Vector3(Math.sin(angle), CAM_RISE, Math.cos(angle)).normalize();
    const look = new THREE.Vector3(this.center.x, THREE.MathUtils.lerp(-0.5, CEIL_H + 0.5, side), this.center.z);
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle)), Math.PI * side);
    cam.position.copy(look).addScaledVector(dir.applyQuaternion(turn), dist);
    cam.up.set(0, 1, 0).applyQuaternion(turn);
    cam.lookAt(look);
    cam.updateMatrixWorld();
  }

  /** Which side the camera should be on: it follows the layer being looked at in turn mode. */
  private sideTarget(): number {
    if (!this.hasCeiling) return 0;
    return this.peeking ? 1 - this.layer : this.layer;
  }

  /** The blueprint shows on your own floor, and gives way to the real thing while you peek. */
  private bpTarget(): number {
    return this.hasCeiling && !this.peeking && !this.flipTurn ? 1 : 0;
  }

  /**
   * The camera always looks at one floor's walking side (yours, or the other while peeking); the
   * other floor would be in the way, so it vanishes and its blueprint stands in for it.
   */
  private alphaTarget(layer: number): number {
    if (!this.hasCeiling) return 1;
    if (layer === this.sideTarget()) return 1;
    return this.peeking && layer === this.layer ? PEEK_GHOST : 0;
  }

  /**
   * While peeking, your own floor lies pressed flat on the floor you're viewing, cell for cell. In its real
   * place, four tiles off, it would show up somewhere else on screen and say nothing about what lines up.
   */
  private updatePeekGhost(k: number): void {
    this.ghostShift.forEach((shift, layer) => {
      const next = shift + ((this.peeking && layer === this.layer ? 1 : 0) - shift) * k;
      this.ghostShift[layer] = next;
      const [home, sign] = layer ? [CEIL_H, -1] : [0, 1];
      const away = layer ? PEEK_GHOST_LIFT : CEIL_H - PEEK_GHOST_LIFT;
      const group = this.layerGroups[layer];
      group.position.y = THREE.MathUtils.lerp(home, away, next);
      group.scale.y = sign * THREE.MathUtils.lerp(1, PEEK_GHOST_THICKNESS, next);
    });
  }

  /** While peeking the real block hides, and a blinking outline of its face shows where it would be: same cells, flush with the other floor. */
  private updatePeekOutline(now: number): void {
    const outline = this.peekOutline;
    const parent = this.block.parent;
    // Hides the block's frame, not the block, which stays hidden by itself once it's won or fallen.
    for (const f of this.frames) f.visible = !(this.peeking && f === parent);
    outline.visible = this.peeking && this.block.visible;
    if (!outline.visible) return;
    const frame = this.frames[this.frames[0] === parent ? 1 : 0];
    if (outline.parent !== frame) frame.add(outline);
    // Work out the cells from the block itself, so a move made during a peek carries over, cell by cell.
    const along = PEEK_AXIS.set(0, 1, 0).applyQuaternion(this.block.quaternion);
    const n = THREE.MathUtils.clamp(Math.round(this.block.scale.y * 2), 1, 3);
    const standing = Math.abs(along.y) > 0.7;
    const alongX = !standing && Math.abs(along.x) > Math.abs(along.z);
    const alongZ = !standing && !alongX;
    const half = (n - 1) / 2;
    const { x, z } = this.block.position;
    outline.position.set(
      alongX ? Math.round(x - half) + half : Math.round(x),
      FOOTPRINT_LIFT,
      alongZ ? Math.round(z - half) + half : Math.round(z),
    );
    setFootprint(outline, alongX ? n : 1, alongZ ? n : 1);
    const pulse = 0.5 + 0.5 * Math.sin((now / PEEK_BLINK_MS) * Math.PI * 2);
    const [fill, edge] = outline.userData.mats as THREE.MeshBasicMaterial[];
    fill.opacity = 0.05 + pulse * 0.17;
    edge.opacity = 0.4 + pulse * 0.6;
  }

  /**
   * Each floor's shadow of the other: the other floor's tiles (bridges as they stand now) painted
   * into a canvas, blurred soft, then clipped to this floor's own tiles, so it lands only where
   * there's ground to fall on, like a real shadow, and tints whatever tile is there without hiding it.
   */
  private buildBlueprints(bridges: number, pulse = 0): void {
    this.bridgeMask = bridges;
    this.blueprints.forEach((g) => g.clear());
    this.bpMats.forEach((m) => {
      m.map?.dispose();
      m.dispose();
    });
    this.bpMats = [];
    const level = this.level;
    if (!level?.ceiling) return;
    const [w, h] = [level.width, level.height];
    for (const layer of [0, 1]) {
      const here = layerView(level, layer);
      const there = layerView(level, 1 - layer);
      const solid = (view: Level, i: number) =>
        view.tiles[i] !== Tile.Empty &&
        (!isBridge(view.tiles[i]) || bridgeOut(view.tiles[i], view.groups[i], bridges));
      const pad = SHADOW_BLUR * 2;
      const canvas = document.createElement('canvas');
      canvas.width = w * SHADOW_PX + pad * 2;
      canvas.height = h * SHADOW_PX + pad * 2;
      const ctx = canvas.getContext('2d')!;
      ctx.filter = `blur(${SHADOW_BLUR}px)`;
      ctx.fillStyle = '#0a0a28';
      for (let i = 0; i < w * h; i++) {
        if (!solid(there, i)) continue;
        // Whole cells, so a stretch of floor above casts one continuous shadow.
        ctx.fillRect(pad + (i % w) * SHADOW_PX, pad + Math.floor(i / w) * SHADOW_PX, SHADOW_PX, SHADOW_PX);
      }
      ctx.filter = 'none';
      // Keep it only on this floor's tiles: a shadow needs something to fall on.
      // One path for the whole mask: each separate fill in this mode would wipe all the others.
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = '#000';
      ctx.beginPath();
      for (let i = 0; i < w * h; i++) {
        if (here.tiles[i] === Tile.Empty) continue;
        ctx.rect(pad + (i % w) * SHADOW_PX, pad + Math.floor(i / w) * SHADOW_PX, SHADOW_PX, SHADOW_PX);
      }
      ctx.fill();
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: SHADOW_OPACITY, depthWrite: false, side: THREE.DoubleSide });
      mat.userData.opacity = SHADOW_OPACITY;
      this.bpMats.push(mat);
      const sx = canvas.width / SHADOW_PX;
      const sz = canvas.height / SHADOW_PX;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mat);
      plane.rotation.x = -Math.PI / 2;
      // Canvas row 0 is grid row 0 (the plane's top edge faces -z after the turn).
      plane.position.set((w - 1) / 2, SHADOW_LIFT, (h - 1) / 2);
      this.blueprints[layer].add(plane);

      // The other floor's bridges, as squares in their switch's color: bright when extended, faint
      // when retracted, and a pulse when a press just changed them, so a switch that reaches the
      // other floor shows what it did without a peek.
      for (let i = 0; i < w * h; i++) {
        if (!isBridge(there.tiles[i])) continue;
        const group = there.groups[i];
        const color = this.groupColor(group);
        const on = bridgeOut(there.tiles[i], group, bridges);
        const [x, y] = [i % w, Math.floor(i / w)];
        const sq = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
        sq.userData.opacity = on ? BRIDGE_ON_OPACITY : BRIDGE_OFF_OPACITY;
        this.bpMats.push(sq);
        const inset = 0.36;
        for (const [ax, az, len] of [[0, -inset, 2 * inset], [0, inset, 2 * inset], [-inset, 0, 0], [inset, 0, 0]] as const) {
          const along = len > 0;
          const bar = new THREE.Mesh(
            new THREE.BoxGeometry(along ? 2 * inset + 0.06 : 0.06, 0.005, along ? 0.06 : 2 * inset + 0.06),
            sq,
          );
          bar.position.set(x + ax, SHADOW_LIFT + 0.01, y + az);
          this.blueprints[layer].add(bar);
        }
        if ((pulse >> group) & 1) {
          const glow = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide });
          glow.userData.opacity = 0;
          this.bpMats.push(glow);
          const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.78), glow);
          fill.rotation.x = -Math.PI / 2;
          fill.position.set(x, SHADOW_LIFT + 0.012, y);
          this.blueprints[layer].add(fill);
          // Two beats, then settle to the new state. The frame loop applies the opacity.
          void this.tween(BRIDGE_PULSE_MS, (t) => (glow.userData.opacity = 0.7 * Math.abs(Math.sin(t * Math.PI * 2))));
        }
      }
    }
  }

  private applyLayerAlpha(): void {
    const side = this.sideTarget();
    this.layerAlpha.forEach((a, layer) => {
      this.layerGroups[layer].visible = a > 0.01;
      // Mid-flip the view is nearly edge-on, where every root shows at full length, so soil shows only near either end of the turn.
      const soil = this.flipTurn ? Math.abs(this.side - layer) < FLIP_SOIL_BACK : layer === side;
      for (const e of this.earths[layer]) e.visible = soil;
      for (const e of this.layerMats[layer]) {
        // A glass tube's panels also fade on their own while the block is inside (see updateTubeGlass).
        const f = a * ((e.mat.userData.tubeFade as number | undefined) ?? 1);
        const transparent = e.transparent || f < 0.995;
        if (transparent !== e.mat.transparent) {
          e.mat.transparent = transparent;
          e.mat.needsUpdate = true;
        }
        e.mat.opacity = e.opacity * f;
        e.mat.depthWrite = f >= 0.995;
      }
    });
  }

  /** A switch group's color in this world: orange, purple, blue, red, unless the theme swaps some (world 9). */
  private groupColor(group: number): number {
    return (this.theme.groups ?? GROUP_COLORS)[group % 4];
  }

  private sceneryFor(sky: Theme['sky']): Scenery | null {
    const build = SCENERY[sky];
    if (!build) return null;
    let scenery = this.sceneries.get(sky);
    if (!scenery) {
      scenery = build();
      this.sceneries.set(sky, scenery);
      this.scene.add(scenery.group);
    }
    return scenery;
  }

  /** Dress the scene in a chapter's look. A two-floor level also needs its ceiling lit in any theme. */
  private applyTheme(theme: Theme): void {
    this.theme = theme;
    document.body.dataset.theme = theme.id;
    this.blockMat.color.set(theme.block.color);
    blockGlow.value = theme.block.look === 'molten' ? 0.75 : 0;
    this.twinMat.color.set(theme.block.look ? 0xffffff : theme.block.color).multiplyScalar(0.42);
    this.twinMat.roughness = theme.block.roughness ?? 0.55;
    this.blockEdgeMat.color.set(theme.block.edge);
    // No outline on the molten block (the user, 2026-12-27): a dark line cut across its glowing corners.
    this.blockEdgeMat.visible = theme.block.look !== 'molten';
    this.blockMat.roughness = theme.block.roughness ?? 0.55;
    // Wood grain over the block where the world asks for it (world 8's teak); the twin cube keeps it plain.
    // Cut crystal (world 11) carries its own colors.
    const { facets, look } = theme.block;
    if (facets || look) this.blockMat.color.set(0xffffff);
    this.dressBlock();
    const grain = look ? blockMap(look) : facets ? crystalBlockMap(facets, theme.block.corners) : theme.block.grain === undefined ? null : blockGrainMap(theme.block.color, theme.block.grain, theme.block.corners);
    this.solidMap = grain;
    // A split block's idle half wears the same dress, darkened.
    this.twin.geometry = look ? blockGeometry(look, 1) : this.plainBlock;
    this.twinMat.map = look ? grain : null;
    this.twinMat.needsUpdate = true;
    if (this.blockMat.map !== grain) {
      this.blockMat.map = grain;
      this.blockMat.needsUpdate = true;
    }
    // White shows on space; a pale sky needs a dark outline.
    for (const m of this.peekOutline.userData.mats as THREE.MeshBasicMaterial[]) m.color.set(theme.sky === 'stars' ? 0xffffff : 0x2b2f8f);
    if (theme.finish.plastic && !this.plasticEnv) this.plasticEnv = plasticEnvironment(this.renderer);
    this.scene.environment = theme.finish.plastic ? this.plasticEnv : null;
    this.scene.environmentIntensity = 0.5;
    this.sheen.visible = !!theme.finish.plastic;
    this.stoneMat.color.set(theme.stone ?? STONE_COLOR);
    this.hemi.color.set(theme.hemi.sky);
    this.hemi.groundColor.set(theme.hemi.ground);
    this.hemi.intensity = theme.hemi.intensity;
    this.sun.color.set(theme.sun.color);
    this.sun.intensity = theme.sun.intensity;
    // The ceiling would shade the whole ground.
    this.sun.castShadow = !this.hasCeiling;
    this.moonlight.intensity = this.hasCeiling ? 2.2 : 0;
    this.stars.visible = theme.sky === 'stars';
    // Clouds drift below the ground, right where the camera goes to look up at a ceiling.
    for (const c of this.clouds) c.visible = theme.sky === 'clouds' && !this.hasCeiling;
    if (this.scenery) this.scenery.group.visible = false;
    // The camera turns over on two-floor levels: only Starfall's surroundings and The Hollow Deep's chasm
    // (which mirrors itself when the camera looks up at the ceiling) are built for that.
    this.scenery = this.hasCeiling && theme.sky !== 'stars' && theme.sky !== 'hollow' ? null : this.sceneryFor(theme.sky);
    if (this.scenery) this.scenery.group.visible = true;
    if (this.scenery) this.scenery.cue = (id, into) => this.cue(id, into);
  }

  /** The block's sides for its length now: a shape switch adds or takes a brick in a world that draws them (blocks.ts). */
  private dressBlock(): void {
    const { look } = this.theme.block;
    this.block.geometry = look ? blockGeometry(look, THREE.MathUtils.clamp(Math.round(this.block.scale.y * 2), 1, 3)) : this.plainBlock;
  }

  /** For each 90° camera position, the closest distance that keeps the whole island on screen. */
  private fitCamera(): void {
    const p = new THREE.Vector3();
    const fits = (angle: number, dist: number) => {
      this.placeCamera(angle, dist, 0);
      return this.bounds.every((b) => {
        p.copy(b).project(this.camera);
        return Math.abs(p.x) <= FIT_X && Math.abs(p.y) <= FIT_Y;
      });
    };
    this.fitDist = [0, 1, 2, 3].map((i) => {
      let [lo, hi] = [CAM_MIN_DIST, 400];
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        if (fits((i * Math.PI) / 2, mid)) hi = mid;
        else lo = mid;
      }
      return hi;
    });
    this.placeCamera(this.camAngle, this.camDist);
  }
}

/** Mark a part of a tile that never moves on its own, for `batchStill`. */
function still<T extends THREE.Object3D>(o: T): T {
  o.userData.still = true;
  return o;
}

/** Tiles whose still parts are merged: none of them moves, falls or hides as a whole. */
const STILL_TILES = new Set<Tile>([Tile.Floor, Tile.Goal, Tile.SoftSwitch, Tile.HeavySwitch, Tile.ExtraHeavy, Tile.Lava, Tile.Ash]);

/** What a material draws like, so pieces with equal but separate materials can share one merged mesh. */
function materialLook(mat: THREE.Material): string {
  // A material with its own shader code, or one something changes by itself later, stays on its own.
  if (mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || mat.userData.own) return mat.uuid;
  const m = mat as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial & { flatShading?: boolean };
  const tex = (t: THREE.Texture | null | undefined) => t?.uuid ?? '-';
  return [
    mat.type, m.color?.getHexString(), m.roughness, m.metalness, m.emissive?.getHexString(), m.emissiveIntensity,
    tex(m.map), tex(m.normalMap), tex(m.roughnessMap), tex(m.emissiveMap), tex(m.alphaMap), tex(m.aoMap),
    mat.vertexColors, mat.side, m.flatShading, mat.opacity, mat.depthWrite, mat.userData.keptBetweenLevels ?? '',
  ].join(',');
}

/** The attributes a geometry has, which must match for geometries to merge. */
function geometryShape(geo: THREE.BufferGeometry): string {
  const attrs = Object.entries(geo.attributes).map(([k, a]) => `${k}${a.itemSize}${a.normalized ? 'n' : ''}`).sort();
  return `${geo.index ? 'i' : 'n'}:${attrs.join(' ')}`;
}

function box(
  w: number,
  h: number,
  d: number,
  color: number,
  opts: THREE.MeshStandardMaterialParameters = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts }),
  );
  mesh.receiveShadow = true;
  mesh.castShadow = !opts.transparent;
  return mesh;
}

/** A glass tube's trim by default: a deep toy blue, darker than the blue switch color so the two don't read alike. */
const TUBE_TRIM = 0x2457c5;

/**
 * One tile of glass tube, running east-west (axis 0) or north-south (1): panels in the `trim` color all
 * round (roof, floor, sides), each with a square glass window, a squared profile, thick blue edges along its length, and a blue frame round each
 * open end (`startEnd`, `endEnd`; none where the tube continues into the next tile). It needs no ground
 * under it, so a run of tubes can bridge a gap. It clears the cube (0.98 wide and tall) on every side.
 */
function makeTube(axis: number, plastic: boolean, startEnd: boolean, endEnd: boolean, trim = TUBE_TRIM): THREE.Object3D {
  const g = new THREE.Group();
  const [half, height, edge, pane, panel] = [0.53, 1.18, 0.11, 0.025, 0.05];
  const glass = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
  // Built along x, then turned for a north-south tube.
  const pivot = new THREE.Group();
  pivot.rotation.y = axis === 1 ? -Math.PI / 2 : 0; // the start end (-x) to the north, where `back` looks
  g.add(pivot);
  const glassBox = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glass);
    m.castShadow = false;
    m.renderOrder = 2;
    m.position.set(x, y, z);
    pivot.add(m);
  };
  // The blue parts' materials, so the tube can fade to clear glass while the block is inside it.
  const panels: THREE.MeshStandardMaterial[] = [];
  g.userData.panels = panels;
  const part = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = plastic ? rounded(w, h, d, trim, Math.min(w, h, d) * 0.3, { roughness: 0.3 }) : box(w, h, d, trim, { roughness: 0.5 });
    m.position.set(x, y, z);
    panels.push(m.material as THREE.MeshStandardMaterial);
    pivot.add(m);
  };
  // Roof, floor and both sides are blue plastic panels, each with a square glass window, so the cube
  // shows from every side; the floor carries the block where there's no ground.
  const win = 0.46;
  const end = 0.5 - win / 2;
  for (const y of [height, -panel / 2]) {
    const side = half - win / 2;
    for (const s of [-1, 1]) part(1, panel, side, 0, y, s * (win / 2 + side / 2));
    for (const s of [-1, 1]) part(end, panel, win, s * (win / 2 + end / 2), y, 0);
    glassBox(win, pane, win, 0, y, 0);
  }
  for (const z of [-half, half]) {
    const mid = height / 2;
    const band = (height - win) / 2;
    for (const y of [band / 2, height - band / 2]) part(1, band, panel, 0, y, z);
    for (const s of [-1, 1]) part(end, win, panel, s * (win / 2 + end / 2), mid, z);
    glassBox(win, win, pane, 0, mid, z);
  }
  // Thick edges along the length: two along the roof, two along the floor.
  for (const s of [-1, 1]) for (const y of [-edge / 2, height]) part(1, edge, edge, 0, y, s * half);
  // A frame round each open end.
  for (const [open, ex] of [[startEnd, -0.5 + edge / 2], [endEnd, 0.5 - edge / 2]] as const) {
    if (!open) continue;
    for (const s of [-1, 1]) part(edge, height + edge, edge, ex, height / 2, s * half);
    for (const y of [-edge / 2, height]) part(edge, edge, 2 * half + edge, ex, y, 0);
  }
  return g;
}

/** Bamboo for Coral Cay's tubes: dry golden canes, greener ones, darker nodes, and coir rope lashings. */
const BAMBOO = { cane: 0xc9b25c, green: 0xa9ad55, node: 0x8a7433, rope: 0x7b5a37 };

/**
 * Coral Cay's tube (2026-11-29): the glass tube's shape and clearances, built of bamboo. Each side is a wall of
 * close-packed canes with a small window in the middle of the tile (the user: "the bamboo should be a bit
 * thicker too on the sides, with little windows on the sides"); a slatted cane floor carries the block where
 * there's no ground, and three canes roof it, so the block shows from above. A heavier lashed frame rings each
 * open end (`startEnd`, `endEnd`), so the mouths read from afar. Each tile's canes merge into one mesh per
 * material; the materials are listed as `panels`, to fade while the block is inside, like the glass tube's.
 */
function makeBambooTube(axis: number, startEnd: boolean, endEnd: boolean): THREE.Object3D {
  const g = new THREE.Group();
  const [half, height] = [0.53, 1.18];
  const pivot = new THREE.Group();
  pivot.rotation.y = axis === 1 ? -Math.PI / 2 : 0; // the start end (-x) to the north, where `back` looks
  g.add(pivot);
  const mat = (color: number, roughness: number) => new THREE.MeshStandardMaterial({ color, roughness });
  const mats = { cane: mat(BAMBOO.cane, 0.55), green: mat(BAMBOO.green, 0.6), node: mat(BAMBOO.node, 0.7), rope: mat(BAMBOO.rope, 0.95) };
  g.userData.panels = Object.values(mats);
  const parts: Record<keyof typeof mats, THREE.BufferGeometry[]> = { cane: [], green: [], node: [], rope: [] };
  // A cane of radius r and length len, centred at (x, y, z), along x, y or z.
  const piece = (m: keyof typeof mats, r: number, len: number, dir: 'x' | 'y' | 'z', x: number, y: number, z: number) => {
    const geo = new THREE.CylinderGeometry(r, r, len, 8);
    if (dir === 'x') geo.rotateZ(Math.PI / 2);
    if (dir === 'z') geo.rotateX(Math.PI / 2);
    parts[m].push(geo.translate(x, y, z));
  };
  // A cane along the tube from x0 to x1, with a node at each listed x inside it.
  const along = (m: keyof typeof mats, r: number, y: number, z: number, x0 = -0.5, x1 = 0.5, nodes = [-0.25, 0.25]) => {
    piece(m, r, x1 - x0, 'x', (x0 + x1) / 2, y, z);
    for (const x of nodes) if (x > x0 + 0.03 && x < x1 - 0.03) piece('node', r * 1.15, 0.035, 'x', x, y, z);
  };
  // The sides: nine canes stacked from floor to roof, the middle three cut for a window.
  const win = { x: 0.2, lo: 3, hi: 5 };
  const canes = 9;
  for (const s of [-1, 1]) {
    for (let i = 0; i < canes; i++) {
      const y = (height * i) / (canes - 1);
      const m = i % 3 === 1 ? 'green' : 'cane';
      const z = s * (half - 0.01);
      if (i >= win.lo && i <= win.hi) {
        along(m, 0.072, y, z, -0.5, -win.x, [-0.38]);
        along(m, 0.072, y, z, win.x, 0.5, [0.38]);
      } else along(m, 0.072, y, z, -0.5, 0.5, [-0.38, 0.38]);
    }
    // The window's frame: an upright on each side of it, tied top and bottom.
    const [lo, hi] = [(height * (win.lo - 1)) / (canes - 1), (height * (win.hi + 1)) / (canes - 1)];
    for (const x of [-win.x - 0.02, win.x + 0.02]) {
      piece('node', 0.05, hi - lo, 'y', x, (lo + hi) / 2, s * (half + 0.03));
      for (const y of [lo, hi]) piece('rope', 0.062, 0.06, 'y', x, y, s * (half + 0.03));
    }
  }
  // The floor's slats and the roof's canes.
  for (const [i, z] of [-0.36, -0.18, 0, 0.18, 0.36].entries()) along(i % 2 ? 'green' : 'cane', 0.06, -0.01, z);
  for (const [i, z] of [-0.26, 0, 0.26].entries()) along(i % 2 ? 'cane' : 'green', 0.06, height, z);
  // A lashed frame round each open end: two uprights and a crossbar above and below, roped at the corners.
  for (const [open, x] of [[startEnd, -0.5 + 0.08], [endEnd, 0.5 - 0.08]] as const) {
    if (!open) continue;
    const r = 0.085;
    for (const s of [-1, 1]) piece('cane', r, height + 2 * r, 'y', x, height / 2, s * (half + 0.02));
    for (const y of [0, height]) piece('cane', r, 2 * half + 2 * r, 'z', x, y, 0);
    for (const s of [-1, 1]) for (const y of [0, height]) piece('rope', r * 1.3, 0.08, 'x', x, y, s * (half + 0.02));
  }
  for (const [k, list] of Object.entries(parts) as [keyof typeof mats, THREE.BufferGeometry[]][]) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list)!, mats[k]);
    for (const geo of list) geo.dispose();
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    pivot.add(mesh);
  }
  return g;
}

/**
 * A small padlock standing upright, facing +z: a body in a switch color with a dark keyhole, and a
 * pale metal shackle. `fading` gives it materials that can fade out.
 */
function makePadlock(color: number, fading = false): THREE.Object3D {
  const g = new THREE.Group();
  const opts = fading ? { transparent: true, depthWrite: false } : {};
  const body = rounded(0.3, 0.24, 0.1, color, 0.03, { roughness: 0.5, ...opts });
  body.position.y = 0.12;
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 14), new THREE.MeshStandardMaterial({ color: rimColor(color, 0.3), roughness: 0.8, ...opts }));
  hole.rotation.x = Math.PI / 2;
  hole.position.set(0, 0.14, 0.05);
  const slot = box(0.022, 0.06, 0.02, rimColor(color, 0.3), opts);
  slot.position.set(0, 0.095, 0.05);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.026, 8, 20, Math.PI), new THREE.MeshStandardMaterial({ color: COLORS.lockMetal, roughness: 0.35, metalness: 0.3, ...opts }));
  shackle.position.y = 0.24;
  g.add(body, hole, slot, shackle);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = !fading;
  });
  return g;
}

/** A box with rounded edges, which catch the light the way molded plastic does. */
function rounded(
  w: number,
  h: number,
  d: number,
  color: number,
  radius: number,
  opts: THREE.MeshStandardMaterialParameters = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new RoundedBoxGeometry(w, h, d, 3, radius),
    new THREE.MeshStandardMaterial({ color, roughness: 0.3, ...opts }),
  );
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

const pegGeometry = new THREE.CylinderGeometry(0.05, 0.055, 0.03, 14);

/** Turns a +x-pointing belt top to face each grid direction ("up" is -z). */
const BELT_ROTATION: Record<Dir, number> = { right: 0, up: Math.PI / 2, left: Math.PI, down: -Math.PI / 2 };

/** A bold flat ">" pointing +x, sitting on the belt surface. */
function makeChevron(color: number): THREE.Object3D {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5 });
  g.userData.mat = mat;
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.035, 0.11), mat);
    arm.rotation.y = side * Math.PI / 4;
    arm.position.set(0, 0.018, side * 0.13);
    g.add(arm);
  }
  return g;
}

/** A flat arrow pointing +x for launch pads: a short shaft and a broad head. */
function arrowGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.3, -0.07);
  s.lineTo(0.02, -0.07);
  s.lineTo(0.02, -0.2);
  s.lineTo(0.32, 0);
  s.lineTo(0.02, 0.2);
  s.lineTo(0.02, 0.07);
  s.lineTo(-0.3, 0.07);
  s.closePath();
  const geom = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
  // The shape is drawn in x/y; lay it flat on the tile with its point still toward +x.
  geom.rotateX(-Math.PI / 2);
  return geom;
}

/** Four corner brackets on a tile a flight (or a flip) can land on, in the pads' wind colour by default. */
function makeLandingMark(color: number = COLORS.mark): THREE.Object3D {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color });
  const len = 0.26;
  const w = 0.075;
  const edge = 0.44 - w / 2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (const along of ['x', 'z'] as const) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(along === 'x' ? len : w, 0.014, along === 'x' ? w : len), mat);
        const inset = (len - w) / 2;
        arm.position.set(sx * (edge - (along === 'x' ? inset : 0)), 0.012, sz * (edge - (along === 'z' ? inset : 0)));
        g.add(arm);
      }
    }
  }
  return g;
}

/**
 * A pushable stone (stand-in look for the lab): a chamfered stone block square to the grid, a little
 * narrower than a tile and lower than the player's block (the user's calls, 2026-11-27: square, not a round
 * boulder; aligned with the tiles, not skewed; a bit bigger).
 */
const STONE_COLOR = 0x8d877d;
const STONE_SIZE = 0.9;
const STONE_HEIGHT = 0.7;
const STONE_Y = STONE_HEIGHT / 2;
/**
 * How far a stone resting on a held switch sinks into it, pressing it down (the user, 2026-12-21: "make the
 * stone sink into the switch instead", over a colored collar round its foot), so a stone holding walls from
 * out of reach reads as a weight on a switch.
 */
const STONE_SINK = 0.18;
const NUDGE_MS = 300;
const NUDGE_TOUCH = 0.3;
const NUDGE_LEAN = 0.2;
const STONE_FALL_MS = 800;
/** A stone lodged in the water sits with its top just above the water, flush with the floor. */
const LODGED_Y = 0.03 - STONE_HEIGHT / 2;
const LODGE_MS = 220;
/** A stream draining or filling, as quick as a wall so it never holds up a roll for long, and a block burning. */
const LAVA_MS = 200;
/** A cut source's lava sinking into its basin, once its stream has drained. */
const VENT_SINK_MS = 600;
const BURN_MS = 450;
/** A block burning up on the board, partly over lava: charring, then crumbling away (`makeCrumbs`). */
const BURN_CRUMBLE_MS = 1100;
/** Water (Tide Lab): how fast the streaks drift and eddies turn, a ride's pace and rocking, the resisting lean. */
const STREAM_SLOW_MS = 2600;
const STREAM_FAST_MS = 1500;
const EDDY_MS = 3600;
const RIDE_MS_PER_TILE = 120;
/** How long the rapids take to fade once a ride ends. */
const RAPIDS_FADE_S = 0.25;
/** A hurried stone's ride, and then its sinking in, each take at most this: both fit inside one roll. */
const STONE_RUSH_MS = 75;
const RIDE_PITCH = 0.045;
const RIDE_ROLL = 0.032;
const RIDE_BOB = 0.03;
/** The water's top, a little under the banks, so a current reads as a channel. */
const WATER_TOP = -0.05;
const SPRING_STONE = 0x56636a;
const WATER_BODY = new THREE.BoxGeometry(1.0, 0.22, 1.0);
const WATER_SURFACE = new THREE.PlaneGeometry(1.0, 1.0);
/** Swirls are discs, not squares, so nothing square turns with them (the user saw a dark rectangle rotating in the stream). */
const EDDY_SWIRL = new THREE.CircleGeometry(0.48, 40);
const SPRING_SWIRL = new THREE.CircleGeometry(0.3, 32);
const SHEET_OFFSET = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
/**
 * A sluice's posts: plates centred on the tile's sides, thin enough (0.014) to fit between a block's side
 * (0.49 from its centre) and the next tile's block (0.51), deep along the flow, their tops a little over the gate.
 */
const SLUICE_POST_T = 0.014;
const SLUICE_POST_D = 0.2;
const SLUICE_POST_TOP = 0.94;
/** A low arch's pipe: the roof's underside (just over a lying block), its thickness, length along the flow, inside. */
const PIPE_SPRING = 1.06;
const PIPE_ROOF = 0.16;
const PIPE_LEN = 0.96;
const PIPE_INSIDE = new THREE.MeshStandardMaterial({ color: 0x3c464b, roughness: 0.9, side: THREE.BackSide });
const PIPE_INSIDE_FRONT = new THREE.MeshStandardMaterial({ color: 0x353e43, roughness: 0.9 });
/** The dark band round each open end; the side windows' size, bottom and centres along the flow. */
const PIPE_BAND = 0.08;
const PIPE_WINDOW = 0.13;
const PIPE_WINDOW_Y = 0.52;
const PIPE_WINDOWS_Z = [-0.2, 0.2];
/** A spring's spill across its lowered rim: nearly the basin's width. */
const SPRING_SPILL = 0.58;
/**
 * The banks of a current where it has no ground beside it (the user, 2026-11-27: "have an edge border
 * that kind of shows that there is a sort of river/stream on the bridge"): a stone lip along each open
 * side, level with the floor and as deep as the water, and round fillets where a current bends, so a
 * whirlpool's ring reads as water going round.
 */
const BANK_WIDTH = 0.1;
const BANK_TOP = -0.01;
const BANK_BOTTOM = WATER_TOP - 0.22;
const BANK_OUT = 0.505;
const BANK_FILLET = 0.28;
const BANK_STONE = 0x6f7d84;
const PIPE_OUTSIDE = new THREE.MeshStandardMaterial({ color: BANK_STONE, roughness: 0.55 });
let BANK_FILLET_GEOMETRY: THREE.ExtrudeGeometry | null = null;
/** One bank material per color, made fresh with the stream's for each level. */
let BANK_MATS = new Map<number, THREE.MeshStandardMaterial>();
/** Double-sided: the fillets are mirrored into each corner, which turns some of them inside out. */
const bankMaterial = (color: number): THREE.MeshStandardMaterial => {
  let m = BANK_MATS.get(color);
  if (!m) BANK_MATS.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: color === BANK_STONE ? 0.55 : 0.85, side: THREE.DoubleSide })));
  return m;
};

/**
 * One water tile's banks: `shore(dx, dz)` is the color of that side's bank, or null for none; `corner(sx,
 * sz)` the color of the diagonal cell, or null where it's water too. An east or west bank stops short of a
 * north or south one, so two colors never share a corner. A tile banked on two neighbouring sides rounds
 * the inside of that corner, in the color of the side that isn't open sky if one is; where a current wraps
 * round a corner of something (a whirlpool's centre) a small post in its color closes the inside corner.
 */
function waterBanks(
  shore: (dx: number, dz: number) => number | null,
  corner: (sx: number, sz: number) => number | null,
  material: (color: number) => THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const height = BANK_TOP - BANK_BOTTOM;
  const y = (BANK_TOP + BANK_BOTTOM) / 2;
  const inner = 0.5 - BANK_WIDTH;
  if (!BANK_FILLET_GEOMETRY) {
    // A fillet in its corner's frame: u and v run in from the outer corner; the square [W, W+r]² minus a
    // quarter disc of radius r centred at its far corner.
    const [w, r] = [BANK_WIDTH, BANK_FILLET];
    const shape = new THREE.Shape();
    shape.moveTo(w, w);
    shape.lineTo(w + r, w);
    shape.absarc(w + r, w + r, r, -Math.PI / 2, -Math.PI, true);
    shape.lineTo(w, w);
    BANK_FILLET_GEOMETRY = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 10 });
    BANK_FILLET_GEOMETRY.rotateX(Math.PI / 2);
    BANK_FILLET_GEOMETRY.translate(0, BANK_TOP, 0);
  }
  const slab = (x0: number, x1: number, z0: number, z1: number, color: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, height, z1 - z0), material(color));
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.receiveShadow = true;
    g.add(m);
  };
  const [n, s, w, e] = [shore(0, -1), shore(0, 1), shore(-1, 0), shore(1, 0)];
  // North and south run the whole side, out past the corner where a west or east bank meets them.
  const xs = (lo: number | null, hi: number | null): [number, number] => [lo !== null ? -BANK_OUT : -0.5, hi !== null ? BANK_OUT : 0.5];
  if (n !== null) slab(...xs(w, e), -BANK_OUT, -inner, n);
  if (s !== null) slab(...xs(w, e), inner, BANK_OUT, s);
  const zs: [number, number] = [n !== null ? -inner : -0.5, s !== null ? inner : 0.5];
  if (w !== null) slab(-BANK_OUT, -inner, ...zs, w);
  if (e !== null) slab(inner, BANK_OUT, ...zs, e);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const a = sx > 0 ? e : w;
    const b = sz > 0 ? s : n;
    if (a !== null && b !== null) {
      // Map the fillet's (u, v) frame onto this corner: x = sx·(0.5 − u), z = sz·(0.5 − v).
      const m = new THREE.Mesh(BANK_FILLET_GEOMETRY, material(b === BANK_STONE ? a : b));
      m.scale.set(-sx, 1, -sz);
      m.position.set(sx * 0.5, 0, sz * 0.5);
      m.receiveShadow = true;
      g.add(m);
    } else if (a === null && b === null) {
      const c = corner(sx, sz);
      if (c !== null && shore(sx, 0) === null && shore(0, sz) === null && corner(sx, 0) === null && corner(0, sz) === null) {
        slab(...(sx > 0 ? [inner, 0.5] : [-0.5, -inner]) as [number, number], ...(sz > 0 ? [inner, 0.5] : [-0.5, -inner]) as [number, number], c);
      }
    }
  }
  return g;
}
/** A falling sheet hanging from a tile's edge: local x runs down it, alpha fades to nothing at the bottom. */
const WATERFALL = (() => {
  const g = new THREE.PlaneGeometry(2.6, 1.0, 6, 1);
  g.rotateZ(-Math.PI / 2);
  g.translate(0, -1.3, 0);
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const down = -pos.getY(i) / 2.6;
    colors.set([1, 1, 1, Math.max(1 - down * 1.15, 0)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  return g;
})();

/** Soft pale streaks along +x on a clear canvas, tiling seamlessly both ways. */
function streakTexture(seed: number, count: number, alpha: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  let r = seed;
  const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    const [x, y, len, w, a] = [rand() * 128, rand() * 128, 18 + rand() * 46, 1 + rand() * 2.2, alpha * (0.35 + rand() * 0.65)];
    for (const ox of [-128, 0, 128]) {
      for (const oy of [-128, 0, 128]) {
        const grad = ctx.createLinearGradient(x + ox, 0, x + ox + len, 0);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, `rgba(255,255,255,${a})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(x + ox + len / 2, y + oy + Math.sin(x) * 2, len / 2, w, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** An eddy's swirl: pale spiral arms on a clear canvas. */
function swirlTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.lineCap = 'round';
  for (let arm = 0; arm < 3; arm++) {
    ctx.beginPath();
    for (let k = 0; k <= 40; k++) {
      const a = arm * ((Math.PI * 2) / 3) + k * 0.12;
      const rr = 8 + k * 1.25;
      const [x, y] = [64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr];
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  return new THREE.CanvasTexture(c);
}

/** The stream's shared materials: one set for every water tile, so the streaks drift in step. */
let STREAM: {
  body: THREE.MeshStandardMaterial;
  surface: THREE.MeshStandardMaterial;
  slow: THREE.MeshBasicMaterial;
  fast: THREE.MeshBasicMaterial;
  swirl: THREE.MeshBasicMaterial;
  fall: THREE.MeshBasicMaterial;
  fallBody: THREE.MeshBasicMaterial;
} | null = null;
let STREAK_MAPS: { slow: THREE.CanvasTexture; fast: THREE.CanvasTexture; swirl: THREE.CanvasTexture } | null = null;
/**
 * Made fresh for each level (the level's fades and layer alpha adjust its materials), from textures made
 * once; `resetStream` drops the last level's set.
 */
function streamMaterials(): NonNullable<typeof STREAM> {
  if (STREAM) return STREAM;
  STREAK_MAPS ??= { slow: streakTexture(7, 26, 0.3), fast: streakTexture(91, 14, 0.5), swirl: swirlTexture() };
  const { slow: slowMap, fast: fastMap } = STREAK_MAPS;
  STREAM = {
    body: new THREE.MeshStandardMaterial({ color: 0x2aa6bd, roughness: 0.18, metalness: 0.05 }),
    surface: new THREE.MeshStandardMaterial({ color: 0x5fd0de, roughness: 0.15, transparent: true, opacity: 0.9 }),
    // The streaks lie a hair over the water's top: pulled toward the camera in depth too, so they can't
    // fight it at a distance as the view turns.
    slow: new THREE.MeshBasicMaterial({ map: slowMap, transparent: true, depthWrite: false, color: 0xe8fbff, ...SHEET_OFFSET }),
    fast: new THREE.MeshBasicMaterial({ map: fastMap, transparent: true, depthWrite: false, ...SHEET_OFFSET }),
    swirl: new THREE.MeshBasicMaterial({ map: STREAK_MAPS.swirl, transparent: true, depthWrite: false, ...SHEET_OFFSET }),
    fall: new THREE.MeshBasicMaterial({ map: fastMap, transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide }),
    fallBody: new THREE.MeshBasicMaterial({ color: 0x3bb4c8, transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, opacity: 0.85 }),
  };
  return STREAM;
}

function resetStream(): void {
  STREAM = null;
  BANK_MATS = new Map();
}

interface FoamParts {
  crest: THREE.Mesh[];
  spray: THREE.Mesh[];
  rings: THREE.Mesh[];
  wake: THREE.Mesh[];
}

/**
 * Foam where a current fights a block: a crest of white lumps along the block's upstream face, spray
 * droplets hopping off it, and rings drifting past both sides. Built once and moved to wherever it's needed.
 */
function makeFoam(): THREE.Group {
  const g = new THREE.Group();
  const white = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
  const lump = new THREE.SphereGeometry(0.085, 8, 6);
  // Two rows of lumps along the face: the water heaping up where it meets the block.
  const crest = [...Array(14).keys()].map((i) => {
    const m = new THREE.Mesh(lump, white());
    const row = i % 2;
    m.position.set(-0.56 - row * 0.12, 0.02, -0.44 + Math.floor(i / 2) * 0.147 + row * 0.07);
    g.add(m);
    return m;
  });
  const drop = new THREE.SphereGeometry(0.03, 6, 4);
  const spray = [...Array(6).keys()].map((i) => {
    const m = new THREE.Mesh(drop, white());
    m.userData.z = -0.36 + i * 0.145;
    g.add(m);
    return m;
  });
  const ring = new THREE.RingGeometry(0.06, 0.11, 16);
  const rings = [...Array(8).keys()].map(() => {
    const m = new THREE.Mesh(ring, white());
    m.rotation.x = -Math.PI / 2;
    g.add(m);
    return m;
  });
  // Wake rings shed from the block's downstream face, spreading as they drift off.
  const wake = [...Array(6).keys()].map(() => {
    const m = new THREE.Mesh(ring, white());
    m.rotation.x = -Math.PI / 2;
    g.add(m);
    return m;
  });
  g.userData = { crest, spray, rings, wake } satisfies FoamParts;
  g.visible = false;
  return g;
}

/** The direction from one cell to the next one along a path. */
function dirBetween(a: { x: number; y: number }, b: { x: number; y: number }): Dir {
  return b.x > a.x ? 'right' : b.x < a.x ? 'left' : b.y > a.y ? 'down' : 'up';
}


function makeStoneGeometry(): THREE.BufferGeometry {
  return new RoundedBoxGeometry(STONE_SIZE, STONE_HEIGHT, STONE_SIZE, 1, 0.07);
}

/** Centre of the block's mesh for a grid position. */
function blockPosition(b: Block): THREE.Vector3 {
  const half = (blockLength(b) - 1) / 2;
  if (b.o === 'S') return new THREE.Vector3(b.x, blockLength(b) / 2, b.y);
  if (b.o === 'X') return new THREE.Vector3(b.x + half, 0.5, b.y);
  return new THREE.Vector3(b.x, 0.5, b.y + half);
}

/** A darker shade of a color: the rim that keeps a mechanic readable on any floor. */
/**
 * A raised stone wall, with a thin line of its switch's color set in the ground around it. When it
 * sinks, its top stays flush with the ground inside that line.
 */
/**
 * The Hollow Deep's walls: an iron gate in a heavy stone frame (look session 2026-11-24). Raised, four
 * stone corner posts carry a lintel ring in the wall's color, with dense iron bars on every side, so it
 * reads as blocked from any view while still showing what's behind. Sunk, an iron grate lies flush in the
 * floor inside the usual colored edge.
 */
function makeGate(color: number, stone: WallStone, iron: number): { frame: THREE.Object3D; pillar: THREE.Object3D } {
  const frame = new THREE.Group();
  const [outer, bar] = [WALL_WIDTH + 0.08, 0.05];
  for (const [dx, dz, w, d] of [[0, -outer / 2 + bar / 2, outer, bar], [0, outer / 2 - bar / 2, outer, bar], [-outer / 2 + bar / 2, 0, bar, outer - 2 * bar], [outer / 2 - bar / 2, 0, bar, outer - 2 * bar]]) {
    const edge = box(w, WALL_FLUSH + 0.006, d, color, { roughness: 0.6 });
    edge.position.set(dx, (WALL_FLUSH + 0.006) / 2, dz);
    edge.castShadow = false;
    frame.add(edge);
  }
  const ironMat = new THREE.MeshStandardMaterial({ color: iron, roughness: 0.55, metalness: 0.5 });
  // The sunk grate: crossing iron bars over a dark slot.
  const slot = box(WALL_WIDTH - 0.04, WALL_FLUSH, WALL_WIDTH - 0.04, 0x15191b, { roughness: 1 });
  slot.position.y = WALL_FLUSH / 2;
  frame.add(slot);
  for (let k = -2; k <= 2; k++) {
    for (const along of [0, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(along ? 0.05 : WALL_WIDTH - 0.08, 0.025, along ? WALL_WIDTH - 0.08 : 0.05), ironMat);
      b.position.set(along ? k * 0.16 : 0, WALL_FLUSH + 0.004, along ? 0 : k * 0.16);
      frame.add(b);
    }
  }
  const pillar = new THREE.Group();
  const post = 0.2;
  const lintel = 0.2;
  const h = WALL_HEIGHT;
  const half = WALL_WIDTH / 2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = stoneBox(post, h - lintel, post, stone);
      p.position.set(sx * (half - post / 2), (h - lintel) / 2, sz * (half - post / 2));
      pillar.add(p);
    }
  }
  // The lintel ring in the wall's color, with a darker rim under it.
  const ringMat = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
  for (const [dx, dz, w, d] of [[0, -half + post / 2, WALL_WIDTH, post], [0, half - post / 2, WALL_WIDTH, post], [-half + post / 2, 0, post, WALL_WIDTH - 2 * post], [half - post / 2, 0, post, WALL_WIDTH - 2 * post]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(w, lintel, d), ringMat);
    r.position.set(dx, h - lintel / 2, dz);
    r.castShadow = true;
    pillar.add(r);
  }
  // Dense bars on all four sides, with a cross rail halfway up.
  const span = WALL_WIDTH - 2 * post;
  const bars = 5;
  for (const side of [0, 1, 2, 3]) {
    const alongX = side < 2;
    const off = (side % 2 ? 1 : -1) * (half - post / 2);
    for (let k = 0; k < bars; k++) {
      const t = -span / 2 + ((k + 0.5) / bars) * span;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, h - lintel, 6), ironMat);
      b.position.set(alongX ? t : off, (h - lintel) / 2, alongX ? off : t);
      b.castShadow = true;
      pillar.add(b);
    }
    for (const y of [0.12, (h - lintel) * 0.55]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(alongX ? span : 0.05, 0.05, alongX ? 0.05 : span), ironMat);
      rail.position.set(alongX ? 0 : off, y, alongX ? off : 0);
      pillar.add(rail);
    }
  }
  return { frame, pillar };
}

function makeWall(color: number, stone: WallStone): { frame: THREE.Object3D; pillar: THREE.Object3D } {
  const frame = new THREE.Group();
  const [outer, bar] = [WALL_WIDTH + 0.08, 0.05];
  for (const [dx, dz, w, d] of [[0, -outer / 2 + bar / 2, outer, bar], [0, outer / 2 - bar / 2, outer, bar], [-outer / 2 + bar / 2, 0, bar, outer - 2 * bar], [outer / 2 - bar / 2, 0, bar, outer - 2 * bar]]) {
    const edge = box(w, WALL_FLUSH + 0.006, d, color, { roughness: 0.6 });
    edge.position.set(dx, (WALL_FLUSH + 0.006) / 2, dz);
    edge.castShadow = false;
    frame.add(edge);
  }
  // The same top twice: in the floor, flush with the ground, and on the pillar that rises over it.
  frame.add(wallTop(WALL_FLUSH, 0, stone, false));
  const pillar = new THREE.Group();
  const shoulder = WALL_HEIGHT - WALL_NOTCH;
  const body = stoneBox(WALL_WIDTH, shoulder, WALL_WIDTH, stone);
  body.position.y = shoulder / 2;
  pillar.add(body, wallTop(WALL_NOTCH, shoulder, stone, true));
  return { frame, pillar };
}

/**
 * Walls that never move: plain low blocks of stone joined into one mass, with one layer of soil under
 * the island's edge. In a snowy world their tops are only dusted, so a maze still reads from above.
 */
function makeLowWalls(cells: { x: number; y: number; edge: boolean }[], theme: Theme): THREE.Object3D {
  const stone = wallStone(theme);
  const merged = (parts: THREE.BufferGeometry[], material: THREE.Material) => {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    parts.forEach((p) => p.dispose());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const g = new THREE.Group();
  g.add(merged(cells.map(({ x, y }) => stoneGeometry(1, LOW_WALL_HEIGHT, 1).translate(x, LOW_WALL_HEIGHT / 2, y)), new THREE.MeshStandardMaterial({ map: stoneMap(stone), roughness: stone.studs !== undefined ? 0.32 : 0.95 })));
  if (stone.snow !== undefined) {
    const top = (x: number, y: number) => {
      const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(x, LOW_WALL_HEIGHT + 0.002, y);
      // Each cell takes its own quarter of the texture, so the dusting doesn't repeat tile to tile.
      const uv = plane.attributes.uv;
      const [u, v] = [(Math.abs(x) % 2) / 2, (Math.abs(y) % 2) / 2];
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u + uv.getX(i) / 2, v + uv.getY(i) / 2);
      return plane;
    };
    g.add(merged(cells.map(({ x, y }) => top(x, y)), new THREE.MeshStandardMaterial({ map: dustedMap(stone), roughness: 0.95 })));
  }
  if (stone.style === 'basalt') {
    const top = (x: number, y: number) => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(x, LOW_WALL_HEIGHT + 0.002, y);
    g.add(merged(cells.map(({ x, y }) => top(x, y)), new THREE.MeshStandardMaterial({ map: basaltEndMap(stone), roughness: 0.95 })));
  }
  if (stone.studs !== undefined) {
    // Four studs a cell, as on a building brick.
    const studs = cells.flatMap(({ x, y }) => [-0.25, 0.25].flatMap((dx) => [-0.25, 0.25].map((dz) => STUD.clone().translate(x + dx, LOW_WALL_HEIGHT + STUD_H / 2, y + dz))));
    g.add(merged(studs, new THREE.MeshStandardMaterial({ color: stone.studs, roughness: 0.3 })));
  }
  const edges = cells.filter((c) => c.edge);
  if (edges.length) {
    const soil = new THREE.MeshStandardMaterial({ color: theme.earth.soil, roughness: 0.85 });
    g.add(merged(edges.map(({ x, y }) => new THREE.BoxGeometry(0.9, 0.63, 0.9).translate(x, -0.31, y)), soil));
  }
  return g;
}

/**
 * The top of a wall: a darker deck between four notched corners `height` tall, starting at `y`.
 * A raised top in a snowy world holds snow on its deck and corners.
 */
function wallTop(height: number, y: number, stone: WallStone, raised: boolean): THREE.Object3D {
  const top = new THREE.Group();
  const deck = stoneBox(WALL_WIDTH, WALL_FLUSH / 2, WALL_WIDTH, stone, stone.deck);
  deck.position.y = y + WALL_FLUSH / 4;
  top.add(deck);
  const snow = raised ? stone.snow : undefined;
  if (snow !== undefined) {
    const drift = box(WALL_WIDTH - 0.04, 0.05, WALL_WIDTH - 0.04, snow, { roughness: 1 });
    drift.position.y = y + 0.025;
    top.add(drift);
  }
  const offset = WALL_WIDTH / 2 - WALL_MERLON / 2;
  for (const [dx, dz] of [[-offset, -offset], [offset, -offset], [-offset, offset], [offset, offset]]) {
    const merlon = stoneBox(WALL_MERLON, height, WALL_MERLON, stone);
    merlon.position.set(dx, y + height / 2, dz);
    top.add(merlon);
    if (snow !== undefined) {
      const cap = box(WALL_MERLON + 0.02, 0.045, WALL_MERLON + 0.02, snow, { roughness: 1 });
      cap.position.set(dx, y + height + 0.0225, dz);
      top.add(cap);
    }
    // A plastic brick's stud on each corner, only on a raised wall: a sunk one has to read as floor.
    if (raised && stone.studs !== undefined) top.add(stud(stone.studs, dx, y + height, dz));
  }
  return top;
}

/** A building brick's stud standing on a surface at height `y`. */
function stud(color: number, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(STUD, new THREE.MeshStandardMaterial({ color, roughness: 0.3 }));
  mesh.position.set(x, y + STUD_H / 2, z);
  mesh.castShadow = true;
  return mesh;
}
const STUD_H = 0.06;
const STUD = new THREE.CylinderGeometry(0.075, 0.075, STUD_H, 16);

/** One texture's worth of wall, in tiles: two bricks long and four courses high. */
const BRICK_TILE = 0.8;
/** First Glade's walls, and any world that hasn't chosen its own stone. */
const BRICK: WallStone = {
  style: 'brick',
  shades: ['#8f8574', '#857b6b', '#7a7263', '#97897a', '#8a7a68', '#807a6e'],
  mortar: '#5d5548',
  deck: WALL_DECK_TINT,
};
const wallStone = (theme: Theme): WallStone => theme.wall ?? BRICK;
/** Made once per stone and shared by every wall. */
const stoneMaps = new Map<WallStone, THREE.CanvasTexture>();
const dustedMaps = new Map<WallStone, THREE.CanvasTexture>();

function stoneMap(stone: WallStone): THREE.CanvasTexture {
  let map = stoneMaps.get(stone);
  if (!map) stoneMaps.set(stone, (map = canvasMap(stone.style === 'ashlar' ? ashlarCanvas(stone) : stone.style === 'timber' ? timberCanvas(stone) : stone.style === 'basalt' ? basaltCanvas(stone) : stone.style === 'shoring' ? shoringCanvas(stone) : stone.style === 'veined' ? veinedCanvas(stone) : brickCanvas(stone), true)));
  return map;
}

/** The stone's texture under a dusting of snow: drifts in some joints and a few patches, never a full cover. */
function dustedMap(stone: WallStone): THREE.CanvasTexture {
  let map = dustedMaps.get(stone);
  if (map) return map;
  const base = stone.style === 'ashlar' ? ashlarCanvas(stone, false) : stone.style === 'timber' ? timberCanvas(stone) : stone.style === 'basalt' ? basaltCanvas(stone) : stone.style === 'shoring' ? shoringCanvas(stone) : stone.style === 'veined' ? veinedCanvas(stone) : brickCanvas(stone);
  const ctx = base.getContext('2d')!;
  const size = base.width;
  let s = 7919;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const hex = stone.snow ?? 0xffffff;
  const [r, g, b] = [hex >> 16, (hex >> 8) & 255, hex & 255];
  // Soft-edged drifts, stretched along the wind, fading out rather than ending in a hard rim.
  for (let i = 0; i < 7; i++) {
    const [x, y, rad] = [rnd() * size, rnd() * size, 14 + rnd() * 18];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.35 + rnd() * 0.2);
    const drift = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
    drift.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.75)`);
    drift.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.4)`);
    drift.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = drift;
    ctx.fillRect(-rad, -rad, rad * 2, rad * 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  dustedMaps.set(stone, (map = canvasMap(base, false)));
  return map;
}

function canvasMap(canvas: HTMLCanvasElement, repeat: boolean): THREE.CanvasTexture {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/**
 * Timber shoring (world 10, the user's pick, 2026-12-20): square timbers laid in courses like a crib, two to a
 * texture (four, then three, read as brick), each with its edges rounded into shadow, long grain along it and a butt joint where two meet,
 * staggered course to course, one end showing its end grain; two iron straps run down across every course,
 * riveted at each. Weathered grey-brown, duller and darker than the crate's planks. Repeats seamlessly.
 */
function shoringCanvas(stone: WallStone): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = 5179;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = stone.mortar;
  ctx.fillRect(0, 0, size, size);
  const [dark, light] = stone.flecks ?? ['#3a2d21', '#9a8670'];
  const course = size / 2;
  for (let c = 0; c < 2; c++) {
    const top = c * course + 3;
    const h = course - 6;
    // Two timbers a course, butted at a joint that moves course to course; drawn wrapped so the texture repeats.
    const joint = (0.2 + c * 0.5 + rnd() * 0.08) % 1;
    for (const [start, len] of [[joint * size, size * 0.55], [joint * size + size * 0.55, size * 0.45]]) {
      const shade = stone.shades[Math.floor(rnd() * stone.shades.length)];
      for (const wrap of [-size, 0]) {
        const x0 = start + wrap + 1.5;
        const w = len - 3;
        if (x0 + w < 0 || x0 > size) continue;
        const face = ctx.createLinearGradient(0, top, 0, top + h);
        face.addColorStop(0, lighten(shade, -0.2));
        face.addColorStop(0.18, lighten(shade, 0.08));
        face.addColorStop(0.6, shade);
        face.addColorStop(1, lighten(shade, -0.3));
        ctx.fillStyle = face;
        ctx.fillRect(x0, top, w, h);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, top, w, h);
        ctx.clip();
        // Long grain, wavering along the timber.
        for (let i = 0; i < 7; i++) {
          ctx.globalAlpha = 0.2 + rnd() * 0.25;
          ctx.strokeStyle = rnd() < 0.7 ? dark : light;
          ctx.lineWidth = 0.7 + rnd();
          const gy = top + 4 + rnd() * (h - 8);
          const [sway, phase] = [1 + rnd() * 2, rnd() * Math.PI * 2];
          ctx.beginPath();
          for (let x = x0; x <= x0 + w; x += 8) ctx.lineTo(x, gy + Math.sin(phase + (x / size) * Math.PI * 4) * sway);
          ctx.stroke();
        }
        // A check (a split along the grain) on some timbers.
        if (rnd() < 0.5) {
          ctx.globalAlpha = 0.7;
          ctx.strokeStyle = stone.mortar;
          ctx.lineWidth = 1.4;
          const cy = top + h * (0.35 + rnd() * 0.3);
          const cx = x0 + rnd() * w * 0.5;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + w * (0.2 + rnd() * 0.3), cy + (rnd() - 0.5) * 3);
          ctx.stroke();
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
    // The butt joint: a dark gap with a lit edge on one side.
    for (const jx of [joint * size, (joint * size + size * 0.55) % size]) {
      ctx.fillStyle = stone.mortar;
      ctx.fillRect(jx - 1.5, top, 3, h);
      ctx.fillStyle = 'rgba(255, 240, 210, 0.12)';
      ctx.fillRect(jx + 1.5, top, 1, h);
    }
  }
  // Iron straps down across the courses, riveted at each.
  for (const sx of [size * 0.22, size * 0.72]) {
    const w = 16;
    const strap = ctx.createLinearGradient(sx, 0, sx + w, 0);
    strap.addColorStop(0, '#34312e');
    strap.addColorStop(0.35, '#6a655f');
    strap.addColorStop(1, '#2a2725');
    ctx.fillStyle = strap;
    ctx.fillRect(sx, 0, w, size);
    for (let c = 0; c < 2; c++) {
      const ry = c * course + course / 2;
      ctx.fillStyle = '#1a1817';
      ctx.beginPath();
      ctx.arc(sx + w / 2, ry, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.beginPath();
      ctx.arc(sx + w / 2 - 0.9, ry - 0.9, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

/**
 * Basalt columns (world 9): the sides of tall columns of uneven width standing shoulder to shoulder, each
 * showing a lit face between two darker angled faces, cracked across here and there where the column
 * cooled in sections, with fine grains. Repeats seamlessly.
 */
function basaltCanvas(stone: WallStone): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = 4241;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = stone.mortar;
  ctx.fillRect(0, 0, size, size);
  const widths: number[] = [];
  for (let sum = 0; sum < size; ) sum += widths[widths.push(50 + rnd() * 26) - 1];
  const total = widths.reduce((a, b) => a + b, 0);
  const [dark, light] = stone.flecks ?? ['#1e1c1d', '#6a6466'];
  let x = 0;
  for (const raw of widths) {
    const w = (raw * size) / total;
    const shade = stone.shades[Math.floor(rnd() * stone.shades.length)];
    const [px, pw] = [x + 1.5, w - 3];
    // Three faces of a six-sided column: a narrow one turning away on each side of the lit middle.
    const [l, r] = [pw * (0.18 + rnd() * 0.08), pw * (0.18 + rnd() * 0.08)];
    ctx.fillStyle = lighten(shade, -0.18);
    ctx.fillRect(px, 0, l, size);
    const mid = ctx.createLinearGradient(px + l, 0, px + pw - r, 0);
    mid.addColorStop(0, lighten(shade, 0.2));
    mid.addColorStop(1, lighten(shade, 0.04));
    ctx.fillStyle = mid;
    ctx.fillRect(px + l, 0, pw - l - r, size);
    ctx.fillStyle = lighten(shade, -0.38);
    ctx.fillRect(px + pw - r, 0, r, size);
    // Cracks across, where the column cooled in sections: a dark line with a lit lip under it.
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, 0, pw, size);
    ctx.clip();
    for (let k = 1 + Math.floor(rnd() * 2); k > 0; k--) {
      const [cy, tilt] = [rnd() * size, (rnd() - 0.5) * 10];
      for (const off of [-size, 0, size]) {
        ctx.strokeStyle = stone.mortar;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(px, cy + off);
        ctx.lineTo(px + pw, cy + off + tilt);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, cy + off + 2);
        ctx.lineTo(px + pw, cy + off + tilt + 2);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 70; i++) {
      ctx.globalAlpha = 0.25 + rnd() * 0.35;
      ctx.fillStyle = rnd() < 0.6 ? dark : light;
      ctx.fillRect(px + rnd() * pw, rnd() * size, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    x += w;
  }
  return canvas;
}

const basaltEnds = new Map<WallStone, THREE.CanvasTexture>();

/**
 * The columns' ends seen from above: a mosaic of six-sided tops with dark joints, each its own shade and a
 * little domed, with fine grains. Repeats seamlessly.
 */
function basaltEndMap(stone: WallStone): THREE.CanvasTexture {
  let map = basaltEnds.get(stone);
  if (map) return map;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = 9173;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = stone.mortar;
  ctx.fillRect(0, 0, size, size);
  // Three columns across and two rows of each kind down, so the grid tiles; corners nudged, the same at every
  // repeat, so the hexagons come out a little irregular.
  const [cols, rows] = [3, 4];
  const [dx, dy] = [size / cols, size / rows];
  const nudge = (i: number, j: number, k: number) => {
    const h = Math.sin((i + 7) * 12.9898 + (j + 3) * 78.233 + k * 37.719) * 43758.5453;
    return (h - Math.floor(h) - 0.5) * 9;
  };
  const [dark, light] = stone.flecks ?? ['#1e1c1d', '#6a6466'];
  const offsets = [-size, 0, size].flatMap((ox) => [-size, 0, size].map((oy) => [ox, oy]));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const cx = (i + (j % 2 === 0 ? 0 : 0.5)) * dx;
      const cy = j * dy;
      const shade = stone.shades[Math.floor(rnd() * stone.shades.length)];
      for (const [ox, oy] of offsets) {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = Math.PI / 6 + (k * Math.PI) / 3;
          ctx.lineTo(ox + cx + Math.cos(a) * dx * 0.55 + nudge(i, j, k), oy + cy + Math.sin(a) * dy * 0.7 + nudge(i, j, k + 6));
        }
        ctx.closePath();
        const dome = ctx.createRadialGradient(ox + cx - dx * 0.12, oy + cy - dy * 0.15, 2, ox + cx, oy + cy, dx * 0.6);
        dome.addColorStop(0, lighten(shade, 0.14));
        dome.addColorStop(1, lighten(shade, -0.12));
        ctx.fillStyle = dome;
        ctx.fill();
      }
    }
  }
  for (let i = 0; i < 500; i++) {
    ctx.globalAlpha = 0.2 + rnd() * 0.3;
    ctx.fillStyle = rnd() < 0.6 ? dark : light;
    ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd(), 1 + rnd());
  }
  ctx.globalAlpha = 1;
  basaltEnds.set(stone, (map = canvasMap(canvas, true)));
  return map;
}

/**
 * A pier's timber (world 8): upright planks of uneven width with dark gaps between, long grain and a few
 * knots, sun-bleached toward the top, and two rows of iron bolts. Repeats seamlessly.
 */
function timberCanvas(stone: WallStone): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = 6151;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = stone.mortar;
  ctx.fillRect(0, 0, size, size);
  const widths: number[] = [];
  for (let sum = 0; sum < size; ) sum += widths[widths.push(46 + rnd() * 26) - 1];
  const total = widths.reduce((a, b) => a + b, 0);
  const [dark, light] = stone.flecks ?? ['#3c2f22', '#a8957a'];
  let x = 0;
  for (const raw of widths) {
    const w = (raw * size) / total;
    const shade = stone.shades[Math.floor(rnd() * stone.shades.length)];
    const [px, pw] = [x + 2, w - 4];
    const face = ctx.createLinearGradient(px, 0, px + pw, 0);
    face.addColorStop(0, lighten(shade, -0.12));
    face.addColorStop(0.25, shade);
    face.addColorStop(0.8, lighten(shade, 0.06));
    face.addColorStop(1, lighten(shade, -0.16));
    ctx.fillStyle = face;
    ctx.fillRect(px, 0, pw, size);
    // Long grain, wavering a little down the plank.
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, 0, pw, size);
    ctx.clip();
    for (let i = 0; i < 9; i++) {
      ctx.globalAlpha = 0.22 + rnd() * 0.25;
      ctx.strokeStyle = rnd() < 0.7 ? dark : light;
      ctx.lineWidth = 0.8 + rnd() * 1.2;
      const gx = px + rnd() * pw;
      const sway = 1.5 + rnd() * 3;
      const phase = rnd() * Math.PI * 2;
      ctx.beginPath();
      for (let y = 0; y <= size; y += 8) ctx.lineTo(gx + Math.sin(phase + (y / size) * Math.PI * 4) * sway, y);
      ctx.stroke();
    }
    // A knot or two.
    for (let k = rnd() < 0.6 ? 1 : 0; k > 0; k--) {
      const [kx, ky] = [px + pw * (0.3 + rnd() * 0.4), 30 + rnd() * (size - 60)];
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.ellipse(kx, ky, 3 + rnd() * 2, 6 + rnd() * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    // Bolts, in two rows across every plank.
    for (const by of [52, 180]) {
      ctx.fillStyle = '#2b2622';
      ctx.beginPath();
      ctx.arc(px + pw / 2, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(px + pw / 2 - 0.8, by - 0.8, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    x += w;
  }
  return canvas;
}

/** Stone bricks in a running bond, repeating seamlessly. */
function brickCanvas(stone: WallStone): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = stone.mortar;
  ctx.fillRect(0, 0, size, size);
  const [courses, perRow, mortar] = [4, 2, 5];
  const [h, w] = [size / courses, size / perRow];
  let n = 0;
  const shade = () => stone.shades[Math.floor(Math.abs(Math.sin(++n * 12.9898) * 43758.5453) % 1 * stone.shades.length)];
  for (let row = 0; row < courses; row++) {
    const shift = row % 2 ? w / 2 : 0;
    for (let col = 0; col < perRow; col++) {
      ctx.fillStyle = shade();
      // A brick running off the right edge continues on the left, so the texture tiles.
      for (const wrap of [0, -size]) ctx.fillRect(col * w + shift + wrap + mortar / 2, row * h + mortar / 2, w - mortar, h - mortar);
    }
  }
  return canvas;
}

/**
 * Big cut stones in uneven courses, each a little lighter at the top, flecked like granite, repeating
 * seamlessly. In a snowy world, snow lies along the top of some stones (`ledges`).
 */
function ashlarCanvas(stone: WallStone, ledges = true): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = 4271;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = stone.mortar;
  ctx.fillRect(0, 0, size, size);
  const mortar = 6;
  const courses = [92, 78, 86];
  let top = 0;
  for (const h of courses) {
    // Stone widths for this course, scaled so they fill the width exactly and the texture tiles.
    const widths: number[] = [];
    for (let sum = 0; sum < size; ) sum += widths[widths.push(60 + rnd() * 70) - 1];
    const total = widths.reduce((a, b) => a + b, 0);
    let x = rnd() * size;
    for (const raw of widths) {
      const w = (raw * size) / total;
      const shade = stone.shades[Math.floor(rnd() * stone.shades.length)];
      const ledge = ledges && stone.snow !== undefined && rnd() < 0.45;
      const ledgeFrom = rnd() * 0.3;
      const ledgeTo = 0.6 + rnd() * 0.4;
      for (const wrap of [0, -size]) {
        const [sx, sy, sw, sh] = [x + wrap + mortar / 2, top + mortar / 2, w - mortar, h - mortar];
        const face = ctx.createLinearGradient(0, sy, 0, sy + sh);
        face.addColorStop(0, lighten(shade, 0.12));
        face.addColorStop(0.35, shade);
        face.addColorStop(1, lighten(shade, -0.1));
        ctx.fillStyle = face;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, 7);
        ctx.fill();
        if (ledge) {
          ctx.fillStyle = cssColor(stone.snow!);
          ctx.beginPath();
          ctx.roundRect(sx + sw * ledgeFrom, sy - 1, sw * (ledgeTo - ledgeFrom), 5, 2.5);
          ctx.fill();
        }
      }
      x += w;
    }
    top += h;
  }
  // Granite flecks: tiny light and dark grains all over.
  for (let i = 0; i < 900; i++) {
    ctx.globalAlpha = 0.25 + rnd() * 0.25;
    const [dark, light] = stone.flecks ?? ['#2c313a', '#c7ccd4'];
    ctx.fillStyle = rnd() < 0.5 ? dark : light;
    ctx.fillRect(rnd() * size, rnd() * size, 1.5, 1.5);
  }
  ctx.globalAlpha = 1;
  return canvas;
}

/**
 * Pale cut stone with crystal seams (world 11): the ashlar's blocks, and two fat seams of crystal bedded in them (thin
 * ones read as cracks, and a cracked wall is one a blast opens), wide in the middle, each cut into lit and shaded facets. Repeats seamlessly.
 */
function veinedCanvas(stone: WallStone): HTMLCanvasElement {
  const canvas = ashlarCanvas(stone);
  const size = canvas.width;
  const ctx = canvas.getContext('2d')!;
  const colors = stone.veins ?? ['#e07cc4'];
  let s = 2963;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [x0, y0, dx, dy, wide] of [[14, 58, 150, 44, 46], [150, 196, 112, -34, 38]]) {
    const steps = 5;
    const upper: [number, number][] = [];
    const lower: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const w = wide * Math.sin(Math.PI * t) * (0.7 + rnd() * 0.6);
      const [x, y] = [x0 + dx * t + (rnd() - 0.5) * 8, y0 + dy * t + (rnd() - 0.5) * 12];
      upper.push([x, y - w / 2]);
      lower.push([x, y + w / 2]);
    }
    const shades = upper.map(() => colors[Math.floor(rnd() * colors.length)]);
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const face = (points: [number, number][], fill: string) => {
          ctx.fillStyle = fill;
          ctx.beginPath();
          for (const [x, y] of points) ctx.lineTo(x + ox, y + oy);
          ctx.closePath();
          ctx.fill();
        };
        face([...upper.map(([x, y]): [number, number] => [x, y - 2]), ...lower.map(([x, y]): [number, number] => [x, y + 2]).reverse()], stone.mortar);
        for (let i = 0; i < steps; i++) {
          face([upper[i], upper[i + 1], lower[i]], lighten(shades[i], 0.25));
          face([upper[i + 1], lower[i + 1], lower[i]], lighten(shades[i], -0.12));
        }
      }
    }
  }
  return canvas;
}

/** A CSS color lightened (or, below zero, darkened) by a fraction. */
function lighten(css: string, by: number): string {
  const n = parseInt(css.slice(1), 16);
  const f = (c: number) => Math.round(by >= 0 ? c + (255 - c) * by : c * (1 + by));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

/** A box of stone whose bricks all come out the same size, whatever the box's proportions. */
function stoneBox(w: number, h: number, d: number, stone: WallStone, tint = 0xffffff): THREE.Mesh {
  const roughness = stone.studs !== undefined ? 0.32 : 0.95;
  const side = new THREE.MeshStandardMaterial({ map: stoneMap(stone), color: tint, roughness });
  // Basalt shows its columns' six-sided ends on top (and underneath), their sides all round.
  const ends = stone.style === 'basalt' ? new THREE.MeshStandardMaterial({ map: basaltEndMap(stone), color: tint, roughness }) : null;
  const mesh = new THREE.Mesh(stoneGeometry(w, h, d), ends ? [side, side, ends, ends, side, side] : side);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function stoneGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.attributes.uv;
  // Four corners per face, in the order +x, -x, +y, -y, +z, -z.
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  faces.forEach(([across, up], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * across) / BRICK_TILE, (uv.getY(i) * up) / BRICK_TILE);
  });
  return geometry;
}

const LEAF_DARK = 0x234f24;
const LEAF_MID = 0x2f6b2c;
const LEAF_LIGHT = 0x46883a;
/** Flat-shaded clumps, shared by every hedge: only the materials are per hedge, since a floor fades on its own. */
const leafClump = new THREE.IcosahedronGeometry(1, 0);

/** A clipped hedge of leaf clumps with no switch color, and the mat of leaves it leaves when it falls. */
function makeHedge(jitter: number): { bush: THREE.Object3D; flat: THREE.Object3D } {
  const clump = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
  const [dark, mid, light] = [clump(LEAF_DARK), clump(LEAF_MID), clump(LEAF_LIGHT)];
  const random = (i: number) => Math.abs(Math.sin((jitter + 1) * 91.7 + i * 37.3) * 2371.13) % 1;
  const bush = new THREE.Group();
  const body = box(0.8, HEDGE_HEIGHT - 0.1, 0.8, LEAF_DARK, { roughness: 1 });
  body.position.y = (HEDGE_HEIGHT - 0.1) / 2;
  bush.add(body);
  let n = 0;
  // Clumps stand proud of each side and the top, darker low down and lighter up where the sun is.
  for (let row = 0; row < 3; row++) {
    const y = 0.22 + row * 0.33;
    for (let a = 0; a < 8; a++) {
      const angle = (a / 8) * Math.PI * 2 + random(n++) * 0.5;
      const r = 0.47 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
      const leaf = new THREE.Mesh(leafClump, row === 0 ? dark : row === 1 ? mid : light);
      leaf.position.set(Math.cos(angle) * r * 0.86, y + random(n++) * 0.08, Math.sin(angle) * r * 0.86);
      leaf.scale.setScalar(0.13 + random(n++) * 0.05);
      leaf.rotation.set(random(n++) * 3, random(n++) * 3, 0);
      leaf.castShadow = true;
      bush.add(leaf);
    }
  }
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(leafClump, i % 3 ? light : mid);
    const [gx, gz] = [(i % 3) - 1, Math.floor(i / 3) - 1];
    leaf.position.set(gx * 0.27 + (random(n++) - 0.5) * 0.08, HEDGE_HEIGHT - 0.06 + random(n++) * 0.05, gz * 0.27 + (random(n++) - 0.5) * 0.08);
    leaf.scale.setScalar(0.17 + random(n++) * 0.05);
    leaf.rotation.set(random(n++) * 3, random(n++) * 3, 0);
    leaf.castShadow = true;
    bush.add(leaf);
  }

  const flat = new THREE.Group();
  const mat = box(0.9, 0.03, 0.9, LEAF_MID, { roughness: 1 });
  mat.position.y = 0.015;
  mat.castShadow = false;
  flat.add(mat);
  for (let i = 0; i < 14; i++) {
    const leaf = new THREE.Mesh(leafClump, i % 3 ? mid : dark);
    leaf.position.set((random(n++) - 0.5) * 0.72, 0.035, (random(n++) - 0.5) * 0.72);
    leaf.scale.set(0.09 + random(n++) * 0.05, 0.022, 0.09 + random(n++) * 0.05);
    leaf.rotation.y = random(n++) * 3;
    flat.add(leaf);
  }
  return { bush, flat };
}

const SOIL = 0x5b3d26;
const SPROUT = 0x7cc242;
/**
 * A seedling: a round bed of dug soil with a rim of clods, and a bright sprout of four leaves on a short stem. Much
 * lighter and lower than a hedge, so it never reads as something in the way, and narrow enough to vanish inside a block.
 */
function makeSprout(jitter: number): THREE.Object3D {
  const random = (i: number) => Math.abs(Math.sin((jitter + 1) * 67.3 + i * 29.9) * 1733.7) % 1;
  const mat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
  const [soil, clod, leaf, young] = [mat(SOIL), mat(0x7a5434), mat(SPROUT), mat(0xa6dc5c)];
  const g = new THREE.Group();
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.36, 0.03, 14), soil);
  bed.position.y = 0.015;
  bed.receiveShadow = true;
  g.add(bed);
  let n = 0;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const c = new THREE.Mesh(leafClump, clod);
    c.position.set(Math.cos(a) * 0.34, 0.03, Math.sin(a) * 0.34);
    c.scale.set(0.075 + random(n++) * 0.02, 0.045 + random(n++) * 0.015, 0.075 + random(n++) * 0.02);
    c.rotation.y = random(n++) * 3;
    g.add(c);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.2, 6), leaf);
  stem.position.y = 0.12;
  g.add(stem);
  const turn = random(n++) * 0.6;
  for (let i = 0; i < 4; i++) {
    const a = turn + (i / 4) * Math.PI * 2;
    const upper = i % 2 === 1;
    const l = new THREE.Mesh(leafClump, upper ? young : leaf);
    const reach = upper ? 0.1 : 0.15;
    l.position.set(Math.cos(a) * reach, upper ? 0.27 : 0.2, Math.sin(a) * reach);
    l.scale.set(upper ? 0.11 : 0.15, 0.03, upper ? 0.06 : 0.08);
    l.rotation.set(0, -a, upper ? 0.6 : 0.35, 'YXZ');
    l.castShadow = true;
    g.add(l);
  }
  return g;
}

/** A fallen hedge wedged in a gap: a thick slab of leaves, level with the floor, with twigs hanging under it. */
function makeFallenHedge(jitter: number): THREE.Object3D {
  const random = (i: number) => Math.abs(Math.sin((jitter + 1) * 53.1 + i * 41.7) * 1931.3) % 1;
  const clump = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
  const [dark, mid, light] = [clump(LEAF_DARK), clump(LEAF_MID), clump(LEAF_LIGHT)];
  const g = new THREE.Group();
  const slab = box(0.98, 0.24, 0.98, LEAF_MID, { roughness: 1 });
  slab.position.y = -0.12;
  g.add(slab);
  let n = 0;
  for (let i = 0; i < 18; i++) {
    const leaf = new THREE.Mesh(leafClump, i % 3 === 0 ? light : i % 3 === 1 ? mid : dark);
    leaf.position.set((random(n++) - 0.5) * 0.84, 0.005, (random(n++) - 0.5) * 0.84);
    leaf.scale.set(0.09 + random(n++) * 0.06, 0.018, 0.09 + random(n++) * 0.06);
    leaf.rotation.y = random(n++) * 3;
    g.add(leaf);
  }
  for (let i = 0; i < 16; i++) {
    const leaf = new THREE.Mesh(leafClump, i % 2 ? dark : mid);
    leaf.position.set((random(n++) - 0.5) * 0.9, -0.25 - random(n++) * 0.08, (random(n++) - 0.5) * 0.9);
    leaf.scale.setScalar(0.1 + random(n++) * 0.07);
    leaf.rotation.set(random(n++) * 3, random(n++) * 3, 0);
    g.add(leaf);
  }
  return g;
}

function rimColor(color: number, shade = 0.55): number {
  return new THREE.Color(color).multiplyScalar(shade).getHex();
}

/** One top tile of walkable ground: a plain box, or one of a few detailed tops in a theme's shades. */
function floorTile(jitter: number, theme: Theme, layer: number): THREE.Mesh {
  if (!theme.floor.detail) {
    const plain = box(0.98, 0.18, 0.98, theme.floor.color);
    plain.position.y = -0.09;
    return plain;
  }
  // Per layer: each floor fades on its own as the camera turns over, so they can't share materials.
  const mats = detailMaterials(`${theme.id}-${layer}`, theme.floor.detail, theme.floor.style);
  const geometry = theme.finish.plastic ? plasticFloorGeometry() : floorGeometry();
  const mesh = new THREE.Mesh(geometry, mats[Math.floor(jitter * mats.length)]);
  mesh.position.y = -0.09;
  // A quarter turn per tile, so neighbors sharing a top don't look stamped.
  mesh.rotation.y = (Math.floor(jitter * 64) % 4) * (Math.PI / 2);
  mesh.receiveShadow = true;
  return mesh;
}

let sharedFloorGeometry: THREE.BoxGeometry | null = null;

/** A tile box with the detail texture on its top only: the other faces sample one solid shade. */
function floorGeometry(): THREE.BoxGeometry {
  if (sharedFloorGeometry) return sharedFloorGeometry;
  const geom = new THREE.BoxGeometry(0.98, 0.18, 0.98);
  const uv = geom.attributes.uv;
  const TOP_FACE = 2;
  for (let v = 0; v < uv.count; v++) {
    if (Math.floor(v / 4) !== TOP_FACE) uv.setXY(v, 0.5, 0.5);
  }
  sharedFloorGeometry = geom;
  return geom;
}

let sharedPlasticFloor: THREE.BufferGeometry | null = null;

/** A rounded tile for a plastic floor: the detail texture on its flat top, one solid shade elsewhere. */
function plasticFloorGeometry(): THREE.BufferGeometry {
  if (sharedPlasticFloor) return sharedPlasticFloor;
  const geom = new RoundedBoxGeometry(0.98, 0.18, 0.98, 3, 0.035);
  const { position, normal, uv } = geom.attributes;
  for (let v = 0; v < uv.count; v++) {
    if (normal.getY(v) > 0.7) uv.setXY(v, position.getX(v) / 0.98 + 0.5, 0.5 - position.getZ(v) / 0.98);
    else uv.setXY(v, 0.01, 0.01);
  }
  sharedPlasticFloor = geom;
  return geom;
}

const detailCache = new Map<string, THREE.MeshStandardMaterial[]>();

/** Materials for a theme's detailed floor, built once and shared by every tile. */
function detailMaterials(id: string, shades: number[], style: Theme['floor']['style']): THREE.MeshStandardMaterial[] {
  const cached = detailCache.get(id);
  if (cached) return cached;
  if (style === 'pegboard') {
    // A regular grid, so every tile can share one texture.
    const map = pegboardTexture(shades);
    const mats = [new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.4, roughness: 0.4 })];
    mats[0].userData.keptBetweenLevels = true;
    detailCache.set(id, mats);
    return mats;
  }
  const mats = [1, 2, 3, 4].map((seed) => {
    const map =
      style === 'snow'
        ? snowTexture(shades, seed)
        : style === 'slate'
          ? slateTexture(shades, seed)
          : style === 'meadow'
            ? meadowTexture(shades, seed)
            : style === 'canvas'
              ? canvasTexture(shades, seed)
              : style === 'flagstone'
                ? flagstoneTexture(shades, seed)
                : style === 'sand'
                  ? sandTexture(shades, seed)
                  : style === 'volcanic'
                    ? volcanicTexture(shades, seed)
                    : style === 'seam'
                      ? seamTexture(shades, seed)
                      : detailTexture(shades, seed);
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 1 });
    mat.userData.keptBetweenLevels = true;
    return mat;
  });
  detailCache.set(id, mats);
  return mats;
}

/**
 * Primed canvas: a fine weave of crossing threads in the floor's own shades, a lighter primed sheen and
 * a few faint tonal smudges, so no paint color ever shows on a tile top. Seeded per variant.
 */
function canvasTexture(shades: number[], seed: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const [dark, base, lit] = shades.map(cssColor);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  let s = seed * 9973;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // Soft smudges of light and shade, like a primed surface brushed on.
  for (let i = 0; i < 4; i++) {
    const g = ctx.createRadialGradient(rand() * size, rand() * size, 0, rand() * size, rand() * size, 70 + rand() * 60);
    g.addColorStop(0, rand() < 0.5 ? lit : dark);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  // The weave: thin threads both ways, slightly uneven.
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 4) {
    const wobble = rand() * 0.8;
    ctx.beginPath();
    ctx.moveTo(0, i + wobble);
    ctx.lineTo(size, i + wobble);
    ctx.moveTo(i + wobble, 0);
    ctx.lineTo(i + wobble, size);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.1;
  ctx.strokeStyle = lit;
  for (let i = 2; i < size; i += 4) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }
  // Where the canvas folds over its frame: a soft shade round the edge, so each tile reads as one canvas.
  ctx.globalAlpha = 1;
  const edge = 14;
  for (const [x0, y0, w, h, gx0, gy0, gx1, gy1] of [
    [0, 0, size, edge, 0, 0, 0, edge],
    [0, size - edge, size, edge, 0, size, 0, size - edge],
    [0, 0, edge, size, 0, 0, edge, 0],
    [size - edge, 0, edge, size, size, 0, size - edge, 0],
  ]) {
    const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
    g.addColorStop(0, 'rgba(120, 100, 70, 0.28)');
    g.addColorStop(1, 'rgba(120, 100, 70, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, w, h);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Holes per side of a pegboard tile: small and shallow, so they read as texture rather than openings. */
const PEG_HOLES = 4;

/** Small round dimples in a regular grid, each with a shaded top edge and a lit bottom lip. */
function pegboardTexture(shades: number[]): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const [dark, base, lit] = shades.map(cssColor);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const r = 8;
  for (let i = 0; i < PEG_HOLES; i++) {
    for (let j = 0; j < PEG_HOLES; j++) {
      const [x, y] = [((i + 0.5) / PEG_HOLES) * size, ((j + 0.5) / PEG_HOLES) * size];
      ctx.fillStyle = lit;
      ctx.beginPath();
      ctx.arc(x, y + 1.6, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Soft overlapping blotches and fine specks in shades of one color, seeded so tiles never change. */
function detailTexture(shades: number[], seed: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = seed * 7919;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = cssColor(shades[1]);
  ctx.fillRect(0, 0, size, size);
  const dab = (count: number, min: number, max: number, alpha: number) => {
    ctx.globalAlpha = alpha;
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = cssColor(shades[Math.floor(rnd() * shades.length)]);
      ctx.beginPath();
      ctx.arc(rnd() * size, rnd() * size, min + rnd() * (max - min), 0, Math.PI * 2);
      ctx.fill();
    }
  };
  dab(46, 8, 20, 0.4);
  dab(120, 1.5, 4, 0.55);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Moonlit grass: soft patches under short blades leaning every way, with a few tiny pale flowers. */
function meadowTexture(shades: number[], seed: number): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = seed * 104729;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [dark, base, lit, bright] = shades.map(cssColor);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 14; i++) {
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = i % 2 ? lit : dark;
    ctx.beginPath();
    ctx.arc(rnd() * size, rnd() * size, 14 + rnd() * 24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  for (let i = 0; i < 150; i++) {
    const pick = rnd();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = pick < 0.4 ? dark : pick < 0.8 ? lit : bright;
    const [x, y, a, len] = [rnd() * size, rnd() * size, -Math.PI / 2 + (rnd() - 0.5) * 1.3, 8 + rnd() * 9];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = '#f2f4ff';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(14 + rnd() * (size - 28), 14 + rnd() * (size - 28), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Layered slate: broad weathered bands, a few fine cracks, and pale flecks where the sun catches it. */
/**
 * Weathered flagstone (The Hollow Deep): one worn slab per tile, its edges chipped darker, soft blotches
 * of weathering, a few long cracks and pits, all in the floor's own greys. Seeded per variant.
 */
/** Planks in the crystal world: three thin clear slats with sky between them, crazed with pale cracks, on two dark bars. */
function crystalSlats(light: number, dark: number, jitter: number): THREE.Object3D[] {
  const parts: THREE.Object3D[] = [];
  const crack = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
  for (let p = -1; p <= 1; p++) {
    const color = p === 0 ? dark : light;
    const slat = box(0.27, 0.07, 0.96, color, { transparent: true, opacity: 0.82, roughness: 0.12, emissive: color, emissiveIntensity: 0.12 });
    slat.position.set(p * 0.32, -0.035, 0);
    parts.push(slat);
    // A zigzag crack along each, a different way on every tile.
    let [x, z] = [p * 0.32 + (jitter - 0.5) * 0.1, -0.4];
    for (let i = 0; i < 4; i++) {
      const nx = p * 0.32 + (Math.abs(Math.sin((jitter + p + i) * 47.1)) - 0.5) * 0.2;
      const nz = z + 0.2;
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.003, Math.hypot(nx - x, nz - z)), crack);
      line.position.set((x + nx) / 2, 0.002, (z + nz) / 2);
      line.rotation.y = Math.atan2(nx - x, nz - z);
      parts.push(line);
      [x, z] = [nx, nz];
    }
  }
  for (const z of [-0.36, 0.36]) {
    const bar = box(0.92, 0.04, 0.06, rimColor(dark, 0.45), { roughness: 0.6 });
    bar.position.set(0, -0.09, z);
    parts.push(bar);
  }
  return parts;
}

/** The clear block's facets, darkest first, how solid it looks, its resting glow and how long the change takes. */
const GEM_FACETS = [0xd58fd0, 0xe6a6dc, 0xf3c0e8, 0xfbd9f3, 0xffffff];
const GEM_OPACITY = 0.62;
const GEM_GLOW = 0.16;
const GEM_MS = 420;
const crystalMaps = new Map<string, THREE.CanvasTexture>();

/**
 * The block as an opaque cut crystal (the user, 2026-12-23), in its full colors, so the material stays white under it:
 * a bevel round each face, the middle cut into flat facets with bright edges, and metal brackets on
 * the corners, as on world 10's tool chest ("i liked the corners").
 */
function crystalBlockMap(facets: number[], corners?: number): THREE.CanvasTexture {
  const key = `${facets}-${corners}`;
  const cached = crystalMaps.get(key);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const face = (points: [number, number][], shade: number) => {
    ctx.fillStyle = cssColor(facets[shade]);
    ctx.strokeStyle = cssColor(facets[4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x * size, y * size);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  // Everything is drawn four times, a quarter turn apart. When a roll ends the block snaps back to its standard pose
  // (`placeBlock`), which is the same shape turned, so a face has to look the same after any quarter turn or the
  // colors jump on every move (the user, 2026-12-23). No light side or dark side, then: the lights do that.
  const quarter = ([x, y]: [number, number]): [number, number] => [1 - y, x];
  const a = 0.13;
  let [out, corner, edge, inner]: [number, number][] = [[0, 0], [a, a], [0.6, a], [0.42, 0.36]];
  for (let k = 0; k < 4; k++) {
    const [out2, corner2, inner2] = [quarter(out), quarter(corner), quarter(inner)];
    face([out, out2, corner2, corner], 2);
    face([corner, edge, inner], 3);
    face([edge, corner2, inner2], 1);
    face([edge, inner2, inner], 2);
    face([inner, inner2, [0.5, 0.5]], 3);
    [out, corner, edge, inner] = [out2, corner2, quarter(edge), inner2];
  }
  if (corners !== undefined) {
    const [arm, strap] = [size * 0.2, size * 0.075];
    for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      ctx.save();
      ctx.translate(cx * size, cy * size);
      ctx.scale(cx ? -1 : 1, cy ? -1 : 1);
      // A dark line under the metal, so it stands off the crystal.
      ctx.fillStyle = 'rgba(30, 32, 66, 0.55)';
      ctx.fillRect(0, 0, arm + 3, strap + 3);
      ctx.fillRect(0, 0, strap + 3, arm + 3);
      ctx.fillStyle = cssColor(corners);
      ctx.fillRect(0, 0, arm, strap);
      ctx.fillRect(0, 0, strap, arm);
      ctx.fillStyle = 'rgba(70, 58, 96, 0.8)';
      for (const [rx, ry] of [[strap / 2, strap / 2], [arm - strap / 2, strap / 2], [strap / 2, arm - strap / 2]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, strap * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  const map = canvasMap(canvas, true);
  crystalMaps.set(key, map);
  return map;
}

const grainMaps = new Map<string, THREE.CanvasTexture>();

/**
 * Wood grain for the block, multiplied over its color: white, with long wavering lines and a knot in the
 * grain's shade relative to the wood, so the block keeps its own color between them.
 */
function blockGrainMap(wood: number, grain: number, corners?: number): THREE.CanvasTexture {
  const key = `${wood}-${grain}-${corners}`;
  const cached = grainMaps.get(key);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = 3301;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const ratio = (shift: number) => Math.min(255, Math.round((((grain >> shift) & 255) / Math.max(1, (wood >> shift) & 255)) * 255));
  const line = `rgb(${ratio(16)}, ${ratio(8)}, ${ratio(0)})`;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 26; i++) {
    ctx.globalAlpha = 0.35 + rnd() * 0.45;
    ctx.strokeStyle = line;
    ctx.lineWidth = 1 + rnd() * 2.5;
    const x0 = rnd() * size;
    const sway = 2 + rnd() * 5;
    const phase = rnd() * Math.PI * 2;
    ctx.beginPath();
    for (let y = 0; y <= size; y += 6) ctx.lineTo(x0 + Math.sin(phase + (y / size) * Math.PI * 2 * (1 + Math.floor(rnd() * 2))) * sway, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 8; i++) ctx.fillRect(rnd() * size, 0, 2 + rnd() * 6, size);
  ctx.globalAlpha = 1;
  // Iron brackets on every corner of every face (world 10, a tool chest): an L of strap with three rivets. A
  // face's texture spans the whole face, so on the long sides they stretch along the block's length, as straps would.
  if (corners !== undefined) {
    const ratio = (shift: number) => Math.min(255, Math.round((((corners >> shift) & 255) / Math.max(1, (wood >> shift) & 255)) * 255));
    const iron = `rgb(${ratio(16)}, ${ratio(8)}, ${ratio(0)})`;
    const [arm, strap] = [size * 0.2, size * 0.075];
    for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      ctx.save();
      ctx.translate(cx * size, cy * size);
      ctx.scale(cx ? -1 : 1, cy ? -1 : 1);
      ctx.fillStyle = iron;
      ctx.fillRect(0, 0, arm, strap);
      ctx.fillRect(0, 0, strap, arm);
      // Rivets, each a lit dot on the iron.
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.55;
      for (const [rx, ry] of [[strap / 2, strap / 2], [arm - strap / 2, strap / 2], [strap / 2, arm - strap / 2]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, strap * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  const map = canvasMap(canvas, true);
  grainMaps.set(key, map);
  return map;
}

/**
 * Golden sand (world 8): grains in the floor's shades over soft drifts of lighter and deeper sand.
 * Seeded per variant.
 */
function sandTexture(shades: number[], seed: number): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = seed * 7919 + 29;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [dark, mid, base, lit] = shades.map(cssColor);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // Soft drifts of lighter and deeper sand. Each fades to its own color at no opacity: 'transparent' is
  // black at no opacity, which rings every blotch in a dark halo (pockmarks).
  for (let i = 0; i < 10; i++) {
    const [x, y, r] = [rnd() * size, rnd() * size, 20 + rnd() * 40];
    const hex = shades[i % 3 ? 3 : 1];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, cssColor(hex));
    g.addColorStop(1, `rgba(${hex >> 16}, ${(hex >> 8) & 255}, ${hex & 255}, 0)`);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Grains: a fine speckle, mostly darker, some bright.
  // No ripples: lines on a tile read as wood grain beside the piers and the teak block. Grain does it alone.
  for (let i = 0; i < 2600; i++) {
    ctx.globalAlpha = 0.22 + rnd() * 0.3;
    ctx.fillStyle = rnd() < 0.55 ? dark : rnd() < 0.5 ? mid : lit;
    const r = 0.6 + rnd() * 1.1;
    ctx.beginPath();
    ctx.arc(rnd() * size, rnd() * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/**
 * Dark slate with copper and gold veins (world 10, Copperhill Mines, 2026-12-20): a slab of slate in the floor's four
 * greys, its cleavage showing as long faint bands and lines across it, the edges chipped, and one or two thin veins
 * wandering over it, copper (the fifth shade) and now and then gold (the sixth), each with a lit edge and a few
 * glints; a gold fleck or two in the grit. The veins are thin, so no tile reads as a switch or a crate's glow.
 * Seeded per variant.
 */
function seamTexture(shades: number[], seed: number): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = seed * 6271 + 113;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [dark, mid, base, lit] = shades.map(cssColor);
  const copper = cssColor(shades[4] ?? 0xc27a42);
  const gold = cssColor(shades[5] ?? 0xe3bd55);
  const fade = (hex: number) => `rgba(${hex >> 16}, ${(hex >> 8) & 255}, ${hex & 255}, 0)`;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // Cleavage: the slate's layers as long soft bands, all at one slant per slab.
  const slant = (rnd() - 0.5) * 0.5;
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(slant);
  for (let i = 0; i < 9; i++) {
    const y = (rnd() - 0.5) * size * 1.4;
    ctx.globalAlpha = 0.16 + rnd() * 0.18;
    ctx.fillStyle = rnd() < 0.5 ? dark : lit;
    ctx.fillRect(-size, y, size * 2, 4 + rnd() * 16);
  }
  // A few sharp cleavage lines, dark with a lit lip.
  for (let i = 0; i < 2 + Math.floor(rnd() * 2); i++) {
    const y = (rnd() - 0.5) * size;
    const [x0, x1] = [-size * (0.2 + rnd() * 0.5), size * (0.2 + rnd() * 0.5)];
    for (const [off, color, alpha, width] of [[1.3, lit, 0.3, 1], [0, dark, 0.7, 1.4]] as const) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x0, y + off);
      ctx.lineTo(x1, y + off + (rnd() - 0.5) * 3);
      ctx.stroke();
    }
  }
  ctx.restore();
  // Mottling, soft and faint.
  for (let i = 0; i < 10; i++) {
    const [x, y, r] = [rnd() * size, rnd() * size, 20 + rnd() * 40];
    const hex = shades[i % 2 ? 0 : 3];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, cssColor(hex));
    g.addColorStop(1, fade(hex));
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Chipped edges: a dark band round the slab, bitten deeper here and there.
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = dark;
  const band = 5;
  ctx.fillRect(0, 0, size, band);
  ctx.fillRect(0, size - band, size, band);
  ctx.fillRect(0, 0, band, size);
  ctx.fillRect(size - band, 0, band, size);
  for (let i = 0; i < 10; i++) {
    const along = rnd() * size;
    const [x, y] = [[along, 0], [along, size], [0, along], [size, along]][Math.floor(rnd() * 4)];
    const r = 4 + rnd() * 9;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      ctx.lineTo(x + Math.cos(a) * r * (0.6 + rnd() * 0.5), y + Math.sin(a) * r * (0.6 + rnd() * 0.5));
    }
    ctx.fill();
  }
  // Veins: on two slabs in four, one thin wandering line from an edge, copper, or gold on one of them (the first
  // build put one or two with branches on every slab, and the floor read as crazed).
  const veins = seed % 2 === 1 ? 1 : 0;
  for (let v = 0; v < veins; v++) {
    const metal = seed === 3 ? gold : copper;
    const pts: [number, number][] = [];
    let [x, y] = [size * (0.2 + rnd() * 0.6), rnd() < 0.5 ? 0 : size];
    let a = (y === 0 ? 1 : -1) * (Math.PI / 2) + (rnd() - 0.5) * 1.2;
    const steps = 6 + Math.floor(rnd() * 4);
    for (let k = 0; k < steps; k++) {
      pts.push([x, y]);
      a += (rnd() - 0.5) * 0.9;
      x += Math.cos(a) * 13;
      y += Math.sin(a) * 13;
    }
    // A dark seam the vein sits in, the metal, then its lit edge.
    for (const [off, color, alpha, width] of [[0, dark, 0.45, 3.4], [0, metal, 0.9, 1.6], [-0.7, '#fff3d6', 0.3, 0.6]] as const) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach(([px, py]) => ctx.lineTo(px + off, py + off));
      ctx.stroke();
    }
    // A branch off it, finer.
    for (let b = 0; b < 1; b++) {
      const [bx, by] = pts[2 + Math.floor(rnd() * (pts.length - 3))];
      let [x2, y2, a2] = [bx, by, rnd() * Math.PI * 2];
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = metal;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      for (let k = 0; k < 3; k++) {
        a2 += (rnd() - 0.5) * 1;
        x2 += Math.cos(a2) * 9;
        y2 += Math.sin(a2) * 9;
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();
    }
    // Glints along it.
    for (let k = 0; k < 3; k++) {
      const [gx, gy] = pts[Math.floor(rnd() * pts.length)];
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#fff6dc';
      ctx.fillRect(gx - 0.8, gy - 0.8, 1.8, 1.8);
    }
  }
  // Grit, with a rare gold fleck.
  for (let i = 0; i < 1100; i++) {
    ctx.globalAlpha = 0.16 + rnd() * 0.22;
    ctx.fillStyle = rnd() < 0.012 ? gold : rnd() < 0.55 ? dark : rnd() < 0.5 ? mid : lit;
    ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd(), 1 + rnd());
  }
  ctx.globalAlpha = 1;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/**
 * Volcanic rock (world 9, the user, 2026-12-05: "more like volcanic rock, and somewhat darker, it just looks
 * like a lab floor"): a rough slab of scoria in the floor's shades, mottled, its edges chipped, crossed by a
 * crack or two, and pitted all over with gas bubbles, each a dark hollow with a lit lip on its far side,
 * with a few rusty grains. A fifth shade, if given, is a maroon laid on in oxidised patches and grains.
 * Seeded per variant.
 */
function volcanicTexture(shades: number[], seed: number): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = seed * 7919 + 71;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [dark, mid, base, lit] = shades.map(cssColor);
  const rust = shades[4] as number | undefined;
  const grain = rust !== undefined ? cssColor(rust) : '#8a5a3c';
  const fade = (hex: number) => `rgba(${hex >> 16}, ${(hex >> 8) & 255}, ${hex & 255}, 0)`;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // Oxidised rock in the source rim's maroon (the user, 2026-12-06: "I really like the maroonish color"): two
  // variants of four are red slabs, washed whole, the others grey with one faint wide flush, so the floor reads
  // as a mix of red and grey rocks rather than stained. The mottling and bubbles after break the wash up.
  if (rust !== undefined) {
    if (seed % 2 === 0) {
      ctx.globalAlpha = seed === 2 ? 0.42 : 0.3;
      ctx.fillStyle = cssColor(rust);
      ctx.fillRect(0, 0, size, size);
    } else {
      const [x, y, r] = [rnd() * size, rnd() * size, 90 + rnd() * 50];
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, cssColor(rust));
      g.addColorStop(1, fade(rust));
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
    ctx.globalAlpha = 1;
  }
  // Mottling: big soft patches, darker and lighter.
  for (let i = 0; i < 14; i++) {
    const [x, y, r] = [rnd() * size, rnd() * size, 18 + rnd() * 40];
    const hex = shades[i % 3 === 0 ? 3 : i % 3 === 1 ? 0 : 1];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, cssColor(hex));
    g.addColorStop(1, fade(hex));
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Chipped edges: a dark band round the slab, bitten deeper here and there.
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = dark;
  const band = 6;
  ctx.fillRect(0, 0, size, band);
  ctx.fillRect(0, size - band, size, band);
  ctx.fillRect(0, 0, band, size);
  ctx.fillRect(size - band, 0, band, size);
  for (let i = 0; i < 12; i++) {
    const along = rnd() * size;
    const [x, y] = [[along, 0], [along, size], [0, along], [size, along]][Math.floor(rnd() * 4)];
    const r = 5 + rnd() * 11;
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      ctx.lineTo(x + Math.cos(a) * r * (0.6 + rnd() * 0.5), y + Math.sin(a) * r * (0.6 + rnd() * 0.5));
    }
    ctx.fill();
  }
  // A crack or two, jagged, with a lit edge beside the dark.
  for (let i = 0; i < 1 + Math.floor(rnd() * 2); i++) {
    const pts: [number, number][] = [];
    let [x, y] = [rnd() * size, rnd() * size];
    const a = rnd() * Math.PI * 2;
    for (let step = 0; step < 7; step++) {
      pts.push([x, y]);
      x += Math.cos(a + (rnd() - 0.5) * 1.6) * 14;
      y += Math.sin(a + (rnd() - 0.5) * 1.6) * 14;
    }
    for (const [off, color, width, alpha] of [[1.2, lit, 1, 0.35], [0, dark, 1.6, 0.8]] as const) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      pts.forEach(([px, py]) => ctx.lineTo(px + off, py + off));
      ctx.stroke();
    }
  }
  // Gas bubbles: hollows of every size, a lit lip on the side away from the light.
  for (let i = 0; i < 90; i++) {
    const [x, y] = [rnd() * size, rnd() * size];
    const r = rnd() < 0.85 ? 0.8 + rnd() * 1.8 : 2.6 + rnd() * 2.6;
    const squash = 0.6 + rnd() * 0.4;
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = lit;
    ctx.beginPath();
    ctx.ellipse(x + r * 0.35, y + r * 0.35, r, r * squash, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * squash, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grit, and a few rusty grains.
  for (let i = 0; i < 1400; i++) {
    ctx.globalAlpha = 0.18 + rnd() * 0.25;
    ctx.fillStyle = rnd() < (rust !== undefined ? 0.08 : 0.02) ? grain : rnd() < 0.55 ? dark : rnd() < 0.5 ? mid : lit;
    ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd(), 1 + rnd());
  }
  ctx.globalAlpha = 1;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function flagstoneTexture(shades: number[], seed: number): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = seed * 7919 + 13;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [dark, base, lit, bright] = shades.map(cssColor);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // Weathering: soft round blotches, lighter and darker.
  for (let i = 0; i < 16; i++) {
    const [x, y, r] = [rnd() * size, rnd() * size, 12 + rnd() * 34];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, i % 3 ? lit : dark);
    g.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Worn, chipped edges: a darker band round the slab, bitten in here and there.
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = dark;
  const band = 7;
  ctx.fillRect(0, 0, size, band);
  ctx.fillRect(0, size - band, size, band);
  ctx.fillRect(0, 0, band, size);
  ctx.fillRect(size - band, 0, band, size);
  for (let i = 0; i < 9; i++) {
    const side = Math.floor(rnd() * 4);
    const along = rnd() * size;
    const r = 6 + rnd() * 12;
    const [x, y] = [[along, 0], [along, size], [0, along], [size, along]][side];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Long cracks.
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = dark;
  for (let i = 0; i < 3; i++) {
    ctx.lineWidth = 1 + rnd() * 1.2;
    let [x, y] = [rnd() * size, rnd() * size];
    const a = rnd() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let step = 0; step < 6; step++) {
      x += Math.cos(a + (rnd() - 0.5) * 1.2) * 16;
      y += Math.sin(a + (rnd() - 0.5) * 1.2) * 16;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Pits and grit.
  for (let i = 0; i < 60; i++) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = i % 3 ? dark : bright;
    ctx.beginPath();
    ctx.arc(rnd() * size, rnd() * size, 0.6 + rnd() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function slateTexture(shades: number[], seed: number): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = seed * 15485863;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [dark, base, lit, bright] = shades.map(cssColor);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // Broken facets at odd angles, as the rock split: long even bands would look like planks.
  for (let i = 0; i < 12; i++) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = i % 2 ? lit : dark;
    const [x, y, r] = [rnd() * size, rnd() * size, 14 + rnd() * 30];
    const turn = rnd() * Math.PI * 2;
    ctx.beginPath();
    const corners = 4 + Math.floor(rnd() * 3);
    for (let c = 0; c < corners; c++) {
      const a = turn + (c / corners) * Math.PI * 2;
      const reach = r * (0.6 + rnd() * 0.5);
      ctx[c ? 'lineTo' : 'moveTo'](x + Math.cos(a) * reach, y + Math.sin(a) * reach);
    }
    ctx.closePath();
    ctx.fill();
  }
  // Fine cracks.
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = dark;
    let [x, y] = [rnd() * size, rnd() * size];
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let step = 0; step < 4; step++) {
      x += (rnd() - 0.35) * 26;
      y += (rnd() - 0.5) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = bright;
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.5;
    ctx.fillRect(rnd() * size, rnd() * size, 1.2 + rnd() * 2.2, 1 + rnd());
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Wind-shaped snow: soft drifts, ripples with a lit and a shaded side, and a few bright sparkles. */
function snowTexture(shades: number[], seed: number): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = seed * 104729;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [shade, base, lit, bright] = shades.map(cssColor);
  /** The same color with no opacity: fading to plain `transparent` would fade through black. */
  const clear = (hex: number) => `rgba(${hex >> 16}, ${(hex >> 8) & 255}, ${hex & 255}, 0)`;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // Soft drifts: broad, faded pools of light and shade.
  for (let i = 0; i < 7; i++) {
    const [x, y, r] = [rnd() * size, rnd() * size, 40 + rnd() * 50];
    const isShade = i % 3 === 0;
    const pool = ctx.createRadialGradient(x, y, 0, x, y, r);
    pool.addColorStop(0, isShade ? shade : lit);
    pool.addColorStop(1, clear(isShade ? shades[0] : shades[2]));
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, size, size);
  }
  // Ripples, all roughly along one wind direction, drawn shaded side first and lit side just above.
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const [x, y, len, bow] = [rnd() * size * 0.6, rnd() * size, 60 + rnd() * 70, (rnd() - 0.5) * 26];
    const rise = -12 + rnd() * 8;
    const stroke = (color: string, width: number, alpha: number, dy: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(x, y + dy);
      ctx.quadraticCurveTo(x + len / 2, y + bow + dy, x + len, y + rise + dy);
      ctx.stroke();
    };
    stroke(shade, 3, 0.45, 2.5);
    stroke(bright, 2.5, 0.7, 0);
  }
  // Sparkles: tiny bright crystals where the sun catches the snow.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 26; i++) {
    ctx.globalAlpha = 0.6 + rnd() * 0.4;
    ctx.beginPath();
    ctx.arc(rnd() * size, rnd() * size, 0.7 + rnd() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Thin tapering roots around a soil clump, merged into one mesh per variant. */
const rootGeometries = [0, 1, 2, 3].map((variant) => {
  const roots: THREE.BufferGeometry[] = [];
  const count = 3 + variant;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + variant;
    const len = 0.35 + ((i * 37 + variant * 13) % 10) * 0.05;
    const root = new THREE.CylinderGeometry(0.042, 0.012, len, 5);
    root.translate(0, -len / 2, 0);
    root.rotateX(0.14 * Math.sin(a * 3));
    root.rotateZ(0.14 * Math.cos(a * 2));
    root.translate(Math.cos(a) * 0.24, -0.72, Math.sin(a) * 0.24);
    roots.push(root);
  }
  return mergeGeometries(roots)!;
});
/** The glowing ends of those same roots, one mesh per variant, so a tile's tips share one light color. */
const rootTipGeometries = [0, 1, 2, 3].map((variant) => {
  const tips: THREE.BufferGeometry[] = [];
  const count = 3 + variant;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + variant;
    const len = 0.35 + ((i * 37 + variant * 13) % 10) * 0.05;
    const tip = new THREE.SphereGeometry(0.045, 7, 5);
    tip.translate(0, -len, 0);
    tip.rotateX(0.14 * Math.sin(a * 3));
    tip.rotateZ(0.14 * Math.cos(a * 2));
    tip.translate(Math.cos(a) * 0.24, -0.72, Math.sin(a) * 0.24);
    tips.push(tip);
  }
  return mergeGeometries(tips)!;
});
const clumpGeometry = new THREE.SphereGeometry(0.38, 14, 10);
const driftGeometry = new THREE.SphereGeometry(1, 10, 6);

/** Clusters of icicles hanging from the soil, merged into one mesh per variant. */
const icicleGeometries = [0, 1, 2, 3].map((variant) => {
  const icicles: THREE.BufferGeometry[] = [];
  const count = 4 + variant;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + variant * 1.3;
    const len = 0.28 + ((i * 41 + variant * 17) % 10) * 0.075;
    const radius = 0.045 + ((i * 23 + variant) % 4) * 0.012;
    const spike = new THREE.ConeGeometry(radius, len, 7);
    spike.rotateX(Math.PI);
    const ring = 0.14 + ((i * 7) % 3) * 0.1;
    spike.translate(Math.cos(a) * ring, -0.62 - len / 2, Math.sin(a) * ring);
    icicles.push(spike);
  }
  return mergeGeometries(icicles)!;
});

/** Hard hanging splinters of rock, flat-shaded so they stay jagged, merged into one mesh per variant. */
const shardGeometries = [0, 1, 2, 3].map((variant) => {
  const shards: THREE.BufferGeometry[] = [];
  const count = 3 + variant;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + variant * 0.9;
    const len = 0.32 + ((i * 29 + variant * 11) % 10) * 0.085;
    const radius = 0.11 + ((i * 13 + variant) % 4) * 0.04;
    const shard = new THREE.ConeGeometry(radius, len, 4);
    shard.rotateX(Math.PI);
    shard.rotateY(a * 2);
    shard.rotateZ(0.14 * Math.sin(a * 3));
    const ring = 0.1 + ((i * 5) % 3) * 0.11;
    shard.translate(Math.cos(a) * ring, -0.62 - len / 2, Math.sin(a) * ring);
    shards.push(shard);
  }
  return mergeGeometries(shards)!;
});
const brassRingGeometry = new THREE.TorusGeometry(0.44, 0.014, 6, 28);

/** Dangling pegs and connector bars under a plastic tile, merged into one mesh per variant. */
const hangingPegGeometries = [0, 1, 2, 3].map((variant) => {
  const parts: THREE.BufferGeometry[] = [];
  const count = 4 + variant;
  const ends: [number, number, number][] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + variant * 1.1;
    const len = 0.26 + ((i * 37 + variant * 13) % 10) * 0.065;
    const radius = 0.04 + ((i * 11 + variant) % 3) * 0.012;
    const ring = 0.12 + ((i * 5) % 3) * 0.11;
    const [x, z] = [Math.cos(a) * ring, Math.sin(a) * ring];
    const shaft = new THREE.CylinderGeometry(radius, radius, len, 10);
    shaft.translate(x, -0.62 - len / 2, z);
    const cap = new THREE.CylinderGeometry(radius * 1.7, radius * 1.7, 0.055, 12);
    cap.translate(x, -0.62 - len, z);
    parts.push(shaft, cap);
    ends.push([x, -0.62 - len * 0.55, z]);
  }
  // A connector bar between two neighbors, so it reads as parts of a kit rather than spikes.
  const [from, to] = [new THREE.Vector3(...ends[0]), new THREE.Vector3(...ends[1])];
  const span = from.distanceTo(to);
  const bar = new THREE.CylinderGeometry(0.03, 0.03, span, 8);
  bar.rotateZ(Math.PI / 2);
  bar.rotateY(-Math.atan2(to.z - from.z, to.x - from.x));
  bar.translate((from.x + to.x) / 2, Math.max(from.y, to.y), (from.z + to.z) / 2);
  parts.push(bar);
  return mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
});

/** One tile of tread, as a plane that sits between the belt's rails, with u running along the arrow. */
const treadGeometry = new THREE.PlaneGeometry(0.98, 0.8);
const treadScroll = new THREE.Vector2();
let sharedTread: THREE.MeshStandardMaterial | null = null;

/** Chunky tread links on one scrolling texture: every belt shares it, so it costs one update a frame. */
function treadMaterial(): THREE.MeshStandardMaterial {
  if (sharedTread) return sharedTread;
  const [w, h] = [256, 128];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#26242c';
  ctx.fillRect(0, 0, w, h);
  const links = 4;
  for (let i = 0; i < links; i++) {
    const x = (i / links) * w;
    ctx.fillStyle = '#6d6974';
    ctx.fillRect(x + 8, 4, w / links - 16, h - 8);
    ctx.fillStyle = '#918d98';
    ctx.fillRect(x + 8, 4, 10, h - 8);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.offset = treadScroll;
  sharedTread = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.5, roughness: 0.4 });
  sharedTread.userData.keptBetweenLevels = true;
  return sharedTread;
}

/** What's under a floating tile: soil, and either hanging rock or a clump with dangling roots. */
function earth(jitter: number, theme: Theme): THREE.Object3D {
  const g = new THREE.Group();
  g.userData.earth = true;
  const dirt = box(0.9, 0.45, 0.9, theme.earth.soil, theme.finish.plastic ? { roughness: 0.35 } : {});
  dirt.position.y = -0.4;
  g.add(dirt);
  if (theme.earth.style === 'plain') return g;
  if (theme.earth.style === 'drips') {
    // Paint run down the tile's sides and hanging underneath, in off-palette colors only, so nothing
    // here echoes a switch, belt or paint color (look session: drips in browns, ochres, creams, greys).
    let s = Math.floor(jitter * 1e6) + 7;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const count = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < count; i++) {
      const color = DRIP_COLORS[Math.floor(rand() * DRIP_COLORS.length)];
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35 });
      const side = Math.floor(rand() * 4);
      const along = (rand() - 0.5) * 0.7;
      const len = 0.1 + rand() * 0.22;
      // Down a side face, from just under the top.
      const run = new THREE.Mesh(new THREE.CapsuleGeometry(0.025 + rand() * 0.015, len, 3, 6), mat);
      const [nx, nz] = [[0, -1], [0, 1], [-1, 0], [1, 0]][side];
      run.position.set(nx ? nx * 0.495 : along, -0.04 - len / 2, nz ? nz * 0.495 : along);
      g.add(run);
      // And a drop hanging below the tile.
      if (rand() < 0.6) {
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.035 + rand() * 0.03, 8, 6), mat);
        drop.position.set((rand() - 0.5) * 0.6, -0.65 - rand() * 0.15, (rand() - 0.5) * 0.6);
        drop.scale.y = 1.6;
        g.add(drop);
      }
    }
    return g;
  }
  if (theme.earth.style === 'roots' || theme.earth.style === 'glowroots') {
    const clump = new THREE.Mesh(clumpGeometry, new THREE.MeshStandardMaterial({ color: theme.earth.soil, roughness: 1 }));
    clump.position.y = -0.62;
    clump.scale.set(1, 0.55 + jitter * 0.3, 1);
    const variant = Math.floor(jitter * rootGeometries.length);
    const roots = new THREE.Mesh(
      rootGeometries[variant],
      new THREE.MeshStandardMaterial({ color: theme.earth.hanging, roughness: 1 }),
    );
    g.add(clump, roots);
    if (theme.earth.style === 'glowroots') g.add(new THREE.Mesh(rootTipGeometries[variant], new THREE.MeshBasicMaterial({ color: 0xbfe2ff })));
    return g;
  }
  if (theme.earth.style === 'shards') {
    const shards = new THREE.Mesh(
      shardGeometries[Math.floor(jitter * shardGeometries.length)],
      new THREE.MeshStandardMaterial({ color: theme.earth.hanging, roughness: 1, flatShading: true }),
    );
    g.add(shards);
    return g;
  }
  if (theme.earth.style === 'pegs') {
    const pegs = new THREE.Mesh(
      hangingPegGeometries[Math.floor(jitter * hangingPegGeometries.length)],
      new THREE.MeshStandardMaterial({ color: theme.earth.hanging, roughness: 0.3 }),
    );
    g.add(pegs);
    return g;
  }
  if (theme.earth.style === 'icicles') {
    const icicles = new THREE.Mesh(
      icicleGeometries[Math.floor(jitter * icicleGeometries.length)],
      new THREE.MeshStandardMaterial({ color: theme.earth.hanging, roughness: 0.25 }),
    );
    g.add(icicles);
    return g;
  }
  if (jitter > 0.35) {
    const h = 0.4 + jitter * 0.9;
    const rock = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, h, 5),
      new THREE.MeshStandardMaterial({ color: theme.earth.hanging, roughness: 1, flatShading: true }),
    );
    rock.rotation.x = Math.PI;
    rock.rotation.y = jitter * 6;
    rock.position.y = -0.62 - h / 2;
    g.add(rock);
  }
  return g;
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const easeIn = (t: number) => t * t;
const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const easeOut = (t: number) => 1 - (1 - t) ** 2;
/** Eases in and ends at full speed (slope 1), for a roll that tips on over the edge into a fall. */
const easeInOn = (t: number) => t * t * (2 - t);
/** Slows, but ends still moving at half its average speed, for a slide that goes off the end into nothing. */
const easeOutSome = (t: number) => t * (1.5 - 0.5 * t);
const EASE_OUT_SOME_END = 0.5;
/** Where `easeOutBounce` first reaches the ground. */
const BOUNCE_HIT = 1 / 2.75;

function easeOutBounce(t: number): number {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
}

/** A sky full of stars around the level, for the Starfall night. */
function makeStars(): THREE.Points {
  const pts: number[] = [];
  const colors: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < 900; i++) {
    const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
    // Far beyond the home world and moon, so they pass in front of the stars.
    v.multiplyScalar(340 + Math.random() * 110);
    pts.push(v.x, v.y, v.z);
    c.setHSL(0.6 + Math.random() * 0.15, 0.6, 0.75 + Math.random() * 0.25);
    colors.push(c.r, c.g, c.b);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Points(geom, new THREE.PointsMaterial({ size: 3.4, vertexColors: true, sizeAttenuation: true, map: softDot(), transparent: true, depthWrite: false }));
}

const footprintBar = new THREE.BoxGeometry(1, 0.004, 1);
const footprintFill = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/** The colors of the block's two coats, local +y then −y, for its pose (see State.paint for the halves' order). */
function coatColors(b: Block, p: [Paint, Paint] | undefined): [Paint, Paint] {
  if (!p) return [0, 0];
  if (blockLength(b) === 1) return [p[0], p[0]];
  return b.o === 'S' ? [p[1], p[0]] : b.o === 'X' ? [p[0], p[1]] : [p[1], p[0]];
}

/**
 * A gate's stencil sheet, 0.84 by 0.6 and 0.1 thick, centered, with its color's shapes cut through:
 * red a circle, blue a square, yellow a triangle; a mix both of its primaries' shapes side by side
 * (purple circle and square, orange circle and triangle, green square and triangle). The shapes tell the
 * colors apart in black and white, where red, blue and purple look alike. One geometry per color.
 */
const stencilCache = new Map<number, THREE.BufferGeometry>();
const GATE_SHAPES: Record<number, ('circle' | 'square' | 'triangle')[]> = {
  1: ['circle'],
  2: ['square'],
  3: ['triangle'],
  4: ['circle', 'square'],
  5: ['circle', 'triangle'],
  6: ['square', 'triangle'],
};
function stencilGeometry(color: Paint, d = 0.1): THREE.BufferGeometry {
  const key = color * 1000 + Math.round(d * 1000);
  const cached = stencilCache.get(key);
  if (cached) return cached;
  const [w, h] = [0.84, 0.6];
  const outline = new THREE.Shape();
  outline.moveTo(-w / 2, -h / 2);
  outline.lineTo(w / 2, -h / 2);
  outline.lineTo(w / 2, h / 2);
  outline.lineTo(-w / 2, h / 2);
  outline.lineTo(-w / 2, -h / 2);
  const shapes = GATE_SHAPES[color] ?? [];
  const pair = shapes.length === 2;
  const size = pair ? 0.28 : 0.42;
  shapes.forEach((kind, k) => {
    const cx = pair ? (k === 0 ? -0.2 : 0.2) : 0;
    const hole = new THREE.Path();
    if (kind === 'circle') hole.absarc(cx, 0, size / 2, 0, Math.PI * 2, true);
    else if (kind === 'square') {
      hole.moveTo(cx - size / 2, -size / 2);
      hole.lineTo(cx - size / 2, size / 2);
      hole.lineTo(cx + size / 2, size / 2);
      hole.lineTo(cx + size / 2, -size / 2);
      hole.lineTo(cx - size / 2, -size / 2);
    } else {
      // An equilateral triangle about as wide as the square, sitting a little low so it looks centered.
      const r = size * 0.62;
      const lift = -r * 0.15;
      hole.moveTo(cx, r + lift);
      hole.lineTo(cx + r * 0.866, -r * 0.5 + lift);
      hole.lineTo(cx - r * 0.866, -r * 0.5 + lift);
      hole.lineTo(cx, r + lift);
    }
    outline.holes.push(hole);
  });
  const geom = new THREE.ExtrudeGeometry(outline, { depth: d, bevelEnabled: false, curveSegments: 20 });
  geom.translate(0, 0, -d / 2);
  // The splatter texture tiles over the panel instead of stretching from the shape's coordinates.
  const uv = geom.attributes.uv;
  for (let v = 0; v < uv.count; v++) uv.setXY(v, uv.getX(v) * 1.2, uv.getY(v) * 1.2);
  stencilCache.set(key, geom);
  return geom;
}

/** A green self-healing cutting mat: a light grid, every fourth line stronger. Shared. */
let sharedCuttingMat: THREE.CanvasTexture | null = null;
function cuttingMatTexture(): THREE.CanvasTexture {
  if (sharedCuttingMat) return sharedCuttingMat;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2f6b52';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i <= 16; i++) {
    const p = (i / 16) * size;
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(220, 240, 225, 0.75)' : 'rgba(220, 240, 225, 0.3)';
    ctx.lineWidth = i % 4 === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  sharedCuttingMat = new THREE.CanvasTexture(canvas);
  sharedCuttingMat.colorSpace = THREE.SRGBColorSpace;
  sharedCuttingMat.userData = { keptBetweenLevels: true };
  return sharedCuttingMat;
}

/** Drips under a canvas floor: off-palette paint only (browns, ochres, creams, greys). */
const DRIP_COLORS = [0x7a5638, 0xb0854a, 0xd8c7a0, 0x8b8680, 0x5e4b3c, 0xc4a777];

/** A fading coat sits just outside the coat under it. */
const fadeGeometry = new THREE.BoxGeometry(1.012, 0.99, 1.012);
const PAINT_FADE_MS = 380;
/** A stencil gate's sheet sinking or rising. */
const GATE_MS = 140;

/**
 * Paint colors by index (see Paint): stand-ins until the studio's tile sheet. Plain hues, spread in
 * brightness so neighbors still differ in black and white; mud a dull brown.
 */
const PAINT_COLORS = [0xffffff, 0xd8302a, 0x2357d6, 0xf4cf2e, 0x8a3fc4, 0xf28a1e, 0x2f9e44, 0x6e5a3e];

/**
 * Paint, by color: splattered in lighter and darker shades of its color, so it looks like paint (the
 * user's call over stripes and dots). The same splatter every load (a fixed seed).
 * `dim` is the idle cube's darker copy. Cached: one material each.
 */
/** An ash switch's bar: one stroke of its X, as long as a heavy switch's. */
const ASH_BAR = new THREE.BoxGeometry(0.8, 0.1, 0.2);
/** An ash switch's plate, where its X's arms cross, standing a little proud of them. */
const ASH_PLATE = new THREE.BoxGeometry(0.46, 0.06, 0.46);

/**
 * Black ash (the user, 2026-12-27: "more natural like coating the block in black ashes"; pale and cracked before):
 * soft drifts of charcoal, a dusting of grey, and loose flakes with a shadow under each. It repeats without a seam.
 * One texture for the switch, the coat and the crusts on lava.
 */
let ashCanvas: HTMLCanvasElement | null = null;
function ashPicture(): HTMLCanvasElement {
  if (ashCanvas) return ashCanvas;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#39363b';
  ctx.fillRect(0, 0, size, size);
  let seed = 4111;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Whatever crosses an edge comes back in on the far side.
  const around = (x: number, y: number, r: number, draw: (x: number, y: number) => void) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size])
      if (x + ox > -r && x + ox < size + r && y + oy > -r && y + oy < size + r) draw(x + ox, y + oy);
  };
  for (let i = 0; i < 70; i++) {
    const [r, tone] = [14 + rand() * 34, rand() < 0.55 ? '16,15,17' : '104,99,105'];
    around(rand() * size, rand() * size, r, (x, y) => {
      const drift = ctx.createRadialGradient(x, y, 0, x, y, r);
      drift.addColorStop(0, `rgba(${tone},0.42)`);
      drift.addColorStop(1, `rgba(${tone},0)`);
      ctx.fillStyle = drift;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
  for (let i = 0; i < 1100; i++) {
    const k = rand();
    ctx.fillStyle = k < 0.5 ? 'rgba(10,9,11,0.6)' : k < 0.9 ? 'rgba(110,105,110,0.4)' : 'rgba(170,164,166,0.5)';
    const d = 0.8 + rand() * 1.5;
    ctx.fillRect(rand() * size, rand() * size, d, d);
  }
  // Flakes: small torn scraps lying every way.
  for (let i = 0; i < 46; i++) {
    const [r, turn, tone] = [2.5 + rand() * 5, rand() * Math.PI, ['#4b484e', '#5f5b61', '#77727a'][Math.floor(rand() * 3)]];
    const rim = Array.from({ length: 7 }, (_, n) => {
      const a = (n / 7) * Math.PI * 2;
      const [px, py] = [Math.cos(a) * r * (0.7 + rand() * 0.5), Math.sin(a) * r * 0.6 * (0.7 + rand() * 0.5)];
      return [px * Math.cos(turn) - py * Math.sin(turn), px * Math.sin(turn) + py * Math.cos(turn)];
    });
    around(rand() * size, rand() * size, 12, (x, y) => {
      for (const [color, off] of [['#121114', 1.5], [tone, 0]] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const [px, py] of rim) ctx.lineTo(x + px + off, y + py + off);
        ctx.fill();
      }
    });
  }
  return (ashCanvas = c);
}

let ashMat: THREE.MeshStandardMaterial | null = null;
function ashMaterial(): THREE.MeshStandardMaterial {
  if (ashMat) return ashMat;
  const map = new THREE.CanvasTexture(ashPicture());
  map.colorSpace = THREE.SRGBColorSpace;
  return (ashMat = new THREE.MeshStandardMaterial({ map, roughness: 1 }));
}

/** Black ash for the crusts on lava, laid by where a plate lies. Each plate clones it, for its glow. */
let crustMat: THREE.MeshStandardMaterial | null = null;
function crustMaterial(): THREE.MeshStandardMaterial {
  if (crustMat) return crustMat;
  const map = new THREE.CanvasTexture(ashPicture());
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return (crustMat = new THREE.MeshStandardMaterial({ map, roughness: 1 }));
}

/** Dots as on a die, by count. */
const DIE: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  7: [[-1, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [1, 1]],
};
/**
 * The count, laid out as on a die, `n` holes `gap` apart in the middle of a square canvas: each one burned ragged
 * through the ash, with embers in it and a hairline crack or two running out (four lit ones looked like crabs) (the user, 2026-12-27: "more natural so it
 * cosmetically fits while also remaining readable"; round dots before). The color map has the charred holes and the
 * paler ash crumbling round them; the glow map (`glow`) the embers, so they can dim and come up.
 */
function drawPips(ctx: CanvasRenderingContext2D, size: number, n: number, gap: number, r: number, glow = false): void {
  let seed = 977;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [dx, dy] of DIE[Math.min(n, 7)] ?? []) {
    const [x, y] = [size / 2 + dx * gap, size / 2 + dy * gap];
    const rim = Array.from({ length: 11 }, (_, i) => [((i + rand() * 0.6) / 11) * Math.PI * 2, 0.76 + rand() * 0.5]);
    const cracks = Array.from({ length: 2 }, (_, i) => [((i + 0.1 + rand() * 0.8) / 2) * Math.PI * 2, 1.45 + rand() * 0.4, (rand() - 0.5) * 0.7]);
    const hole = (k: number, color: string | CanvasGradient) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [a, far] of rim) ctx.lineTo(x + Math.cos(a) * r * far * k, y + Math.sin(a) * r * far * k);
      ctx.fill();
    };
    const crack = (wide: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const [a, far, bend] of cracks) {
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
        ctx.lineTo(x + Math.cos(a + bend) * r * 1.2, y + Math.sin(a + bend) * r * 1.2);
        ctx.lineTo(x + Math.cos(a) * r * far, y + Math.sin(a) * r * far);
        ctx.stroke();
      }
    };
    if (!glow) {
      hole(1.36, '#5d585c');
      crack(r * 0.14, '#100d0e');
      hole(1.2, '#100d0e');
      hole(1, '#3a1a10');
      continue;
    }
    const ember = ctx.createRadialGradient(x - r * 0.15, y - r * 0.15, 0, x, y, r * 1.15);
    for (const [at, color] of [[0, '#fff0a8'], [0.4, '#ffbe3a'], [0.72, '#ff7a14'], [1, '#d8380e']] as const) ember.addColorStop(at, color);
    hole(1, ember);
  }
}

/**
 * The top of an ash switch's plate (the user, 2026-12-10: a switch giving one move looked like one giving three):
 * whole crust with the dots the block will wear once pressed, drawn larger to read on the floor.
 */
const ashFaces = new Map<number, THREE.MeshStandardMaterial>();
function ashFace(n: number): THREE.MeshStandardMaterial {
  const cached = ashFaces.get(n);
  if (cached) return cached;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(ashPicture(), 0, 0);
  ctx.strokeStyle = '#9d968e';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);
  drawPips(ctx, size, n, 74, 30);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: pipGlow(n, 74, 30), emissive: 0xffffff, emissiveIntensity: 1, roughness: 1 });
  ashFaces.set(n, mat);
  return mat;
}

/** Just the dots' glowing cores, as an emissive map. Cached per count and spacing. */
const pipGlows = new Map<string, THREE.Texture>();
function pipGlow(n: number, gap: number, r: number): THREE.Texture {
  const key = `${n} ${gap} ${r}`;
  const cached = pipGlows.get(key);
  if (cached) return cached;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  drawPips(ctx, size, n, gap, r, true);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  pipGlows.set(key, map);
  return map;
}

/**
 * The ash coat (the user's pick, 2026-12-10; made plain 2026-12-12; black 2026-12-27): ash caked over the block, with the count
 * as glowing dots, as on a die. One plain material per count, cached, so a change of count is a swap of
 * materials that share one shader; the idle cube's is darker.
 */
const ashCountCoats = new Map<string, THREE.MeshStandardMaterial>();
function ashCoatMaterial(n: number, dim: boolean): THREE.MeshStandardMaterial {
  const key = `${n} ${dim}`;
  const cached = ashCountCoats.get(key);
  if (cached) return cached;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(ashPicture(), 0, 0);
  drawPips(ctx, size, n, 60, 25);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  // Repeated up the block's sides, a die per square (`ashShellGeometry`).
  map.wrapT = THREE.RepeatWrapping;
  const glow = pipGlow(n, 60, 25).clone();
  glow.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: glow,
    emissive: 0xffffff,
    emissiveIntensity: dim ? 0.55 : 1.1,
    roughness: 1,
    vertexColors: true,
    color: dim ? 0x8c8c8c : 0xffffff,
  });
  mat.userData.glow = mat.emissiveIntensity;
  ashCountCoats.set(key, mat);
  return mat;
}

/** The idle cube's paint: a plain shell, a hair over it. */
const TWIN_PAINT = new THREE.BoxGeometry(1.004, 1.97, 1.004);

/**
 * The ash shell for a block `n` squares long, in the block's own frame, where its length runs up y and the block is
 * scaled to `n / 2`: caked on unevenly, a little thicker here and there, with paler dust caught along its edges (they
 * keep a black block's shape clear against dark rock). Its four long sides' texture repeats once per square, so
 * each square of the block shows one die. Cached per length.
 */
const ashShells = new Map<number, THREE.BufferGeometry>();
function ashShellGeometry(n: number): THREE.BufferGeometry {
  const cached = ashShells.get(n);
  if (cached) return cached;
  const [half, tall] = [0.496, n / 2 - 0.004];
  const geo = new THREE.BoxGeometry(half * 2, tall * 2, half * 2, 12, 12 * n, 12);
  const { uv, position: pos } = geo.attributes;
  // Faces in order +x, -x, +y, -y, +z, -z: the ends are the 2 × 13 × 13 vertices after the first two sides'.
  const side = 13 * (12 * n + 1);
  for (let v = 0; v < uv.count; v++) if (v < side * 2 || v >= side * 2 + 338) uv.setY(v, uv.getY(v) * n);
  const lump = (x: number, y: number, z: number) =>
    0.5 + 0.2 * Math.sin(x * 9 + y * 5 + 1) + 0.17 * Math.sin(y * 13 - z * 8 + 2) + 0.13 * Math.sin(z * 17 + x * 11 + y * 3);
  const colors = new Float32Array(uv.count * 3);
  for (let v = 0; v < uv.count; v++) {
    const [x, y, z] = [pos.getX(v), pos.getY(v), pos.getZ(v)];
    // Pushed out along every side it lies on, by where it is, so the faces stay joined at the edges.
    const out = 0.026 * lump(x, y, z);
    const push = (at: number, end: number) => (Math.abs(at) > end - 0.001 ? at + Math.sign(at) * out : at);
    pos.setXYZ(v, push(x, half), push(y, tall) / (n / 2), push(z, half));
    const [, near] = [half - Math.abs(x), tall - Math.abs(y), half - Math.abs(z)].sort((a, b) => a - b);
    const dust = Math.max(0, 1 - near / (0.07 + 0.12 * lump(z * 2, x * 2, y * 2)));
    colors.fill(1 + 5 * dust * (0.4 + 0.8 * lump(y * 3, z * 3, x * 3)), v * 3, v * 3 + 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  ashShells.set(n, geo);
  return geo;
}

/** Every coat's embers back to full, as a change of count stopped part way could leave one dimmed. */
function resetCoatGlows(): void {
  for (const mat of ashCountCoats.values()) mat.emissiveIntensity = mat.userData.glow;
}

/** How long the old count's embers take to dim, the coat to bump to the new count (or off), and to settle onto a bare block. */
const ASH_DIM_MS = 110;
const ASH_POP_MS = 220;
const ASH_COAT_MS = 260;

/** How long lava takes to crust over under a coat, and a crust to crack and sink once left. */
const CRUST_GROW_MS = 320;
const CRUST_SINK_MS = 820;

/**
 * An ash crust on lava: four torn clods of black ash, with lava showing in the ragged cracks between them, their
 * tops level with the floor's, so the block stands on them. Toward lava or open air it spreads a little past the
 * tile (`spread` says which way: east, west, south, north), so it shows round the block resting on it; it stops
 * at the tile's edge beside floor. Each clod has its own material, for the glow.
 */
function makeCrust(spread: { e: boolean; w: boolean; s: boolean; n: boolean }, surface: THREE.Plane): THREE.Group {
  const g = new THREE.Group();
  for (const { geo, x, z } of crustPlates(spread)) {
    const mat = crustMaterial().clone();
    mat.emissive.setHex(0xff6a1a);
    mat.emissiveIntensity = 0;
    // Cut off at the lava's surface, so a plate sinking past the board's edge doesn't show below it.
    mat.clippingPlanes = [surface];
    const plate = new THREE.Mesh(geo, mat);
    plate.position.set(x, 0, z);
    plate.receiveShadow = true;
    g.add(plate);
  }
  return g;
}

/** A crust's four clods, each about its own middle. Cached for each way it spreads, so a move builds nothing new. */
const crustShapes = new Map<string, { geo: THREE.BufferGeometry; x: number; z: number }[]>();
function crustPlates(spread: { e: boolean; w: boolean; s: boolean; n: boolean }): { geo: THREE.BufferGeometry; x: number; z: number }[] {
  const key = [spread.e, spread.w, spread.s, spread.n].join();
  const cached = crustShapes.get(key);
  if (cached) return cached;
  // How far the cracks wander off the middle lines, from the tile's middle outward, and the rim's tears.
  const wander = (t: number, k: number) => 0.07 * Math.sin(t * 9 + k * 2.1) + 0.035 * Math.sin(t * 23 + k);
  const tear = (t: number, k: number) => 0.035 * Math.sin(t * 11 + k * 1.7) + 0.025 * Math.sin(t * 27 + k * 3);
  const SEAM = 0.022;
  const STEPS = 7;
  const plates = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dz]) => {
    const [opensX, opensZ] = [dx > 0 ? spread.e : spread.w, dz > 0 ? spread.s : spread.n];
    const [outX, outZ] = [opensX ? 0.68 : 0.48, opensZ ? 0.68 : 0.48];
    const rim: [number, number][] = [];
    const steps = Array.from({ length: STEPS }, (_, n) => n / STEPS);
    // Out along the crack to the east or west, round the rim, and back in along the one to the north or south.
    const seamZ = (x: number) => wander(x, 1) - wander(0, 1) + dz * SEAM;
    const seamX = (z: number) => wander(z, 4) - wander(0, 4) + dx * SEAM;
    const [endZ, endX] = [seamZ(dx * outX), seamX(dz * outZ)];
    for (const t of steps) rim.push([dx * (SEAM + (outX - SEAM) * t), seamZ(dx * outX * t)]);
    for (const t of steps) rim.push([dx * (outX + (opensX ? tear(t * dz, dx) : 0)), endZ + (dz * outZ - endZ) * t]);
    for (const t of steps) rim.push([dx * outX + (endX - dx * outX) * t, dz * (outZ + (opensZ ? tear((1 - t) * dx, dz + 5) : 0))]);
    for (const t of steps) rim.push([seamX(dz * outZ * (1 - t)), dz * (outZ - (outZ - SEAM) * t)]);
    const [x, z] = [(dx * outX) / 2, (dz * outZ) / 2];
    const shape = new THREE.Shape(rim.map(([px, pz]) => new THREE.Vector2(px - x, z - pz)));
    // Drawn flat, then laid down with its top at the floor's.
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.07, 0);
    // The picture laid by the tile, not the clod: where two crusts overlap they show the same ash, so nothing flickers.
    const uv = geo.attributes.uv;
    for (let v = 0; v < uv.count; v++) uv.setXY(v, uv.getX(v) + x, uv.getY(v) - z);
    return { geo, x, z };
  });
  crustShapes.set(key, plates);
  return plates;
}

function disposeCrust(g: THREE.Group): void {
  g.removeFromParent();
  for (const p of g.children) ((p as THREE.Mesh).material as THREE.Material).dispose();
}

/** The cells where the block or the idle cube rests on live lava without burning: under spent coats. */
function restingOnLava(level: Level | null | undefined, state: State): { x: number; y: number }[] {
  if (!level || !level.tiles.includes(Tile.Ash)) return [];
  const cells = [...blockCells(state.block), ...(state.other ? [[state.other.x, state.other.y] as [number, number]] : [])];
  return cells.filter(([x, y]) => lavaAt(level, state, x, y)).map(([x, y]) => ({ x, y }));
}

const paintMats = new Map<string, THREE.MeshStandardMaterial>();
function paintMaterial(color: Paint, dim = false): THREE.MeshStandardMaterial {
  const key = `${color}${dim ? 'd' : ''}`;
  let mat = paintMats.get(key);
  if (mat) return mat;
  const base = new THREE.Color(PAINT_COLORS[color]);
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  // A small seeded generator, so the splatter is the same every time.
  let seed = color * 7919;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const shade = (k: number) => `#${base.clone().multiplyScalar(k).getHexString()}`;
  // Draw each splat on all four sides as well, so the texture tiles without seams.
  const blot = (x: number, y: number, r: number) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = shade(rand() < 0.5 ? 0.6 + rand() * 0.12 : 1.2 + rand() * 0.15);
    const [x, y, r] = [rand() * size, rand() * size, 5 + rand() * 11];
    blot(x, y, r);
    // A ring of droplets thrown off each splat, smaller further out.
    const drops = 4 + Math.floor(rand() * 6);
    for (let d = 0; d < drops; d++) {
      const a = rand() * Math.PI * 2;
      const dist = r * (1.3 + rand() * 1.4);
      blot(x + Math.cos(a) * dist, y + Math.sin(a) * dist, 1 + rand() * r * 0.25);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  mat = new THREE.MeshStandardMaterial({ map, roughness: 0.45, color: dim ? 0x6b6b6b : 0xffffff });
  paintMats.set(key, mat);
  return mat;
}

/** A flat rectangle lying on a floor: a bright border and a faint fill. Sized by setFootprint. */
function makeFootprint(fill: THREE.MeshBasicMaterial, edge: THREE.MeshBasicMaterial): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(footprintFill, fill));
  for (let i = 0; i < 4; i++) g.add(new THREE.Mesh(footprintBar, edge));
  g.userData.mats = [fill, edge];
  return g;
}

/** Size a footprint to cover `w` by `d` tiles, around its center. */
function setFootprint(g: THREE.Group, w: number, d: number): void {
  const [fw, fd] = [w - FOOTPRINT_INSET * 2, d - FOOTPRINT_INSET * 2];
  const t = FOOTPRINT_BORDER;
  const [fill, ...bars] = g.children;
  fill.scale.set(fw, 1, fd);
  bars.forEach((bar, i) => {
    const across = i < 2;
    const side = i % 2 ? 1 : -1;
    bar.scale.set(across ? fw : t, 1, across ? t : fd);
    bar.position.set(across ? 0 : side * (fw - t) / 2, 0, across ? side * (fd - t) / 2 : 0);
  });
}

interface DarkTileView {
  layer: number;
  x: number;
  y: number;
  color: number;
  obj: THREE.Object3D;
  mats: THREE.Material[];
  fade: number;
  /** Where its fade is heading, and which fade owns it: a newer one (or an instant change) stops the older. */
  target: number;
  gen: number;
  /** The glow under a block resting on it in the dark. */
  glow: THREE.Object3D;
}

/** A flat square ring (a held switch's shape), in the XY plane like a torus. */
function squareRingGeometry(r: number, w: number): THREE.BufferGeometry {
  const shape = new THREE.Shape([new THREE.Vector2(-r - w, -r - w), new THREE.Vector2(r + w, -r - w), new THREE.Vector2(r + w, r + w), new THREE.Vector2(-r - w, r + w)]);
  shape.holes.push(new THREE.Path([new THREE.Vector2(-r, -r), new THREE.Vector2(-r, r), new THREE.Vector2(r, r), new THREE.Vector2(r, -r)]));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015);
}

/** A timed light's count: a small round badge that always faces the camera. */
class LampLabel {
  readonly sprite: THREE.Sprite;
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private shown = '';

  constructor(private color: number, private iron?: number) {
    this.canvas.width = this.canvas.height = 128;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, depthWrite: false }));
    this.sprite.scale.setScalar(0.42);
  }

  set(n: number, lit: boolean): void {
    const key = `${n},${lit}`;
    if (key === this.shown) return;
    this.shown = key;
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, 128, 128);
    const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
    if (this.iron !== undefined) {
      // The Hollow Deep: a dark badge in an iron ring, the number in the light's color, brighter while lit.
      g.beginPath();
      g.arc(64, 64, 56, 0, Math.PI * 2);
      g.fillStyle = lit ? 'rgba(18, 30, 32, 0.95)' : 'rgba(18, 24, 26, 0.85)';
      g.fill();
      g.lineWidth = 12;
      g.strokeStyle = hex(rimColor(this.iron, lit ? 1.9 : 1.4));
      g.stroke();
      g.fillStyle = lit ? hex(this.color) : hex(rimColor(this.color, 0.75));
      g.font = 'bold 76px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(n), 64, 68);
      this.texture.needsUpdate = true;
      return;
    }
    g.beginPath();
    g.arc(64, 64, 58, 0, Math.PI * 2);
    g.fillStyle = lit ? hex(this.color) : 'rgba(40, 38, 50, 0.85)';
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = lit ? '#ffffff' : hex(this.color);
    g.stroke();
    g.fillStyle = lit ? '#1d1a2b' : '#ffffff';
    g.font = 'bold 76px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), 64, 68);
    this.texture.needsUpdate = true;
  }
}

let sharedFootGlow: THREE.CanvasTexture | null = null;

/** A soft round glow, white at the middle fading to nothing, tinted by its material's color. */
function footGlowTexture(): THREE.CanvasTexture {
  if (sharedFootGlow) return sharedFootGlow;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  sharedFootGlow = new THREE.CanvasTexture(canvas);
  return sharedFootGlow;
}

/**
 * The charred chunks a block burning on the board crumbles into: two to a tile each way, in one instanced mesh, black
 * with a fading ember glow. `play(seconds, u)` drops them under gravity from where they sat in the block, each a
 * moment apart, drifting a little outward and turning as they fall; on the board they land and lie, over lava they
 * fall on through its surface (`plane` cuts them off there). Through `u` (0 to 1) they grey to ash, shrink and fade.
 */
function makeCrumbs(center: THREE.Vector3, w: number, d: number, height: number, overLava: (x: number, z: number) => boolean, plane: THREE.Plane): { mesh: THREE.InstancedMesh; play: (seconds: number, u: number) => void } {
  const step = 0.49;
  const size = 0.44;
  const [nx, ny, nz] = [w * 2, height * 2, d * 2];
  const mat = new THREE.MeshStandardMaterial({ color: 0x070505, emissive: 0xff5a14, emissiveIntensity: 0.04, roughness: 1, transparent: true, clippingPlanes: [plane] });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(size, size, size), mat, nx * ny * nz);
  mesh.visible = false;
  const base = center.y - height / 2;
  const pieces: { x: number; y: number; z: number; vx: number; vy: number; vz: number; delay: number; spin: THREE.Vector3; rate: number; land: number; floor: number }[] = [];
  const G = 14;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      for (let k = 0; k < nz; k++) {
        const x = center.x + (i - (nx - 1) / 2) * step;
        const z = center.z + (k - (nz - 1) / 2) * step;
        const y = base + step / 2 + j * step;
        const out = new THREE.Vector2(x - center.x, z - center.z);
        if (out.lengthSq() > 0) out.normalize();
        const push = 0.4 + Math.random() * 0.7;
        const vx = out.x * push + (Math.random() - 0.5) * 0.4;
        const vz = out.y * push + (Math.random() - 0.5) * 0.4;
        const vy = Math.random() * 1.2;
        const floor = overLava(x, z) ? LAVA_TOP - 1 : size / 2;
        // When it reaches its floor: y + vy·t − G·t²/2 = floor.
        const land = (vy + Math.sqrt(vy * vy + 2 * G * Math.max(y - floor, 0))) / G;
        const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        pieces.push({ x, y, z, vx, vy, vz, delay: (1 - j / Math.max(ny - 1, 1)) * 0.08 + Math.random() * 0.1, spin, rate: 4 + Math.random() * 6, land, floor });
      }
    }
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const charred = new THREE.Color(0x070505);
  const ash = new THREE.Color(0x77706c);
  const play = (seconds: number, u: number) => {
    const shrink = 1 - 0.65 * Math.max((u - 0.55) / 0.45, 0);
    pieces.forEach((c, i) => {
      const t = Math.min(Math.max(seconds - c.delay, 0), c.land);
      p.set(c.x + c.vx * t, Math.max(c.y + c.vy * t - (G * t * t) / 2, c.floor), c.z + c.vz * t);
      q.setFromAxisAngle(c.spin, c.rate * t);
      sc.setScalar(shrink);
      mesh.setMatrixAt(i, m.compose(p, q, sc));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mat.color.lerpColors(charred, ash, Math.min(Math.max((u - 0.45) / 0.4, 0), 1));
    mat.emissiveIntensity = 0.04 * Math.max(1 - u * 2, 0);
    mat.opacity = 1 - Math.max((u - 0.8) / 0.2, 0);
  };
  play(0, 0);
  return { mesh, play };
}
