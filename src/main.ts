import './style.css';
import { randomSeed } from './game/rng';
import { blockCells, holed, initialState, isBridge, layerView, rollPaint, step, swap, tileAt } from './game/rules';
import { Solution, StateKey, reachStats, solve } from './game/solver';
import { Played, darkRewind, lightingAt } from './game/lights';
import { Block, DIRS, DIR_DELTA, Dir, Level, Move, State, TIERS, Tier, Tile } from './game/types';
import { ARCHIVE, CAMPAIGN, LABS, TUTORIAL, chapterOf, findLevel, lessonUnlocked, nextOnTrack, prevOnTrack, trackOf, worldOf } from './levels';
import { isLesson, lessonDone, lessonPrompt } from './levels/lessons';
import { Chapter, HandmadeLevel } from './levels/format';
import { MECHANICS, Mechanic, introducedIn, mechanicsIn } from './levels/mechanics';
import { MENU_LEVEL } from './levels/menuScene';
import { craterSheet, crystalSheet, hollowSheet, lagoonSheet, mineSheet, seedSampleFloor, splatterSheet, tileSheet, toySampleFloor, wallSampleFloor, starWallSampleFloor } from './levels/sheet';
import { NEUTRAL, THEMES, Theme, themeForLevel } from './render/themes';
import { World, ROLL_MS } from './render/world';
import { ChapterArrival } from './ui/arrival';
import { arrivalScene, setDrifting } from './ui/arrivalscene';
import { Command, PHRASES, parseCommand, promptHelp } from './ui/commands';
import { AheadMove, Route, aheadOf, routeOf } from './ui/dev';
import { FrameReadout } from './ui/fps';
import { esc } from './ui/html';
import { SkyMap, firstUnsolved, signatureBadge } from './ui/map';
import { Menu } from './ui/menu';
import { applyReworks } from './ui/reworks';
import { loadProgress, resetProgress, saveProgress, starsFor, withAllStars } from './ui/progress';
import { loadSettings, saveSettings } from './ui/settings';
import { bedPlaying, cueAmbience, mapSounds, muffleWorld, pauseAmbience, prepareSounds, previewWorld, quietAmbience, setSoundWorld, setVolumes, sfx, soundsReady, type SoundId, type StopSound } from './audio/sfx';
import { normalizePhrase, phraseHash } from './ui/phrase';
import { WorldLock, clearFirst, worldLock } from './ui/unlock';
import type { GenerateRequest, GenerateResponse } from './worker';

type Mode = { kind: 'menu' } | { kind: 'gen'; tier: Tier; seed: string } | { kind: 'hand'; id: string };
type Status = 'loading' | 'playing' | 'busy' | 'fallen' | 'won';

/** The win panel: it pops in this long after showing (style.css, `.modal.end .dialog`), then the stars fill. */
const WIN_PANEL_IN_S = 0.7;
const STAR_FIRST_S = 0.15;
const STAR_GAP_S = 0.28;
/** Three stars: once the third has filled, all three swell in a wave, with the perfect chord. */
const CHEER_AFTER_S = 0.3;
const CHEER_S = 0.7;
/** After the last star, the text and buttons fade in. */
const STAR_MENU_S = 0.45;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const CHAIN_BEAT_MS = 110;
/** The menu's block rests this long between rolls, and this long after sinking into the goal. */
const MENU_ROLL_GAP_MS = 90;
const MENU_REST_MS = 450;
/** How far the menu's island sits right of center, as a share of the screen's width. */
const MENU_VIEW_SHIFT = 0.17;
/** How To Play's scenes go slowly enough to follow, and rest longer between runs. */
const HOWTO_ROLL_GAP_MS = 240;
/** A move onto the way of a stone this close to settling waits for it; any further off, the block stays put. */
const STONE_WAIT_MS = 700;
const HOWTO_REST_MS = 800;
/** A How To Play scene's block stays put this long once the board has risen and it has landed (the user, 2026-12-24: "fully loaded and settled in"). */
const HOWTO_SETTLE_MS = 650;
/** The wait before a move a scene pauses at (`Mechanic.pauses`); the roll itself is always the game's own speed. */
const HOWTO_PAUSE_MS = 900;
/**
 * The scenes that play themselves have their sounds (the user, 2026-12-21, over their silence since
 * 2026-12-18), softer than play: the main menu's loops behind its buttons for as long as it's open, so it's
 * the quieter; How To Play's is what you're watching. Gains on the clip (0.3 ≈ −10.5 dB, the user: "slightly quieter" than 0.4; 0.7 ≈ −3 dB).
 */
const MENU_SCENE_GAIN = 0.3;
const HOWTO_SCENE_GAIN = 0.7;
/** An extension's Esc can arrive as both a key and a lost focus: count them once. */
const ESC_REPEAT_MS = 200;
const BURNED_DETAIL = 'Lava burns the block if any part of it touches. Take back the last move, or try the island again.';
/** In an ash level, a burn is the crust running out (or never put on). */
const ASH_BURNED_DETAIL = 'With no ash left, lava burns the block if any part of it touches. Take back the last move, or try the island again.';
const UNLIT_DETAIL = 'The light hadn\'t got there yet. A light tile holds you once it has filled.';
const BURNED_EARLY_DETAIL = 'The stone hadn\'t got there yet: until it settles, the lava still burns. Take back the last move, or try the island again.';
const FELL_DETAIL = 'Take back the last move, or try the island again.';
/** A fall in the dark (the Chasm): undo goes back to when the light went out, not one move. */
const DARK_FELL_DETAIL = 'Lost in the dark. Undo takes you back to when the light went out, or try the island again.';

/** A screen over the game. The top one takes the keys, and Esc returns to the one below. */
interface Panel {
  show(): void;
  hide(): void;
  key(e: KeyboardEvent): boolean;
  /** Esc inside the screen (a map's world back to its overview); true if it used it, else the screen closes. */
  escape?(): boolean;
}

/** Screen directions: 0 up, 1 right, 2 down, 3 left; the world maps them to grid directions. */
const KEY_DIRS: Record<string, number> = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

/** The cells a move meets: where the block rolls and is carried, the stone it pushes and that stone's way, and the other cube's. */
function cellsMet(r: ReturnType<typeof step>): [number, number][] {
  const swept = (a: Block, b: Block): [number, number][] => {
    const cells = [...blockCells(a), ...blockCells(b)];
    const [xs, ys] = [cells.map((c) => c[0]), cells.map((c) => c[1])];
    const out: [number, number][] = [];
    for (let x = Math.min(...xs); x <= Math.max(...xs); x++) for (let y = Math.min(...ys); y <= Math.max(...ys); y++) out.push([x, y]);
    return out;
  };
  const motions = [...r.motions, ...(r.splitRide ?? []), ...(r.idleRide ?? [])];
  const stone = r.nudged ? [r.nudged.from, r.nudged.to, ...(r.nudged.ride ?? [])] : r.bumped ? [r.bumped] : [];
  return [
    ...(r.bumped || r.nudged ? [] : blockCells(r.rolled)),
    // A flight passes over what's under it.
    ...motions.flatMap((m) => (m.kind === 'fly' ? blockCells(m.to) : swept(m.from, m.to))),
    ...stone.map((c): [number, number] => [c.x, c.y]),
  ];
}

class Game {
  private world = new World($('stage'));
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private progress = applyReworks(loadProgress());
  private map = new SkyMap($('map'), CAMPAIGN, signatureBadge, 'strip', (id) => this.load({ kind: 'hand', id }), () => this.back(), 'Sky map', (c) => this.lockOf(c), (h) => this.clearFirstOf(h.id), previewWorld);
  private labs = new SkyMap($('labs'), LABS, () => null, 'cards', (id) => this.load({ kind: 'hand', id }), () => this.back(), 'Labs');
  private archive = new SkyMap($('archive'), ARCHIVE, () => null, 'cards', (id) => this.load({ kind: 'hand', id }), () => this.back(), 'Archive');
  private mapPanel: Panel = {
    show: () => {
      mapSounds(true);
      this.map.show(this.progress, this.playingId(), this.backLabel(), this.takeAtWorlds());
    },
    hide: () => {
      this.map.hide();
      mapSounds(false);
    },
    key: (e) => this.map.key(e),
    escape: () => this.map.escape(),
  };
  private labsPanel = this.cardsPanel(this.labs);
  private archivePanel = this.cardsPanel(this.archive);
  private mainMenu = new Menu(
    $('main-menu'),
    (action) => this.mainMenuAction(action),
    (root) => {
      // The Tutorial stands out until a lesson has been solved.
      const fresh = !TUTORIAL.levels.some((l) => this.progress.best[`level:${l.id}`] !== undefined);
      root.querySelector('[data-action=tutorial]')!.classList.toggle('suggested', fresh);
      root.querySelector('[data-action=campaign]')!.classList.toggle('suggested', !fresh);
    },
  );
  private howTo = new Menu(
    $('howto'),
    (action) => {
      if (action === 'back') this.back();
      else if (action.startsWith('section:')) this.toggleSection(action.slice('section:'.length));
    },
    (root) => this.refreshHowTo(root),
    (button) => this.previewMechanic(button.dataset.mechanic),
    (button, delta) => this.sectionKey(button, delta),
    (button, delta) => this.sectionStep(button, delta),
  );
  /** How To Play's open section ('basics', a world's id, 'labs'), or null with all of them closed. */
  private openSection: string | null = null;
  private howToPanel: Panel = {
    show: () => {
      this.howTo.forget();
      this.shownMechanic = null;
      this.openSection = null;
      this.howTo.show();
      // It opens on the first entry of the section it chose, playing its scene.
      const first = this.sectionEntries(this.openSection)[0];
      if (first) this.howTo.choose(first);
    },
    // How To Play has the world to itself, so give it back to the main menu's scene.
    hide: () => {
      this.howTo.hide();
      this.scene++;
      this.world.finishAnimations();
      void this.playMenuScene();
    },
    key: (e) => this.howTo.key(e),
  };
  /** The mechanic How To Play is showing. */
  private shownMechanic: string | null = null;
  private pause = new Menu($('pause'), (action) => this.pauseAction(action), () => {
    // The Tutorial and the Labs are self-contained: their Esc menus lead to their own levels, not the sky map.
    const button = $('pause-map');
    const up = this.upFrom();
    button.dataset.action = up.action;
    button.innerHTML = `${up.label} <kbd>B</kbd>`;
  });
  /** The next map or Labs screen opens on its worlds rather than the level's own world. */
  private atWorlds = false;
  private lessons = new Menu(
    $('lessons'),
    (action) => (action === 'back' ? this.back() : this.load({ kind: 'hand', id: action })),
    (root) => this.refreshLessons(root),
  );
  private prefs = loadSettings();
  /** Skips the win panel's stars to the end (calling off their bells), while they're still filling. */
  private skipWin: (() => void) | null = null;
  /** Play sounds for the block: off for the scenes that play themselves (the main menu's, How To Play's). */
  private audible = false;
  /** A scene's sounds' gain while one plays (`playScene`), else 0. */
  private sceneGain = 0;
  private settings = new Menu($('settings'), (action) => this.settingsAction(action), () => this.refreshSettings(), undefined, (button, delta) => this.adjustVolume(button.dataset.action!, delta));
  private confirmReset = new Menu($('confirm-reset'), (action) => this.confirmResetAction(action));
  /** The open screens, bottom first; empty during play. */
  private panels: Panel[] = [];
  private lastEscape = -Infinity;
  private arrival = new ChapterArrival($('arrival'));
  /** The chapter last announced: entering a different one shows its title. */
  private lastChapter: string | null = null;
  private readout = new FrameReadout(
    $('fps'),
    () => this.world.renderStats,
    (on) => this.world.watchHitches(on),
    () => this.world.hitches,
  );
  private mode: Mode;
  private level: Level | null = null;
  private par = 0;
  private state!: State;
  /** States before each roll or swap, for undo; a swap isn't a move, so it doesn't count. */
  private history: { state: State; counted: boolean }[] = [];
  private moves = 0;
  /** After a fall in the dark: how many history steps undo keeps (back to when the light went out). */
  private rewindTo: number | null = null;
  /** The tile sheet shows every light lit (`?sheet=hollow`). */
  private forceLit = false;
  private status: Status = 'loading';
  private queued: Dir | 'swap' | null = null;
  /** Whether the move being shown is waiting for a stone to finish its ride. */
  private awaitingStones = false;
  /** The board as the last finished move left it, for a stone still riding when play goes on. */
  private shown: State | null = null;
  private requestId = 0;
  private toastTimer = 0;
  /** Counts what the world has been asked to show, so work overtaken by a newer request can stop. */
  private scene = 0;
  /** The block's animation in progress, which must finish before the world is rebuilt. */
  private animating: Promise<unknown> = Promise.resolve();
  /** A crate rising out of its hatch: a level's next move never waits for it, a How To Play scene does. */
  private rising: Promise<void> = Promise.resolve();
  /** A theme forced from the URL, to preview it on any level. */
  private themeOverride: Theme | null = null;
  /**
   * Dev mode (DESIGN.md *Dev mode*): the next moves in the corner, the level's numbers, and the Labs on
   * the main menu. A phrase typed at the `/` prompt toggles it; `?dev` in the URL turns it on.
   */
  private dev = false;
  /** The `/` prompt's text while it's open; null when closed. */
  private promptText: string | null = null;
  /** Dev mode's stored solution for the level being played, and solves from states off it. */
  private devFor: { level: Level; sol: Solution; route: Route; solved: Map<StateKey, Solution | null> } | null = null;
  /** Reachable states and dead ends per level, worked out once a level is shown in dev mode. */
  private devStats = new Map<Level, { states: number; dead: number; truncated: boolean }>();
  private devStatsTimer = 0;

