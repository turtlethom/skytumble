// The campaign's world picker and the Labs, in two steps (the user's call, 2026-11-22): first the worlds,
// then one world's levels as a grid of cards. The worlds are a scrolling strip (the world picker revamp,
// 2026-11-28; DESIGN.md *World picker revamp*): the selected world big in the center on its own painted
// backdrop, its neighbors peeking in at the edges, a crest journey bar below for the whole picture and
// for jumping. The Labs keep it plain: a compact grid of cards. Worlds open on stars (DESIGN.md *World
// locks*): a locked island says what it needs and doesn't open. Within an open world each level opens
// once the one before it is cleared; a locked card names the level to play toward it.
import { sfx } from '../audio/sfx';
import { Chapter, HandmadeLevel } from '../levels/format';
import { miniMap } from '../render/minimap';
import { CHAPTER_THEMES, previewColors } from '../render/themes';
import { BACKDROPS } from './backdrops';
import { esc } from './html';
import { Progress } from './progress';
import { WorldLock, lockText } from './unlock';

/** Each world's island colors on the picker (classes in style.css); labs and unknown chapters look like labs. */
const ISLAND: Record<string, string> = {
  glade: 'glade',
  frost: 'frost',
  wind: 'peaks',
  star: 'night',
  toy: 'toy',
  paint: 'splatter',
  hollow: 'hollow',
  cay: 'lagoon',
  cinder: 'crater',
  mine: 'mine',
  crystal: 'crystal',
};

/** A misted teaser island after the newest world, while the next one is being built. */
const TEASER = true;

const SIGNATURE_LABEL: Record<string, string> = { walls: 'Hedges', ice: 'Ice & belts', pads: 'Launch pads', gravity: 'Gravity', shapes: 'Shapes' };

/** Level cards per row in a world's grid. */
export const CARD_COLUMNS = 5;

/** Keys that step through worlds, levels and lab cards. */
const STEP: Record<string, number> = { ArrowLeft: -1, KeyA: -1, KeyH: -1, ArrowRight: 1, KeyD: 1, KeyL: 1 };
const ROW: Record<string, number> = { ArrowUp: -1, KeyW: -1, KeyK: -1, ArrowDown: 1, KeyS: 1, KeyJ: 1 };

const solved = (p: Progress, h: HandmadeLevel) => p.best[`level:${h.id}`] !== undefined;
const title = (c: Chapter) => c.title.replace(/\s*\(.*\)$/, '');
const islandClass = (c: Chapter) => ISLAND[c.id] ?? 'lab';

/** The first unsolved level in these chapters; null once all are solved. */
export function firstUnsolved(chapters: Chapter[], p: Progress): HandmadeLevel | null {
  return chapters.flatMap((c) => c.levels).find((h) => !solved(p, h)) ?? null;
}

/**
 * Where a grid move lands: left and right step through the levels and wrap, up and down move a row
 * and stop at the edges (a short last row is reached from any column above it).
 */
export function gridStep(index: number, count: number, dx: number, dy: number, columns = CARD_COLUMNS): number {
  if (dx) return (index + dx + count) % count;
  const to = index + dy * columns;
  if (to < 0) return index;
  if (to >= count) return Math.floor(index / columns) < Math.floor((count - 1) / columns) ? count - 1 : index;
  return to;
}

/** Where a step along the strip lands: it stops at both ends (a journey, not a carousel). */
export function stripStep(index: number, delta: number, count: number): number {
  return Math.max(0, Math.min(count - 1, index + delta));
}

/**
 * Where a drag lets go settles: the strip carries on for a moment at the speed it was flung
 * (in worlds per millisecond), then lands on the nearest world, never past the ends.
 */
export function flingTarget(pos: number, velocity: number, count: number): number {
  const carry = Math.max(-3, Math.min(3, velocity * 260));
  return stripStep(Math.round(pos + carry), 0, count);
}

/** Wheel travel (px) for one world. */
const WHEEL_STEP = 60;
/** The least time between two wheel steps, so a trackpad flick carries a few worlds, not all of them. */
const WHEEL_GAP_MS = 90;
/** The strip's easing: how long (ms) it takes to cover about two thirds of the way to its target. */
const EASE_MS = 95;

