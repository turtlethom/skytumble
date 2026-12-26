import type { Theme } from '../render/themes';
import { BACKDROPS } from './backdrops';

/**
 * Each world's arrival is its map painting (the user, 2026-12-26: First Glade's was "very basic with only
 * leaves and the name of the world"). Framed closer than on the map: x, y and width in the painting's own 1600x900.
 * Amethyst Spires has a scene of its own in style.css; the Tutorial's studio and the plain sky have none.
 */
export const ARRIVAL_SHOTS: Partial<Record<Theme['id'], { world: string; frame: [number, number, number] }>> = {
  forest: { world: 'glade', frame: [100, 15, 1400] },
  frost: { world: 'frost', frame: [200, 75, 1200] },
  peaks: { world: 'wind', frame: [100, 5, 1400] },
  night: { world: 'star', frame: [100, 14, 1400] },
  toybox: { world: 'toy', frame: [100, 90, 1400] },
  splatter: { world: 'paint', frame: [100, 60, 1400] },
  hollow: { world: 'hollow', frame: [100, 60, 1400] },
  lagoon: { world: 'cay', frame: [100, 60, 1400] },
  crater: { world: 'cinder', frame: [100, 60, 1400] },
  mine: { world: 'mine', frame: [100, 60, 1400] },
};

type Bit = [x: number, y: number, size: number, turn: number, color: string];
const LEAF = 'M9 -9C-1 -9 -7 -4 -7 3c0 2 .6 3 1 4l-3 3 1.5 1.5 3-3c1 .6 2 1 3.5 1C6 9.5 10 2 9 -9z';
const bits = (shape: string, list: Bit[]) =>
  list.map(([x, y, k, turn, c]) => `<path fill="${c}" d="${shape}" transform="translate(${x} ${y}) rotate(${turn}) scale(${k})"/>`).join('');

/** Something of the world's own in the air where its painting has little: leaves and blossom, specks of paint. */
const IN_THE_AIR: Partial<Record<Theme['id'], string>> = {
  forest:
    bits(LEAF, [[330, 215, 1.9, 20, '#6f9a3e'], [1210, 190, 1.6, -60, '#8ab04c'], [1330, 330, 1.2, 140, '#6f9a3e'], [470, 330, 1.2, 80, '#a9c25a'], [860, 150, 1.3, -20, '#8ab04c'], [640, 690, 1.7, 200, '#557f34'], [1030, 720, 1.3, 30, '#6f9a3e']]) +
    bits('M-6 0Q0 -6 7 0Q0 6 -6 0Z', [[420, 480, 1.4, 20, '#ee90b4'], [250, 380, 1.1, 70, '#f7b8d0'], [1150, 470, 1.3, -30, '#ee90b4'], [1260, 600, 1.1, 50, '#f7b8d0'], [700, 240, 1, 10, '#f7b8d0'], [540, 600, 1.2, -50, '#ee90b4'], [930, 640, 1, 80, '#f7b8d0']]),
  splatter: bits(
    'M0 -9C7 -9 9 -2 7 4C5 9 -4 11 -7 5C-11 0 -7 -9 0 -9Z',
    [[470, 200, 1.3, 0, '#cf3b30'], [560, 330, 0.9, 40, '#f2b92e'], [640, 180, 0.8, 10, '#2f74d0'], [730, 640, 1.2, 70, '#2f74d0'], [870, 250, 0.9, 20, '#4f9a52'], [980, 330, 1.2, 50, '#cf3b30'], [1090, 220, 0.9, 90, '#f2b92e'], [900, 660, 1, 30, '#f2b92e'], [600, 560, 0.9, 15, '#4f9a52'], [1050, 560, 1, 60, '#7a4bb0'], [790, 160, 0.7, 0, '#7a4bb0']],
  ),
};