  constructor() {
    this.mode = modeFromUrl();
    setVolumes({ effects: this.prefs.effectsVolume, ambience: this.prefs.ambienceVolume });
    prepareSounds();
    this.worker.onmessage = (e: MessageEvent<GenerateResponse>) => {
      if (e.data.id === this.requestId) void this.start(e.data.level, e.data.par);
    };
    this.bindUi();
    $('lessons').querySelector('nav')!.prepend(...TUTORIAL.levels.map(lessonButton));
    // How To Play: the basics, then each world's entries under its name, in play order (the user's
    // call, 2026-11-29); entries no campaign level uses yet go under the Labs, seen only in dev mode.
    // Each group is a section that opens and closes (the user, 2026-12-21: "it is getting a bit unmanageable"),
    // one open at a time, so ↑ ↓ walk the headings and one world's entries, not every entry in the game.
    const back = $('howto').querySelector('[data-action=back]')!;
    const group = (key: string, name: string, mechanics: Mechanic[], data: Record<string, string>) => {
      if (!mechanics.length) return;
      const head = sectionButton(key, name, mechanics.length);
      Object.assign(head.dataset, data);
      const entries = mechanics.map(mechanicButton);
      entries.forEach((b) => (b.dataset.in = key));
      back.before(head, ...entries);
    };
    const others = MECHANICS.filter((m) => !m.basic);
    group('basics', 'Basics', MECHANICS.filter((m) => m.basic), {});
    for (const c of CAMPAIGN) group(c.id, c.title, others.filter((m) => introducedIn(m, CAMPAIGN) === c), { world: c.id });
    group('labs', 'Labs', others.filter((m) => !introducedIn(m, CAMPAIGN)), { labs: '' });
    // For the headless play driver (scripts/design/play.mjs): which arrow key (0 up, 1 right, 2 down,
    // 3 left) rolls the block in a grid direction from the current view.
    (window as unknown as { skytumbleKeyFor: (d: Dir) => number }).skytumbleKeyFor = (d) =>
      [0, 1, 2, 3].find((k) => this.world.gridDirForScreen(k) === d) ?? -1;
    // Whether the game would take a move now: no animation running and none queued. The driver waits
    // for this before each key, since a flip's camera turn changes which arrow rolls which way.
    (window as unknown as { skytumbleIdle: () => boolean }).skytumbleIdle = () => this.status !== 'busy' && this.queued === null && this.world.stonesSettled() && !this.world.panesAwaited().length;
    // Frames the scene has drawn, for the driver's frame-rate check (FRAMERATE=1).
    (window as unknown as { skytumbleFrames: () => number }).skytumbleFrames = () => this.world.drawn;
    // Shader programs compiled so far, for finding what stalls a frame the first time it shows.
    (window as unknown as { skytumblePrograms: () => string[] }).skytumblePrograms = () => this.world.programs();
    (window as unknown as { skytumbleDraws: () => string[] }).skytumbleDraws = () => this.world.drawsBy();
    Object.assign(window, { arrivalScene, setDrifting }); // for photographing every arrival at once
    (window as unknown as { skytumbleSounds: () => string[] }).skytumbleSounds = soundsReady;
    (window as unknown as { skytumbleBed: () => string | null }).skytumbleBed = bedPlaying;
    // The frame log names the game's own work between frames when it takes 2 ms or more (World.work).
    for (const name of ['renderDev', 'updatePreviews', 'refreshLights', 'renderChrome', 'updatePrompt', 'playMove', 'undo', 'restart'] as const) {
      const self = this as unknown as Record<string, (...a: unknown[]) => unknown>;
      const fn = self[name].bind(this);
      self[name] = (...a: unknown[]) => {
        const t = performance.now();
        const r = fn(...a);
        this.world.work(name, performance.now() - t);
        // A move is logged from start to end, so a slow one (or a key waiting on it) shows in the frame log.
        if (name === 'playMove' && r instanceof Promise) {
          this.world.event(`move ${String(a[1])} starts`);
          void r.then(() => this.world.event(`move ${String(a[1])} done in ${Math.round(performance.now() - t)} ms`));
        }
        return r;
      };
    }
    // Left alone, the scene stops drawing; the page's drifting clouds pause with it.
    this.world.onSleep = (asleep) => {
      document.body.classList.toggle('asleep', asleep);
      quietAmbience(asleep);
    };
    this.world.sound = (id, delay, rate) => this.sound(id, delay, rate);
    this.world.cue = (id, into) => this.audible && cueAmbience(id, into);
    const params = new URLSearchParams(location.search);
    this.themeOverride = THEMES[params.get('theme') ?? params.get('sheet') ?? ''] ?? null;
    if (params.has('fps')) this.readout.toggle();
    this.setDev(params.has('dev'), false);
    // Turn the slide preview on for this visit only, without saving it (for screenshots).
    if (params.has('slides')) this.prefs.slidePreview = true;
    // For approving a theme's readability without relying on color.
    if (params.has('gray')) document.documentElement.style.filter = 'grayscale(1)';
    if (params.has('whale') && params.has('sheet')) {
      void this.start(toySampleFloor(), 0).then(() => this.world.showWhales());
      return;
    }
    if (params.has('warren') && params.has('sheet')) {
      void this.start(toySampleFloor(), 0).then(() => this.world.showWarren());
      return;
    }
    if (params.has('summit') && params.has('sheet')) {
      void this.start(toySampleFloor(), 0).then(() => this.world.showReindeer());
      return;
    }
    if (params.has('raptor') && params.has('sheet')) {
      void this.start(toySampleFloor(), 0).then(() => this.world.showRaptorCloseUp());
      return;
    }
    if (params.has('bats') && params.has('sheet')) {
      void this.start(toySampleFloor(), 0).then(() => this.world.showBats());
      return;
    }
    if (params.has('salamander') && params.has('sheet')) {
      void this.start(toySampleFloor(), 0).then(() => this.world.showSalamanders());
      return;
    }
    if (params.has('aerie') && params.has('sheet')) {
      void this.start(toySampleFloor(), 0).then(() => this.world.showAerie());
      return;
    }
    if (params.has('seeds') && params.has('sheet')) {
      void this.start(seedSampleFloor(), 0);
      return;
    }
    if (params.has('walls') && params.has('sheet')) {
      const star = this.themeOverride?.id === 'night';
      const level = star ? starWallSampleFloor() : wallSampleFloor();
      void this.start(level, 0).then(async () => {
        if (!params.has('up')) return;
        // Starfall's samples seen from the ceiling, as after a flip.
        this.state = { ...this.state, layer: 1 };
        await this.world.setLevel(level, this.state, this.currentTheme());
      });
      return;
    }
    if (params.has('cat') && params.has('sheet')) {
      void this.start(toySampleFloor(), 0).then(() => this.world.showCatCloseUp());
      return;
    }
    if (params.has('toys')) {
      void this.start(toySampleFloor(), 0).then(() => this.world.showToySamples());
      return;
    }
    if (params.has('sheet')) {
      // Splatter Studio has tiles of its own: paint, gates, water and the splitter.
      const id = this.themeOverride?.id;
      const sheet = id === 'splatter' ? splatterSheet(params.has('painted')) : id === 'hollow' ? hollowSheet() : id === 'lagoon' ? lagoonSheet() : id === 'crater' ? craterSheet(Number(params.get('bridges') ?? 15)) : id === 'mine' ? mineSheet(Number(params.get('bridges') ?? 15)) : id === 'crystal' ? crystalSheet() : tileSheet(Number(params.get('bridges') ?? 15));
      // The Hollow Deep's sheet shows its lights lit, unless `&dark`.
      if (id === 'hollow' && !params.has('dark')) this.forceLit = true;
      void this.start(sheet, 0);
      return;
    }
    this.load(this.mode);
  }

  // -------------------------------------------------------------------------
  // Loading levels.

  private load(mode: Mode): void {
    // A level in a world that isn't open yet opens the sky map on that world's lock instead.
    const chapter = mode.kind === 'hand' ? chapterOf(mode.id) : undefined;
    if (chapter && this.lockOf(chapter)) {
      this.load({ kind: 'menu' });
      this.open(this.mapPanel);
      this.map.focusWorld(chapter.id);
      return;
    }
    // One whose level before it isn't cleared opens its world's grid, on that level and its lock.
    if (mode.kind === 'hand' && this.clearFirstOf(mode.id)) {
      this.load({ kind: 'menu' });
      this.open(this.mapPanel);
      this.map.focusLevel(mode.id);
      return;
    }
    this.showHint(false);
    this.scene++;
    this.world.finishAnimations();
    const id = ++this.requestId;
    this.mode = mode;
    this.status = 'loading';
    this.queued = null;
    this.hideModals();
    this.showPrompt('');
    document.body.classList.toggle('at-menu', mode.kind === 'menu');
    this.renderChrome();
    history.replaceState(null, '', this.query());
    this.closePrompt();
    this.renderDev();

    if (mode.kind === 'menu') {
      this.level = null;
      this.open(this.mainMenu);
      void this.playMenuScene();
      return;
    }
    if (mode.kind === 'hand') {
      const level = findLevel(mode.id)!.level;
      if (this.progress.last !== mode.id) {
        this.progress.last = mode.id;
        saveProgress(this.progress);
      }
      this.noteMechanics(level);
      void this.start(level, solve(level)!.moves.length);
      return;
    }
    const loading = window.setTimeout(() => $('loading').classList.add('show'), 150);
    const clear = () => window.clearTimeout(loading);
    this.worker.addEventListener('message', clear, { once: true });
    const req: GenerateRequest = { id, tier: mode.tier, seed: mode.seed };
    this.worker.postMessage(req);
  }

  /** Hold Space to look at the other floor: the view swishes over and back, and the world's sounds are muffled meanwhile. */
  private peek(on: boolean): void {
    if (!this.world.setPeek(on)) return;
    this.sound(on ? 'peekIn' : 'peekOut');
    muffleWorld(on);
  }

  private sound(id: SoundId, delay = 0, rate = 1): StopSound {
    if (this.audible) return sfx(id, delay, rate);
    // A scene is heard only while its own screen is in front: not behind the map, Settings or the Tutorial list.
    const front = this.topPanel === this.mainMenu || this.topPanel === this.howToPanel;
    return this.sceneGain && front ? sfx(id, delay, rate, this.sceneGain) : () => {};
  }