export class SkyMap {
  private progress!: Progress;
  private current: string | null = null;
  private next: HandmadeLevel | null = null;
  /** The world being shown, or null for the worlds. */
  private world: number | null = null;
  /** The world picked among the worlds (the teaser's index is chapters.length). */
  private island = 0;
  /** The level picked in the world being shown, by its index in that world. */
  private picked = 0;
  private backLabel = 'Back';

  // The strip's motion: `pos` eases toward `target`, both in worlds (fractional while moving).
  private pos = 0;
  private target = 0;
  private frame = 0;
  private lastTick = 0;
  private wheelTravel = 0;
  private wheelAt = 0;
  private drag: { x: number; pos: number; moved: boolean; samples: { t: number; pos: number }[] } | null = null;
  /** A drag just ended: the click that follows it isn't a click. */
  private dragged = false;
  private reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private root: HTMLElement,
    private chapters: Chapter[],
    /** The small mechanic line under a world's name, if it has one. */
    private badgeFor: (c: Chapter) => string | null,
    /** How the worlds are shown: the campaign's strip, or the Labs' plain cards. */
    private overview: 'strip' | 'cards',
    private onPlay: (id: string) => void,
    /** The player left this screen. */
    private onClose: () => void,
    /** The worlds' heading. */
    private heading: string,
    /** What keeps a world shut, or null if it's open (always null in dev mode and for the Labs). */
    private lockOf: (c: Chapter) => WorldLock | null = () => null,
    /** The level to clear before this one opens, or null if it's open. */
    private clearFirst: (h: HandmadeLevel) => HandmadeLevel | null = () => null,
    /** The world whose island is under the pointer on the strip, or null (its sounds play while it's there). */
    private onHover: (id: string | null) => void = () => {},
  ) {
    root.classList.add(overview);
    root.addEventListener('pointerdown', () => (this.dragged = false), { capture: true });
    root.addEventListener('click', (e) => {
      if (this.dragged) {
        this.dragged = false;
        return;
      }
      const el = e.target as HTMLElement;
      const level = el.closest<HTMLElement>('[data-level]');
      const island = el.closest<HTMLElement>('[data-island]');
      const pip = el.closest<HTMLElement>('[data-pip]');
      const step = el.closest<HTMLElement>('[data-step]');
      if (level) this.play(level.dataset.level!);
      else if (pip) this.goTo(Number(pip.dataset.pip));
      else if (step) this.goTo(stripStep(this.island, Number(step.dataset.step), this.stops()));
      else if (island) {
        const i = Number(island.dataset.island);
        // On the strip a side world comes to the center first; the centered one opens.
        if (this.overview === 'strip' && i !== this.island) this.goTo(i);
        else this.openWorld(i);
      } else if (el.closest('[data-play]')) this.activate();
      else if (el.closest('[data-worlds]')) this.showOverview();
      else if (el.closest('[data-close]')) this.onClose();
    });
    // Moving the mouse over a level, or a lab card, picks it; the strip moves only when asked. Only real
    // movement counts: a pointer resting where cards appear, or where a keyboard step scrolls them to,
    // used to steal the pick (the user: "going up and down didn't always work"). Browsers send moves and
    // overs with an unchanged position after a scroll or a redraw, so the position is compared.
    let at = '';
    root.addEventListener('pointermove', (e) => {
      const here = `${e.clientX},${e.clientY}`;
      const moved = at !== '' && here !== at;
      at = here;
      if (!moved || e.pointerType === 'touch') return;
      const el = e.target as HTMLElement;
      const level = el.closest<HTMLElement>('[data-level]');
      const island = el.closest<HTMLElement>('[data-island]');
      if (level && this.world !== null) {
        const i = this.chapters[this.world].levels.findIndex((h) => h.id === level.dataset.level);
        if (i !== this.picked) this.pickLevel(i);
      } else if (island && this.world === null && this.overview === 'cards' && Number(island.dataset.island) !== this.island) {
        this.goTo(Number(island.dataset.island));
      }
    });
    // An island under the pointer on the strip plays its world's sounds; the level grid stays quiet.
    root.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch') return;
      const island = (e.target as HTMLElement).closest<HTMLElement>('[data-island]');
      const c = island && this.world === null && this.overview === 'strip' ? this.chapters[Number(island.dataset.island)] : undefined;
      this.hover(c?.levels.length ? c.id : null);
    });
    root.addEventListener('pointerleave', () => this.hover(null));
    if (overview === 'strip') this.listenStrip();
  }

  private hovered: string | null = null;

  private hover(id: string | null): void {
    if (id === this.hovered) return;
    this.hovered = id;
    this.onHover(id);
  }

  /** `worlds`: open on the worlds even from a level, with its world picked (B in the Esc menu, the user's call, 2026-12-19). */
  show(progress: Progress, current: string | null, backLabel: string, worlds = false): void {
    this.progress = progress;
    this.current = current;
    this.backLabel = backLabel;
    this.next = firstUnsolved(this.chapters.filter((c) => !this.lockOf(c)), progress);
    this.root.classList.remove('hidden');
    this.fillBackdrops();
    // Opened from a level, it shows that level's world; from the menus, the worlds, on the last one
    // played (or the one that's up next, before any).
    const here = this.chapters.findIndex((c) => c.levels.some((h) => h.id === current));
    if (here >= 0 && worlds) {
      this.world = null;
      this.island = here;
      this.showOverview();
    } else if (here >= 0) {
      const levels = this.chapters[here].levels;
      const level = levels.find((h) => h.id === current)!;
      // Open on the level you're playing until it's solved, then on what comes next in its world.
      const focus = solved(progress, level) ? (levels.find((h) => !solved(progress, h)) ?? level) : level;
      this.openWorld(here, levels.indexOf(focus));
    } else {
      const last = this.chapters.findIndex((c) => c.levels.some((h) => h.id === progress.last));
      const up = this.chapters.findIndex((c) => c.levels.includes(this.next!));
      this.island = last >= 0 ? last : up >= 0 ? up : 0;
      this.showOverview();
    }
  }

  /** Open one world's grid of levels, by chapter id (the `/` prompt's world names); a locked one shows its lock. */
  openChapter(id: string): void {
    const i = this.chapters.findIndex((c) => c.id === id);
    if (i >= 0) this.openWorld(i);
  }

  /** Show the worlds with this one picked (a link to a locked level lands here, on its lock). */
  focusWorld(id: string): void {
    const i = this.chapters.findIndex((c) => c.id === id);
    if (i < 0) return;
    this.world = null;
    this.island = i;
    this.showOverview();
  }

  hide(): void {
    this.hover(null);
    this.root.classList.add('hidden');
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Esc: from a world back to the worlds. Returns false on the worlds, so the screen closes. */
  escape(): boolean {
    if (this.world === null) return false;
    this.showOverview();
    return true;
  }

  /** Handle a key while the map is open. Returns true if the map used it. */
  /** Keys sound as the menus do: a tick for a step, a tap for a choice. */
  key(e: KeyboardEvent): boolean {
    const was = `${this.world}/${this.island}/${this.picked}`;
    const used = this.keyAt(e);
    if (used && (e.code === 'Enter' || e.code === 'Space')) sfx('menuSelect');
    else if (used && e.code === 'Backspace') sfx('menuBack');
    else if (used && `${this.world}/${this.island}/${this.picked}` !== was) sfx('menuMove');
    return used;
  }

  private keyAt(e: KeyboardEvent): boolean {
    if (this.world === null) return this.overview === 'strip' ? this.stripKey(e) : this.cardsKey(e);
    const count = this.chapters[this.world].levels.length;
    if (e.code in STEP) this.pickLevel(gridStep(this.picked, count, STEP[e.code], 0));
    else if (e.code in ROW) this.pickLevel(gridStep(this.picked, count, 0, ROW[e.code]));
    else if (e.code === 'Enter' || e.code === 'Space') this.activate();
    else if (e.code === 'Backspace') this.showOverview();
    else return false;
    return true;
  }

  // -------------------------------------------------------------------------

  private stripKey(e: KeyboardEvent): boolean {
    const d = STEP[e.code] ?? ROW[e.code];
    const digit = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (d) this.goTo(stripStep(this.island, d, this.stops()));
    else if (digit) {
      const i = Number(digit[2]) - 1;
      if (i < this.chapters.length) this.goTo(i);
    } else if (e.code === 'Home') this.goTo(0);
    else if (e.code === 'End') this.goTo(Math.max(0, this.chapters.map((c) => c.levels.length > 0).lastIndexOf(true)));
    else if (e.code === 'Enter' || e.code === 'Space') this.openWorld(this.island);
    else return false;
    return true;
  }

  private cardsKey(e: KeyboardEvent): boolean {
    const n = this.chapters.length;
    const columns = this.labColumns();
    if (e.code in STEP) this.goTo(gridStep(this.island, n, STEP[e.code], 0, columns));
    else if (e.code in ROW) this.goTo(gridStep(this.island, n, 0, ROW[e.code], columns));
    else if (e.code === 'Enter' || e.code === 'Space') this.openWorld(this.island);
    else return false;
    return true;
  }

  /** Lab cards per row, as laid out (the grid narrows on small screens). */
  private labColumns(): number {
    const grid = this.root.querySelector<HTMLElement>('.sm-labs');
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 0;
    return cols || CARD_COLUMNS;
  }

  /** The places the strip can stop: every world, and the teaser after them. */
  private stops(): number {
    return this.chapters.length + (TEASER && this.overview === 'strip' ? 1 : 0);
  }

  private activate(): void {
    if (this.world === null) this.openWorld(this.island);
    else this.play(this.chapters[this.world].levels[this.picked].id);
  }

  /** Play a level, unless it waits on the one before it (its caption says which). */
  private play(id: string): void {
    const h = this.chapters.flatMap((c) => c.levels).find((l) => l.id === id);
    if (h && !this.clearFirst(h)) this.onPlay(id);
  }

  /** Open a level's world with that level picked (a link to a level that isn't open yet lands here). */
  focusLevel(id: string): void {
    const i = this.chapters.findIndex((c) => c.levels.some((h) => h.id === id));
    if (i >= 0) this.openWorld(i, this.chapters[i].levels.findIndex((h) => h.id === id));
  }

  private showOverview(): void {
    if (this.world !== null) this.island = this.world;
    this.world = null;
    this.root.classList.remove('in-world');
    const canvas = this.root.querySelector<HTMLElement>('.sm-canvas')!;
    if (this.overview === 'strip') {
      const islands = this.chapters.map((c, i) => this.islandHtml(c, i)).join('') + (TEASER ? this.teaserHtml() : '');
      canvas.innerHTML = `
        <div class="sm-strip">${islands}</div>
        <button class="sm-arrow prev" data-step="-1" aria-label="Previous world">‹</button>
        <button class="sm-arrow next" data-step="1" aria-label="Next world">›</button>
        <nav class="sm-journey" aria-label="Worlds">${this.chapters.map((c, i) => this.pipHtml(c, i)).join('')}${TEASER ? this.teaserPip() : ''}</nav>`;
      this.pos = this.target = this.island;
    } else {
      canvas.innerHTML = `<div class="sm-labs">${this.chapters.map((c, i) => this.labCard(c, i)).join('')}</div>`;
    }
    this.root.querySelector('.sm-grid')!.innerHTML = '';
    this.setHead(this.heading, false);
    this.goTo(this.island);
    this.place();
  }

  private openWorld(index: number, focus?: number): void {
    const c = this.chapters[index];
    if (!c?.levels.length) return;
    if (this.lockOf(c)) return this.focusWorld(c.id);
    this.hover(null);
    this.world = index;
    this.island = index;
    // The world's backdrop stays behind its levels, dimmed (style.css).
    this.pos = this.target = index;
    this.placeBackdrops();
    this.root.classList.add('in-world');
    const grid = this.root.querySelector<HTMLElement>('.sm-grid')!;
    grid.className = `sm-grid ${islandClass(c)}`;
    grid.style.setProperty('--rows', String(Math.ceil(c.levels.length / CARD_COLUMNS)));
    grid.innerHTML = c.levels.map((h, n) => this.card(h, n)).join('');
    const p = this.progress;
    const done = c.levels.filter((h) => solved(p, h)).length;
    this.setHead(title(c), true, `${done}/${c.levels.length} solved`);
    const start = focus ?? Math.max(0, c.levels.findIndex((h) => !solved(p, h)));
    this.pickLevel(start);
  }

  private setHead(text: string, inWorld: boolean, note = ''): void {
    this.root.querySelector('.sm-head h2')!.innerHTML = `${esc(text)}${note ? ` <small>${esc(note)}</small>` : ''}`;
    this.root.querySelector('[data-worlds]')!.classList.toggle('hidden', !inWorld);
    // Esc goes back one step: to the worlds from a world, out of the map from the worlds.
    this.root.querySelector('[data-close-kbd]')!.classList.toggle('hidden', inWorld);
    this.root.querySelector('[data-back-label]')!.textContent = this.backLabel;
    this.root.querySelector('[data-keys]')!.innerHTML = inWorld
      ? '<kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> level · <kbd>Enter</kbd> play · <kbd>Esc</kbd> all worlds'
      : this.overview === 'strip'
        ? '<kbd>←</kbd><kbd>→</kbd> world · <kbd>1</kbd>–<kbd>9</kbd> jump · <kbd>Enter</kbd> open'
        : '<kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> choose · <kbd>Enter</kbd> open';
  }

  /** Pick a world (or a lab card): on the strip it slides there. */
  private goTo(index: number): void {
    if (index < 0 || index >= this.stops()) return;
    this.island = index;
    this.root.querySelectorAll<HTMLElement>('[data-island]').forEach((n) => n.classList.toggle('selected', Number(n.dataset.island) === index));
    this.root.querySelectorAll<HTMLElement>('[data-pip]').forEach((n) => n.classList.toggle('on', Number(n.dataset.pip) === index));
    const c = this.chapters[index];
    this.root.querySelector('.sm-caption')!.innerHTML = c ? this.worldCaption(c, index) : this.teaserCaption();
    if (this.overview === 'strip') {
      this.target = index;
      this.root.querySelector('.sm-arrow.prev')?.toggleAttribute('disabled', index === 0);
      this.root.querySelector('.sm-arrow.next')?.toggleAttribute('disabled', index === this.stops() - 1);
      this.animate();
    } else this.root.querySelector<HTMLElement>(`[data-island="${index}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  private pickLevel(index: number): void {
    if (index < 0 || this.world === null) return;
    this.picked = index;
    const h = this.chapters[this.world].levels[index];
    this.root.querySelectorAll<HTMLElement>('[data-level]').forEach((n) => {
      const on = n.dataset.level === h.id;
      n.classList.toggle('selected', on);
      if (on) n.scrollIntoView({ block: 'nearest' });
    });
    this.root.querySelector('.sm-caption')!.innerHTML = this.levelCaption(h);
  }

  // ---- The strip's motion ------------------------------------------------

  private listenStrip(): void {
    const stage = this.root.querySelector<HTMLElement>('.sm-stage')!;
    const onStrip = () => this.world === null && !this.root.classList.contains('hidden');
    stage.addEventListener(
      'wheel',
      (e) => {
        if (!onStrip()) return;
        e.preventDefault();
        const scale = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1;
        const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * scale;
        const now = performance.now();
        if (now - this.wheelAt > 250) this.wheelTravel = 0;
        this.wheelTravel += d;
        if (Math.abs(this.wheelTravel) >= WHEEL_STEP && now - this.wheelAt >= WHEEL_GAP_MS) {
          this.wheelAt = now;
          this.goTo(stripStep(this.island, Math.sign(this.wheelTravel), this.stops()));
          this.wheelTravel = 0;
        }
      },
      { passive: false },
    );
    stage.addEventListener('pointerdown', (e) => {
      if (!onStrip() || e.button !== 0 || (e.target as HTMLElement).closest('.sm-journey, .sm-arrow')) return;
      this.drag = { x: e.clientX, pos: this.pos, moved: false, samples: [{ t: performance.now(), pos: this.pos }] };
      const move = (ev: PointerEvent) => {
        const d = this.drag;
        if (!d) return;
        const dx = ev.clientX - d.x;
        if (!d.moved && Math.abs(dx) < 6) return;
        d.moved = true;
        const n = this.stops();
        this.pos = Math.max(-0.35, Math.min(n - 0.65, d.pos - dx / this.spacing()));
        this.target = this.pos;
        d.samples.push({ t: performance.now(), pos: this.pos });
        if (d.samples.length > 6) d.samples.shift();
        this.place();
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        const d = this.drag;
        this.drag = null;
        if (!d?.moved) return;
        // The click after a drag lands on whatever is under the pointer; let it pass unnoticed.
        this.dragged = true;
        const [a, b] = [d.samples[0], d.samples[d.samples.length - 1]];
        const v = b.t > a.t ? (b.pos - a.pos) / (b.t - a.t) : 0;
        this.goTo(flingTarget(this.pos, v, this.stops()));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    new ResizeObserver(() => this.place()).observe(stage);
  }

  /** Room between two worlds' centers on the strip, in px. */
  private spacing(): number {
    const strip = this.root.querySelector<HTMLElement>('.sm-strip');
    const w = strip?.clientWidth ?? 1200;
    return Math.max(300, w * 0.4);
  }

  private animate(): void {
    if (this.reduceMotion) {
      this.pos = this.target;
      this.place();
      return;
    }
    if (this.frame) return;
    this.lastTick = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(64, t - this.lastTick);
      this.lastTick = t;
      if (!this.drag) this.pos += (this.target - this.pos) * (1 - Math.exp(-dt / EASE_MS));
      if (Math.abs(this.target - this.pos) < 0.002) this.pos = this.target;
      this.place();
      this.frame = this.pos === this.target || this.drag ? 0 : requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  /** Lay out the strip and its backdrops for the current position. */
  private place(): void {
    if (this.overview !== 'strip') return;
    this.placeBackdrops();
    if (this.world !== null) return;
    const strip = this.root.querySelector<HTMLElement>('.sm-strip');
    if (!strip) return;
    const gap = this.spacing();
    // Islands are sized in px for legible text; scale them with the room the strip has.
    const s = Math.min(1.25, Math.max(0.68, Math.min(strip.clientWidth / 1100, strip.clientHeight / 430)));
    strip.querySelectorAll<HTMLElement>('[data-island]').forEach((n) => {
      const d = Number(n.dataset.island) - this.pos;
      const near = Math.min(1, Math.abs(d));
      const k = s * (1 - 0.36 * near);
      n.style.transform = `translate(calc(-50% + ${(d * gap).toFixed(1)}px), -50%) scale(${k.toFixed(3)})`;
      n.style.opacity = Math.abs(d) > 2.2 ? '0' : (1 - 0.22 * near).toFixed(2);
      n.style.zIndex = String(10 - Math.round(Math.abs(d)));
      n.classList.toggle('center', Math.abs(d) < 0.5);
    });
  }

  /** Fill the backdrop layer: each world's painting, or its sky until it has one. */
  private fillBackdrops(): void {
    const layer = this.root.querySelector<HTMLElement>('.sm-backdrops');
    if (!layer || layer.childElementCount) return;
    const worlds = this.chapters.map((c, i) => {
      const theme = CHAPTER_THEMES[c.id]?.id ?? '';
      const paint = BACKDROPS[c.id];
      return `<div class="sm-backdrop theme-of" data-theme="${theme}" data-backdrop="${i}">${paint ? paint() : ''}</div>`;
    });
    if (TEASER) worlds.push(`<div class="sm-backdrop teaser" data-backdrop="${this.chapters.length}"></div>`);
    layer.innerHTML = worlds.join('');
  }

  /** Crossfade the backdrops of the two worlds the strip is between, sliding their layers at their depths. */
  private placeBackdrops(): void {
    const layer = this.root.querySelector<HTMLElement>('.sm-backdrops');
    if (!layer) return;
    const lo = Math.floor(this.pos);
    const t = this.pos - lo;
    layer.querySelectorAll<HTMLElement>('[data-backdrop]').forEach((n) => {
      const i = Number(n.dataset.backdrop);
      const shown = i === lo || (i === lo + 1 && t > 0);
      n.style.visibility = shown ? 'visible' : 'hidden';
      n.style.opacity = i === lo + 1 ? t.toFixed(3) : '1';
      n.style.zIndex = i === lo + 1 ? '1' : '0';
      if (!shown) return;
      const d = i - this.pos;
      n.querySelectorAll<SVGGElement>('.bd-layer').forEach((g) => {
        g.style.transform = `translateX(${(d * Number(g.dataset.depth) * 520).toFixed(1)}px)`;
      });
    });
  }

  // ---- What's drawn --------------------------------------------------------

  private counts(c: Chapter) {
    const p = this.progress;
    const done = c.levels.filter((h) => solved(p, h)).length;
    const stars = c.levels.reduce((n, h) => n + (p.best[`level:${h.id}`] ?? 0), 0);
    return { done, stars, total: c.levels.length };
  }

  /** Where the player is: the level being played, or else the last one played. */
  private isHere(c: Chapter): boolean {
    const id = this.current ?? this.progress.last;
    return c.levels.some((h) => h.id === id);
  }

  /** A world on the strip: its number, name, mechanic, progress bar, solved count and stars. */
  private islandHtml(c: Chapter, i: number): string {
    const { done, stars, total } = this.counts(c);
    const badge = this.badgeFor(c);
    const lock = this.lockOf(c);
    const progress = lock
      ? `<p class="sm-progress sm-lock">🔒 ${esc(lockText(lock))}</p>`
      : total
        ? `<div class="sm-bar"><i style="width:${((done / total) * 100).toFixed(1)}%"></i></div>
                   <p class="sm-progress">${done}/${total} solved · <span class="stars">★</span> ${stars}/${total * 3}</p>`
        : '<p class="sm-progress">Coming soon</p>';
    return `
      <section class="sm-island ${islandClass(c)}${total ? '' : ' empty'}${lock ? ' locked' : ''}${this.isHere(c) ? ' here' : ''}" data-island="${i}" style="--delay:${-i * 1.7}s">
        <div class="sm-float">
          <div class="sm-top">
            <p class="sm-num">World ${i + 1}</p>
            <h3>${esc(title(c))}</h3>
            ${badge ? `<p class="sm-mech">${esc(badge)}</p>` : ''}
            ${progress}
          </div>
        </div>
      </section>`;
  }

  private teaserHtml(): string {
    const i = this.chapters.length;
    return `
      <section class="sm-island teaser" data-island="${i}" style="--delay:${-i * 1.7}s">
        <div class="sm-float">
          <div class="sm-top">
            <p class="sm-num">World ${i + 1}</p>
            <h3>Coming soon</h3>
            <p class="sm-progress">A new world is being built</p>
          </div>
        </div>
      </section>`;
  }

  /** A world's crest on the journey bar, ringed in gold as its levels are solved. */
  private pipHtml(c: Chapter, i: number): string {
    const { done, total } = this.counts(c);
    const theme = CHAPTER_THEMES[c.id]?.id ?? '';
    const share = total ? (done / total) * 100 : 0;
    const state = this.lockOf(c) ? ' locked' : total && done === total ? ' done' : done ? ' started' : '';
    return `<button class="sm-pip theme-of${state}" data-theme="${theme}" data-pip="${i}" style="--p:${share.toFixed(1)}%"
      title="${esc(`World ${i + 1} · ${title(c)} · ${this.lockOf(c) ? 'locked' : `${done}/${total} solved`}`)}"><i></i></button>`;
  }

  private teaserPip(): string {
    const i = this.chapters.length;
    return `<button class="sm-pip teaser" data-pip="${i}" title="World ${i + 1} · Coming soon"><i>?</i></button>`;
  }

  /** A lab on the Labs screen: a plain card with its name and progress. */
  private labCard(c: Chapter, i: number): string {
    const { done, stars, total } = this.counts(c);
    return `
      <button class="sm-labcard${this.isHere(c) ? ' here' : ''}${total && done === total ? ' done' : ''}" data-island="${i}">
        <h3>${esc(title(c))}</h3>
        <div class="sm-bar"><i style="width:${total ? ((done / total) * 100).toFixed(1) : 0}%"></i></div>
        <p class="sm-progress">${done}/${total} solved · <span class="stars">★</span> ${stars}/${total * 3}</p>
      </button>`;
  }

  /** A level card in a world's grid: its mini-map, number and name, par and your best. */
  private card(h: HandmadeLevel, n: number): string {
    const best = this.progress.best[`level:${h.id}`];
    const shut = !!this.clearFirst(h);
    const cls = ['sm-card', best !== undefined ? 'solved' : '', shut ? 'locked' : '', h === this.next ? 'next' : '', h.id === this.current ? 'current' : ''].join(' ');
    const record = best !== undefined ? `<span class="stars">${'★'.repeat(best)}</span><span class="sm-off">${'★'.repeat(3 - best)}</span>` : '';
    return `
      <button class="${cls}" data-level="${h.id}" title="${esc(`${h.id} · ${h.name}`)}">
        <span class="sm-card-map">${miniMap(h.level, previewColors(h.id))}</span>
        <span class="sm-card-name"><b>${n + 1}</b> ${esc(h.name)}</span>
        <span class="sm-card-meta">${shut ? '🔒 Locked' : `Par ${h.par ?? '–'} ${record}`}</span>
      </button>`;
  }

  private worldCaption(c: Chapter, i: number): string {
    const { done, total } = this.counts(c);
    const up = c.levels.find((h) => !solved(this.progress, h));
    const kicker = this.isHere(c) ? 'You are here' : this.next && c.levels.includes(this.next) ? 'Up next' : this.overview === 'strip' ? `World ${i + 1}` : '';
    const lock = this.lockOf(c);
    const detail = lock ? `🔒 ${esc(lockText(lock))}` : !total ? 'Coming soon' : up ? `${done}/${total} solved · next: <code>${esc(up.id)}</code> ${esc(up.name)}` : `All ${total} solved`;
    return `
      <div class="sm-preview">${up || c.levels[0] ? miniMap((up ?? c.levels[0]).level, previewColors((up ?? c.levels[0]).id)) : ''}</div>
      <div class="sm-text">
        <p class="sm-kicker">${esc(kicker)}</p>
        <h3>${esc(title(c))}</h3>
        <p class="sm-meta">${detail}</p>
      </div>
      ${total && !lock ? '<button class="primary" data-play>Open <kbd>Enter</kbd></button>' : ''}`;
  }

  private teaserCaption(): string {
    return `
      <div class="sm-preview"></div>
      <div class="sm-text">
        <p class="sm-kicker">World ${this.chapters.length + 1}</p>
        <h3>Coming soon</h3>
        <p class="sm-meta">The next world is being built.</p>
      </div>`;
  }

  private levelCaption(h: HandmadeLevel): string {
    const best = this.progress.best[`level:${h.id}`];
    const kicker = h.id === this.current ? 'You are here' : h === this.next ? 'Up next' : esc(title(this.chapters[this.world!]));
    const record = best
      ? `<span class="stars">${'★'.repeat(best)}</span><span class="sm-off">${'★'.repeat(3 - best)}</span>`
      : 'not solved yet';
    const first = this.clearFirst(h);
    const meta = first ? `🔒 Clear <code>${esc(first.id)}</code> ${esc(first.name)} first` : `Par ${h.par ?? '–'} · Best ${record}`;
    return `
      <div class="sm-preview">${miniMap(h.level, previewColors(h.id))}</div>
      <div class="sm-text">
        <p class="sm-kicker">${kicker}</p>
        <h3><code>${esc(h.id)}</code> ${esc(h.name)}</h3>
        <p class="sm-meta">${meta}</p>
      </div>
      ${first ? '' : '<button class="primary" data-play>Play <kbd>Enter</kbd></button>'}`;
  }
}

/** Worlds whose mechanics have no one-trick guard (no signature), labeled by hand. */
const WORLD_LABEL: Record<string, string> = { paint: 'Split & paint', hollow: 'Lights & holds', cay: 'Stones & water', cinder: 'Lava & stones', mine: 'Crates & fuses', crystal: 'Light & shadow' };

/** The mechanic line under a world's name on the strip. */
export function signatureBadge(c: Chapter): string {
  return c.signature ? (SIGNATURE_LABEL[c.signature] ?? c.signature) : (WORLD_LABEL[c.id] ?? 'Basics');
}