/** The painting for a theme's arrival; empty where a theme has none. */
export function arrivalScene(theme: string): string {
  const shot = ARRIVAL_SHOTS[theme as Theme['id']];
  if (!shot) return '';
  const [x, y, w] = shot.frame;
  return (
    BACKDROPS[shot.world](true)
      .replace('</svg>', `<g data-drift="fall">${IN_THE_AIR[theme as Theme['id']] ?? ''}</g></svg>`)
      .replace(/viewBox="[^"]*"/, `class="ar-scene" viewBox="${x} ${y} ${w} ${(w * 9) / 16}"`)
      // The map may hold the same painting: ids of its own, so neither borrows the other's gradients.
      .replace(/(id="|url\(#|href="#)bd-/g, '$1ar-')
  );
}

/** How long an animal keeps going, past the longest an arrival stays up on a slow first load. */
const LIVE_MS = 6000;
/** An animal further than this off the screen stays in the painting: it wouldn't walk in before the arrival lifts. */
const NEAR_PX = 200;

/** An animal or a windmill's sails: where it stands in the painting, and its way from there as keyframes. */
type Alive = { piece: SVGGraphicsElement; rate: number; from: number; place: DOMMatrix; pose: DOMMatrix; way: DOMMatrix[] };

/**
 * An animal's way on the map (its CSS animation), read off as matrices: `data-live="rate start"`, the rate against
 * the map's slow pace, and where in its way it starts (0-1; without one, where the map would have it now).
 */
function readWay(piece: SVGGraphicsElement, toPainting: DOMMatrix): Alive | null {
  const at = piece.getBoundingClientRect();
  if (at.right < -NEAR_PX || at.left > innerWidth + NEAR_PX) return null;
  const anim = piece.getAnimations()[0];
  const timing = anim?.effect?.getTiming();
  if (!anim || !timing) return null;
  const [rate, start] = piece.dataset.live!.split(' ').map(Number);
  // A lap on, so it's never before the animation's own start.
  const from = start === undefined ? 0 : (timing.delay ?? 0) + (start + 1) * Number(timing.duration);
  const style = getComputedStyle(piece);
  const place = DOMMatrix.fromMatrix(toPainting.multiply((piece.parentNode as SVGGraphicsElement).getScreenCTM()!));
  // CSS turns it round its own origin, which the computed matrix leaves out.
  const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
  const box = style.transformBox === 'fill-box' ? piece.getBBox() : { x: 0, y: 0 };
  // A hop is over in half a second, so it needs the finest steps; the herd's way is nearly straight.
  const steps = piece.classList.contains('bd-hop') ? 120 : piece.classList.contains('bd-herd') ? 8 : 30;
  const way: DOMMatrix[] = [];
  for (let i = 0; i <= steps; i++) {
    anim.currentTime = from + (LIVE_MS * rate * i) / steps;
    way.push(
      new DOMMatrix().translate(box.x + ox, box.y + oy).multiply(new DOMMatrix(style.transform)).translate(-box.x - ox, -box.y - oy),
    );
  }
  return { piece, rate, from, place, pose: way[0], way };
}

/**
 * The painting holds still and what lives in it moves, as Amethyst Spires' whale does: whole layers drift across
 * (`data-drift` in backdrops.ts), and each animal and windmill goes its own way (`data-live`). Each gets an SVG of its
 * own at its own depth, so the graphics card only moves a finished picture; moving parts inside the painting redraws
 * all of it, and stutters while the level is built. Only legs and wings move inside theirs, which is tiny.
 */
export function setDrifting(painting: SVGSVGElement): void {
  const parts = [...painting.children];
  const screen = painting.getScreenCTM();
  const alive = new Map<Element, Alive>();
  if (screen) {
    const toPainting = screen.inverse();
    for (const piece of painting.querySelectorAll<SVGGraphicsElement>('[data-live]')) {
      const read = readWay(piece, toPainting);
      if (read) alive.set(piece, read);
    }
  }
  for (const { piece, pose } of alive.values()) {
    piece.style.animation = 'none';
    piece.style.transformOrigin = '0 0';
    piece.style.transformBox = 'view-box';
    piece.style.transform = pose.toString();
  }
  const spots = new Map([...alive.keys()].map((piece) => [piece, piece.getBoundingClientRect()]));

  const sheet = (after: Element) => {
    const svg = painting.cloneNode(false) as SVGSVGElement;
    after.after(svg);
    return svg;
  };
  let still: SVGSVGElement | null = painting;
  let last = painting;
  for (const part of parts) {
    const pieces = part.matches('[data-drift], [data-live]') ? [part] : [...part.querySelectorAll('[data-drift], [data-live]')];
    // One of the layer's own: lifted out with a copy of the layer around it, for the colors it hands down.
    const frame = pieces[0] === part ? null : part.cloneNode(false);
    if (pieces[0] !== part) {
      still ??= last = sheet(last);
      still.append(part);
    }
    for (const piece of pieces as SVGElement[]) {
      if (!piece.hasChildNodes() && piece.tagName === 'g') continue;
      const life = alive.get(piece);
      if (piece.dataset.live && !life) continue;
      const kind = `ar-${piece.dataset.drift}`;
      if (life || still || !last.classList.contains(kind)) {
        last = sheet(last);
        last.classList.add('ar-drift', life ? 'ar-live' : kind);
        still = null;
      }
      const around = (frame ?? document.createElementNS('http://www.w3.org/2000/svg', 'g')).cloneNode(false) as Element;
      if (life) around.setAttribute('transform', life.place.toString());
      around.append(piece);
      last.append(around);
      if (life) setGoing(last, life, spots.get(piece)!, screen!);
    }
  }
}

/** Crops an animal's SVG to the animal and sends it on its way. */
function setGoing(svg: SVGSVGElement, { piece, rate, from, place, pose, way }: Alive, spot: DOMRect, screen: DOMMatrix): void {
  const pad = 8;
  const [left, top, width, height] = [spot.left - pad, spot.top - pad, spot.width + 2 * pad, spot.height + 2 * pad];
  const k = screen.a;
  svg.setAttribute('viewBox', `${(left - screen.e) / k} ${(top - screen.f) / k} ${width / k} ${height / k}`);
  Object.assign(svg.style, { inset: 'auto', left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  // From the animal's own units to pixels in its SVG, and back.
  const out = new DOMMatrix().translate(-left, -top).multiply(screen).multiply(place);
  const back = pose.inverse().multiply(out.inverse());
  svg.animate(
    way.map((m) => ({ transform: out.multiply(m).multiply(back).toString() })),
    { duration: LIVE_MS, fill: 'both', id: 'ar-way' },
  );
  for (const inner of piece.getAnimations({ subtree: true })) {
    // Which drawing shows (sitting or running) goes with where it is on its way.
    if ((inner.effect as KeyframeEffect).target?.classList.contains('bd-pose')) inner.currentTime = from;
    inner.playbackRate = Math.min(rate, 2);
    inner.play();
  }
}