  /** A landing's sound: the world's roll on its floor (glassier while the block is `clear` crystal), a glass clink on ice (and both with one end on each). */
  private land(at: Block, view: Level | null | undefined, clear?: boolean): void {
    const cells = blockCells(at);
    const onIce = view ? cells.filter(([x, y]) => tileAt(view, x, y) === Tile.Ice).length : 0;
    if (onIce < cells.length) this.sound(clear ? (at.o === 'S' ? 'gemStand' : 'gemRoll') : at.o === 'S' ? 'stand' : 'roll');
    if (onIce) this.sound('iceStep');
  }

  private async start(level: Level, par: number): Promise<void> {
    const scene = this.scene;
    await this.animating;
    await revealPage();
    if (scene !== this.scene) return;
    $('loading').classList.remove('show');
    this.level = level;
    this.audible = true;
    this.sceneGain = 0;
    // A campaign world's own sounds, its archived levels' too; the Tutorial, the Labs and generated levels use the defaults.
    const chapter = this.mode.kind === 'hand' ? worldOf(chapterOf(this.mode.id)?.id ?? '') : '';
    setSoundWorld(CAMPAIGN.some((c) => c.id === chapter) ? chapter : null);
    this.par = par;
    this.state = initialState(level);
    this.history = [];
    this.moves = 0;
    this.rewindTo = null;
    this.status = 'busy';
    this.renderChrome();
    const arrival = this.playArrival();
    if (arrival) await arrival.covered;
    if (scene !== this.scene) return;
    this.world.setViewShift(0);
    await this.world.setLevel(level, this.state, this.currentTheme(), arrival?.lifted);
    if (scene !== this.scene) return;
    this.refreshLights(false);
    this.status = 'playing';
    this.updatePreviews();
    this.updatePrompt();
    this.renderDev();
    this.drainQueue();
  }

  private currentTheme(): Theme {
    return this.themeOverride ?? (this.mode.kind === 'hand' ? themeForLevel(this.mode.id) : NEUTRAL);
  }

  /** The main menu's island: the block drops in and solves its puzzle on the real rules, over and over. */
  private playMenuScene(): Promise<void> {
    return this.playScene(MENU_LEVEL, solve(MENU_LEVEL)!.moves, NEUTRAL, MENU_ROLL_GAP_MS, MENU_REST_MS, MENU_SCENE_GAIN);
  }

  /** Play these moves on the real rules, over and over, until another scene takes over the world. */
  private async playScene(level: Level, moves: Move[], theme: Theme, rollGap: number, rest: number, gain: number, settle = 0, pauses: number[] = []): Promise<void> {
    const scene = this.scene;
    await this.animating;
    await revealPage();
    if (scene !== this.scene) return;
    const start = initialState(level);
    const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
    this.audible = false;
    this.sceneGain = gain;
    setSoundWorld(null);
    this.lastChapter = null;
    this.world.setViewShift(MENU_VIEW_SHIFT);
    await this.world.setLevel(level, start, theme);
    // The Chasm's lights follow the scene's play, as in a level.
    const light = (played: Played[], state: State, animate = true) => {
      const { lit, left } = lightingAt(level, start, played);
      this.world.setLights(lit, left, state, false, animate);
    };
    light([], start, false);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (;;) {
      await pause(settle);
      if (scene !== this.scene) return;
      let state = start;
      const played: Played[] = [];
      for (const [i, dir] of moves.entries()) {
        await pause(pauses.includes(i) ? HOWTO_PAUSE_MS : rollGap);
        if (scene !== this.scene) return;
        // Tab between split cubes: the marker hops over, nothing rolls.
        if (dir === 'swap') {
          state = swap(state);
          if (state.other) this.world.swapCubes(state);
          else this.world.bombReach(state);
          played.push({ state, roll: false });
          light(played, state);
          continue;
        }
        const result = step(level, state, dir);
        this.animating = this.animateStep(state, result, dir, scene);
        await this.animating;
        // A scene has nobody in a hurry: a stone's whole ride is part of what it shows.
        if (result.nudged) await this.world.stoneArrival();
        await this.world.panesFilled();
        if (result.bombDrop) await this.rising;
        if (scene !== this.scene) return;
        // A scene can show a burn: the block goes up in flames, then the move is taken back, as in play.
        if (result.burned) {
          this.animating = this.world.burn(result.state.block, result.burned);
          await this.animating;
          await pause(rollGap);
          if (scene !== this.scene) return;
          this.world.syncState(state);
          continue;
        }
        state = result.state;
        played.push({ state, roll: true });
        light(played, state);
      }
      this.animating = this.world.win();
      await this.animating;
      await pause(rest);
      if (scene !== this.scene) return;
      this.animating = this.world.setBridges(start.bridges);
      await this.animating;
      if (scene !== this.scene) return;
      this.world.syncState(start);
      light([], start, false);
      this.animating = this.world.dropBlock();
      await this.animating;
      if (scene !== this.scene) return;
    }
  }

  /** Show the chapter's name if this is a new chapter. */
  private playArrival(): ReturnType<ChapterArrival['play']> | null {
    const chapter = this.mode.kind === 'hand' ? chapterOf(this.mode.id) : undefined;
    const entered = chapter && chapter.id !== this.lastChapter;
    this.lastChapter = chapter?.id ?? null;
    return entered ? this.arrival.play(chapter.title, this.currentTheme().id) : null;
  }

  private nextLevel(): void {
    if (this.mode.kind === 'menu' || this.lessonLocksNext()) return;
    const prevKey = this.levelKey();
    if (this.status !== 'won' && this.progress.best[prevKey] === undefined) {
      // Skipping an unsolved level ends the streak.
      this.progress.streak = 0;
      saveProgress(this.progress);
    }
    if (this.mode.kind === 'hand') {
      const next = nextOnTrack(this.mode.id);
      if (next) this.load({ kind: 'hand', id: next.id });
      // The end of the track: the Tutorial leads on to the campaign's map.
      else this.open(this.panelFor(this.upFrom().action));
    } else {
      this.load({ kind: 'gen', tier: this.mode.tier, seed: randomSeed() });
    }
  }

  /** Back to the level before this one on its track (the user's call, 2026-11-22: going back was a chore). */
  private previousLevel(): void {
    if (this.mode.kind !== 'hand') return;
    const prev = prevOnTrack(this.mode.id);
    if (prev) this.load({ kind: 'hand', id: prev.id });
  }

  // -------------------------------------------------------------------------
  // Playing.

  private move(dir: Dir): void {
    if (!this.level) return;
    this.world.note(`key ${dir}${this.status === 'busy' ? ' (queued)' : ''}`);
    this.world.event(`key ${dir}${this.status === 'busy' ? ' queued behind the move' : ''}`);
    // The hint gets out of the way as soon as you play on.
    this.showHint(false);
    if (this.status === 'busy') {
      this.queued = dir;
      if (this.awaitingStones) this.world.rushStones();
      return;
    }
    if (this.status !== 'playing') return;
    this.animating = this.playMove(this.level, dir);
  }

  /** Tab: move the other cube from now on. Free: it never counts as a move, but undo takes it back. */
  private swapCubes(): void {
    if (!this.level || !this.state.other) return;
    if (this.status === 'busy') {
      this.queued = 'swap';
      if (this.awaitingStones) this.world.rushStones();
      return;
    }
    if (this.status !== 'playing') return;
    this.history.push({ state: this.state, counted: false });
    this.state = swap(this.state);
    this.world.swapCubes(this.state);
    sfx('swap');
    this.updatePreviews();
    this.refreshLights();
    this.renderDev();
  }

  private async playMove(level: Level, dir: Dir): Promise<void> {
    const scene = this.scene;
    const from = this.state;
    const early = this.burnsEarly(level, from, dir);
    const unlit = early ? null : this.fallsEarly(level, from, dir);
    const result = early ?? unlit?.result ?? step(level, from, dir);
    // What the block falls through: the board without the panes the light hasn't reached.
    const board = unlit?.board ?? level;
    if (!early && this.world.stonesInWay(cellsMet(result)) > STONE_WAIT_MS) {
      // Nothing else crosses a stone's way until it has settled (the user, 2026-12-04): the block leans and stays. Not a move.
      const { dx, dy } = DIR_DELTA[dir];
      const [x, y] = blockCells(from.block).reduce((a, b) => (b[0] * dx + b[1] * dy > a[0] * dx + a[1] * dy ? b : a));
      this.status = 'busy';
      await this.world.bump(from.block, { x: x + dx, y: y + dy }, dir, false);
      if (scene !== this.scene) return;
      this.status = 'playing';
      this.drainQueue();
      return;
    }
    if (result.outcome === 'bump') {
      // Not a move: nothing to count or undo.
      this.status = 'busy';
      await this.animateStep(from, result, dir, scene);
      if (scene !== this.scene) return;
      this.status = 'playing';
      this.updatePrompt(from, result);
      this.renderDev();
      this.drainQueue();
      return;
    }
    this.history.push({ state: from, counted: true });
    this.moves++;
    this.status = 'busy';
    this.world.showFlipPreviews([]);
    this.world.showSlidePreviews([]);
    this.renderChrome();

    await this.animateStep(from, result, dir, scene, !early, board);
    if (scene !== this.scene) return;
    this.state = result.state;
    if (result.outcome !== 'fall') this.refreshLights();

    if (result.outcome === 'fall') {
      this.queued = null;
      // A fall beside a dark tile while its light is out rewinds to when the light went out.
      const keep = darkRewind(level, this.history[0]?.state ?? from, this.played());
      this.rewindTo = keep;
      // An idle cube the lava came back onto goes as a lost cube does (2026-12-04).
      // A burn plays its own sound (`World.burn`), not a fall's.
      // The fall's sound starts as the block drops: at once, or after it stands up in a hole (`World.fall`).
      const fallSound = () => void (!result.burned && this.sound('fall'));
      if (result.burned && !result.dropped) await this.world.burn(result.state.block, result.burned);
      else if (result.dropped) {
        fallSound();
        await this.world.dropTwin();
      } else await this.world.fall(board, result.state.block, result.broke, fallSound);
      if (scene !== this.scene) return;
      // Keys pressed while the block fell were queued as moves (the status was busy): drop them, or the
      // next real move would be followed by a ghost of the last one (the user's report, 2026-11-25).
      this.queued = null;
      this.status = 'fallen';
      // In the Tutorial the panel says what went wrong, in place of the prompt.
      const id = this.lessonId();
      $('fell-detail').innerHTML = id ? keysIn(lessonPrompt(id, { level, state: result.state, before: from, last: result, moves: this.moves })) : keep !== null ? DARK_FELL_DETAIL : unlit ? UNLIT_DETAIL : early && step(level, from, dir).outcome !== 'fall' ? BURNED_EARLY_DETAIL : result.burned ? (level.tiles.includes(Tile.Ash) ? ASH_BURNED_DETAIL : BURNED_DETAIL) : FELL_DETAIL;
      $('fell-title').textContent = result.burned ? 'You burned up!' : 'You fell!';
      this.showPrompt('');
      $('fell').classList.remove('hidden');
      this.renderDev();
      return;
    }
    if (result.outcome === 'win') {
      this.queued = null;
      // The goal sounds once the block sits flush in it, not as it touches (the user, 2026-12-18); the stars
      // follow on the panel (`recordWin`).
      // The slide in has its own sound, rising until the block seats (the user, 2026-12-18).
      this.sound('sink');
      await this.world.win(() => this.sound('win'));
      if (scene !== this.scene) return;
      this.queued = null;
      this.status = 'won';
      this.showPrompt('');
      this.recordWin();
      this.renderDev();
      return;
    }
    this.status = 'playing';
    this.updatePreviews();
    this.updatePrompt(from, result);
    this.renderDev();
    this.drainQueue();
  }

  /** Every step so far, for the lights: the state each led to, and whether it was a roll. */
  private played(): Played[] {
    const seq = [...this.history.map((h) => h.state), this.state];
    return this.history.map((h, k) => ({ state: seq[k + 1], roll: h.counted }));
  }

  /** Light what's lit after the play so far (the Chasm); the Hint key shows every dark tile faintly. */
  private refreshLights(animate = true): void {
    const level = this.level;
    if (!level) return;
    const played = this.played();
    const start = this.history[0]?.state ?? this.state;
    const { lit, left } = lightingAt(level, start, played);
    const all = this.forceLit ? 0b1111 : lit;
    this.world.setLights(all, this.forceLit ? left.map((n) => n || 3) : left, this.state, !$('hint').classList.contains('hidden'), animate);
  }

  /**
   * The move as it goes if it takes the block into lava a stone is still on its way to (the user, 2026-12-04): the
   * rules have the stone there already, but until it arrives the lava burns. Null if the move doesn't, or if the
   * stone itself is in the way there.
   */
  private burnsEarly(level: Level, from: State, dir: Dir): ReturnType<typeof step> | null {
    if (this.world.stonesSettled()) return null;
    const awaited = this.world.stonesAwaited().map((c) => c.y * level.width + c.x);
    const r = step(level, { ...from, lodged: from.lodged?.filter((c) => !awaited.includes(c)) }, dir);
    if (!r.burned || this.world.stoneRidingOn(r.burned)) return null;
    return { ...r, state: { ...r.state, ...(from.lodged ? { lodged: from.lodged } : {}) } };
  }

  /**
   * The move as it goes if it takes the block onto a light pane before the light gets there (the user, 2026-12-24):
   * the rules count a lane as lit from the press, but until a pane fills it's still a gap, and the block falls. Null
   * if every pane it lands on will have filled by then. `board` is the level without the panes still dark.
   */
  private fallsEarly(level: Level, from: State, dir: Dir): { result: ReturnType<typeof step>; board: Level } | null {
    const awaited = this.world.panesAwaited();
    if (!awaited.length) return null;
    const planned = step(level, from, dir);
    if (planned.outcome === 'fall' || planned.outcome === 'bump') return null;
    // The roll's own cells are landed on as it ends; anything a slide, a belt or a pad carries it to comes later.
    const first = blockCells(planned.rolled).map(([x, y]) => y * level.width + x);
    const dark = new Set(awaited.filter((p) => p.ms > (first.includes(p.cell) ? ROLL_MS : 3 * ROLL_MS)).map((p) => p.cell));
    if (!dark.size) return null;
    const board = { ...level, tiles: level.tiles.map((t, i) => (dark.has(i) ? Tile.Empty : t)) };
    const result = step(board, from, dir);
    return result.outcome === 'fall' ? { result, board } : null;
  }

  /** Show one move: the roll, whatever carries the block after it, and the switches it presses. */
  private async animateStep(from: State, result: ReturnType<typeof step>, dir: Dir, scene: number, wait = true, board = this.level): Promise<void> {
    // A move that ends in a fall plays into it: the roll or slide that goes off keeps its speed.
    this.world.prepareFall(result.outcome === 'fall' && !result.burned && !result.dropped ? board : null, result.state, from);
    await this.showStep(from, result, dir, scene, wait);
    if (scene !== this.scene) return;
    this.shown = result.state;
    // The mine: a bomb a press dropped falls, and a fresh one a dispense button raised comes up out of the
    // hatch; neither holds up the next move. The reach and the fuse's icon follow the board.
    // A fuse pressed that set nothing off, and a dispense button (a fuse that did is heard with its blast).
    if (result.fused && !result.blast && !result.mines) this.sound('fuse');
    if (result.dispensed) this.sound('dispense');
    if (result.bombSank) void this.world.bombSink();
    if (result.bombDrop) this.rising = this.world.bombDrop(result.bombDrop, !!(result.blast || result.mines || result.fused));
    if ((this.level?.bomb || this.level?.mines) && result.outcome !== 'bump') this.world.bombReach(result.state);
  }

  private async showStep(from: State, result: ReturnType<typeof step>, dir: Dir, scene: number, wait: boolean): Promise<void> {
    // A stone still riding from an earlier nudge rides on at its own pace while play goes on. A move onto its way
    // waits for it to settle (`playMove` turns the move down if that's a while off).
    if (wait && this.world.stonesInWay(cellsMet(result))) await this.world.stoneArrival();
    if (scene !== this.scene) return;
    await this.world.crystalsClear(cellsMet(result));
    if (scene !== this.scene) return;
    // Ash crusts the block is rolling off crack and sink as it goes.
    this.world.leaveCrusts(result.state);
    // A press that changes the streams can't leave a stone riding one that's been cut.
    if (result.toggled || result.pours) this.world.rushStones();
    if (result.joined) return this.world.joinCubes(result.state);
    // The mine: the block kicked the bomb.
    if (result.bombNudged) {
      // Kicked into a slinger: flung along its line, and a blast where it hits rubble or the block. The user
      // (2026-12-19): flung into nothing, play goes on at once; flung at something (rubble, the block, a stop
      // against something standing), the next move waits for it to get there. The blast never holds it up.
      if (result.fling) {
        const { leaned, flown } = this.world.bombFling(from.block, dir, result.bombNudged, result.fling, result.blast);
        await leaned;
        if (result.fling.end !== 'lost') await flown;
        else void flown;
      } else await this.world.bombKick(from.block, dir, result.bombNudged);
      if (scene !== this.scene) return;
      // Kicked onto a mine, or flung into a blast that reached one: the chain goes off before any throw.
      if (result.mines) await this.showMines(result);
      if (scene !== this.scene) return;
      for (const motion of result.motions) {
        if (scene !== this.scene) return;
        await this.world.move(motion);
        if (motion.kind === 'fly') this.land(motion.to, this.level && layerView(this.level, from.layer ?? 0), from.gem);
      }
      if (scene !== this.scene) return;
      this.world.pressSwitches(result.pressed);
      if (result.sank) this.world.sinkStones(result.sank);
      this.shown = result.state;
      this.world.setHolds(result.state);
      await Promise.all([result.toggled ? this.world.setBridges(result.state.bridges) : null, this.world.setWalls(result.state)]);
      return;
    }
    // A press by a stone the lava carried off shows when it gets there.
    const poured = (c: { x: number; y: number }) => !!result.pours?.some((p) => p.pressed.some((q) => q.x === c.x && q.y === c.y));
    // The bump's sound comes from the world, at the touch: stone, or a hedge's leaves.
    if (result.bumped) return this.world.bump(from.block, result.bumped, dir, !!result.knocked, result.bridged);
    if (result.nudged) {
      this.shown = result.state;
      // Standing on lava to nudge costs a move of ash, as any move ending there does.
      if (result.spent) this.world.spendAsh(result.state, result.spent);
      const effects = async () => {
        if (scene !== this.scene) return;
        // A stone nudged onto a mine sets it off where it stops.
        if (result.mines && !result.blast) await this.showMines(result);
        if (scene !== this.scene) return;
        this.world.pressSwitches(result.pressed.filter((c) => !poured(c)));
        if (result.sank) this.world.sinkStones(result.sank);
        // A stone nudged onto a turn button.
        if (result.turned) await this.world.turnPlates(result);
        await this.playPours(result, scene);
        if (scene !== this.scene) return;
        // A stone landing on a switch moves its walls in the same move, as the block does. One that rode on
        // while play went on shows the board as it is by now, not as it was when it was pushed.
        const now = quiet ? this.shown ?? result.state : result.state;
        this.world.setHolds(now);
        await Promise.all([result.toggled || result.pours ? this.world.setBridges(now.bridges) : null, this.world.setWalls(now)]);
      };
      // A ride that ends on a switch moves walls the next roll may meet, so that one still waits.
      // Nudged from the water, the block then rides on, once the stone has got where it's going.
      const quiet = !result.motions.length && !result.pressed.length && !result.sank?.length && !result.pours && !result.turned && result.state.bridges === from.bridges;
      const riding = await this.world.nudge(from.block, result.nudged, dir, quiet ? () => void effects() : undefined);
      if (scene !== this.scene) return;
      if (riding && !quiet) await this.stonesArrive(this.world.stoneArrival());
      // Nudged from the water: the walls and gates the stone's press moves finish moving before the
      // current takes the block on (the user, 2026-11-29: the block went through a gate still sinking).
      // A stone nudged onto a fuse with the block in the crate's reach: the blast, then the throw (mine-03,
      // the user: "launches the block, but doesn't detonate the bomb at all").
      if (result.motions.length) {
        await effects();
        for (const [i, motion] of result.motions.entries()) {
          if (scene !== this.scene) return;
          if (result.blast && i === result.blast.after) await this.nudgeBlast(result);
          if (scene !== this.scene) return;
          await this.world.move(motion);
          if (scene !== this.scene) return;
          if (motion.kind === 'fly') this.land(motion.to, this.level && layerView(this.level, from.layer ?? 0), from.gem);
          await Promise.all((result.held ?? []).filter((h) => h.after === i + 1).map((h) => this.world.hold(motion.to, h)));
        }
        if (result.blast && result.blast.after >= result.motions.length) await this.nudgeBlast(result);
        return;
      }
      if (!riding || !quiet) await effects();
      // A stone nudged off a fuse sets the bomb off: the blast, and a throw if the block stood in its reach.
      if (result.blast) {
        await this.showBlast(result);
        if (result.mines) await this.showMines(result);
        for (const motion of result.motions) {
          if (scene !== this.scene) return;
          await this.world.move(motion);
          if (motion.kind === 'fly') this.land(motion.to, this.level && layerView(this.level, from.layer ?? 0), from.gem);
        }
        if (scene !== this.scene) return;
        this.world.pressSwitches(result.pressed);
        this.world.setHolds(result.state);
        await Promise.all([result.toggled ? this.world.setBridges(result.state.bridges) : null, this.world.setWalls(result.state)]);
      }
      return;
    }
    // Stencil gates the block will rest on sink before it gets there.
    this.world.openGates([result.rolled, result.state.block]);
    // The roll carries each half's color to where it lands; the coats switch over as it lands.
    let carried = rollPaint(from.block, from.paint, dir);
    this.world.carryPaint(carried);
    await this.world.roll(from.block, result.rolled, dir);
    // Seedlings it left behind shoot up as it lands; nothing waits for them.
    if (result.grown) this.world.growSeeds(result.grown);
    // The landing sounds as it happens: the roll's animation ends on it. Standing lands smaller and higher.
    if (result.outcome !== 'fall' || result.motions.length) {
      // Onto ice it clinks like glass; on the ice wholly, the clink is the landing.
      const view = this.level && layerView(this.level.plates ? holed(this.level, from) : this.level, from.layer ?? 0);
      this.land(result.rolled, view, from.gem);
      // Lying down on an old plank: it creaks, and holds (standing, it breaks: the fall's sound).
      if (view && result.rolled.o !== 'S' && blockCells(result.rolled).some(([x, y]) => tileAt(view, x, y) === Tile.Fragile)) this.sound('plankCreak');
      // Onto a drawbridge (one that's out, or the block would fall): its chains take the weight.
      if (view && result.outcome !== 'fall' && blockCells(result.rolled).some(([x, y]) => isBridge(tileAt(view, x, y)))) this.sound('bridgeStep');
    }
    // Belts a wall held flare right after the motion before them, without holding up the next move; a
    // slide a wall braked inside a glass tube knocks, and the next motion waits for that.
    const holds = (after: number, at: Block) =>
      Promise.all((result.held ?? []).filter((h) => h.after === after).map((h) => this.world.hold(at, h)));
    await holds(0, result.rolled);
    for (const [i, motion] of result.motions.entries()) {
      // A short beat between chained motions so slide → push → slide reads as three events.
      // Rides round a bend flow straight on.
      if (i > 0 && !(motion.kind === 'ride' && result.motions[i - 1].kind === 'ride')) await new Promise((r) => window.setTimeout(r, CHAIN_BEAT_MS));
      // The mine: a fuse pressed, the bomb goes off as the throw starts (the user: "at the same time").
      if (result.blast && i === result.blast.after) await this.showBlast(result);
      // The minefield: mines going off, the chain played before the throw it ends in.
      if (result.mines && i === result.mines[0].after) await this.showMines(result);
      // A flight's tip turns the colors like a roll; a standing fling stopped short lands upright, unturned.
      if (motion.kind === 'fly' && !(motion.from.o === 'S' && motion.to.o === 'S')) {
        carried = rollPaint(motion.from, carried, motion.dir);
        this.world.carryPaint(carried);
      }
      await this.world.move(motion);
      if (scene !== this.scene) return;
      // A flight lands like a roll (slides and rides get their sounds with each world's set).
      if (motion.kind === 'fly') this.land(motion.to, this.level && layerView(this.level, from.layer ?? 0), from.gem);
      await holds(i + 1, motion.to);
    }
    if (scene !== this.scene) return;
    if (result.blast && result.blast.after >= result.motions.length) await this.showBlast(result);
    if (result.mines && result.mines[0].after >= result.motions.length) await this.showMines(result);
    if (result.locked) this.world.fizzle(result.state.block);
    // A press where a split cube's ride ends shows when the cube gets there.
    const rideEnd = result.splitRide?.[result.splitRide.length - 1]?.to;
    const atRideEnd = (c: { x: number; y: number }) => !!rideEnd && c.x === rideEnd.x && c.y === rideEnd.y;
    this.world.pressSwitches(result.pressed.filter((c) => !atRideEnd(c) && !poured(c)));
    if (result.sank) this.world.sinkStones(result.sank);
    if (result.reshaped) {
      const before = result.motions.length ? result.motions[result.motions.length - 1].to : result.rolled;
      await this.world.reshape(before, result.state.block);
    }
    // A tray painted the block: the fade runs on without holding up the next move (never on the same
    // move as a split: a splitter is its own tile).
    if (result.painted || result.washed) this.world.paintBlock(result.state, !!result.washed && !result.painted);
    // Ash coats spent on lava burn off with a puff of smoke.
    if (result.ashed) this.world.coatAsh(result.state, result.ashed);
    if (result.gemmed) this.world.turnGem(result.state, result.gemmed);
    // A cube popped out into lava spends after it has popped out (2026-12-18).
    if (result.spent && !result.split) this.world.spendAsh(result.state, result.spent);
    if (result.split) {
      const before = result.motions.length ? result.motions[result.motions.length - 1].to : result.rolled;
      // A cube that popped out onto a current shows up where it popped, then rides off.
      const popped = result.splitRide?.[0]?.from;
      await this.world.splitApart(before, popped ? { ...result.state, block: popped } : result.state);
      for (const motion of result.splitRide ?? []) {
        if (scene !== this.scene) return;
        await this.world.move(motion);
      }
      if (scene !== this.scene) return;
      this.world.pressSwitches(result.pressed.filter(atRideEnd));
      if (result.spent) this.world.spendAsh(result.state, result.spent);
    }
    // The idle cube, held on a current, rides on once the move has cleared its way.
    // A gate the move lowered (a press, or a held switch taken or let go) sinks before the cube goes through.
    for (const [i, motion] of (result.idleRide ?? []).entries()) {
      const gates = result.idleGates?.find((g) => g.after === i);
      if (gates) {
        const now: State = { ...result.state, bridges: gates.bridges, other: { x: motion.from.x, y: motion.from.y } };
        this.world.setHolds(now);
        await Promise.all([this.world.setBridges(gates.bridges), this.world.setWalls(now)]);
        if (scene !== this.scene) return;
      }
      await this.world.rideTwin([motion]);
      if (scene !== this.scene) return;
    }
    this.world.setGates(result.state);
    if (result.turned) await this.world.turnPlates(result);
    if (scene !== this.scene) return;
    await this.playPours(result, scene);
    if (scene !== this.scene) return;
    // From here on this is the board, also for a stone that arrives while the walls and streams are moving.
    this.shown = result.state;
    this.world.setHolds(result.state);
    await Promise.all([result.toggled || result.pours ? this.world.setBridges(result.state.bridges) : null, this.world.setWalls(result.state)]);
  }

  /** A stone nudged onto a fuse: the blast, and any mines it sets off (`effects` leaves them to it). */
  private async nudgeBlast(result: ReturnType<typeof step>): Promise<void> {
    await this.showBlast(result);
    if (result.mines) await this.showMines(result);
  }

  /** Mines and charges going off; a fuse that set off only a charge is heard first. */
  private showMines(result: ReturnType<typeof step>): Promise<void> {
    if (result.fused && !result.blast) this.sound('fuse');
    return this.world.mineBlasts(result.mines!);
  }

  /** The mine's blast, a fuse pressed: it resolves as the throw starts, and the reach goes. */
  private async showBlast(result: ReturnType<typeof step>): Promise<void> {
    if (result.fused) this.sound('fuse');
    await this.world.bombBlast(result.blast!);
    this.world.bombReach(result.state);
  }

  /** Wait for a ride the next move depends on; a key already pressed, or pressed meanwhile, hurries it. */
  private async stonesArrive(arrival: Promise<void>): Promise<void> {
    this.awaitingStones = true;
    if (this.queued) this.world.rushStones();
    await arrival;
    this.awaitingStones = false;
  }

  /** Lava let back in carries the stones on its bed: it fills the bed, they ride, and only then do their presses show. */
  private async playPours(result: ReturnType<typeof step>, scene: number): Promise<void> {
    for (const pour of result.pours ?? []) {
      if (scene !== this.scene) return;
      const now: State = { ...result.state, bridges: pour.bridges };
      this.world.setHolds(now);
      await Promise.all([this.world.setBridges(pour.bridges), this.world.setWalls(now)]);
      if (scene !== this.scene) return;
      await this.stonesArrive(this.world.pourStones(pour.stones));
      if (scene !== this.scene) return;
      this.world.pressSwitches(pour.pressed);
    }
  }

  /**
   * Two-layer levels: for every roll that would flip gravity, show where the whole move would leave
   * the block on the other floor (after any belts or pads up there).
   */
  private updatePreviews(): void {
    const level = this.level;
    if (!level) return this.world.showFlipPreviews([]), this.world.showSlidePreviews([]);
    const layer = this.state.layer ?? 0;
    const results = DIRS.map((d) => step(level, this.state, d));
    const flips = (r: (typeof results)[number]) => r.motions.some((m) => m.kind === 'flip') && (r.state.layer ?? 0) !== layer;
    this.world.showFlipPreviews(level.ceiling ? results.filter(flips).map((r) => r.state.block) : []);
    // The slide setting: where each move that slides (on ice or through a tube) leaves the block, unless
    // it falls or flips (the flip preview already shows those).
    const slides = this.prefs.slidePreview
      ? results.filter((r) => r.outcome !== 'fall' && !flips(r) && r.motions.some((m) => m.kind === 'slide')).map((r) => r.state.block)
      : [];
    this.world.showSlidePreviews(slides);
  }

  private drainQueue(): void {
    const next = this.queued;
    this.queued = null;
    if (next === 'swap') this.swapCubes();
    else if (next) this.move(next);
  }

  private undo(): void {
    if (!this.level || (this.status !== 'playing' && this.status !== 'fallen')) return;
    let prev: State;
    const rewind = this.status === 'fallen' && this.rewindTo !== null;
    if (this.status === 'fallen' && this.rewindTo !== null) {
      // Lost in the dark: back to when the light went out.
      const seq = [...this.history.map((h) => h.state), this.state];
      prev = seq[this.rewindTo];
      this.history = this.history.slice(0, this.rewindTo);
      this.moves = this.history.filter((h) => h.counted).length;
    } else {
      const entry = this.history.pop();
      if (!entry) return;
      prev = entry.state;
      if (entry.counted) this.moves--;
    }
    this.sound(rewind ? 'rewind' : 'undo');
    this.rewindTo = null;
    this.queued = null;
    this.state = prev;
    this.status = 'playing';
    this.world.syncState(prev);
    this.refreshLights(false);
    this.updatePreviews();
    this.hideModals();
    this.updatePrompt();
    this.renderChrome();
    this.renderDev();
  }

  private restart(): void {
    if (!this.level || this.status === 'loading' || this.status === 'busy') return;
    if (this.history.length || this.status !== 'playing') this.sound('restart');
    this.state = initialState(this.level);
    this.history = [];
    this.moves = 0;
    this.rewindTo = null;
    this.queued = null;
    this.status = 'playing';
    this.world.syncState(this.state);
    this.refreshLights(false);
    this.updatePreviews();
    this.hideModals();
    this.updatePrompt();
    this.renderChrome();
    this.renderDev();
  }

  private recordWin(): void {
    const lesson = this.lessonId();
    // A lesson is done or not done, which counts as one star in the save.
    const stars = lesson ? 1 : starsFor(this.moves, this.par);
    const key = this.levelKey();
    const prev = this.progress.best[key];
    const shut = CAMPAIGN.filter((c) => this.lockOf(c));
    if (prev === undefined) {
      this.progress.streak++;
      this.progress.bestStreak = Math.max(this.progress.bestStreak, this.progress.streak);
      if (this.mode.kind === 'gen') this.progress.tiers[this.mode.tier].solved++;
    }
    if (prev === undefined || stars > prev) {
      if (this.mode.kind === 'gen') this.progress.tiers[this.mode.tier].stars += stars - (prev ?? 0);
      this.progress.best[key] = stars;
    }
    saveProgress(this.progress);

    $('win-title').textContent = lesson ? 'Lesson done!' : 'Landed!';
    // The card shows three hollow stars, fills the ones earned one by one, each with its bell, then shows the
    // rest (the user, 2026-12-18). Keys work all along: Enter goes on at once, any other key skips to the end.
    const fillAt = (n: number) => WIN_PANEL_IN_S + STAR_FIRST_S + STAR_GAP_S * (n - 1);
    const perfect = !lesson && stars === 3;
    const cheerAt = fillAt(3) + CHEER_AFTER_S;
    const menuAt = lesson ? WIN_PANEL_IN_S : perfect ? cheerAt + CHEER_S : fillAt(stars) + STAR_MENU_S;
    // A perfect run: after the fills, a wave across the three stars (each a little after the one before).
    const delays = (n: number) => (perfect ? `${fillAt(n)}s, ${cheerAt + 0.07 * (n - 1)}s` : `${fillAt(n)}s`);
    $('win-stars').innerHTML = lesson ? '' : [1, 2, 3].map((n) => (n <= stars ? `<span class="fill" style="animation-delay:${delays(n)}">★</span>` : '<span>★</span>')).join('');
    $('win-stars').classList.toggle('perfect', perfect);
    $('win').style.setProperty('--menu-at', `${menuAt}s`);
    $('win').classList.remove('skip');
    if (lesson) {
      $('win-detail').innerHTML = keysIn(lessonDone(lesson));
    } else {
      const verdict = this.moves <= this.par ? 'Perfect: you matched par!' : `Par is ${this.par}. Can you find a shorter way?`;
      $('win-detail').textContent = `${this.moves} moves. ${verdict}`;
    }
    // Stars that open a world say so.
    const opened = shut.filter((c) => !this.lockOf(c));
    if (opened.length) {
      const note = document.createElement('span');
      note.className = 'win-unlock';
      note.textContent = `🔓 ${opened.map((c) => c.title).join(' and ')} ${opened.length > 1 ? 'are' : 'is'} now open!`;
      $('win-detail').append(note);
    }
    $('win').classList.remove('hidden');
    const bells = lesson ? [] : Array.from({ length: stars }, (_, i) => this.sound(`star${i + 1}` as SoundId, fillAt(i + 1)));
    if (perfect) bells.push(this.sound('perfect', cheerAt));
    // A world opened swells in as the menu shows, under its note.
    if (opened.length) bells.push(this.sound('unlock', menuAt));
    this.skipWin = () => {
      this.skipWin = null;
      $('win').classList.add('skip');
      bells.forEach((stop) => stop());
    };
    window.setTimeout(() => (this.skipWin = null), menuAt * 1000 + 400);
    this.renderChrome();
  }

  // -------------------------------------------------------------------------
  // UI.

  private levelKey(): string {
    if (this.mode.kind === 'menu') return '';
    return this.mode.kind === 'hand' ? `level:${this.mode.id}` : `${this.mode.tier}:${this.mode.seed}`;
  }

  private playingId(): string | null {
    return this.mode.kind === 'hand' ? this.mode.id : null;
  }

  /** The level being played, if it's a Tutorial lesson. */
  private lessonId(): string | null {
    const id = this.playingId();
    return id && isLesson(id) ? id : null;
  }

  /** A lesson has to be done before the one after it opens, so it can't be skipped. */
  /**
   * Whether the next level waits on this one: the Tutorial's next lesson, or the next level in the same
   * world (at a world's end, Next shows the next world's lock on the map instead).
   */
  private lessonLocksNext(): boolean {
    const id = this.lessonId();
    if (id) return !this.lessonDone(id);
    const next = this.mode.kind === 'hand' ? nextOnTrack(this.mode.id) : null;
    return !!next && chapterOf(next.id) === chapterOf(this.mode.kind === 'hand' ? this.mode.id : '') && !!this.clearFirstOf(next.id);
  }

  /** The level to clear before this one opens (null in dev mode and outside the campaign). */
  private clearFirstOf(id: string): HandmadeLevel | null {
    return this.dev ? null : clearFirst(this.progress, id);
  }

  private lessonDone = (id: string): boolean => this.progress.best[`level:${id}`] !== undefined;

  /** Let the lesson react to where things stand. `from` and `last` are the move just made, if any. */
  private updatePrompt(from: State | null = null, last: ReturnType<typeof step> | null = null): void {
    const id = this.lessonId();
    if (!id || !this.level) return this.showPrompt('');
    this.showPrompt(lessonPrompt(id, { level: this.level, state: this.state, before: from, last, moves: this.moves }));
  }

  private showPrompt(text: string): void {
    const el = $('prompt');
    el.classList.toggle('hidden', !text);
    if (text === el.dataset.text) return;
    el.dataset.text = text;
    el.innerHTML = keysIn(text);
    // Restart the little pop, so a new line gets noticed.
    el.classList.remove('changed');
    void el.offsetWidth;
    el.classList.add('changed');
  }

  /** What the win panel's main button leads to. */
  private nextLabel(): string {
    const id = this.playingId();
    if (id && nextOnTrack(id) && isLesson(id)) return 'Next lesson';
    if (!id || nextOnTrack(id)) return 'Next level';
    const track = trackOf(id);
    return track === LABS ? 'Back to the Labs' : track === ARCHIVE ? 'Back to the Archive' : track === CAMPAIGN ? 'Sky map' : 'Start the Campaign';
  }

  private renderChrome(): void {
    if (this.mode.kind === 'menu') return;
    // The Tutorial is done or not done: no moves, par or stars.
    const lesson = this.lessonId();
    document.body.classList.toggle('in-lesson', !!lesson);
    document.querySelectorAll('.next-label').forEach((el) => (el.textContent = this.nextLabel()));
    $('btn-new').hidden = $('fell-next').hidden = this.lessonLocksNext();
    $('btn-prev').hidden = this.mode.kind !== 'hand' || !prevOnTrack(this.mode.id);
    $('btn-map').textContent = lesson ? 'Levels' : this.upFrom().action === 'map' ? 'Map' : this.upFrom().label;
    $('moves').textContent = String(this.moves);
    document.body.classList.toggle('has-splits', !!this.level?.tiles.includes(Tile.Splitter));
    $('par').textContent = this.level && this.status !== 'loading' ? String(this.par) : '–';
    const best = this.progress.best[this.levelKey()];
    $('best').textContent = best ? '★'.repeat(best) : '–';
    if (this.mode.kind === 'hand') {
      // The id leads so playtest notes can quote it.
      const h = findLevel(this.mode.id)!;
      $('level-info').textContent = `${h.id} · ${h.name}`;
      // The idea text waits behind the Hint key (the user's call, 2026-11-22); the Tutorial teaches with its prompts instead.
      $('btn-hint').classList.toggle('hidden', !!lesson || !h.idea);
      $('hint').textContent = h.idea;
    } else {
      $('level-info').textContent = `${capitalize(this.mode.tier)} · seed ${this.mode.seed}`;
      $('btn-hint').classList.add('hidden');
      this.showHint(false);
    }
  }

  /** Show or hide the level's idea text; with no argument, toggle it. */
  private showHint(on?: boolean): void {
    const hint = $('hint');
    const show = on ?? (hint.classList.contains('hidden') && !$('btn-hint').classList.contains('hidden'));
    hint.classList.toggle('hidden', !show);
    $('btn-hint').classList.toggle('active', show);
    // The Hint key also shows the dark tiles: the player chooses to look.
    if (this.status === 'playing' || this.status === 'fallen') this.refreshLights();
  }

  private toast(message: string, ms = 1800): void {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    window.clearTimeout(this.toastTimer);
    if (ms > 0) this.toastTimer = window.setTimeout(() => this.hideToast(), ms);
  }

  private hideToast(): void {
    $('toast').classList.remove('show');
  }

  private hideModals(): void {
    this.skipWin?.();
    $('win').classList.add('hidden');
    $('fell').classList.add('hidden');
    for (const panel of this.panels) panel.hide();
    this.panels = [];
    this.syncPanelsOpen();
    this.hideToast();
  }

  // -------------------------------------------------------------------------
  // The `/` prompt and dev mode (DESIGN.md *Dev mode*).

  /** This mode's URL, keeping `dev` while dev mode is on (so a reload keeps it). */
  private query(): string {
    const base = modeToQuery(this.mode);
    return this.dev ? `${base}${base.includes('?') ? '&' : '?'}dev` : base;
  }

  private setDev(on: boolean, announce = true): void {
    this.dev = on;
    document.body.classList.toggle('dev', on);
    // Dev mode skips the world locks: an open map or How To Play redraws without them.
    if (this.topPanel === this.mapPanel || this.topPanel === this.howToPanel) this.topPanel.show();
    if (this.mode.kind !== 'menu') this.renderChrome();
    // The Labs are rule prototypes and the Archive old levels: on the main menu only in dev mode (their links still work).
    for (const a of ['labs', 'archive']) $('main-menu').querySelector<HTMLButtonElement>(`[data-action=${a}]`)!.hidden = !on;
    if (announce) {
      history.replaceState(null, '', this.query());
      this.toast(on ? 'Dev mode on' : 'Dev mode off');
    }
    this.renderDev();
  }

  /** A key for the prompt: `/` opens it; while open, it takes every key. Returns whether it used the key. */
  private promptKey(e: KeyboardEvent): boolean {
    if (this.promptText === null) {
      if (e.key !== '/' || e.repeat) return false;
      this.promptText = '';
      $('cmd-note').textContent = '';
      this.peek(false);
      this.renderPrompt();
      sfx('promptOpen');
      return true;
    }
    // The prompt's sounds (the user, 2026-12-21): a key as it types, backspace only when there's something to take.
    if (e.code === 'Escape') this.closePrompt();
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') void this.submitPrompt();
    else if (e.code === 'Backspace') {
      if (this.promptText) sfx('promptBackspace');
      this.promptText = this.promptText.slice(0, -1);
    } else if (e.key.length === 1 && this.promptText.length < 60) {
      this.promptText += e.key;
      sfx('promptKey');
    }
    this.renderPrompt();
    return true;
  }

  private renderPrompt(): void {
    $('cmd').classList.toggle('hidden', this.promptText === null);
    $('cmd-text').textContent = this.promptText ?? '';
  }

  /** Close the prompt; `quiet` when a phrase's own sound says it closed. */
  private closePrompt(quiet = false): void {
    if (this.promptText === null) return;
    this.promptText = null;
    this.renderPrompt();
    if (!quiet) sfx('promptClose');
  }

  private async submitPrompt(): Promise<void> {
    const typed = this.promptText ?? '';
    if (!normalizePhrase(typed)) return this.closePrompt();
    const cmd = parseCommand(typed, this.dev);
    if (cmd.kind === 'phrase') {
      const hash = await phraseHash(cmd.text);
      const action = hash ? PHRASES[hash] : undefined;
      if (action) {
        this.closePrompt(true);
        sfx('phraseAccepted');
        if (action === 'dev') this.setDev(!this.dev);
        else this.allStars();
        return;
      }
      sfx('phraseRefused');
      return this.promptNote(promptHelp(this.dev));
    }
    if (cmd.kind === 'action' && this.mode.kind === 'menu') {
      sfx('phraseRefused');
      return this.promptNote(`Open a level first, then type ${cmd.action}.`);
    }
    this.closePrompt();
    this.runCommand(cmd);
  }

  /** The three-star phrase: every level at three stars, and what's on screen redrawn to match. */
  private allStars(): void {
    const all = [...CAMPAIGN, ...LABS].flatMap((c) => c.levels);
    this.progress = withAllStars(
      this.progress,
      all.map((l) => l.id),
      TUTORIAL.levels.map((l) => l.id),
      [...all, ...TUTORIAL.levels].flatMap((l) => mechanicsIn(l.level)),
    );
    saveProgress(this.progress);
    // The world locks read the stars: an open map or How To Play redraws with them, as dev mode does.
    if (this.topPanel === this.mapPanel || this.topPanel === this.labsPanel || this.topPanel === this.archivePanel || this.topPanel === this.howToPanel) this.topPanel.show();
    if (this.mode.kind !== 'menu') this.renderChrome();
    this.toast('Every level at three stars');
  }

  /** Keep the prompt open, emptied, with a note under it. */
  private promptNote(note: string): void {
    if (this.promptText === null) return;
    this.promptText = '';
    $('cmd-note').textContent = note;
    this.renderPrompt();
  }

  private runCommand(cmd: Command): void {
    // A screen already on top just shows again.
    const show = (panel: Panel) => (this.topPanel === panel ? panel.show() : this.open(panel));
    if (cmd.kind === 'level') this.load({ kind: 'hand', id: cmd.id });
    else if (cmd.kind === 'world') {
      show(this.panelFor(cmd.on));
      const screens = { map: this.map, labs: this.labs, archive: this.archive };
      screens[cmd.on].openChapter(cmd.chapter);
    } else if (cmd.kind === 'action') {
      if (cmd.action === 'restart') this.restart();
      else if (cmd.action === 'next') this.nextLevel();
      else this.previousLevel();
    } else if (cmd.kind === 'screen') {
      if (cmd.screen === 'map') show(this.mapPanel);
      else if (cmd.screen === 'labs' || cmd.screen === 'archive') show(this.panelFor(cmd.screen));
      else if (cmd.screen === 'settings') this.topPanel !== this.settings && this.openSettings();
      else if (cmd.screen === 'tutorial') this.topPanel !== this.lessons && this.openLessons();
      else if (cmd.screen === 'menu') this.load({ kind: 'menu' });
      else if (this.topPanel !== this.howToPanel) {
        // How To Play takes over the world, so it opens from the main menu, as its button does.
        if (this.mode.kind !== 'menu') this.load({ kind: 'menu' });
        this.open(this.howToPanel);
      }
    }
  }

  /** Dev mode's corner: the level's numbers, and the next five moves from where the block is. */
  private renderDev(): void {
    const el = $('dev');
    const level = this.level;
    const shown = this.dev && this.mode.kind !== 'menu' && !!level && (this.status === 'playing' || this.status === 'fallen' || this.status === 'won');
    el.classList.toggle('hidden', !shown);
    if (!shown || !level) return;
    if (this.devFor?.level !== level) {
      const sol = solve(level);
      if (!sol) return el.classList.add('hidden');
      this.devFor = { level, sol, route: routeOf(level, sol), solved: new Map() };
    }
    const { sol, route, solved } = this.devFor;
    const id = this.mode.kind === 'hand' ? this.mode.id : this.mode.kind === 'gen' ? `seed ${this.mode.seed}` : '';
    const stats = this.devStats.get(level);
    if (!stats) {
      // Counting dead ends explores the whole level: after the board is up, not before.
      window.clearTimeout(this.devStatsTimer);
      this.devStatsTimer = window.setTimeout(() => {
        if (!this.devStats.has(level)) this.devStats.set(level, reachStats(level));
        if (this.level === level) this.renderDev();
      }, 60);
    }
    const dead = stats ? `${stats.dead}/${stats.states}${stats.truncated ? '+' : ''}` : '…';
    const lines = [`<div class="dev-head"><b>${esc(id)}</b> · par ${this.par} · states ${sol.explored} · dead ends ${dead}</div>`];
    if (this.status === 'won') lines.push(`<div class="dev-status">solved in ${this.moves} (par ${this.par})</div>`);
    else {
      const history = this.history.map((h) => h.state);
      const ahead = aheadOf(level, route, this.state, history, this.moves, this.par, this.status === 'fallen', solved);
      if (ahead.kind === 'stranded') {
        const way = ahead.undo === undefined ? 'restart' : `undo ${ahead.undo}`;
        lines.push(`<div class="dev-status off">no way on: ${way}</div>`);
      } else {
        const over = ahead.over > 0 ? `+${ahead.over} over par` : ahead.kind === 'yours' ? 'still par' : '';
        const label = ahead.kind === 'stored' ? `solution${over ? ` · ${over}` : ''}` : `your route · ${over}`;
        const from = this.moves + 1;
        const to = this.moves + ahead.moves.length;
        const arrows = ahead.moves.map((m) => this.devArrow(m)).join(' ');
        lines.push(`<div class="dev-status${ahead.kind === 'yours' ? ' off' : ''}">${label}</div>`, `<div class="dev-moves"><small>${from}–${to}</small> ${arrows}</div>`);
      }
    }
    el.innerHTML = lines.join('');
  }

  /** A move as the arrow key that makes it now, at the current camera turn. */
  private devArrow(m: AheadMove): string {
    const screen = [0, 1, 2, 3].find((k) => this.world.gridDirForScreen(k) === m.dir) ?? 0;
    // A move on the other floor than the one in view: seen from there, ↑ and ↓ swap.
    const flipped = m.layer !== (this.state.layer ?? 0) && (screen === 0 || screen === 2);
    return (m.swap ? '↹' : '') + '↑→↓←'[flipped ? 2 - screen : screen] + m.marks;
  }

  // -------------------------------------------------------------------------
  // Menus.

  private get topPanel(): Panel | undefined {
    return this.panels[this.panels.length - 1];
  }

  private open(panel: Panel): void {
    this.topPanel?.hide();
    this.panels.push(panel);
    panel.show();
    this.syncPanelsOpen();
  }

  /** The win and fall panels step aside while a menu is open over them. */
  private syncPanelsOpen(): void {
    document.body.classList.toggle('panel-open', this.panels.length > 0);
    // Any menu over the level pauses its world's sounds (the sky map plays its own previews).
    pauseAmbience(this.panels.length > 0);
  }

  /** Close the top screen and return to the one below, or to the level. */
  private back(): void {
    sfx('menuBack');
    this.panels.pop()?.hide();
    this.topPanel?.show();
    this.syncPanelsOpen();
  }

  /** What leaving the screen now being opened returns to. */
  private backLabel(): string {
    const below = this.panels[this.panels.length - 2];
    if (!below) return 'Back to the level';
    return below === this.mainMenu ? 'Back to the menu' : 'Back';
  }

  /** Esc or M: back one screen; during a level, the Esc menu; on the main menu, nothing. */
  private escape(): void {
    const now = performance.now();
    if (now - this.lastEscape < ESC_REPEAT_MS) return;
    this.lastEscape = now;
    // Vimium turns Esc into a blur of the key sink, which lands here: the prompt closes first (the user, 2026-12-21).
    if (this.promptText !== null) this.closePrompt();
    else if (this.arrival.active) this.arrival.dismiss();
    else if (!this.topPanel) this.openPause();
    else if (this.topPanel.escape?.()) sfx('menuBack');
    else if (this.topPanel !== this.mainMenu) this.back();
  }

  /** Where a level's Esc menu and Map button lead: the Tutorial's lessons, the Labs, the Archive, or the sky map's worlds. */
  private upFrom(): { action: 'levels' | 'labs' | 'archive' | 'map'; label: string } {
    const id = this.playingId();
    if (this.lessonId()) return { action: 'levels', label: 'Levels' };
    if (id && trackOf(id) === LABS) return { action: 'labs', label: 'Labs' };
    if (id && trackOf(id) === ARCHIVE) return { action: 'archive', label: 'Archive' };
    return { action: 'map', label: 'Worlds' };
  }

  private panelFor(up: 'levels' | 'labs' | 'archive' | 'map'): Panel {
    return up === 'labs' ? this.labsPanel : up === 'archive' ? this.archivePanel : this.mapPanel;
  }

  /** A screen of plain chapter cards: the Labs, the Archive. */
  private cardsPanel(cards: SkyMap): Panel {
    return {
      show: () => {
        mapSounds(true);
        cards.show(this.progress, this.playingId(), this.backLabel(), this.takeAtWorlds());
      },
      hide: () => {
        cards.hide();
        mapSounds(false);
      },
      key: (e) => cards.key(e),
      escape: () => cards.escape(),
    };
  }

  private takeAtWorlds(): boolean {
    const at = this.atWorlds;
    this.atWorlds = false;
    return at;
  }

  /** Open the screen a level leads up to (`upFrom`): from the Esc menu, on the worlds themselves. */
  private openUp(atWorlds: boolean): void {
    const up = this.upFrom().action;
    if (up === 'levels') return this.openLessons();
    this.atWorlds = atWorlds;
    this.open(this.panelFor(up));
  }

  /** B: back one screen wherever Esc is (the user, 2026-12-19); in the Esc menu, up to the worlds or the Labs. */
  private backKey(): void {
    if (this.topPanel === this.pause) {
      sfx('menuSelect');
      this.openUp(true);
    } else this.escape();
  }

  private openPause(): void {
    this.queued = null;
    this.peek(false);
    this.pause.forget();
    sfx('menuSelect');
    this.open(this.pause);
  }

  /** Reaching a level opens the How To Play entries for what's in it. */
  private noteMechanics(level: Level): void {
    const fresh = mechanicsIn(level).filter((m) => !this.progress.seen.includes(m));
    if (!fresh.length) return;
    this.progress.seen.push(...fresh);
    saveProgress(this.progress);
  }

  /** What keeps a campaign world shut, or null if it's open; dev mode and other chapters are never locked. */
  private lockOf(c: Chapter): WorldLock | null {
    const index = CAMPAIGN.indexOf(c);
    return this.dev || index < 0 ? null : worldLock(this.progress, index);
  }

  /** Whether How To Play shows this entry: the basics always; the rest once their world opens (dev mode: all). */
  private mechanicOpen(m: Mechanic): boolean {
    if (m.basic || this.dev) return true;
    const world = introducedIn(m, CAMPAIGN);
    return !!world && !this.lockOf(world);
  }

  private refreshHowTo(root: HTMLElement): void {
    root.querySelector('[data-back-label]')!.textContent = this.backLabel();
    // A locked world's heading shows its lock and doesn't open.
    root.querySelectorAll<HTMLButtonElement>('[data-section][data-world]').forEach((h) => {
      const c = CAMPAIGN.find((ch) => ch.id === h.dataset.world)!;
      const locked = !!this.lockOf(c);
      h.classList.toggle('locked', locked);
      h.disabled = locked;
    });
    root.querySelectorAll<HTMLElement>('[data-section][data-labs]').forEach((h) => (h.hidden = !this.dev));
    for (const m of MECHANICS) {
      const button = root.querySelector<HTMLButtonElement>(`[data-mechanic="${m.id}"]`)!;
      const open = this.mechanicOpen(m);
      button.disabled = !open;
      button.textContent = open ? m.name : '???';
    }
    this.openSection ??= this.defaultSection();
    this.showSections();
  }

  /** How To Play opens on the basics, playing their first entry; the player picks from there (the user, 2026-12-21). */
  private defaultSection(): string {
    return 'basics';
  }

  /** Show the open section's entries and hide the rest. */
  private showSections(): void {
    const root = $('howto');
    root.querySelectorAll<HTMLElement>('[data-mechanic]').forEach((b) => (b.hidden = b.dataset.in !== this.openSection));
    root.querySelectorAll<HTMLElement>('[data-section]').forEach((h) => {
      const open = h.dataset.section === this.openSection;
      h.classList.toggle('open', open);
      h.setAttribute('aria-expanded', String(open));
    });
  }

  private sectionEntries(key: string | null): HTMLButtonElement[] {
    return [...$('howto').querySelectorAll<HTMLButtonElement>(`[data-in="${key}"]:not(:disabled)`)];
  }

  /** Enter or a click on a heading: open its section (closing the one open) on its first entry, or close it. */
  private toggleSection(key: string): void {
    const head = $('howto').querySelector<HTMLButtonElement>(`[data-section="${key}"]`)!;
    this.openSection = this.openSection === key ? null : key;
    this.showSections();
    const first = this.sectionEntries(this.openSection)[0];
    this.howTo.choose(this.openSection && first ? first : head);
    head.scrollIntoView({ block: 'nearest' });
  }

  /**
   * ↑ ↓ with a section open (the user, 2026-12-24): they walk its entries, and past either end open the next section
   * that way on its first entry. Back lies between the last section and the first. With all of them closed, they walk
   * the headings, and what was playing plays on until one is opened.
   */
  private sectionStep(button: HTMLButtonElement, delta: number): HTMLButtonElement | null {
    if (!this.openSection) return null;
    const entries = this.sectionEntries(this.openSection);
    const heads = [...$('howto').querySelectorAll<HTMLButtonElement>('[data-section]:not(:disabled):not([hidden])')];
    const back = $('howto').querySelector<HTMLButtonElement>('[data-action=back]')!;
    const open = (head: HTMLButtonElement) => {
      this.openSection = head.dataset.section!;
      this.showSections();
      head.scrollIntoView({ block: 'nearest' });
      return this.sectionEntries(this.openSection)[0] ?? head;
    };
    if (button === back) {
      const head = delta > 0 ? heads[0] : heads[heads.length - 1];
      return head.dataset.section === this.openSection ? entries[delta > 0 ? 0 : entries.length - 1] ?? head : open(head);
    }
    // From an entry, or a heading the pointer left the selector on.
    const key = button.dataset.in ?? button.dataset.section;
    if (key === this.openSection) {
      const next = entries[button.dataset.section ? (delta > 0 ? 0 : -1) : entries.indexOf(button) + delta];
      if (next) return next;
    }
    const head = heads[heads.findIndex((h) => h.dataset.section === key) + delta];
    return head ? (head.dataset.section === this.openSection ? entries[0] ?? head : open(head)) : back;
  }

  /** → opens a heading's section; ← closes it, from its heading or any of its entries. */
  private sectionKey(button: HTMLButtonElement, delta: number): boolean {
    const key = button.dataset.section ?? button.dataset.in;
    if (!key) return false;
    const open = this.openSection === key;
    if (delta > 0 && button.dataset.section && !open) {
      sfx('menuSelect');
      this.toggleSection(key);
    } else if (delta < 0 && open) {
      sfx('menuBack');
      this.toggleSection(key);
    }
    return true;
  }

  /** Describe a mechanic and let the world behind the list play it. */
  private previewMechanic(id: string | undefined): void {
    const m = MECHANICS.find((e) => e.id === id);
    if (!m || m.id === this.shownMechanic) return;
    this.shownMechanic = m.id;
    $('howto').querySelector('.howto-text')!.innerHTML = keysIn(m.text);
    this.scene++;
    this.world.finishAnimations();
    const theme = m.bamboo ? { ...THEMES.studio, finish: { ...THEMES.studio.finish, bamboo: true } } : THEMES.studio;
    void this.playScene(m.level, m.moves, theme, HOWTO_ROLL_GAP_MS, HOWTO_REST_MS, HOWTO_SCENE_GAIN, HOWTO_SETTLE_MS, m.pauses);
  }

  private openLessons(): void {
    this.lessons.forget();
    this.open(this.lessons);
  }

  /** Show which lessons are done, open and locked; the next one to do is suggested. */
  private refreshLessons(root: HTMLElement): void {
    root.querySelector('[data-back-label]')!.textContent = this.backLabel();
    const next = firstUnsolved([TUTORIAL], this.progress);
    for (const { id } of TUTORIAL.levels) {
      const button = root.querySelector<HTMLButtonElement>(`[data-action="${id}"]`)!;
      const open = lessonUnlocked(id, this.lessonDone);
      button.disabled = !open;
      button.classList.toggle('suggested', id === next?.id);
      button.querySelector('.soon')!.textContent = !open ? 'Locked' : this.lessonDone(id) ? 'Done' : id === this.playingId() ? 'Playing' : '';
    }
  }

  private openSettings(): void {
    this.settings.forget();
    this.open(this.settings);
  }

  private settingsAction(action: string): void {
    if (action === 'reset') this.open(this.confirmReset);
    // Enter on a volume row steps it up, round to silent after full.
    else if (action === 'effects' || action === 'ambience') {
      const key = action === 'effects' ? 'effectsVolume' : 'ambienceVolume';
      const now = Math.round(this.prefs[key] * 10);
      this.setVolume(key, now === 10 ? 0 : now + 1);
    }
    else if (action === 'slides') {
      this.prefs.slidePreview = !this.prefs.slidePreview;
      saveSettings(this.prefs);
      this.refreshSettings();
      if (this.status === 'playing') this.updatePreviews();
    } else this.back();
  }

  /** ← → on a volume row: ten steps. Returns false on any other row, so the key goes on. */
  private adjustVolume(action: string, delta: number): boolean {
    const key = action === 'effects' ? 'effectsVolume' : action === 'ambience' ? 'ambienceVolume' : null;
    if (!key) return false;
    this.setVolume(key, Math.round(this.prefs[key] * 10) + delta);
    return true;
  }

  private setVolume(key: 'effectsVolume' | 'ambienceVolume', step: number): void {
    this.prefs[key] = Math.max(0, Math.min(10, step)) / 10;
    saveSettings(this.prefs);
    setVolumes({ effects: this.prefs.effectsVolume, ambience: this.prefs.ambienceVolume });
    this.refreshSettings();
    // The effects row answers at the new volume, so you hear where you set it.
    if (key === 'effectsVolume') sfx('roll');
  }

  private refreshSettings(): void {
    for (const [id, key] of [['setting-effects', 'effectsVolume'], ['setting-ambience', 'ambienceVolume']] as const) {
      const on = Math.round(this.prefs[key] * 10);
      $(id).querySelector('.level-bar')!.innerHTML = Array.from({ length: 10 }, (_, i) => `<i data-step="${i + 1}" class="${i < on ? 'on' : ''}"></i>`).join('');
      $(id).setAttribute('aria-label', `${id === 'setting-effects' ? 'Sound effects' : 'World sounds'}: ${on * 10}%`);
    }
    $('setting-slides').querySelector('.setting-value')!.textContent = this.prefs.slidePreview ? 'On' : 'Off';
  }

  private mainMenuAction(action: string): void {
    if (action === 'campaign') this.open(this.mapPanel);
    else if (action === 'tutorial') this.openLessons();
    else if (action === 'howto') this.open(this.howToPanel);
    else if (action === 'labs' || action === 'archive') this.open(this.panelFor(action));
    else if (action === 'settings') this.openSettings();
  }

  private pauseAction(action: string): void {
    if (action === 'resume') this.back();
    else if (action === 'map' || action === 'labs' || action === 'levels') this.openUp(true);
    else if (action === 'settings') this.openSettings();
    else if (action === 'exit') this.load({ kind: 'menu' });
    else if (action === 'restart') {
      this.back();
      this.restart();
    }
  }

  private confirmResetAction(action: string): void {
    if (action === 'confirm') {
      this.progress = resetProgress();
      this.renderChrome();
      this.toast('All progress reset');
    }
    this.confirmReset.forget();
    this.back();
  }

  private async copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(shareUrl());
      this.toast('Link copied: send it to a friend!');
    } catch {
      this.toast(shareUrl(), 5000);
    }
  }

  private bindUi(): void {
    const click = (id: string, fn: () => void) =>
      $(id).addEventListener('click', (e) => {
        (e.currentTarget as HTMLElement).blur();
        fn();
      });

    click('btn-menu', () => this.openPause());
    click('btn-new', () => this.nextLevel());
    click('btn-prev', () => this.previousLevel());
    click('btn-restart', () => this.restart());
    // A click on a volume step sets it there (the row itself, clicked elsewhere, steps up as Enter does).
    for (const [id, key] of [['setting-effects', 'effectsVolume'], ['setting-ambience', 'ambienceVolume']] as const) {
      $(id).querySelector('.level-bar')!.addEventListener('click', (e) => {
        const step = (e.target as HTMLElement).closest<HTMLElement>('[data-step]')?.dataset.step;
        if (!step) return;
        e.stopPropagation();
        this.setVolume(key, Number(step));
      });
    }
    click('btn-undo', () => this.undo());
    click('btn-link', () => void this.copyLink());
    click('btn-hint', () => this.showHint());
    click('win-next', () => this.nextLevel());
    click('win-retry', () => this.restart());
    click('fell-undo', () => this.undo());
    click('fell-retry', () => this.restart());
    click('fell-next', () => this.nextLevel());
    click('btn-map', () => this.openUp(false));
    focusKeys(() => this.escape());

    // Peeking lasts while Space is held; losing focus ends it too.
    window.addEventListener('keyup', (e) => e.code === 'Space' && this.peek(false));
    window.addEventListener('blur', () => this.peek(false));

    window.addEventListener('keydown', (e) => {
      // Ctrl+C closes the prompt too, as Esc does (the user, 2026-11-29).
      if (this.promptText !== null && e.ctrlKey && e.code === 'KeyC') {
        e.preventDefault();
        this.closePrompt();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // A key while the win panel's stars fill shows it finished (Enter and R still act, below).
      if (this.skipWin && !e.repeat) this.skipWin();
      // The `/` prompt takes every key while it's open, so WASD types instead of rolling.
      if (this.promptKey(e)) {
        e.preventDefault();
        return;
      }
      if (this.arrival.active) {
        e.preventDefault();
        if (!e.repeat) this.arrival.dismiss();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyM') {
        if (!e.repeat) this.escape();
        return;
      }
      // B goes back a screen in the menus; during play (no screen open) it does nothing, and on the main menu there's nowhere back.
      if (e.code === 'KeyB' && this.topPanel && this.topPanel !== this.mainMenu) {
        e.preventDefault();
        if (!e.repeat) this.backKey();
        return;
      }
      if (e.code === 'KeyF') {
        this.readout.toggle();
        return;
      }
      if (this.topPanel) {
        if (this.topPanel.key(e)) e.preventDefault();
        return;
      }
      if (e.code in KEY_DIRS) {
        e.preventDefault();
        if (e.repeat) return;
        this.move(this.world.gridDirForScreen(KEY_DIRS[e.code]));
        return;
      }
      if (e.code === 'Tab') {
        // Swap cubes after a split. Tab never moves focus in play.
        e.preventDefault();
        if (!e.repeat) this.swapCubes();
        return;
      }
      if (e.code === 'Space' && this.world.twoLayers) {
        e.preventDefault();
        if (!e.repeat) this.peek(true);
        return;
      }
      switch (e.code) {
        case 'KeyQ':
          this.world.rotateCamera(-1);
          this.sound('turnLeft');
          this.renderDev();
          break;
        case 'KeyE':
          this.world.rotateCamera(1);
          this.sound('turnRight');
          this.renderDev();
          break;
        case 'KeyZ':
          this.undo();
          break;
        case 'KeyR':
          this.restart();
          break;
        case 'KeyN':
          this.nextLevel();
          break;
        case 'KeyH':
          this.showHint();
          break;
        case 'KeyP':
          this.previousLevel();
          break;
        case 'Enter':
          if (this.status === 'won') this.nextLevel();
          else if (this.status === 'fallen') this.restart();
          break;
      }
    });
  }
}

function modeFromUrl(): Mode {
  const params = new URLSearchParams(location.search);
  if (![...params.keys()].some((k) => k !== 'dev')) return { kind: 'menu' };
  const id = params.get('level');
  if (id && findLevel(id)) return { kind: 'hand', id };
  // Links from v1 numbered the reference levels, which are now the tutorial chapter.
  const ref = params.get('ref');
  if (ref && findLevel(`tutorial-0${ref}`)) return { kind: 'hand', id: `tutorial-0${ref}` };
  const tier = params.get('tier') as Tier | null;
  return {
    kind: 'gen',
    tier: tier && TIERS.includes(tier) ? tier : 'easy',
    seed: params.get('seed') || randomSeed(),
  };
}

function modeToQuery(mode: Mode): string {
  if (mode.kind === 'menu') return location.pathname;
  return mode.kind === 'hand' ? `?level=${mode.id}` : `?tier=${mode.tier}&seed=${encodeURIComponent(mode.seed)}`;
}

/** This page's link without `dev`, for sending to a friend. */
function shareUrl(): string {
  const url = new URL(location.href);
  url.search = url.search.replace(/[?&]dev(=[^&]*)?(?=&|$)/, '').replace(/^&/, '?');
  return url.toString();
}

/** A mechanic's entry in How To Play. */
/** A How To Play section's heading: its name, how many entries it holds, and a chevron that turns when open. */
function sectionButton(key: string, name: string, count: number): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'howto-section';
  button.dataset.action = `section:${key}`;
  button.dataset.section = key;
  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = name;
  const n = document.createElement('span');
  n.className = 'count';
  n.textContent = String(count);
  button.append(label, n);
  return button;
}

function mechanicButton(mechanic: Mechanic): HTMLButtonElement {
  const button = document.createElement('button');
  button.dataset.action = 'look';
  button.dataset.mechanic = mechanic.id;
  return button;
}

/** A lesson's entry in the Tutorial's level list. */
function lessonButton(lesson: HandmadeLevel, i: number): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'lesson';
  button.dataset.action = lesson.id;
  button.innerHTML = `<span>${i + 1}. ${esc(lesson.name)}</span><span class="soon"></span>`;
  return button;
}

/** A line of text, with each `[Z]` in it drawn as a key. */
function keysIn(text: string): string {
  return esc(text).replace(/\[(\w+)\]/g, '<kbd>$1</kbd>');
}

function capitalize(s: string): string {
  return s[0].toUpperCase() + s.slice(1);
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Keep a hidden read-only text field focused. Vim-style browser extensions (Vimium, Vimium C,
 * Surfingkeys, Tridactyl) and Firefox's find-as-you-type pass keys through while a text field
 * has focus, so N, R, D and friends reach the game instead of the extension.
 *
 * Esc is the exception: those extensions swallow it and just blur the field. So a blur that no
 * click or Tab explains, while the page keeps focus, counts as Esc (`onEscape`).
 */
function focusKeys(onEscape: () => void): void {
  const sink = $<HTMLInputElement>('keys');
  let explained = 0;
  const explain = () => (explained = performance.now());
  window.addEventListener('pointerdown', explain, true);
  window.addEventListener('keydown', (e) => e.code === 'Tab' && explain(), true);
  const refocus = () => {
    if (document.activeElement !== sink) sink.focus({ preventScroll: true });
  };
  sink.addEventListener('blur', () => {
    if (document.hasFocus() && performance.now() - explained > 300) onEscape();
    // Clicking a button or an extension's Esc moves focus away; take it back.
    window.setTimeout(refocus, 0);
  });
  window.addEventListener('focus', refocus);
  refocus();
}

let revealed: Promise<void> | null = null;

/** Fade the splash out once fonts are in (or after 2s), so the first thing seen is the styled game. */
function revealPage(): Promise<void> {
  revealed ??= Promise.race([document.fonts.ready, new Promise((r) => window.setTimeout(r, 2000))]).then(
    () =>
      new Promise<void>((resolve) => {
        $('splash').classList.add('gone');
        window.setTimeout(resolve, 250);
      }),
  );
  return revealed;
}

function bootFailed(title: string, html: string): void {
  $('splash').classList.add('failed');
  $('splash-status').textContent = title;
  $('splash-help').innerHTML = html;
}

if (!hasWebGL()) {
  bootFailed(
    'Your browser has 3D graphics turned off',
    `SkyTumble needs WebGL, and this browser didn't provide it.<br><br>
     <b>Firefox:</b> open <code>about:support</code> and check the <i>WebGL 2 Driver Renderer</i> line.
     If it says blocked or unavailable, enable hardware acceleration in Settings → General → Performance,
     and if Firefox is a Flatpak, run <code>flatpak update</code> to install matching graphics drivers.<br>
     <b>Chrome:</b> Settings → System → turn on <i>Use graphics acceleration when available</i>.<br><br>
     Then reload this page.`,
  );
} else {
  try {
    new Game();
  } catch (err) {
    console.error(err);
    bootFailed('SkyTumble failed to start', `<code>${String(err)}</code><br><br>Check the browser console for details.`);
  }
}
