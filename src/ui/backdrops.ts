// Each world's painted backdrop for the world picker (the world picker revamp, 2026-11-28): layered
// silhouettes, far to near, traced from the world's real scenery so a friend knows the world from its
// backdrop alone. Layers are `<g class="bd-layer" data-depth>` groups that the strip slides at their
// depth's pace (parallax); `bd-drift` elements carry the one slow ambient touch. Drawn in a 1600×900 box,
// cropped to fill the screen, and every layer runs 400 past each side so parallax never shows an edge.
// The rule (DESIGN.md, *World picker revamp*): a playable world isn't finished without its backdrop.
// A backdrop is a teaser: it paints only what the world's levels show (the Hollow's only lights are its wisps).

/** A world whose backdrop is still to be painted; the test lets these pass. */
export const BACKDROP_PENDING = new Set<string>([]);

/** A small seeded random source, so a backdrop is drawn the same every time. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** A rolling ridge from x0 to x1 through `points` heights, closed down to `floor`. */
function ridge(points: number[], x0: number, x1: number, floor: number): string {
  const step = (x1 - x0) / (points.length - 1);
  let d = `M${x0} ${floor}L${x0} ${points[0]}`;
  for (let i = 1; i < points.length; i++) {
    const xa = x0 + (i - 1) * step;
    const xb = x0 + i * step;
    const mid = (xa + xb) / 2;
    d += `C${r1(mid)} ${points[i - 1]} ${r1(mid)} ${points[i]} ${r1(xb)} ${points[i]}`;
  }
  return `${d}L${x1} ${floor}Z`;
}

/** The height of a ridge at x, for standing trees on it. */
function ridgeAt(points: number[], x0: number, x1: number, x: number): number {
  const step = (x1 - x0) / (points.length - 1);
  const i = Math.max(0, Math.min(points.length - 2, Math.floor((x - x0) / step)));
  const t = (x - (x0 + i * step)) / step;
  const s = t * t * (3 - 2 * t);
  return points[i] + (points[i + 1] - points[i]) * s;
}

// ---------------------------------------------------------------------------
// First Glade: grassy hills crowned with old round trees, pale canopy, butterflies (render/grove.ts).

/** The blobs of a round tree's crown: across, down and radius, in its size. */
const CROWN = [
  [0, 0, 1],
  [-0.62, 0.22, 0.7],
  [0.62, 0.2, 0.72],
  [-0.3, -0.42, 0.68],
  [0.34, -0.38, 0.62],
];

/** An old round tree: a short trunk under a cloud of canopy, shaded below and lit on top. */
function gladeTree(x: number, ground: number, size: number, shade: string, mid: string, lit: string, bark: string): string {
  const r = size;
  const trunk = `<path fill="${bark}" d="M${r1(x - r * 0.12)} ${r1(ground + 4)}L${r1(x - r * 0.07)} ${r1(ground - r * 0.9)}L${r1(x + r * 0.07)} ${r1(ground - r * 0.9)}L${r1(x + r * 0.12)} ${r1(ground + 4)}Z"/>`;
  const cy = ground - r * 1.45;
  const cloud = (dy: number, k: number, fill: string) =>
    `<g fill="${fill}">${CROWN.map(([bx, by, br]) => `<circle cx="${r1(x + bx * r)}" cy="${r1(cy + by * r + dy)}" r="${r1(br * r * k)}"/>`).join('')}</g>`;
  return trunk + cloud(0, 1, shade) + cloud(-r * 0.12, 0.86, mid) + `<circle fill="${lit}" cx="${r1(x - r * 0.25)}" cy="${r1(cy - r * 0.45)}" r="${r1(r * 0.42)}"/>`;
}

/** The top of a round tree's crown at x: the outline of the blobs `gladeTree` draws. */
function crownTop(tree: { x: number; ground: number; size: number }, x: number): number {
  const u = (x - tree.x) / tree.size;
  return tree.ground - tree.size * 1.45 + tree.size * Math.min(...CROWN.map(([bx, by, br]) => by - Math.sqrt(Math.max(0, br * br - (u - bx) ** 2))));
}

/** A red squirrel, foot at the origin and facing right: sitting up with its brush up its back, and at full stretch. */
const SQUIRREL_SITTING = `
  <path fill="#c46a35" d="M-8 -4C-34 -4 -44 -30 -34 -52C-28 -66 -30 -78 -44 -82C-28 -94 -10 -82 -11 -60C-12 -44 -18 -34 -8 -20Z"/><path fill="#a34c22" d="M-13 -9C-30 -14 -34 -34 -26 -50C-20 -62 -21 -72 -27 -79C-16 -76 -15 -62 -18 -50C-22 -36 -20 -24 -11 -17Z"/>
  <ellipse cx="-1" cy="-16" rx="15" ry="16" fill="#9a4620"/><ellipse cx="4" cy="-30" rx="11" ry="20" fill="#b4572a"/><ellipse cx="10" cy="-28" rx="6" ry="16" fill="#f0dfc2"/>
  <ellipse cx="5" cy="-3" rx="13" ry="3.6" fill="#9a4620"/><path stroke="#b4572a" stroke-width="5" stroke-linecap="round" fill="none" d="M5 -37L15 -32L17 -37"/>
  <path fill="#9a4620" d="M1 -60L-1 -75L8 -65ZM9 -63L11 -76L16 -63Z"/><ellipse cx="9" cy="-55" rx="12" ry="9.5" fill="#b4572a"/><ellipse cx="17" cy="-51" rx="5.5" ry="4.2" fill="#f0dfc2"/>
  <circle cx="12" cy="-57.5" r="2.3" fill="#1d1613"/><circle cx="22" cy="-53" r="1.6" fill="#1d1613"/>`;
const SQUIRREL_RUNNING = `
  <path fill="#c46a35" d="M-22 -24C-34 -42 -52 -50 -74 -42C-86 -38 -94 -30 -100 -32C-94 -16 -74 -12 -58 -18C-46 -22 -34 -18 -24 -14Z"/><path fill="#a34c22" d="M-24 -20C-40 -34 -58 -38 -78 -32C-62 -26 -42 -26 -24 -16Z"/>
  <path stroke="#9a4620" stroke-width="7" stroke-linecap="round" fill="none" d="M-18 -14L-32 -4M-12 -12L-24 -2"/><path stroke="#b4572a" stroke-width="6" stroke-linecap="round" fill="none" d="M22 -16L38 -8M18 -14L31 -3"/>
  <ellipse cx="2" cy="-21" rx="29" ry="12" fill="#b4572a"/><ellipse cx="-14" cy="-21" rx="15" ry="13" fill="#9a4620"/><ellipse cx="9" cy="-14" rx="19" ry="5.5" fill="#f0dfc2"/>
  <path fill="#9a4620" d="M25 -40L21 -54L32 -45ZM33 -42L33 -55L40 -43Z"/><ellipse cx="34" cy="-33" rx="12" ry="9.5" fill="#b4572a"/><ellipse cx="42" cy="-29" rx="5.5" ry="4.2" fill="#f0dfc2"/>
  <circle cx="37" cy="-35.5" r="2.3" fill="#1d1613"/><circle cx="47" cy="-31" r="1.6" fill="#1d1613"/>`;

function gladeBackdrop(): string {
  const rand = seeded(11);
  const far = [560, 520, 545, 500, 530, 515, 550, 525, 540, 510, 535];
  const mid = [650, 610, 640, 600, 625, 660, 615, 640, 605, 645, 630];
  const nearL = [470, 520, 600, 690, 760, 820];
  const nearR = [830, 770, 700, 610, 540, 480];
  // One tree in five is pink, the rest green, as in the level.
  const trees = (pts: number[], x0: number, x1: number, n: number, size: [number, number], colors: string[], pink: number[], blossom: string[]) => {
    let out = '';
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + 0.3 + rand() * 0.4) / n) * (x1 - x0);
      const [shade, mid, lit, bark] = pink.includes(i) ? blossom : colors;
      out += gladeTree(x, ridgeAt(pts, x0, x1, x) + 6, size[0] + rand() * (size[1] - size[0]), shade, mid, lit, bark);
    }
    return out;
  };
  // Butterflies drift slowly across, wings beating: the ambient touch.
  const butterfly = (x: number, y: number, color: string, delay: number, dur: number) => `
    <g data-live="1.7" class="bd-drift bd-flutter" style="--x:${x}px;--y:${y}px;--delay:${delay}s;--dur:${dur}s">
      <g class="bd-wings"><path fill="${color}" d="M0 0C-9 -12 -16 -4 -10 3C-14 8 -6 12 0 2C6 12 14 8 10 3C16 -4 9 -12 0 0Z"/></g>
    </g>`;
  // Lanterns hung from the two big trees, and rabbits hopping about the hills, as in the level.
  const lantern = (x: number, y: number) =>
    `<path stroke="#5b3b26" stroke-width="2" d="M${x} ${y - 46}V${y - 12}"/><circle cx="${x}" cy="${y}" r="40" fill="url(#bd-glade-lamp)"/><ellipse cx="${x}" cy="${y}" rx="9" ry="11" fill="#ffd050"/><path fill="#5b3b26" d="M${x - 5} ${y - 14}h10v4h-10z"/>`;
  // Out along the ground and back again in hops, sitting a while at each end. Written out as keyframes from the hill's own line.
  let hopping = 0;
  const rabbit = (pts: number[], x0: number, x1: number, from: number, to: number, k: number, seconds: number, delay: number, arrive: number) => {
    const name = `bd-hop-${hopping++}`;
    const hops = Math.round(Math.abs(to - from) / (30 * k));
    const [SIT, STEPS] = [0.3, 6];
    const way = Math.sign(to - from);
    const pose = (x: number, up: number, tilt: number, facing: number) =>
      `translate(${r1(x)}px, ${r1(ridgeAt(pts, x0, x1, x) + 3 - up * 13 * k)}px) scale(${facing * k}, ${k}) rotate(${r1(tilt)}deg)`;
    let frames = '';
    [[from, to, way], [to, from, -way]].forEach(([a, b, facing], half) => {
      const start = half * 50;
      frames += `${start + (half ? 0.02 : 0)}%{transform:${pose(a, 0, 0, facing)}}`;
      for (let n = 0; n < hops; n++) {
        for (let q = 0; q <= STEPS; q++) {
          const u = q / STEPS;
          // Two thirds of each hop's time in the air, the rest crouched.
          const at = start + 50 * (SIT + ((1 - SIT) * (n + u * 0.66)) / hops);
          frames += `${Math.round(at * 100) / 100}%{transform:${pose(a + ((b - a) * (n + u)) / hops, Math.sin(u * Math.PI), q % STEPS ? -16 * Math.cos(u * Math.PI) : 0, facing)}}`;
        }
      }
      frames += `${start + 50}%{transform:${pose(b, 0, 0, facing)}}`;
    });
    return `<style>@keyframes ${name}{${frames}}</style>
    <g data-live="1.1 ${arrive}" class="bd-hop" style="transform:${pose(from, 0, 0, way)};animation-name:${name};--dur:${seconds}s;--delay:${delay}s">
      <path fill="#7d5b3c" d="M-3 -50C-14 -66 -16 -84 -10 -88C-3 -84 2 -66 4 -51Z"/>
      <path fill="#9c7650" d="M4 -50C0 -68 3 -86 9 -89C15 -84 15 -66 11 -49Z"/><path fill="#c99a86" d="M7 -54C5 -68 6 -78 9 -82C12 -77 12 -66 9 -54Z"/>
      <circle cx="-27" cy="-13" r="7" fill="#f6f0e4"/>
      <ellipse cx="-8" cy="-16" rx="19" ry="18" fill="#856242"/><ellipse cx="4" cy="-22" rx="12" ry="20" fill="#9c7650"/><ellipse cx="10" cy="-19" rx="6" ry="14" fill="#dcc6a4"/>
      <ellipse cx="-3" cy="-2.5" rx="13" ry="3.6" fill="#9c7650"/><ellipse cx="13" cy="-4" rx="4" ry="5" fill="#9c7650"/>
      <ellipse cx="9" cy="-44" rx="14" ry="10.5" fill="#9c7650"/><ellipse cx="18" cy="-40" rx="5.5" ry="4.5" fill="#dcc6a4"/>
      <circle cx="11" cy="-47" r="2.3" fill="#1d1613"/><circle cx="22.5" cy="-42" r="1.5" fill="#7a4a40"/>
    </g>`;
  };
  // The trees in front, and the squirrels in them.
  const green = ['#3f7f68', '#5fa673', '#c2dd84', '#4f3a2c'];
  const near = [
    { x: 160, ground: ridgeAt(nearL, -400, 420, 160) + 8, size: 92, colors: green },
    { x: 330, ground: ridgeAt(nearL, -400, 420, 330) + 8, size: 58, colors: ['#4a8a70', '#66ab7c', '#c8e08a', '#6b5240'] },
    { x: 1300, ground: ridgeAt(nearR, 1180, 2000, 1300) + 8, size: 64, colors: ['#b8658a', '#ee90b4', '#ffcadb', '#6b5240'] },
    { x: 1480, ground: ridgeAt(nearR, 1180, 2000, 1480) + 8, size: 98, colors: green },
  ];
  // Up from behind the crown, eyes first, along its top from stop to stop with a look about at each, and back down behind it.
  let scurrying = 0;
  const squirrel = (tree: (typeof near)[number], stops: number[], k: number, seconds: number, delay: number, arrive: number) => {
    const name = `bd-scurry-${scurrying++}`;
    const at = stops.map((u) => tree.x + u * tree.size);
    const pose = (x: number, down: number, up: number, tilt: number, facing: number) => {
      const slope = (Math.atan2(crownTop(tree, x + 6) - crownTop(tree, x - 6), 12) * 180) / Math.PI;
      return `translate(${r1(x)}px, ${r1(crownTop(tree, x) + 4 + (down * 110 - up * 11) * k)}px) rotate(${r1(slope * 0.6 + tilt)}deg) scale(${facing * k}, ${k})`;
    };
    const frames: string[] = [];
    const runs: [number, number][] = [];
    let t = 0;
    const key = (after: number, ...p: Parameters<typeof pose>) => {
      t += after;
      frames.push(`${Math.round((t / seconds) * 10000) / 100}%{transform:${pose(...p)}}`);
    };
    let facing = Math.sign(at[1] - at[0]);
    key(0, at[0], 1, 0, 0, facing);
    key(0.6, at[0], 0.42, 0, 0, facing);
    key(1.6, at[0], 0.42, 0, 0, facing);
    key(0.4, at[0], 0, 0, 0, facing);
    for (let i = 0; i < at.length - 1; i++) {
      const [a, b] = [at[i], at[i + 1]];
      key(i ? 2.4 : 1.6, a, 0, 0, 0, facing);
      facing = Math.sign(b - a);
      const from = (t += 0.02);
      const bounds = Math.max(1, Math.round(Math.abs(b - a) / (40 * k)));
      for (let n = 0; n < bounds; n++)
        for (let q = 0; q <= 4; q++) key(n + q ? 0.075 : 0, a + ((b - a) * (n + q / 4)) / bounds, 0, Math.sin((q / 4) * Math.PI), -9 * facing * Math.cos((q / 4) * Math.PI), facing);
      runs.push([from, t]);
    }
    const end = at[at.length - 1];
    key(1.2, end, 0, 0, 0, facing);
    key(0.4, end, 1, 0, 0, facing);
    frames.push(`100%{transform:${pose(at[0], 1, 0, 0, Math.sign(at[1] - at[0]))}}`);
    const pct = (s: number) => Math.round((s / seconds) * 10000) / 100;
    const showing = (inRun: number) => `0%{opacity:${1 - inRun}}${runs.map(([a, b]) => `${pct(a)}%{opacity:${inRun}}${pct(b)}%{opacity:${1 - inRun}}`).join('')}100%{opacity:${1 - inRun}}`;
    const timing = `--dur:${seconds}s;--delay:${delay}s`;
    return `<style>@keyframes ${name}{${frames.join('')}}@keyframes ${name}-run{${showing(1)}}@keyframes ${name}-sit{${showing(0)}}</style>
      <g data-live="1 ${arrive}" class="bd-hop" style="transform:${pose(at[1], 0, 0, 0, facing)};animation-name:${name};${timing}">
        <g class="bd-pose" style="animation-name:${name}-sit;${timing}">${SQUIRREL_SITTING}</g><g class="bd-pose" opacity="0" style="animation-name:${name}-run;${timing}">${SQUIRREL_RUNNING}</g>
      </g>`;
  };
  const beams = [[60, 90, 120, 330], [210, 270, 420, 660], [380, 420, 760, 930]]
    .map(([a, b, c, d]) => `<path fill="url(#bd-glade-beam)" d="M${a - 160} -20L${b - 160} -20L${d} 720L${c} 720Z"/>`)
    .join('');
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-glade-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3f9be6"/><stop offset="0.3" stop-color="#8fcdf0"/><stop offset="0.6" stop-color="#f5edc2"/><stop offset="1" stop-color="#e2e8b8"/>
      </linearGradient>
      <radialGradient id="bd-glade-sun" cx="0.12" cy="0" r="0.6">
        <stop offset="0" stop-color="#fff2b8" stop-opacity="0.9"/><stop offset="1" stop-color="#fff2b8" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="bd-glade-beam" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff0b0" stop-opacity="0.75"/><stop offset="1" stop-color="#fff0b0" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="bd-glade-lamp"><stop offset="0" stop-color="#ffd66b" stop-opacity="0.95"/><stop offset="0.3" stop-color="#ffc04a" stop-opacity="0.5"/><stop offset="1" stop-color="#ffc04a" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#bd-glade-sky)"/>
    <rect width="1600" height="900" fill="url(#bd-glade-sun)"/>
    <g class="bd-layer" data-depth="0.12">
      <path fill="#a5cfa0" d="${ridge(far, -400, 2000, 900)}"/>
      ${trees(far, -400, 2000, 26, [14, 22], ['#86bd94', '#9acca0', '#c3dfa4', '#8fae8c'], [2, 7, 12, 17, 22], ['#cfa3b0', '#e6b9c6', '#f6dce1', '#a99a8c'])}
    </g>
    <g class="bd-layer" data-depth="0.3">
      <path fill="#74b278" d="${ridge(mid, -400, 2000, 900)}"/>
      ${trees(mid, -400, 2000, 16, [26, 40], ['#4f9279', '#66ab7c', '#bcd985', '#6b5240'], [0, 5, 10], ['#c07995', '#eaa0bb', '#fbd2de', '#6b5240'])}
      ${rabbit(mid, -400, 2000, 960, 1130, 0.42, 21, -8, 0.2)}
    </g>
    <g class="bd-layer" data-depth="0.2">${beams}</g>
    <g class="bd-layer" data-depth="0.6">
      ${squirrel(near[0], [-0.55, 0.1, 0.62, 0.2], 0.52, 21, -4, 0.2)}
      ${squirrel(near[2], [0.4, -0.45, 0.3, -0.2], 0.46, 24, -16, 0.13)}
      ${squirrel(near[3], [0.5, -0.1, -0.6, -0.15], 0.52, 26, -11, 0.21)}
    </g>
    <g class="bd-layer" data-depth="0.6">
      <path fill="#5a9c60" d="${ridge(nearL, -400, 420, 900)}"/>
      <path fill="#5a9c60" d="${ridge(nearR, 1180, 2000, 900)}"/>
      ${near.map(({ x, ground, size, colors: [a, b, c, d] }) => gladeTree(x, ground, size, a, b, c, d)).join('')}
      ${rabbit(nearL, -400, 420, 60, 285, 0.8, 19, -3, 0.27)}${rabbit(nearR, 1180, 2000, 1560, 1345, 0.8, 23, -12, 0.29)}
      ${lantern(108, 600)}${lantern(222, 622)}${lantern(1432, 612)}${lantern(1540, 590)}
      <path fill="#8cc06a" d="${ridge([880, 860, 872, 850, 868], -400, 2000, 900)}"/>
    </g>
    ${butterfly(-40, 300, '#f6d36b', -9, 46)}
    ${butterfly(-40, 420, '#f4f1ff', -19, 58)}
  </svg>`;
}

// ---------------------------------------------------------------------------
// Coral Cay: a clear sea over a living reef, seen from high above (render/reef.ts): coral gardens, a deep channel, an atoll,
// a blue hole and a sunken galleon, a manta following the channel and a turtle over the shallows (their ways, clear of the atoll and the wreck, are in
// style.css); green islands floating over it, each with a
// spring, a pool and a creek pouring off its edge (render/isles.ts); gulls and a sailboat.

/** One color turned part of the way to another: distance and depth. */
function toward(from: string, to: string, t: number): string {
  const [a, b] = [from, to].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** A closed, uneven round shape. */
function cayBlob(cx: number, cy: number, rx: number, ry: number, rough: number, seed: number): string {
  const n = 12;
  const p = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + rough * (Math.sin(a * 2 + seed) * 0.6 + Math.sin(a * 3 + seed * 2.3) * 0.5 + Math.sin(a * 5 + seed * 4.1) * 0.25);
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
  const mid = (i: number) => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2];
  let d = `M${r1(mid(n - 1)[0])} ${r1(mid(n - 1)[1])}`;
  for (let i = 0; i < n; i++) d += `Q${r1(p[i][0])} ${r1(p[i][1])} ${r1(mid(i)[0])} ${r1(mid(i)[1])}`;
  return `${d}Z`;
}

/** A tall palm, foot at (x, y): a curved, ringed trunk, feathered fronds and coconuts. */
function cayPalm(x: number, y: number, h: number, lean: number, tint: (c: string) => string): string {
  const [tx, ty] = [x + lean * h, y - h];
  const [bx, by] = [x + lean * h * 0.15, y - h * 0.62];
  const at = (t: number) => [(1 - t) ** 2 * x + 2 * t * (1 - t) * bx + t * t * tx, (1 - t) ** 2 * y + 2 * t * (1 - t) * by + t * t * ty];
  let rings = '';
  for (let i = 1; i < 9; i++) {
    const [px, py] = at(i / 9);
    const w = h * (0.045 - 0.018 * (i / 9));
    rings += `M${r1(px - w)} ${r1(py)}q${r1(w)} ${r1(h * 0.02)} ${r1(w * 2)} 0`;
  }
  const foot = h * 0.055;
  const trunk = `<path fill="${tint('#a08562')}" d="M${r1(x - foot)} ${r1(y)}Q${r1(bx - foot * 0.5)} ${r1(by)} ${r1(tx - foot * 0.4)} ${r1(ty)}L${r1(tx + foot * 0.4)} ${r1(ty)}Q${r1(bx + foot * 0.6)} ${r1(by)} ${r1(x + foot)} ${r1(y)}Z"/><path fill="none" stroke="${tint('#6f573e')}" stroke-width="${r1(h * 0.012)}" d="${rings}"/>`;
  // Each frond arches out and down, its leaflets hanging either side of its rib.
  const frond = (out: number, rise: number, fall: number) => {
    const rib = (t: number) => [tx + out * h * t, ty - rise * h * t + fall * h * t * t];
    let d = `M${r1(tx)} ${r1(ty)}`;
    const n = 9;
    for (let i = 1; i <= n; i++) {
      const [px, py] = rib(i / n);
      d += `L${r1(px)} ${r1(py - h * 0.012)}`;
    }
    for (let i = n; i > 0; i--) {
      const t = i / n;
      const long = h * 0.17 * Math.sin(Math.PI * Math.min(0.94, t * 0.8 + 0.12));
      const [px, py] = rib(t);
      const [qx, qy] = rib(t - 0.6 / n);
      d += `L${r1(px + Math.sign(out) * long * 0.25)} ${r1(py + long)}L${r1(qx)} ${r1(qy + h * 0.015)}`;
    }
    return `${d}Z`;
  };
  const dark = [frond(0.5, 0.02, 0.36), frond(-0.52, 0.04, 0.38), frond(0.2, 0.05, 0.42), frond(-0.2, 0.03, 0.44)].join('');
  const mid = [frond(0.62, 0.3, 0.42), frond(-0.6, 0.32, 0.44), frond(0.36, 0.38, 0.3), frond(-0.34, 0.4, 0.32)].join('');
  const lit = [frond(0.5, 0.52, 0.4), frond(-0.46, 0.54, 0.42), frond(0.1, 0.46, 0.2)].join('');
  const nut = (dx: number, dy: number) => `<circle cx="${r1(tx + dx * h)}" cy="${r1(ty + dy * h)}" r="${r1(h * 0.032)}"/>`;
  return `${trunk}<path fill="${tint('#2c7a3a')}" d="${dark}"/><g fill="${tint('#6b4a2a')}">${nut(-0.03, 0.05)}${nut(0.035, 0.055)}${nut(0, 0.08)}</g><path fill="${tint('#3f9440')}" d="${mid}"/><path fill="${tint('#66b54a')}" d="${lit}"/>`;
}

/**
 * A floating island, `w` wide, the middle of its top at (x, y): a hill, a spring spilling over rocks into a pool, a creek
 * winding to the edge and the fall from it down to `fallTo`. `haze` sinks it into the distance.
 */
function cayIsle(x: number, y: number, w: number, o: { fallTo: number; haze?: number; flip?: boolean; seed: number; hut?: boolean; canoe?: boolean }): string {
  const tint = (c: string) => toward(c, '#cfe9ee', o.haze ?? 0);
  const k = w / 100;
  const s = o.seed;
  const drop = (o.fallTo - y) / k;
  // The rock in beds, tapering, a lesser spire either side.
  const spire = (cx: number, top: number, wide: number, long: number, n: number) => {
    let out = '';
    const half = (t: number, j: number) => wide * (1 - t) ** 0.8 * (j % 2 ? 1.06 : 0.95);
    for (let j = 0; j < n; j++) {
      const [t0, t1] = [j / n, (j + 1) / n];
      const [a, b] = [half(t0, j), half(t1, j)];
      const lean = Math.sin(s + j * 1.7) * wide * 0.05;
      const [y0, y1] = [top + long * t0, top + long * t1];
      const c = ['#d9ae7a', '#b98a5b', '#a67748'][j % 3];
      out += `<path fill="${tint(c)}" d="M${r1(cx - a)} ${r1(y0)}Q${r1(cx)} ${r1(y0 + wide * 0.22 * (1 - t0))} ${r1(cx + a)} ${r1(y0)}L${r1(cx + b + lean)} ${r1(y1)}Q${r1(cx + lean)} ${r1(y1 + wide * 0.22 * (1 - t1))} ${r1(cx - b + lean)} ${r1(y1)}Z"/>`;
      out += `<path fill="${tint('#7c5638')}" opacity="0.5" d="M${r1(cx + a * 0.25)} ${r1(y0 + wide * 0.2 * (1 - t0))}L${r1(cx + a)} ${r1(y0)}L${r1(cx + b + lean)} ${r1(y1)}L${r1(cx + b * 0.35 + lean)} ${r1(y1 + wide * 0.2 * (1 - t1))}Z"/>`;
    }
    return out;
  };
  let vines = '';
  for (const [vx, long] of [[-41, 15], [-30, 22], [-17, 13], [3, 18], [17, 14], [44, 12]]) {
    const vy = 17 * Math.sqrt(1 - (vx / 50) ** 2) + 2;
    for (let i = 0; i * 2.4 < long; i++) vines += `M${r1(vx + Math.sin(i + vx) * 0.6)} ${r1(vy + i * 2.4)}l${i % 2 ? 2.2 : -2.2} 1.2l${i % 2 ? -1.6 : 1.6} 1.8Z`;
  }
  const stone = (sx: number, sy: number, r: number) =>
    `<path fill="${tint('#7b7469')}" d="M${r1(sx - r)} ${r1(sy)}L${r1(sx - r * 0.7)} ${r1(sy - r * 0.9)}L${r1(sx + r * 0.2)} ${r1(sy - r * 1.2)}L${r1(sx + r)} ${r1(sy - r * 0.5)}L${r1(sx + r * 0.9)} ${r1(sy + r * 0.2)}L${sx} ${r1(sy + r * 0.4)}Z"/><path fill="${tint('#b5ab9c')}" d="M${r1(sx - r * 0.7)} ${r1(sy - r * 0.9)}L${r1(sx + r * 0.2)} ${r1(sy - r * 1.2)}L${r1(sx + r)} ${r1(sy - r * 0.5)}L${r1(sx)} ${r1(sy - r * 0.45)}Z"/>`;
  const bush = (bx: number, by: number, r: number, bloom?: string) =>
    `<g fill="${tint('#2f7f3e')}"><circle cx="${r1(bx - r * 0.7)}" cy="${r1(by - r * 0.4)}" r="${r1(r * 0.7)}"/><circle cx="${r1(bx + r * 0.7)}" cy="${r1(by - r * 0.4)}" r="${r1(r * 0.7)}"/></g><circle fill="${tint('#4a9e48')}" cx="${bx}" cy="${r1(by - r * 0.8)}" r="${r1(r * 0.8)}"/>` +
    (bloom ? `<g fill="${tint(bloom)}">${[[-0.8, -0.7], [0.1, -1.2], [0.7, -0.6], [-0.2, -0.4]].map(([fx, fy]) => `<circle cx="${r1(bx + fx * r)}" cy="${r1(by + fy * r)}" r="${r1(r * 0.2)}"/>`).join('')}</g>` : '');
  const hut = `<g transform="translate(24 -5)"><path stroke="${tint('#6f573e')}" stroke-width="0.9" d="M-4.5 0V3.4M4.5 0V3.4M-1.5 0.6V4M2 0.6V4"/><path fill="${tint('#b89a5c')}" d="M-5 -5H5V1H-5Z"/><path fill="${tint('#5a4128')}" d="M-1.2 -4.2H2V1H-1.2Z"/><path fill="${tint('#9c7a42')}" d="M-8 -3.6L0 -13L8 -3.6L6 -4.4L4 -3.2L2 -4.3L0 -3L-2 -4.3L-4 -3.2L-6 -4.4Z"/><path fill="${tint('#d2b06c')}" d="M-8 -3.6L0 -13L1.5 -3.6L0 -3L-2 -4.3L-4 -3.2L-6 -4.4Z"/></g>`;
  const canoe = `<g transform="translate(-22 9) rotate(-12)"><path fill="${tint('#8a6240')}" d="M-9 -1.6Q0 1.4 9 -1.6Q6 3 0 3Q-6 3 -9 -1.6Z"/><path fill="${tint('#4f3622')}" d="M-9 -1.6Q0 -3 9 -1.6Q0 1.4 -9 -1.6Z"/></g>`;
  const creek = 'M15 1C22 2 20 6 27 7C33 8 31 11 35 12.4';
  // The fall leaves the lip and bends over, breaking into strands.
  const strands = [-1.6, -0.5, 0.7, 1.7].map((dx, i) => `M${r1(35.4 + dx)} ${13 + (i % 2)}Q${r1(39.5 + dx)} ${r1(16 + i)} ${r1(40.5 + dx * 1.5)} ${r1(drop * (0.7 + 0.07 * i))}`).join('');
  const fall = `<path fill="url(#bd-cay-fall)" d="M32.6 12.4Q37 14 37.4 22L36.6 ${r1(drop)}L45.4 ${r1(drop)}L41.6 22Q40.6 13 37.6 11.6Z"/><path fill="none" stroke="#ffffff" stroke-opacity="0.75" stroke-width="0.6" d="${strands}"/>
    <g fill="none" stroke="#f2ffff"><ellipse cx="41" cy="${r1(drop)}" rx="11" ry="3" stroke-opacity="0.55" stroke-width="0.7"/><ellipse cx="41" cy="${r1(drop)}" rx="15.5" ry="4.4" stroke-opacity="0.28" stroke-width="0.6"/></g><g fill="#f6ffff" opacity="0.92"><ellipse cx="41" cy="${r1(drop)}" rx="6.6" ry="2"/><circle cx="37" cy="${r1(drop - 1)}" r="1.9"/><circle cx="40.6" cy="${r1(drop - 1.8)}" r="2.5"/><circle cx="44.6" cy="${r1(drop - 0.9)}" r="2"/></g>`;
  return `<g transform="translate(${x} ${y}) scale(${r1(o.flip ? -k * 10 : k * 10) / 10} ${r1(k * 10) / 10})">
    ${spire(-30, 9, 13, 27, 5)}${spire(27, 9, 12, 24, 5)}${spire(-2, 5, 45, 52, 8)}
    <path fill="${tint('#c39a5e')}" d="${cayBlob(0, 3.6, 50, 17.4, 0.05, s)}"/><path fill="${tint('#f0d69c')}" d="${cayBlob(0, 0, 50, 17, 0.05, s)}"/>
    <path fill="${tint('#4f8f3c')}" opacity="0.7" d="${vines}"/>
    <path fill="${tint('#9cbb58')}" d="${cayBlob(-3, -3, 42, 11.6, 0.09, s + 1)}"/><path fill="${tint('#74b04c')}" d="${cayBlob(-6, -4.4, 37, 9.4, 0.1, s + 2)}"/>
    <path fill="${tint('#5fa345')}" d="M-41 -4C-34 -16 -24 -21 -13 -20C-3 -19 3 -12 12 -8C2 -3 -28 0 -41 -4Z"/><path fill="${tint('#86c25a')}" d="M-36 -8C-30 -17 -22 -20 -13 -20C-6 -19.4 -2 -16 3 -12C-8 -15 -24 -15 -36 -8Z"/>
    <path fill="${tint('#e3c68a')}" d="${cayBlob(4, 0.6, 20.5, 7.6, 0.1, s + 3)}"/><path fill="none" stroke="${tint('#e3c68a')}" stroke-width="6.4" stroke-linecap="round" d="${creek}"/>
    <path fill="${tint('#b08c58')}" d="${cayBlob(4, 0.6, 18, 6.3, 0.1, s + 3)}"/><path fill="none" stroke="${tint('#b08c58')}" stroke-width="4.4" d="${creek}"/>
    <path fill="none" stroke="${tint('#6fd0c8')}" stroke-width="3.2" d="${creek}"/><path fill="${tint('#86ddcf')}" d="${cayBlob(4, 0.6, 16.8, 5.7, 0.1, s + 3)}"/><path fill="${tint('#35aebb')}" d="${cayBlob(3.6, 0.5, 13.4, 4.2, 0.1, s + 3)}"/><path fill="${tint('#167f98')}" d="${cayBlob(2.6, 0.2, 8.4, 2.5, 0.12, s + 3)}"/>
    <path fill="none" stroke="#f4ffff" stroke-opacity="0.8" stroke-width="0.5" stroke-linecap="round" d="M9 2.6q2 -0.7 4 0M12 0.2q1.6 -0.6 3.2 0M6 -1.8q1.5 -0.5 3 0M-6 2q2 0.8 4 0.4M20 3.2q2 1.6 3.4 3M27 7q2.4 0.5 3.6 2.2M31 10q1 1.4 3 2"/>
    ${stone(-9, -9, 4.6)}${stone(5, -8.4, 4.4)}${stone(-3, -12, 4.8)}${stone(-13, -5.4, 3)}${stone(10.5, -5.6, 2.8)}
    <path fill="url(#bd-cay-fall)" d="M-3.4 -12.4Q-0.4 -13.6 0.8 -11.6L2.6 -2.6H-4Z"/><path fill="#f6ffff" opacity="0.9" d="M-5 -2.6q1 -1.6 2.4 -0.9q1.4 -1.3 2.8 -0.2q1.8 -0.8 2.8 1q-1 1.7 -4 1.7t-4 -1.6Z"/>
    ${stone(20, 7.4, 1.6)}${stone(25, 3.8, 1.5)}${stone(-10, 6.4, 1.7)}${stone(-14, 3.6, 1.2)}${stone(12, 7.8, 1.3)}
    ${cayPalm(-31, -7, 34, -0.16, tint)}${cayPalm(-22, -13, 40, 0.1, tint)}${o.hut ? hut : cayPalm(27, -7, 31, 0.2, tint)}${cayPalm(-38, -1, 25, -0.3, tint)}
    ${bush(-30, 3, 3.2, '#f0567e')}${bush(14, -8, 2.8)}${bush(36, -1, 2.9, '#ffd45a')}${bush(-16, 9.6, 2.6, '#ffffff')}${o.canoe ? canoe : bush(3, 11.4, 2.7, '#f58a4a')}
    ${fall}${stone(31, 14, 2.3)}${stone(39, 12, 2)}
  </g>`;
}

/** Corals of the level's kinds, foot at (x, y), `h` tall, sunk into the water's blue by `murk`. */
function cayCoral(kind: number, x: number, y: number, h: number, color: string, murk: number, rand: () => number): string {
  const c = toward(color, '#2f83a4', murk);
  const lit = toward(toward(color, '#ffffff', 0.35), '#2f83a4', murk);
  const dark = toward(toward(color, '#1b2f5a', 0.4), '#2f83a4', murk);
  if (kind === 0) {
    // Branching.
    let [d, tips] = ['', ''];
    for (let i = 0; i < 7; i++) {
      const a = -1.15 + (i / 6) * 2.3 + (rand() - 0.5) * 0.2;
      const long = h * (0.75 + rand() * 0.35);
      const [ex, ey] = [x + Math.sin(a) * long * 0.8, y - Math.cos(a) * long];
      const [mx, my] = [x + Math.sin(a) * long * 0.4, y - Math.cos(a) * long * 0.55];
      const side = i % 2 ? 1 : -1;
      const [sx, sy] = [mx + side * h * 0.2, my - h * 0.26];
      d += `M${r1(x)} ${r1(y)}L${r1(ex)} ${r1(ey)}M${r1(mx)} ${r1(my)}L${r1(sx)} ${r1(sy)}`;
      tips += `M${r1(ex)} ${r1(ey)}l0 0M${r1(sx)} ${r1(sy)}l0 0`;
    }
    return `<g fill="none" stroke-linecap="round" stroke-width="${r1(h * 0.1)}"><path stroke="${c}" d="${d}"/><path stroke="${lit}" d="${tips}"/></g>`;
  }
  if (kind === 1) {
    // Brain: domes with winding grooves.
    const dome = (dx: number, r: number) =>
      `<path fill="${c}" d="M${r1(x + dx - r)} ${r1(y)}A${r1(r)} ${r1(r * 0.86)} 0 0 1 ${r1(x + dx + r)} ${r1(y)}Q${r1(x + dx)} ${r1(y + r * 0.35)} ${r1(x + dx - r)} ${r1(y)}Z"/><path fill="${lit}" opacity="0.6" d="M${r1(x + dx - r * 0.7)} ${r1(y - r * 0.4)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(x + dx + r * 0.3)} ${r1(y - r * 0.8)}Q${r1(x + dx - r * 0.3)} ${r1(y - r * 0.6)} ${r1(x + dx - r * 0.7)} ${r1(y - r * 0.4)}Z"/><path fill="none" stroke="${dark}" stroke-opacity="0.6" stroke-width="${r1(r * 0.06)}" d="M${r1(x + dx - r * 0.8)} ${r1(y - r * 0.12)}q${r1(r * 0.3)} ${r1(-r * 0.3)} ${r1(r * 0.6)} 0t${r1(r * 0.6)} 0t${r1(r * 0.4)} 0M${r1(x + dx - r * 0.55)} ${r1(y - r * 0.45)}q${r1(r * 0.25)} ${r1(-r * 0.25)} ${r1(r * 0.5)} 0t${r1(r * 0.5)} 0"/>`;
    return dome(-h * 0.55, h * 0.5) + dome(h * 0.35, h * 0.72);
  }
  if (kind === 2) {
    // Tube sponges.
    return [-0.42, 0.36, -0.08]
      .map((dx, i) => {
        const [tx, tall, r] = [x + dx * h, h * (0.7 + 0.2 * i), h * 0.17];
        return `<path fill="${c}" d="M${r1(tx - r * 0.7)} ${r1(y)}L${r1(tx - r)} ${r1(y - tall)}H${r1(tx + r)}L${r1(tx + r * 0.7)} ${r1(y)}Z"/><path fill="${lit}" opacity="0.5" d="M${r1(tx - r * 0.7)} ${r1(y)}L${r1(tx - r)} ${r1(y - tall)}h${r1(r * 0.6)}L${r1(tx - r * 0.3)} ${r1(y)}Z"/><ellipse cx="${r1(tx)}" cy="${r1(y - tall)}" rx="${r1(r)}" ry="${r1(r * 0.42)}" fill="${lit}"/><ellipse cx="${r1(tx)}" cy="${r1(y - tall)}" rx="${r1(r * 0.68)}" ry="${r1(r * 0.27)}" fill="${dark}"/>`;
      })
      .join('');
  }
  if (kind === 3) {
    // A sea fan.
    let ribs = '';
    for (let i = 0; i < 9; i++) {
      const a = -1 + (i / 8) * 2;
      ribs += `M${r1(x)} ${r1(y)}Q${r1(x + Math.sin(a) * h * 0.4)} ${r1(y - h * 0.5)} ${r1(x + Math.sin(a) * h * 0.86)} ${r1(y - Math.cos(a * 0.9) * h * 0.95)}`;
    }
    return `<path fill="${c}" opacity="0.75" d="M${r1(x)} ${r1(y)}C${r1(x - h)} ${r1(y - h * 0.3)} ${r1(x - h * 0.9)} ${r1(y - h)} ${r1(x)} ${r1(y - h)}C${r1(x + h * 0.9)} ${r1(y - h)} ${r1(x + h)} ${r1(y - h * 0.3)} ${r1(x)} ${r1(y)}Z"/><path fill="none" stroke="${lit}" stroke-opacity="0.8" stroke-width="${r1(h * 0.03)}" d="${ribs}"/>`;
  }
  // Tables, one over the other.
  return [[0.1, 0.35, 0.75], [-0.2, 0.7, 0.55]]
    .map(([dx, up, wide]) => `<path fill="${dark}" d="M${r1(x + dx * h - h * 0.08)} ${r1(y)}L${r1(x + dx * h - h * 0.14)} ${r1(y - up * h)}h${r1(h * 0.28)}L${r1(x + dx * h + h * 0.08)} ${r1(y)}Z"/><ellipse cx="${r1(x + dx * h)}" cy="${r1(y - up * h + h * 0.05)}" rx="${r1(wide * h)}" ry="${r1(wide * h * 0.27)}" fill="${dark}"/><ellipse cx="${r1(x + dx * h)}" cy="${r1(y - up * h)}" rx="${r1(wide * h)}" ry="${r1(wide * h * 0.25)}" fill="${c}"/><ellipse cx="${r1(x + dx * h - h * 0.08)}" cy="${r1(y - up * h - h * 0.02)}" rx="${r1(wide * h * 0.7)}" ry="${r1(wide * h * 0.14)}" fill="${lit}" opacity="0.5"/>`)
    .join('');
}

/** The sunken galleon broken in two on the sand, about 330 wide, her keel at y = 0. */
const CAY_WRECK = (() => {
  const w = (c: string) => toward(c, '#2f83a4', 0.42);
  const planks = (d: string) => `<path fill="none" stroke="${w('#4c3826')}" stroke-width="1.6" d="${d}"/>`;
  const stern = `<g transform="rotate(-9)">
    <path fill="${w('#6d5236')}" d="M-150 -16L-158 -92L-112 -86L-104 -58L-34 -50L-22 -38L-32 -30L-14 -20L-30 -12L-20 0Q-90 14 -138 2Z"/><path fill="${w('#8f6f4a')}" d="M-158 -92L-112 -86L-104 -58L-34 -50L-24 -40L-102 -46L-114 -70L-154 -76Z"/>
    ${planks('M-154 -62L-116 -56L-30 -34M-152 -44L-24 -24M-150 -28L-28 -12M-146 -12L-24 -3')}
    <g fill="${w('#1c1a1e')}"><path d="M-148 -70h9v11h-9zM-133 -68h9v11h-9zM-140 -40h11v9h-11zM-112 -36h11v9h-11zM-84 -32h11v9h-11zM-58 -28h11v9h-11z"/><path d="M-34 -50L-22 -38L-32 -30L-14 -20L-30 -12L-20 0L-44 4Q-50 -24 -44 -50Z"/></g>
    <path fill="none" stroke="${w('#8f6f4a')}" stroke-width="3" d="M-42 -48Q-34 -22 -40 2M-34 -44Q-26 -20 -31 1"/>
    <path fill="none" stroke="${w('#6d5236')}" stroke-width="6" stroke-linecap="round" d="M-92 -54L-104 -128"/><path fill="none" stroke="${w('#6d5236')}" stroke-width="3.4" stroke-linecap="round" d="M-128 -106L-74 -114"/><path fill="${w('#cfc4a4')}" opacity="0.7" d="M-124 -106L-80 -112L-84 -84L-92 -92L-98 -78L-108 -90L-118 -80Z"/>
  </g>`;
  const bow = `<g transform="translate(24 6) rotate(13)">
    <path fill="${w('#604830')}" d="M14 -2L24 -14L12 -24L26 -34L18 -46L96 -60L146 -82L124 -20Q100 6 60 8Z"/><path fill="${w('#8f6f4a')}" d="M18 -46L96 -60L146 -82L140 -66L98 -46L22 -34Z"/>
    ${planks('M24 -24L98 -36L134 -52M22 -12L96 -20L128 -32M26 -2L92 -6L118 -14')}
    <g fill="${w('#1c1a1e')}"><path d="M48 -34h11v9h-11zM74 -38h11v9h-11z"/><path d="M14 -2L24 -14L12 -24L26 -34L18 -46L32 -48Q40 -20 34 2Z"/></g>
    <path fill="none" stroke="${w('#8f6f4a')}" stroke-width="3" d="M24 -46Q32 -22 26 0M33 -47Q41 -22 35 2"/><path fill="none" stroke="${w('#6d5236')}" stroke-width="5" stroke-linecap="round" d="M140 -78L186 -104M70 -54L78 -92"/>
  </g>`;
  return `<path fill="#0f4a6c" opacity="0.3" d="${cayBlob(4, 12, 186, 24, 0.08, 3)}"/>${stern}${bow}<path fill="none" stroke="${w('#6d5236')}" stroke-width="5" stroke-linecap="round" d="M-16 14L38 22M-6 2L14 8"/><g fill="${w('#ffd45a')}"><circle cx="6" cy="14" r="2.6"/><circle cx="14" cy="17" r="2.2"/><circle cx="0" cy="19" r="2"/><circle cx="22" cy="13" r="2"/></g>
    <path fill="#8ccbc6" opacity="0.9" d="M-170 22Q-150 -2 -118 6Q-84 -6 -52 8Q-30 2 -14 14Q-60 30 -170 22ZM36 22Q60 6 84 14Q112 0 136 10Q158 6 172 20Q110 32 36 22Z"/>
    <path fill="none" stroke="#dffaf6" stroke-opacity="0.28" stroke-width="2" d="M-150 -60q20 12 40 4t44 14t34 8M-140 -26q24 10 44 0t40 12M40 -34q22 10 44 -2t46 -8M34 -10q26 8 48 -2t40 -6"/>`;
})();

/** The manta from above, facing right, about 200 across her wings; the turtle, about 90 long. */
const CAY_MANTA = `<path fill="#0f3f63" d="M70 -13C82 -16 88 -13 92 -9L74 -5C75 -2 75 2 74 5L92 9C88 13 82 16 70 13C48 24 26 52 -6 100C-6 66 -16 36 -46 14L-60 5L-150 1.5V-1.5L-60 -5L-46 -14C-16 -36 -6 -66 -6 -100C26 -52 48 -24 70 -13Z"/><path fill="#1c5a80" d="M66 -8C44 -14 24 -34 4 -70C8 -40 -2 -18 -34 -6L-50 0L-34 6C-2 18 8 40 4 70C24 34 44 14 66 8Z"/><path fill="#d8ecf0" opacity="0.8" d="M40 -10C30 -18 20 -28 14 -38C16 -24 14 -14 24 -8ZM40 10C30 18 20 28 14 38C16 24 14 14 24 8Z"/>`;
const CAY_TURTLE = `<g fill="#6f9a5a"><path class="bd-paddle" d="M20 -14C30 -34 28 -50 14 -62C10 -46 4 -32 6 -18Z"/><path class="bd-paddle bd-other" d="M20 14C30 34 28 50 14 62C10 46 4 32 6 18Z"/><path d="M-26 -12C-38 -18 -46 -26 -50 -34C-38 -32 -26 -26 -18 -18ZM-26 12C-38 18 -46 26 -50 34C-38 32 -26 26 -18 18Z"/><ellipse cx="44" cy="0" rx="13" ry="8.5"/></g><path fill="#4d6b34" d="M34 0C34 -16 14 -25 -6 -23C-24 -20 -36 -10 -40 0C-36 10 -24 20 -6 23C14 25 34 16 34 0Z"/><path fill="none" stroke="#b9c27a" stroke-width="2" d="M24 0L12 -9L-8 -9L-20 0L-8 9L12 9ZM12 -9L16 -20M-8 -9L-12 -21M-20 0H-39M-8 9L-12 21M12 9L16 20M24 0H34"/>`;

function cayBackdrop(): string {
  const rand = seeded(8);
  // Sunlight's net on the sea bed: uneven cells, joined corner to corner, growing towards you.
  const knots: number[][][] = [];
  for (let y = 296, cell = 25; y < 960; y += cell * 0.42, cell *= 1.075)
    knots.push(Array.from({ length: 101 }, (_, i) => [800 + (i - 50 + (rand() - 0.5) * 0.55) * cell, y + (rand() - 0.5) * cell * 0.26]));
  let net = '';
  const strand = ([ax, ay]: number[], [bx, by]: number[], bow: number) => {
    if (Math.max(ax, bx) < -400 || Math.min(ax, bx) > 2000) return;
    net += `M${Math.round(ax)} ${Math.round(ay)}q${Math.round((bx - ax) / 2)} ${Math.round((by - ay) / 2 + bow)} ${Math.round(bx - ax)} ${Math.round(by - ay)}`;
  };
  knots.forEach((row, n) =>
    row.forEach((at, i) => {
      const bow = (rand() < 0.5 ? -1 : 1) * (0.16 + rand() * 0.16) * 25 * 1.075 ** n;
      if (row[i + 1] && rand() < 0.86) strand(at, row[i + 1], bow);
      if (knots[n + 1] && (i + n) % 2 === 0 && rand() < 0.86) strand(at, knots[n + 1][i], bow * 0.5);
    }),
  );
  const COLORS = ['#e0568c', '#8a6ae0', '#f0a04a', '#e2574e', '#3fc4b4', '#f0cf5a', '#c65ad0', '#4f7fe6'];
  const garden = (spots: [number, number, number, number, number][]) => {
    // Clumps: middle, spread, how many, size; far ones first.
    const all = spots.flatMap(([cx, cy, sx, sy, n]) =>
      Array.from({ length: n }, () => {
        const [a, k] = [rand() * Math.PI * 2, Math.sqrt(rand())];
        return { x: cx + Math.cos(a) * sx * k, y: cy + Math.sin(a) * sy * k, kind: Math.floor(rand() * 5), color: COLORS[Math.floor(rand() * COLORS.length)] };
      }),
    );
    return all
      .sort((a, b) => a.y - b.y)
      .map((c) => {
        const h = (9 + (c.y - 250) * 0.062) * (0.75 + rand() * 0.5);
        return `<ellipse cx="${r1(c.x)}" cy="${r1(c.y + 1)}" rx="${r1(h * 0.9)}" ry="${r1(h * 0.2)}" fill="#0f4a6c" opacity="0.3"/>${cayCoral(c.kind, c.x, c.y, h, c.color, 0.62 - Math.min(0.42, (c.y - 250) * 0.0008), rand)}`;
      })
      .join('');
  };
  // A sailboat with its wake.
  const boat = (x: number, y: number, k: number) =>
    `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="4" cy="26" rx="30" ry="5" fill="#0f4a6c" opacity="0.3"/><path fill="none" stroke="#e8fbf8" stroke-opacity="0.75" stroke-width="2.4" stroke-linecap="round" d="M-14 8q-20 0 -44 5M-10 11q-16 4 -34 11"/><path fill="#f5f2ea" d="M-20 0H22L15 10H-14Z"/><path fill="#b8683c" d="M-20 0H22L21 2.4H-18Z"/><path fill="#7a5638" d="M-1 -52H1V0H-1Z"/><path fill="#fffbf0" d="M-3 -50V-4H-26Q-10 -22 -3 -50Z"/><path fill="#d2563f" d="M3 -44V-4H20Q14 -26 3 -44Z"/></g>`;
  // A gull glides slowly across, high up: the ambient touch.
  const gull = (y: number, delay: number, dur: number, k: number) => `
    <g data-live="3" class="bd-drift bd-glide" style="--x:-80px;--y:${y}px;--delay:${delay}s;--dur:${dur}s">
      <g class="bd-beat">
      <path fill="none" stroke="#f7f6f2" stroke-width="${r1(3.2 * k)}" stroke-linecap="round" stroke-linejoin="round" d="M${r1(-22 * k)} ${r1(-3 * k)}Q${r1(-10 * k)} ${r1(-12 * k)} 0 0Q${r1(10 * k)} ${r1(-12 * k)} ${r1(22 * k)} ${r1(-3 * k)}"/>
      <path fill="none" stroke="#26282a" stroke-width="${r1(3.2 * k)}" stroke-linecap="round" d="M${r1(-22 * k)} ${r1(-3 * k)}l${r1(4 * k)} ${r1(-3 * k)}M${r1(22 * k)} ${r1(-3 * k)}l${r1(-4 * k)} ${r1(-3 * k)}"/>
      </g>
    </g>`;
  let clouds = '';
  for (const [cx, k] of [[-250, 1], [90, 1.3], [470, 0.8], [820, 1.1], [1190, 0.9], [1520, 1.35], [1850, 1]])
    clouds += `<g transform="translate(${cx} 206) scale(${k})"><circle cx="-52" cy="0" r="26"/><circle cx="-18" cy="-14" r="36"/><circle cx="24" cy="-8" r="30"/><circle cx="58" cy="4" r="20"/><rect x="-80" y="-2" width="160" height="30"/></g>`;
  // The deep channel: from the far left, round behind the board and out at the near right.
  const channel = 'M-400 330C-140 350 60 330 250 370C470 415 560 380 760 430C990 490 1010 560 1230 640C1400 700 1640 690 2000 740L2000 900L1180 900C1090 800 960 740 800 690C640 640 560 540 380 500C200 462 -100 480 -400 450Z';
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-cay-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3a9fe6"/><stop offset="0.6" stop-color="#8ccdf0"/><stop offset="1" stop-color="#d6f0f1"/>
      </linearGradient>
      <linearGradient id="bd-cay-sea" x1="0" y1="200" x2="0" y2="900" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#d6f0f1"/><stop offset="0.07" stop-color="#a4dcdf"/><stop offset="0.25" stop-color="#68bcc6"/><stop offset="0.6" stop-color="#4ba4b8"/><stop offset="1" stop-color="#3d93ae"/>
      </linearGradient>
      <linearGradient id="bd-cay-deep" x1="0" y1="320" x2="0" y2="900" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#5fb0c4"/><stop offset="0.25" stop-color="#3a86ab"/><stop offset="1" stop-color="#1f5a8c"/>
      </linearGradient>
      <linearGradient id="bd-cay-fall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9fe6e6"/><stop offset="0.14" stop-color="#eafcff" stop-opacity="0.95"/><stop offset="1" stop-color="#f6ffff" stop-opacity="0.6"/>
      </linearGradient>
      <radialGradient id="bd-cay-hole" cx="0.5" cy="0.45" r="0.5">
        <stop offset="0" stop-color="#0c2f63"/><stop offset="0.7" stop-color="#17508a"/><stop offset="1" stop-color="#2f7fa8"/>
      </radialGradient>
    </defs>
    <rect x="-400" width="2400" height="230" fill="url(#bd-cay-sky)"/>
    <g fill="#f6fcfd" opacity="0.8">${clouds}</g>
    <rect x="-400" y="200" width="2400" height="700" fill="url(#bd-cay-sea)"/>
    <g class="bd-layer" data-depth="0.08">
      <g fill="#a9d8cf"><path opacity="0.4" d="${cayBlob(240, 640, 420, 130, 0.12, 2)}"/><path opacity="0.45" d="${cayBlob(1330, 480, 400, 90, 0.12, 5)}"/><path opacity="0.35" d="${cayBlob(560, 830, 420, 80, 0.1, 3)}"/><path opacity="0.3" d="${cayBlob(700, 300, 520, 34, 0.1, 1)}"/></g>
      <path fill="#7cc6c8" opacity="0.6" transform="translate(0 -10)" d="${channel}"/><path fill="url(#bd-cay-deep)" d="${channel}"/>
      <path fill="#1b4f82" opacity="0.4" d="M250 400C470 440 600 420 760 470C960 530 1000 610 1190 690C1380 765 1640 750 2000 800L2000 900L1300 900C1180 800 1000 730 850 670C690 610 600 510 420 470Z"/>
      <path fill="none" stroke="#e6fffb" stroke-opacity="0.24" stroke-width="1.7" stroke-linecap="round" d="${net}"/>
    </g>
    <g class="bd-layer" data-depth="0.14">
      ${garden([[560, 312, 170, 18, 9], [1010, 330, 150, 24, 8], [1500, 352, 160, 26, 8], [60, 520, 130, 20, 6], [1200, 440, 80, 22, 7], [1640, 600, 90, 50, 8], [-200, 560, 160, 60, 6], [1850, 520, 130, 60, 6]])}
      <g transform="translate(1405 668) scale(0.9)">${CAY_WRECK}</g>
      <path fill="#a4dcd0" opacity="0.75" d="${cayBlob(1108, 538, 98, 27, 0.06, 2)}"/><path fill="url(#bd-cay-hole)" d="${cayBlob(1108, 540, 76, 19, 0.06, 2)}"/>
      <path fill="#5fb4bd" d="${cayBlob(262, 676, 236, 84, 0.08, 4)}"/><path fill="#b9ddc8" d="${cayBlob(262, 662, 210, 72, 0.08, 4)}"/><path fill="#f2dfae" d="${cayBlob(262, 652, 188, 61, 0.08, 4)}"/>
      <path fill="#dcc188" d="${cayBlob(262, 655, 160, 47, 0.08, 4)}"/><path fill="#a5e6d6" d="${cayBlob(262, 657, 153, 43, 0.08, 4)}"/><path fill="#5fcac6" d="${cayBlob(256, 658, 116, 29, 0.1, 4)}"/>
      <path fill="none" stroke="#fbffff" stroke-opacity="0.85" stroke-width="2.6" d="${cayBlob(262, 657, 200, 68, 0.08, 4)}"/>
    </g>
    <g class="bd-layer" data-depth="0.2">
      <g data-live="2 0.47" class="bd-drift bd-manta" style="--dur:96s;--delay:-24s"><g transform="scale(0.98 0.62)" opacity="0.85"><g class="bd-soar">${CAY_MANTA}</g></g></g>
      <g data-live="2 0.38" class="bd-drift bd-turtle" style="--dur:96s;--delay:-82s"><g transform="scale(0.86 0.66)" opacity="0.94">${CAY_TURTLE}</g></g>
      <g data-drift="cross">${boat(1130, 372, 0.62)}</g>
    </g>
    <g class="bd-layer" data-depth="0.26">
      ${cayIsle(560, 262, 96, { fallTo: 352, haze: 0.42, seed: 2, flip: true })}${cayIsle(1070, 246, 84, { fallTo: 322, haze: 0.5, seed: 5 })}
      ${cayIsle(-190, 330, 200, { fallTo: 520, haze: 0.2, seed: 7 })}${cayIsle(1800, 340, 200, { fallTo: 520, haze: 0.2, seed: 3, flip: true })}
    </g>
    <g class="bd-layer" data-depth="0.4">
      ${cayIsle(232, 352, 330, { fallTo: 566, haze: 0.05, seed: 1, hut: true })}${cayIsle(1378, 318, 290, { fallTo: 512, haze: 0.08, seed: 4, flip: true, canoe: true })}
    </g>
    <g class="bd-layer" data-depth="0.5">
      ${garden([[70, 842, 210, 34, 11], [470, 862, 150, 24, 8], [1530, 838, 190, 40, 11], [1230, 872, 120, 18, 6], [-260, 820, 120, 60, 6], [1860, 820, 120, 60, 6]])}
    </g>
    ${gull(150, -11, 52, 1.5)}
    ${gull(236, -30, 64, 1.1)}
  </svg>`;
}

// ---------------------------------------------------------------------------
// Frost Isle: northern lights at dusk over snowy summits sinking into blue haze, the long ridge with reindeer on its
// crest, and the old mine's rusted lattice towers hung with slack cable (render/frost.ts, ridge.ts).

/** A snowy summit: lilac rock with a jagged snow cap. */
function summit(x: number, base: number, w: number, h: number, rock: string, shade: string, snow: string, lean = 0): string {
  const top = [x + lean * w, base - h];
  const l = [x - w / 2, base];
  const r = [x + w / 2, base];
  const cap = 0.36;
  const at = (p: number[], t: number) => [top[0] + (p[0] - top[0]) * t, top[1] + (p[1] - top[1]) * t];
  const cl = at(l, cap);
  const cr = at(r, cap);
  const mid = at([x + lean * w * 0.4, base], cap * 0.75);
  const jag = `L${r1(cr[0])} ${r1(cr[1])}L${r1(cr[0] - w * 0.06)} ${r1(cr[1] - h * 0.04)}L${r1(mid[0] + w * 0.05)} ${r1(mid[1] + h * 0.05)}L${r1(mid[0])} ${r1(mid[1] - h * 0.02)}L${r1(cl[0] + w * 0.07)} ${r1(cl[1] + h * 0.05)}L${r1(cl[0])} ${r1(cl[1])}Z`;
  return `<path fill="${rock}" d="M${r1(l[0])} ${base}L${r1(top[0])} ${r1(top[1])}L${r1(r[0])} ${base}Z"/>` +
    `<path fill="${shade}" d="M${r1(top[0])} ${r1(top[1])}L${r1(r[0])} ${base}L${r1(x + lean * w * 0.4)} ${base}Z"/>` +
    `<path fill="${snow}" d="M${r1(top[0])} ${r1(top[1])}${jag}"/>`;
}

/**
 * A reindeer walking along +x, feet at the origin. Its legs step in the four beats of a walk (hind, fore, hind, fore),
 * as in the level (ridge.ts), and its head nods twice a stride. `begin` puts each animal at its own place in the stride.
 */
function reindeer(k: number, begin: number): string {
  const STRIDE = 1.2;
  const beat = (after: number) => `--dur:${STRIDE / 2}s;--delay:${r1((begin - after * STRIDE - 9) * 10) / 10}s`;
  // From the hip down to a broad hoof, swinging about the hip.
  const leg = (x: number, after: number, coat: string, hind: boolean) =>
    `<g transform="translate(${x} -34)"><g class="bd-stride" style="transform-origin:0 0;${beat(after)}"><path fill="${coat}" d="${hind ? 'M-8 -6C-10 6 -6 12 -4 17L-3 31H3L2 17C7 11 9 2 7 -6Z' : 'M-5 -6C-6 6 -4 12 -3 18L-3 31H3L3 18C5 11 6 2 5 -6Z'}"/><path fill="#241d2c" d="M-4 29H4L6 34H-4Z"/></g></g>`;
  const antler = 'C-10 -12 -15 -22 -9 -36M-9 -15C-16 -18 -19 -22 -20 -28M-11 -25C-5 -28 -2 -32 -1 -38M1 -2C8 -8 11 -11 13 -18M7 -8C11 -8 14 -10 17 -12';
  return `<g transform="scale(${k})">
    ${leg(-17, 0.5, '#4b3a3f', true)}${leg(20, 0.75, '#4b3a3f', false)}
    <path fill="#e9e6ea" d="M-29 -54C-38 -54 -39 -46 -33 -42L-26 -46Z"/>
    <path fill="#80644f" d="M-31 -48C-29 -58 -14 -59 0 -57C12 -60 24 -61 29 -53C32 -43 26 -32 16 -29C4 -25 -8 -26 -17 -29C-29 -29 -34 -38 -31 -48Z"/>
    <path fill="#a68b74" d="M22 -33C10 -25 -6 -25 -17 -29C-24 -29 -29 -33 -31 -38C-18 -32 4 -33 24 -37Z"/>
    <path fill="#94775f" d="M-26 -54C-16 -58 -8 -57 2 -56C-6 -51 -18 -50 -26 -54Z"/>
    ${leg(-22, 0, '#6b5245', true)}${leg(15, 0.25, '#6b5245', false)}
    <g class="bd-nod" style="transform-origin:20px -52px;${beat(0)}">
      <path fill="#80644f" d="M8 -56C20 -64 28 -76 36 -86L50 -74C42 -66 38 -52 30 -42Z"/>
      <path fill="#ddd3cb" d="M20 -50C30 -56 38 -66 43 -74L51 -71C48 -58 42 -44 32 -31C26 -31 19 -40 20 -50Z"/>
      <g transform="translate(47 -87)" fill="none" stroke="#8d7663" stroke-width="3" stroke-linecap="round"><path d="M0 0${antler}"/></g>
      <path fill="#80644f" d="M34 -86C39 -93 50 -92 56 -86L68 -78C72 -75 71 -69 66 -67C57 -65 46 -67 40 -71C34 -75 31 -81 34 -86Z"/>
      <path fill="#a68b74" d="M44 -69C52 -73 60 -74 70 -73C71 -70 69 -67 66 -67C58 -65 50 -66 44 -69Z"/>
      <ellipse cx="67" cy="-72" rx="4.6" ry="4.6" fill="#ddd3cb"/><ellipse cx="69.5" cy="-74.5" rx="2.6" ry="2.2" fill="#241d2c"/>
      <circle cx="51" cy="-81.5" r="2.3" fill="#1d1613"/><circle cx="51.8" cy="-82.3" r="0.7" fill="#ffffff"/>
      <path fill="#6b5245" d="M37 -86C29 -92 23 -90 19 -85C25 -79 33 -80 39 -82Z"/><path fill="#c9a996" d="M34 -85C29 -88 26 -87 23 -85C27 -82 31 -82 35 -83Z"/>
      <g transform="translate(41 -88)" fill="none" stroke="#d9c19c" stroke-width="3.4" stroke-linecap="round"><path d="M0 0${antler}"/></g>
    </g>
  </g>`;
}

/** A leaning rusted lattice tower of the old mine, base at (x, y), with a crossarm and two pulley wheels. */
function latticeTower(x: number, y: number, h: number, lean: number, rust: string): string {
  const w = h * 0.22;
  const tx = x + lean * h;
  const ty = y - h;
  const tw = w * 0.32;
  const lerp = (t: number, side: number) => [x + side * w * (1 - t) + side * tw * t + (tx - x) * t, y + (ty - y) * t];
  let d = '';
  const L = (a: number[], b: number[]) => `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`;
  d += L(lerp(0, -1), lerp(1, -1)) + L(lerp(0, 1), lerp(1, 1));
  for (let i = 0; i < 5; i++) {
    const [a, b] = [i / 5, (i + 1) / 5];
    d += L(lerp(a, -1), lerp(b, 1)) + L(lerp(a, 1), lerp(b, -1)) + L(lerp(b, -1), lerp(b, 1));
  }
  const arm = h * 0.3;
  d += `M${r1(tx - arm)} ${r1(ty)}L${r1(tx + arm)} ${r1(ty)}`;
  return `<g fill="none" stroke="${rust}" stroke-width="${r1(h * 0.022)}" stroke-linecap="round"><path d="${d}"/>` +
    `<circle cx="${r1(tx - arm * 0.85)}" cy="${r1(ty + h * 0.03)}" r="${r1(h * 0.035)}"/><circle cx="${r1(tx + arm * 0.85)}" cy="${r1(ty + h * 0.03)}" r="${r1(h * 0.035)}"/></g>`;
}

/** A frosted pine in four tiers, its foot at (x, y). */
function frostPine(x: number, y: number, h: number): string {
  let tiers = '';
  for (let t = 0; t < 4; t++) {
    const [foot, w] = [-h * (0.12 + t * 0.2), h * (0.25 - t * 0.045)];
    const top = foot - h * (t === 3 ? 0.28 : 0.34);
    tiers +=
      `<path fill="#1f4f5c" d="M0 ${r1(top)}L${r1(w)} ${r1(foot)}L0 ${r1(foot + h * 0.035)}L${r1(-w)} ${r1(foot)}Z"/>` +
      `<path fill="#173f4e" d="M0 ${r1(top)}L${r1(w)} ${r1(foot)}L0 ${r1(foot + h * 0.035)}Z"/>` +
      // Snow along the boughs' tips, and on the top.
      `<path fill="#b9d6e6" d="M${r1(-w)} ${r1(foot)}L${r1(-w * 0.62)} ${r1(foot - (foot - top) * 0.38)}L${r1(-w * 0.42)} ${r1(foot - h * 0.02)}ZM${r1(w)} ${r1(foot)}L${r1(w * 0.62)} ${r1(foot - (foot - top) * 0.38)}L${r1(w * 0.46)} ${r1(foot - h * 0.02)}Z"/>`;
  }
  return `<g transform="translate(${r1(x)} ${r1(y)})"><path fill="#3a2a2e" d="M${r1(-h * 0.03)} 0V${r1(-h * 0.16)}H${r1(h * 0.03)}V0Z"/>${tiers}<path fill="#d3e6f2" d="M0 ${r1(-h)}L${r1(h * 0.045)} ${r1(-h * 0.88)}H${r1(-h * 0.045)}Z"/></g>`;
}

/** The ridge's log cabin, as in the level (render/cabin.ts): snow on its roof, two windows lit, smoke from its chimney. Its foot is at (x, y). */
function frostCabin(x: number, y: number, k: number): string {
  const logs = [0, 1, 2, 3, 4].map((i) => `<path fill="${i % 2 ? '#5c3726' : '#7a4a34'}" d="M-36 ${-6 - i * 6}H36V${-i * 6}H-36Z"/>`).join('');
  const pane = (at: number) => `<rect x="${at}" y="-22" width="13" height="12" fill="#ffd27a"/><path stroke="#5c3726" stroke-width="1.4" d="M${at + 6.5} -22V-10M${at} -16H${at + 13}"/>`;
  return `<g transform="translate(${r1(x)} ${r1(y)}) scale(${k})">
    <g fill="#c9d4f2"><circle cx="21" cy="-72" r="4" opacity="0.5"/><circle cx="25" cy="-83" r="5.5" opacity="0.38"/><circle cx="32" cy="-96" r="7" opacity="0.26"/><circle cx="42" cy="-110" r="8.5" opacity="0.15"/></g>
    <path fill="#55659c" d="M15 -66H26V-42H15Z"/><path fill="#dfeafc" d="M13 -69H28V-64H13Z"/>
    ${logs}
    <path fill="#dfeafc" d="M-46 -29L-34 -57Q-32 -60 -28 -60H28Q32 -60 34 -57L46 -29Q46 -25 42 -25H-42Q-46 -25 -46 -29Z"/>
    <path fill="#a3b9e4" d="M-46 -29Q-46 -25 -42 -25H42Q46 -25 46 -29Q34 -33 22 -29Q10 -33 -2 -29Q-14 -33 -26 -29Q-36 -33 -46 -29Z"/>
    <circle cx="-20" cy="-16" r="26" fill="url(#bd-frost-lamp)" opacity="0.55"/><circle cx="20" cy="-16" r="26" fill="url(#bd-frost-lamp)" opacity="0.55"/>
    ${pane(-28)}${pane(15)}
    <rect x="-7" y="-22" width="14" height="22" fill="#9c3f2c"/><circle cx="4" cy="-11" r="1.2" fill="#ffd27a"/>
    <path fill="#b9cdf0" d="M-50 3Q-40 -4 -24 -1Q0 2 22 -1Q40 -4 50 3Z"/>
  </g>`;
}

/** `arriving`: for the transition screen, framed closer, so its groups of reindeer walk nearer together: two on screen in both. */
function frostBackdrop(arriving = false): string {
  const rand = seeded(5);
  const ridgePts = [585, 560, 548, 556, 540, 552, 566, 548, 560, 575, 562];
  const crest = (x: number) => ridgeAt(ridgePts, -400, 2000, x);
  // The far summits, back to front.
  let far = '';
  for (let i = 0; i < 14; i++) {
    const x = -380 + i * 180 + rand() * 80;
    far += summit(x, 640, 240 + rand() * 120, 170 + rand() * 120, '#4a62a8', '#3c5296', '#a8c0ee', (rand() - 0.5) * 0.25);
  }
  let near = '';
  for (let i = 0; i < 9; i++) {
    const x = -360 + i * 300 + rand() * 120;
    near += summit(x, 760, 300 + rand() * 120, 170 + rand() * 90, '#33457f', '#28386f', '#93aee6', (rand() - 0.5) * 0.3);
  }
  // Towers along the crest, slack cable between them.
  const towerXs = [250, 760, 1270];
  const towers = towerXs.map((x, i) => latticeTower(x, crest(x) + 6, 120 - i * 8, (i - 1) * 0.04, '#2b2f4e')).join('');
  const tops = towerXs.map((x, i) => [x + ((i - 1) * 0.04) * (120 - i * 8), crest(x) + 6 - (120 - i * 8)]);
  let cable = `M${-400} ${r1(tops[0][1] + 40)}Q${r1((tops[0][0] - 400) / 2)} ${r1(tops[0][1] + 60)} ${r1(tops[0][0])} ${r1(tops[0][1])}`;
  for (let i = 1; i < tops.length; i++) {
    const [a, b] = [tops[i - 1], tops[i]];
    cable += `Q${r1((a[0] + b[0]) / 2)} ${r1(Math.max(a[1], b[1]) + 55)} ${r1(b[0])} ${r1(b[1])}`;
  }
  cable += `Q${r1((tops[2][0] + 2000) / 2)} ${r1(tops[2][1] + 60)} 2000 ${r1(tops[2][1] + 30)}`;
  // Groves along the crest, behind the herd, with the cabin among them right of the middle.
  const groves: [number, number][] = [
    [-330, 78], [-290, 60], [-120, 84], [-80, 66], [95, 74], [128, 96], [168, 68], [372, 88], [404, 64], [560, 70], [592, 94], [626, 74],
    [900, 74], [930, 96], [1062, 78], [1204, 98], [1236, 70], [1400, 80], [1434, 100], [1470, 70], [1660, 88], [1700, 66], [1850, 84],
  ];
  const pines = groves.map(([x, h]) => frostPine(x, crest(x) + 5, h)).join('');
  const cabin = frostCabin(1132, crest(1132) + 5, 1);
  // The herd: groups of three walking the crest, spaced so two are always crossing. The way over the rises and dips is
  // the ridge's own line, written out as keyframes; each animal is on it at its own moment, so it keeps its feet down.
  const [walkFrom, walkTo, walkSeconds, groups] = [-400, 2000, 150, arriving ? 4 : 3];
  const at = (t: number) => `translate(${r1(walkFrom + (walkTo - walkFrom) * t)}px, ${r1(crest(walkFrom + (walkTo - walkFrom) * t) + 2)}px)`;
  const way = Array.from({ length: 61 }, (_, i) => `${r1((i / 60) * 1000) / 10}%{transform:${at(i / 60)}}`).join('');
  let herd = `<style>@keyframes bd-herd{${way}}</style>`;
  for (let g = 0; g < groups; g++) {
    [0, 52, 106].forEach((behind, i) => {
      const t = (g + (arriving ? 0.35 : 0.2)) / groups - behind / (walkTo - walkFrom);
      // Where it stands if motion is turned off is where it starts.
      // In the transition they cross the screen as fast as the level's herd does (about 1.2% of its width a second).
      herd += `<g data-live="0.9" class="bd-herd" style="transform:${at(t)};--dur:${walkSeconds}s;--delay:${r1(-t * walkSeconds * 10) / 10}s">${reindeer([0.52, 0.36, 0.48][i], i * 0.4 + g * 0.3)}</g>`;
    });
  }
  // The northern lights: curtains of narrow strips along a waving hem, each fading upward.
  let lights = '';
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 240; i++) {
      const x = -400 + i * 10;
      const hem = 300 - k * 95 + 46 * Math.sin(x * 0.0042 + k * 2) + 20 * Math.sin(x * 0.011 + k);
      const tall = 170 + 70 * Math.sin(x * 0.017 + k * 3) + 34 * Math.sin(x * 0.05 + k);
      const glow = 0.62 + 0.38 * Math.sin(x * 0.006 + k * 2.6);
      lights += `<rect x="${x}" y="${r1(hem - tall)}" width="10" height="${r1(tall)}" fill="url(#bd-frost-green)" opacity="${Math.round(glow * 100) / 100}"/>`;
    }
  }
  const lamps = tops.map(([x, y]) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="20" fill="url(#bd-frost-lamp)"/>`).join('');
  // Snowflakes drift down: the ambient touch.
  let flakes = '';
  for (let i = 0; i < 16; i++) {
    const x = rand() * 1600;
    flakes += `<circle class="bd-drift bd-snow" cx="0" cy="0" r="${r1(2 + rand() * 2.5)}" fill="#f2f7ff" opacity="0.85" style="--x:${r1(x)}px;--y:-20px;--delay:${r1(-rand() * 30)}s;--dur:${r1(22 + rand() * 16)}s"/>`;
  }
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-frost-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#121d50"/><stop offset="0.3" stop-color="#26397f"/><stop offset="0.55" stop-color="#4f6db6"/><stop offset="1" stop-color="#5f78bd"/>
      </linearGradient>
      <linearGradient id="bd-frost-green" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#b06cff" stop-opacity="0"/><stop offset="0.5" stop-color="#9a86ff" stop-opacity="0.35"/><stop offset="0.93" stop-color="#54ffb0" stop-opacity="0.75"/><stop offset="1" stop-color="#54ffb0" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="bd-frost-lamp"><stop offset="0" stop-color="#ffe0a0"/><stop offset="0.35" stop-color="#ffb347" stop-opacity="0.8"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
      <linearGradient id="bd-frost-haze" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5f78bd" stop-opacity="0"/><stop offset="1" stop-color="#5f78bd" stop-opacity="0.95"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#bd-frost-sky)"/>
    <g class="bd-layer" data-depth="0.05" data-drift="swim" shape-rendering="crispEdges">${lights}</g>
    <g class="bd-layer" data-depth="0.1">
      ${far}
      <rect x="-400" y="520" width="2400" height="130" fill="url(#bd-frost-haze)"/>
      <rect x="-400" y="640" width="2400" height="300" fill="#5f78bd"/>
      <g fill="#7f97d8" opacity="0.9"><ellipse cx="120" cy="650" rx="260" ry="26"/><ellipse cx="700" cy="660" rx="320" ry="30"/><ellipse cx="1380" cy="648" rx="300" ry="24"/></g>
    </g>
    <g class="bd-layer" data-depth="0.3">
      <path fill="#33457f" d="${ridge(ridgePts.map((y) => y + 40), -400, 2000, 900)}"/>
      <path fill="#93aee6" d="${ridge(ridgePts, -400, 2000, 900)}"/>
      <path fill="#6f8acb" d="${ridge(ridgePts.map((y, i) => y + 26 + (i % 3) * 6), -400, 2000, 900)}"/>
      <path fill="none" stroke="#2b2f4e" stroke-width="1.6" d="${cable}"/>
      ${pines}
      ${cabin}
      ${towers}
      ${lamps}
      ${herd}
    </g>
    <g class="bd-layer" data-depth="0.6">
      ${near}
      <path fill="#7d99da" d="${ridge([830, 810, 826, 806, 820, 812, 828], -400, 2000, 900)}"/>
    </g>
    <g data-drift="fall">${flakes}</g>
  </svg>`;
}

// ---------------------------------------------------------------------------
// Windy Peaks: grey wind-carved arches and a family of pillars rising out of bright pale haze, heather
// and nests on them, cloud streamers on the wind (render/peaks.ts, aerie.ts).

/**
 * A wind-carved arch: legs `leg` wide from x0 and x1 down to `floor`, its crown's top at `top` and `t`
 * thick, the crown pushed toward one side by `lean`, the far leg in shade.
 */
function arch(x0: number, x1: number, top: number, floor: number, leg: number, t: number, lean: number, light: string, dark: string): string {
  const span = x1 - x0;
  const cx = x0 + span * (0.5 + lean * 0.2);
  const h = floor - top;
  const d = `M${x0} ${floor}L${r1(x0 + leg * 0.15)} ${r1(top + h * 0.3)}C${r1(x0 + leg * 0.2)} ${r1(top + h * 0.02)} ${r1(cx - span * 0.25)} ${top} ${r1(cx)} ${top}` +
    `C${r1(cx + span * 0.25)} ${top} ${r1(x1 - leg * 0.1)} ${r1(top + h * 0.06)} ${r1(x1 - leg * 0.05)} ${r1(top + h * 0.34)}L${x1} ${floor}` +
    `L${r1(x1 - leg)} ${floor}L${r1(x1 - leg * 1.05)} ${r1(top + h * 0.42)}C${r1(x1 - leg * 1.1)} ${r1(top + t + h * 0.08)} ${r1(cx + span * 0.12)} ${r1(top + t)} ${r1(cx)} ${r1(top + t)}` +
    `C${r1(cx - span * 0.14)} ${r1(top + t)} ${r1(x0 + leg * 1.1)} ${r1(top + t + h * 0.06)} ${r1(x0 + leg * 1.05)} ${r1(top + h * 0.4)}L${r1(x0 + leg)} ${floor}Z`;
  const shade = `M${r1(x1 - leg * 1.05)} ${r1(top + h * 0.42)}L${r1(x1 - leg * 0.05)} ${r1(top + h * 0.34)}L${x1} ${floor}L${r1(x1 - leg)} ${floor}Z`;
  return `<path fill="${light}" d="${d}"/><path fill="${dark}" d="${shade}"/>`;
}

/** A spire of wind-worn rock: ragged and pointed, rising from far below. */
function spire(x: number, top: number, floor: number, w: number, lean: number, rand: () => number, light: string, dark: string): string {
  const tx = x + lean;
  const j = () => (rand() - 0.5) * w * 0.25;
  const pts = [
    [x - w / 2, floor],
    [x - w * 0.42 + lean * 0.4 + j(), top + (floor - top) * 0.45],
    [tx - w * 0.3 + j(), top + w * 0.9],
    [tx - w * 0.12, top + w * 0.5],
    [tx, top],
    [tx + w * 0.16, top + w * 0.65],
    [tx + w * 0.3 + j(), top + w * 1.1],
    [x + w * 0.4 + lean * 0.4 + j(), top + (floor - top) * 0.5],
    [x + w / 2, floor],
  ];
  const path = (p: number[][]) => `M${p.map(([px, py]) => `${r1(px)} ${r1(py)}`).join('L')}Z`;
  return `<path fill="${light}" d="${path(pts)}"/><path fill="${dark}" d="${path([[tx, top], ...pts.slice(5), [x + w * 0.08, floor]])}"/>`;
}

/** A pillar leaning a little, narrowing upward and closing over at its top. */
function stack(x: number, top: number, floor: number, w: number, lean: number, light: string, dark: string): string {
  const tx = x + lean;
  const tw = w * 0.72;
  return `<path fill="${light}" d="M${r1(x - w / 2)} ${floor}L${r1(tx - tw / 2)} ${r1(top + tw * 0.4)}Q${r1(tx)} ${r1(top - tw * 0.25)} ${r1(tx + tw / 2)} ${r1(top + tw * 0.4)}L${r1(x + w / 2)} ${floor}Z"/>` +
    `<path fill="${dark}" d="M${r1(x + w * 0.12)} ${floor}L${r1(tx + tw * 0.08)} ${r1(top + tw * 0.3)}Q${r1(tx + tw * 0.35)} ${r1(top + tw * 0.15)} ${r1(tx + tw / 2)} ${r1(top + tw * 0.4)}L${r1(x + w / 2)} ${floor}Z"/>`;
}

/** Heather in tufts along a ledge. */
function heather(x: number, y: number, w: number, rand: () => number): string {
  const colors = ['#d98cc0', '#c979b4', '#e6a6cf', '#b868a8'];
  let out = '';
  for (let i = 0; i < Math.max(3, Math.round(w / 14)); i++) {
    out += `<ellipse fill="${colors[Math.floor(rand() * 4)]}" cx="${r1(x - w / 2 + rand() * w)}" cy="${r1(y - rand() * 5)}" rx="${r1(6 + rand() * 6)}" ry="${r1(3.5 + rand() * 2)}"/>`;
  }
  return out;
}

/** A nest of weathered sticks with eggs in it. */
function nest(x: number, y: number, k: number): string {
  return `<ellipse fill="#64513f" cx="${r1(x)}" cy="${r1(y)}" rx="${r1(20 * k)}" ry="${r1(8 * k)}"/>` +
    `<ellipse fill="#e6e3d8" cx="${r1(x - 5 * k)}" cy="${r1(y - 5 * k)}" rx="${r1(4 * k)}" ry="${r1(5 * k)}"/><ellipse fill="#e6e3d8" cx="${r1(x + 4 * k)}" cy="${r1(y - 5 * k)}" rx="${r1(4 * k)}" ry="${r1(5 * k)}"/>` +
    `<path fill="none" stroke="#8f7c63" stroke-width="${r1(2.2 * k)}" stroke-linecap="round" d="M${r1(x - 22 * k)} ${r1(y - 2 * k)}L${r1(x + 16 * k)} ${r1(y + 3 * k)}M${r1(x - 14 * k)} ${r1(y + 4 * k)}L${r1(x + 22 * k)} ${r1(y - 3 * k)}M${r1(x - 18 * k)} ${r1(y - 4 * k)}L${r1(x + 6 * k)} ${r1(y - 6 * k)}"/>`;
}

/** A windmill standing at (x, y) on a stone foot that wraps over its pillar's rounded top, its sails turning once every `seconds`. */
function windmill(x: number, y: number, k: number, seconds: number): string {
  const sail = (a: number) =>
    `<g transform="rotate(${a})"><path stroke="#6b4630" stroke-width="4" d="M0 0V-72"/><path fill="${a % 180 ? '#fff4de' : '#e0665a'}" stroke="#6b4630" stroke-width="2" d="M2 -20H18V-70H2ZM2 -37H18M2 -54H18"/></g>`;
  return `<g transform="translate(${r1(x)} ${r1(y)}) scale(${k})"><path fill="#8b9097" d="M-31 0H31L35 9Q18 17 0 17Q-18 17 -35 9Z"/><path fill="#767b83" d="M8 0H31L35 9Q22 15 8 16.6Z"/><path fill="#9da2a9" d="M-31 0Q0 -5 31 0Q0 7 -31 0Z"/><path fill="#faf1df" d="M-26 4L-16 -84H16L26 4Z"/><path fill="#dccbb4" d="M6 4L5 -84H16L26 4Z"/><path fill="#c2553f" d="M-22 -82Q-14 -106 0 -112Q14 -106 22 -82Z"/><path fill="#7a4a30" d="M-7 4V-14a7 7 0 0 1 14 0V4Z"/><circle fill="#5b4a4a" cx="0" cy="-46" r="5"/>` +
    `<g transform="translate(0 -84)"><g data-live="1.3" class="bd-spin" style="--dur:${seconds}s">${[0, 90, 180, 270].map(sail).join('')}<circle fill="#6b4630" r="5"/></g></g></g>`;
}

/** A sagging cord hung with pennants. */
function bunting(x0: number, y0: number, x1: number, y1: number, sag: number): string {
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2 + sag * 2];
  const at = (t: number) => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y1];
  const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 30));
  let out = `<path fill="none" stroke="#7a5a44" stroke-width="2.5" d="M${x0} ${y0}Q${r1(cx)} ${r1(cy)} ${x1} ${y1}"/>`;
  for (let i = 0; i < n; i++) {
    const [[ax, ay], [bx, by]] = [at((i + 0.15) / n), at((i + 0.85) / n)];
    out += `<path fill="${['#e0564b', '#f2c14e', '#fff4de', '#5a9e93'][i % 4]}" d="M${r1(ax)} ${r1(ay)}L${r1(bx)} ${r1(by)}L${r1((ax + bx) / 2 + 7)} ${r1((ay + by) / 2 + 24)}Z"/>`;
  }
  return out;
}

/** A kite on its cord from the origin, downwind, with a tail of bows. */
function kiteShape(): string {
  let tail = '';
  for (let i = 1; i <= 5; i++) tail += `<path fill="${['#e0564b', '#f2c14e', '#5a9e93'][i % 3]}" d="M${66 - i * 7} ${-216 + i * 20}l-9 -5v10zl9 -5v10z"/>`;
  return `<path fill="none" stroke="#7a5a44" stroke-width="2" d="M0 0Q50 -120 78 -262"/><path fill="none" stroke="#7a5a44" stroke-width="2" d="M66 -216Q50 -160 30 -112"/>${tail}` +
    '<path fill="#5a9e93" d="M94 -316L46 -282L78 -262Z"/><path fill="#e0564b" d="M94 -316L112 -262L78 -262Z"/><path fill="#e0564b" d="M46 -282L66 -216L78 -262Z"/><path fill="#5a9e93" d="M112 -262L66 -216L78 -262Z"/>';
}

function peaksBackdrop(): string {
  const rand = seeded(3);
  let spires = '';
  for (let i = 0; i < 24; i++) {
    const x = -380 + i * 100 + rand() * 50;
    spires += spire(x, 420 + rand() * 180, 780, 44 + rand() * 40, (rand() - 0.5) * 24, rand, '#c6cbd2', '#b2b8c0');
  }
  let nearSpires = '';
  for (let i = 0; i < 12; i++) {
    const x = -380 + i * 210 + rand() * 90;
    nearSpires += spire(x, 560 + rand() * 120, 900, 60 + rand() * 40, (rand() - 0.5) * 20, rand, '#b7bcc4', '#a1a7b0');
  }
  // Cloud streamers pulled long by the wind.
  const streamers = (y0: number, n: number, opacity: number) => {
    let out = '';
    for (let i = 0; i < n; i++) out += `<ellipse cx="${r1(-300 + rand() * 2200)}" cy="${r1(y0 + rand() * 60)}" rx="${r1(140 + rand() * 180)}" ry="${r1(7 + rand() * 7)}" fill="#ffffff" opacity="${opacity}"/>`;
    return out;
  };
  // Gusts streak across: the ambient touch.
  let gusts = '';
  for (let i = 0; i < 5; i++) {
    gusts += `<path class="bd-drift bd-gust" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.8" d="M0 0q60 -14 120 -2q40 8 70 -6" style="--x:-260px;--y:${r1(140 + rand() * 520)}px;--delay:${r1(-rand() * 24)}s;--dur:${r1(9 + rand() * 7)}s"/>`;
  }
  // Heather petals on the wind, with the gusts.
  let petals = '';
  for (let i = 0; i < 7; i++) {
    const k = 4 + rand() * 4;
    petals += `<path class="bd-drift bd-gust" fill="${['#e58fc2', '#f3b4d8', '#d070ae'][i % 3]}" d="M${r1(-k)} 0Q0 ${r1(-k)} ${r1(k)} 0Q0 ${r1(k)} ${r1(-k)} 0Z" style="--x:-60px;--y:${r1(120 + rand() * 640)}px;--delay:${r1(-rand() * 20)}s;--dur:${r1(9 + rand() * 9)}s"/>`;
  }
  const light = '#a9adb3';
  const dark = '#6a6f77';
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-peaks-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#6ea7e0"/><stop offset="0.2" stop-color="#a4c6e3"/><stop offset="0.45" stop-color="#d6e2e9"/><stop offset="0.75" stop-color="#e2e7ea"/><stop offset="1" stop-color="#e9ecee"/>
      </linearGradient>
      <linearGradient id="bd-peaks-haze" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e2e7ea" stop-opacity="0"/><stop offset="1" stop-color="#e2e7ea"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#bd-peaks-sky)"/>
    <g class="bd-layer" data-depth="0.08" data-drift="swim">
      ${streamers(240, 6, 0.55)}
    </g>
    <g class="bd-layer" data-depth="0.14">
      ${spires}
      <rect x="-400" y="540" width="2400" height="240" fill="url(#bd-peaks-haze)"/>
      <rect x="-400" y="776" width="2400" height="200" fill="#e2e7ea"/>
      ${streamers(580, 8, 0.8)}
    </g>
    <g class="bd-layer" data-depth="0.3">
      ${nearSpires}
      ${stack(520, 560, 900, 120, 4, '#b7bcc4', '#a1a7b0')}
      ${stack(1030, 520, 900, 130, -5, '#b7bcc4', '#a1a7b0')}${windmill(1025, 530, 0.72, 13)}
      <rect x="-400" y="700" width="2400" height="200" fill="url(#bd-peaks-haze)"/>
    </g>
    <g class="bd-layer" data-depth="0.45">
      ${arch(-10, 400, 430, 980, 92, 58, -0.6, light, dark)}
      ${bunting(330, 470, 700, 640, 60)}${stack(700, 640, 980, 110, 6, light, dark)}${windmill(706, 656, 1, 11)}
      <g transform="translate(1160 640)"><g data-live="1.1" class="bd-sway">${kiteShape()}</g></g>${stack(1160, 650, 980, 60, 3, light, dark)}
      ${heather(150, 434, 120, rand)}${nest(246, 436, 1.15)}
      ${stack(1240, 470, 980, 80, -6, light, dark)}${stack(1340, 390, 980, 96, 4, light, dark)}${stack(1440, 520, 980, 70, 8, light, dark)}
      ${heather(1342, 392, 56, rand)}${nest(1443, 518, 1)}
      <rect x="-400" y="780" width="2400" height="140" fill="url(#bd-peaks-haze)"/>
      ${streamers(830, 6, 0.9)}
    </g>
    <g data-drift="wind">${gusts}${petals}</g>
  </svg>`;
}

// ---------------------------------------------------------------------------
// Starfall: a far star system (render/starfall.ts): streams of glowing gas wound into a black hole, planets near and
// far, a green ocean world rising in the corner, an asteroid drifting by, shooting stars.

type StarPlanet = { base: string; shade: string; air: string; ring?: string[]; surface: (r: number, rand: () => number) => string };

/** An uneven round patch: land, lava rock, a cloud when it's `flat`. */
function starPatch(x: number, y: number, r: number, flat: number, rand: () => number): string {
  const waves = [2, 3, 5].map((n) => [n, rand() * 7, 0.34 / n] as const);
  const pts = Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2;
    const out = r * waves.reduce((sum, [n, at, size]) => sum + size * Math.sin(n * a + at), 1);
    return `${r1(x + Math.cos(a) * out)} ${r1(y + Math.sin(a) * out * flat)}`;
  });
  return `M${pts.join('L')}Z`;
}

/** Wavy bands, top to bottom. */
const starBands = (colors: string[]) => (r: number, rand: () => number) =>
  colors.map((color, i) => {
    const y = -r + (i * 2 * r) / colors.length;
    const a = rand() * 7;
    const top = Array.from({ length: 41 }, (_, k) => `${r1((k / 20 - 1) * r)} ${r1(i ? y + r * (0.045 * Math.sin(k * 0.24 + a) + 0.02 * Math.sin(k * 0.6 + a)) : -r)}`);
    return `<path fill="${color}" d="M${top.join('L')}L${r} ${r}H${-r}Z"/>`;
  }).join('');

/** Cracks that fork as they run, each color a thinner line over the last. */
const starCracks = (count: number, lines: [string, number][]) => (r: number, rand: () => number) => {
  let d = '';
  const grow = (x: number, y: number, a: number, left: number) => {
    d += `M${r1(x)} ${r1(y)}`;
    for (let i = 0; i < left; i++) {
      a += (rand() - 0.5) * 1.3;
      x += Math.cos(a) * r * 0.17;
      y += Math.sin(a) * r * 0.17;
      d += `L${r1(x)} ${r1(y)}`;
      if (left > 3 && rand() < 0.3) {
        grow(x, y, a + (rand() < 0.5 ? 0.9 : -0.9), left - 3);
        d += `M${r1(x)} ${r1(y)}`;
      }
    }
  };
  for (let i = 0; i < count; i++) grow((rand() * 2 - 1) * r * 0.8, (rand() * 2 - 1) * r * 0.8, rand() * 7, 7);
  return lines.map(([color, w]) => `<path fill="none" stroke="${color}" stroke-width="${r1(r * w)}" stroke-linejoin="round" stroke-linecap="round" d="${d}"/>`).join('');
};

const starCraters = (floor: string, rim: string) => (r: number, rand: () => number) => {
  let out = '';
  for (let i = 0; i < 9; i++) {
    const [x, y, c] = [(rand() * 2 - 1) * r * 0.8, (rand() * 2 - 1) * r * 0.8, r * (0.07 + rand() ** 2 * 0.16)];
    out += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(c * 1.2)}" fill="${rim}"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(c)}" fill="${floor}"/>`;
  }
  return out;
};

/** The levels' own planets (render/planets.ts), in the same colors. */
const STAR_PLANETS: Record<string, StarPlanet> = {
  giant: { base: '#f3b38a', shade: '#4a1f5e', air: '#ffc9a0', ring: ['#e8a07a', '#ffe0b0', '#f2b8c6', '#b48ad8'], surface: starBands(['#ffd9ac', '#f6a97c', '#ffe7c4', '#ec8a6e', '#fcc795', '#e0766e', '#c9647a']) },
  dusk: { base: '#8f7be0', shade: '#1d1550', air: '#b7a6ff', ring: ['#9fd8f0', '#d9c8ff'], surface: starBands(['#c9b8ff', '#8f7be0', '#a99af0', '#6a5cc8', '#8fb4ee', '#5546ac']) },
  lava: { base: '#5a2338', shade: '#220a24', air: '#ff8a4a', surface: starCracks(7, [['#ff5a2a66', 0.1], ['#ff7a35', 0.045], ['#ffd76a', 0.018]]) },
  ice: {
    base: '#a8ddf2', shade: '#254a94', air: '#d4f4ff',
    surface: (r, rand) =>
      `<path fill="#c8ecf8" d="${starPatch(-r * 0.3, 0, r * 0.4, 0.5, rand)}${starPatch(r * 0.4, r * 0.3, r * 0.3, 0.5, rand)}"/>${starCracks(3, [['#6fb4dc', 0.03]])(r, rand)}` +
      `<path fill="#ffffff" d="${starPatch(0, -r * 0.98, r * 0.62, 0.6, rand)}"/>`,
  },
  ocean: {
    base: '#2fb8a0', shade: '#0d3a66', air: '#a4ffdc',
    surface: (r, rand) => {
      const lands = [[-0.5, -0.42, 0.24], [0.02, -0.68, 0.2], [-0.12, -0.12, 0.27], [-0.72, 0.1, 0.2], [0.45, -0.35, 0.26], [-0.3, 0.45, 0.25], [0.4, 0.3, 0.3]];
      const seeds = lands.map(() => 1 + Math.floor(rand() * 900));
      const coast = (grown: number) => lands.map(([x, y, k], i) => starPatch(x * r, y * r, k * r * grown, 0.75, seeded(seeds[i]))).join('');
      let clouds = '';
      for (const [x, y, k] of [[-0.35, -0.62, 0.2], [0.2, -0.3, 0.16], [-0.62, -0.14, 0.15], [0, 0.2, 0.2], [0.5, 0, 0.18]]) clouds += starPatch(x * r, y * r, k * r, 0.2, rand);
      return `<path fill="#5ad8b4" d="${coast(1.25)}"/><path fill="#c8e070" d="${coast(1)}"/><path fill="#8cc255" d="${coast(0.6)}"/><path fill="#ffffff" fill-opacity="0.8" d="${clouds}"/>`;
    },
  },
  rose: { base: '#f29ab4', shade: '#582060', air: '#ffc4d6', surface: starCraters('#d9708f', '#ffbccd') },
  teal: { base: '#7fd8d0', shade: '#1a3f74', air: '#c4fff4', surface: starCraters('#4fb0b4', '#a8f0e4') },
};

/** A planet: its glow and far rings, the globe lit from the upper left with its shade in two steps, its near rings. */
function starPlanet(name: string, x: number, y: number, r: number): string {
  const { base, shade, air, ring, surface } = STAR_PLANETS[name];
  const id = `bd-star-${name}`;
  // The whole ring behind the globe, its near half again before it, so no seam shows at the ends.
  const rings = (near: boolean) => {
    const wide = (r * 0.72) / (ring?.length ?? 1);
    const arcs = (ring ?? []).map((color, i) => {
      const out = r1(r * 1.32 + wide * (i + 0.5));
      return `<path stroke="${color}" d="M${-out} 0A${out} ${r1(out * 0.26)} 0 0 0 ${out} 0${near ? '' : `A${out} ${r1(out * 0.26)} 0 0 0 ${-out} 0Z`}"/>`;
    });
    return ring ? `<g transform="rotate(-17)" fill="none" stroke-width="${r1(wide * 0.8)}">${arcs.join('')}</g>` : '';
  };
  const dusk = (at: number, size: number, strength: number) =>
    `<path fill="${shade}" fill-opacity="${strength}" fill-rule="evenodd" d="M${-3 * r} ${-3 * r}H${3 * r}V${3 * r}H${-3 * r}ZM${r1(-r * at - r * size)} ${r1(-r * at)}a${r1(r * size)} ${r1(r * size)} 0 1 0 ${r1(2 * r * size)} 0a${r1(r * size)} ${r1(r * size)} 0 1 0 ${r1(-2 * r * size)} 0Z"/>`;
  return `<g transform="translate(${x} ${y})">
    <defs><radialGradient id="${id}-air"><stop offset="0.72" stop-color="${air}" stop-opacity="0.45"/><stop offset="0.82" stop-color="${air}" stop-opacity="0.16"/><stop offset="1" stop-color="${air}" stop-opacity="0"/></radialGradient><clipPath id="${id}-disc"><circle r="${r}"/></clipPath></defs>
    <circle r="${r1(r * 1.36)}" fill="url(#${id}-air)"/>${rings(false)}
    <g clip-path="url(#${id}-disc)"><circle r="${r}" fill="${base}"/>${surface(r, seeded(name.length * 31 + 5))}${dusk(0.42, 1.24, 0.5)}${dusk(0.72, 1.24, 0.6)}<circle r="${r}" fill="none" stroke="${air}" stroke-opacity="0.55" stroke-width="${r1(r * 0.05)}"/></g>
    ${rings(true)}</g>`;
}

/** A stream of gas along `spine` ([x, y, half its width]), in layers, each narrower and brighter than the one under it. */
function starGas(spine: [number, number, number][], colors: string[], rand: () => number): string {
  const n = 140;
  const at = (t: number) => {
    const s = t * (spine.length - 1);
    const i = Math.min(Math.floor(s), spine.length - 2);
    const f = s - i;
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((k) => spine[Math.max(0, Math.min(k, spine.length - 1))]);
    return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3));
  };
  const waves = [0, 1].map(() => [1.6, 3.1, 5.3, 8.7].map((k) => [k, rand() * 7, 0.5 / k ** 0.75] as const));
  return colors.map((color, layer) => {
    const share = [1, 0.62, 0.33, 0.13][layer];
    const edge = (side: 0 | 1) => Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const [x, y, w] = at(t);
      const [x2, y2] = at(Math.min(t + 0.01, 1));
      const [x0, y0] = at(Math.max(t - 0.01, 0));
      const long = Math.hypot(x2 - x0, y2 - y0) || 1;
      const rough = waves[side].reduce((sum, [k, a, size]) => sum + size * Math.sin(k * t * 6.3 + a + layer * 0.5), 1);
      const out = w * share * Math.max(rough, 0.05) * (side ? 1 : -1);
      return `${r1(x - ((y2 - y0) / long) * out)} ${r1(y + ((x2 - x0) / long) * out)}`;
    });
    return `<path fill="${color}" fill-opacity="${[0.6, 0.62, 0.7, 0.75][layer]}" d="M${edge(0).join('L')}L${edge(1).reverse().join('L')}Z"/>`;
  }).join('');
}

/** The gas round the black hole: many thin arms, each wound tighter toward the middle, turning slowly. */
function starSwirl(R: number, rand: () => number): string {
  let out = '';
  for (const [color, count, wide, reach] of [['#4d2280', 6, 0.5, 1.15], ['#7a2f8c', 8, 0.24, 1.05], ['#b8438a', 8, 0.15, 0.92], ['#e8697f', 7, 0.1, 0.76], ['#ffa86e', 7, 0.075, 0.62], ['#ffe0b0', 5, 0.04, 0.5]] as const) {
    for (let n = 0; n < count; n++) {
      const start = ((n + rand() * 0.7) / count) * Math.PI * 2;
      const far = R * reach * (0.8 + rand() * 0.35);
      const thick = wide * (0.6 + rand() * 0.8);
      const edge = (side: number) => Array.from({ length: 49 }, (_, i) => {
        const t = i / 48;
        const r = far * (1 - t) + R * 0.12 * t;
        const a = start + 2.7 * Math.log(R / r) + side * thick * Math.sin(Math.PI * t ** 0.7);
        return `${r1(Math.cos(a) * r)} ${r1(Math.sin(a) * r)}`;
      });
      out += `<path fill="${color}" fill-opacity="0.6" d="M${edge(1).join('L')}L${edge(-1).reverse().join('L')}Z"/>`;
    }
  }
  return out;
}

/** The black hole: a tilted disc of light, its far half behind the dark heart and its near half before it. */
function starHole(R: number): string {
  const h = R * 0.17;
  const disc = (sweep: 0 | 1) => [['#c8407f', 3.1, 0.55], ['#ff9a4c', 2.5, 0.85], ['#ffe9bc', 1.85, 1]].map(([color, out, o]) => {
    const [a, b] = [h * +out, h * +out * 0.27];
    const inner = h * 1.42;
    return `<path fill="${color}" fill-opacity="${o}" d="M${r1(-a)} 0A${r1(a)} ${r1(b)} 0 0 ${sweep} ${r1(a)} 0H${r1(inner)}A${r1(inner)} ${r1(inner * 0.27)} 0 0 ${1 - sweep} ${r1(-inner)} 0Z"/>`;
  }).join('');
  return `<circle r="${r1(R * 0.5)}" fill="url(#bd-star-heat)"/>
    <g transform="rotate(-20)">${disc(1)}<circle r="${r1(h * 1.16)}" fill="#ffd9a0"/><circle r="${r1(h)}" fill="#05020e"/>${disc(0)}</g>`;
}

/** The asteroid: a lumpy rock, lit from the upper left, craters in it and chunks trailing behind. */
function starAsteroid(k: number): string {
  const crater = (x: number, y: number, r: number) =>
    `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r1(r * 0.82)}" fill="#d9bba8"/><ellipse cx="${x + r * 0.08}" cy="${y + r * 0.1}" rx="${r1(r * 0.8)}" ry="${r1(r * 0.64)}" fill="#6d5260"/>`;
  return `<g transform="scale(${k})"><path fill="#b0917f" d="M-52 -8L-40 -32L-12 -42L20 -38L46 -20L54 6L40 30L10 40L-24 36L-46 18Z"/>
    <path fill="#7f6166" d="M54 6L40 30L10 40L-24 36L-46 18L-20 22L14 20L38 4L46 -20Z"/><path fill="#cdae98" d="M-52 -8L-40 -32L-12 -42L20 -38L-4 -30L-30 -20Z"/>
    ${crater(-20, -10, 13)}${crater(16, -18, 9)}${crater(14, 10, 11)}${crater(-8, 22, 6)}${crater(36, -4, 6)}
    <g fill="#9a7c74"><path d="M-84 -20l12 -6 8 8 -6 10 -12 -2z"/><path d="M-104 6l8 -3 4 6 -6 5z"/><path d="M-78 24l7 -4 6 5 -5 6z"/><path d="M-126 -10l5 -3 4 4 -4 4z"/></g></g>`;
}

function starfallBackdrop(): string {
  const rand = seeded(21);
  let stars = '';
  for (let i = 0; i < 190; i++) {
    const big = rand() < 0.12;
    const color = ['#eef0ff', '#eef0ff', '#ffe3b8', '#ffc4d6', '#b8f0ff'][Math.floor(rand() * 5)];
    stars += `<circle fill="${color}" cx="${r1(-400 + rand() * 2400)}" cy="${r1(rand() * 900)}" r="${r1(big ? 1.8 + rand() * 1.2 : 0.7 + rand() * 0.9)}" opacity="${r1(0.4 + rand() * 0.6)}"/>`;
  }
  // The biggest ones, four-pointed.
  for (const [x, y, k, color] of [[655, 235, 11, '#ffe3b8'], [905, 95, 9, '#ffffff'], [215, 420, 10, '#b8f0ff'], [1395, 420, 12, '#ffc4d6'], [760, 700, 9, '#b8f0ff'], [1130, 610, 10, '#ffe3b8'], [360, 640, 8, '#ffffff'], [60, 110, 9, '#ffc4d6'], [1530, 90, 10, '#b8f0ff']] as const)
    stars += `<path fill="${color}" d="M${x} ${y - k}Q${x + 1} ${y - 1} ${x + k} ${y}Q${x + 1} ${y + 1} ${x} ${y + k}Q${x - 1} ${y + 1} ${x - k} ${y}Q${x - 1} ${y - 1} ${x} ${y - k}Z"/>`;
  const [hx, hy] = [1170, 225];
  // Rose and gold above, as under the levels' ground floor; teal below, as over their ceiling.
  const warm = ['#3b1f72', '#7a2f8c', '#d4547f', '#ffa86e'];
  const gas =
    starGas([[-460, 180, 150], [-80, 380, 170], [220, 330, 120], [520, 440, 105], [800, 350, 85], [1010, 390, 55], [hx - 20, hy + 90, 22]], warm, rand) +
    starGas([[2060, 260, 170], [1720, 480, 150], [1480, 310, 100], [1330, 390, 50], [hx + 70, hy + 60, 18]], warm, rand);
  const cool = starGas([[-460, 800, 150], [40, 860, 120], [420, 770, 120], [820, 880, 110], [1240, 800, 120], [2060, 820, 170]], ['#163a7c', '#1c6a9e', '#35b3b4', '#a6f0d0'], rand);
  let falling = '';
  for (const [x, y, delay, dur] of [[0, 0, -3, 11], [520, -40, -7, 13], [900, 40, -1.5, 9], [1180, -60, -5, 12], [260, 60, -9, 14]]) {
    falling += `<g data-drift="shoot" class="bd-drift bd-shoot" style="--x:${200 + x}px;--y:${80 + y}px;--delay:${delay}s;--dur:${dur}s">
      <path d="M0 0L-120 -40" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.9"/>
    </g>`;
  }
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-star-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1a1147"/><stop offset="0.55" stop-color="#17134a"/><stop offset="1" stop-color="#0a1a48"/>
      </linearGradient>
      <radialGradient id="bd-star-pull"><stop offset="0.3" stop-color="#a03c94" stop-opacity="0.75"/><stop offset="1" stop-color="#5a2784" stop-opacity="0"/></radialGradient>
      <radialGradient id="bd-star-heat"><stop offset="0.25" stop-color="#ffb070" stop-opacity="0.9"/><stop offset="1" stop-color="#ff7a6a" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#bd-star-sky)"/>
    <g class="bd-layer" data-depth="0.03">${gas}${cool}</g>
    <g class="bd-layer" data-depth="0.05">${stars}</g>
    <g class="bd-layer" data-depth="0.08"><g transform="translate(${hx} ${hy})"><circle r="250" fill="url(#bd-star-pull)"/><g data-live="1.6" class="bd-spin" style="--dur:80s">${starSwirl(200, rand)}</g></g></g>
    <g class="bd-layer" data-depth="0.08"><g transform="translate(${hx} ${hy})">${starHole(200)}</g></g>
    <g class="bd-layer" data-depth="0.12">${starPlanet('dusk', 760, 128, 34)}${starPlanet('teal', 610, 92, 15)}${starPlanet('ice', 560, 760, 46)}${starPlanet('rose', 1010, 705, 24)}</g>
    <g class="bd-layer" data-depth="0.18">${starPlanet('giant', 360, 190, 104)}</g>
    <g class="bd-layer" data-depth="0.24"><g data-live="2 0.24" class="bd-drift bd-swim" style="--x:-420px;--y:470px;--dur:75s;--delay:-14s">${starAsteroid(0.9)}</g></g>
    <g class="bd-layer" data-depth="0.32">${starPlanet('lava', 130, 690, 135)}</g>
    <g class="bd-layer" data-depth="0.42">${starPlanet('ocean', 1470, 760, 250)}${starPlanet('rose', 1165, 800, 20).replace(/bd-star-rose/g, 'bd-star-moon')}</g>
    ${falling}
  </svg>`;
}

// ---------------------------------------------------------------------------
// Toybox: a playroom's wallpaper dissolving into a violet-and-coral sunset, a sea of toys with the lit-up toy fair in it,
// brick towers with tops on them, the train on its raised track (render/toybox.ts, fairground.ts, toys.ts).

/** A color part of the way toward another, for toys sinking into the haze. */
function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** The coral the toys sink into, and the fair's lamplight. */
const TOY_HAZE = '#f0ab9c';
const TOY_LAMP = '#ffe09a';
const TOY = { red: '#d8443c', blue: '#2f7ed0', yellow: '#f4bd2c', green: '#3bab68', orange: '#ee8a32', purple: '#8d62c4', ivory: '#f0e6cf' };
const TOY_COLORS = [TOY.red, TOY.blue, TOY.yellow, TOY.green, TOY.orange, TOY.purple];

/** A building-set brick, bottom-left at (x, y): rounded, pegs on top, a shaded underside. */
function toyBrick(x: number, y: number, w: number, h: number, color: string, shade: string): string {
  const pegs = Math.max(1, Math.round(w / (h * 0.9)));
  const pw = Math.min(h * 0.42, (w / pegs) * 0.55);
  let out = '';
  for (let i = 0; i < pegs; i++) {
    const px = x + (w / pegs) * (i + 0.5);
    out += `<rect x="${r1(px - pw / 2)}" y="${r1(y - h - pw * 0.45)}" width="${r1(pw)}" height="${r1(pw * 0.6)}" rx="${r1(pw * 0.15)}"/>`;
  }
  return `<g fill="${color}">${out}<rect x="${r1(x)}" y="${r1(y - h)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(h * 0.14)}"/></g>` +
    `<rect fill="${shade}" x="${r1(x)}" y="${r1(y - h * 0.28)}" width="${r1(w)}" height="${r1(h * 0.28)}" rx="${r1(h * 0.1)}"/>`;
}

/** A tower of bricks stacked a little off true under a pointed roof, base centered at (x, y). */
function toyTower(x: number, y: number, k: number, haze: number, rand: () => number): string {
  let out = '';
  let top = y;
  const n = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const c = TOY_COLORS[Math.floor(rand() * TOY_COLORS.length)];
    const w = (54 - i * 3) * k;
    const off = (rand() - 0.5) * 8 * k;
    out += toyBrick(x - w / 2 + off, top, w, 22 * k, mix(c, TOY_HAZE, haze), mix(mix(c, '#000000', 0.25), TOY_HAZE, haze));
    top -= 24 * k;
  }
  const roof = mix(TOY.red, TOY_HAZE, haze);
  out += `<path fill="${roof}" d="M${r1(x - 30 * k)} ${r1(top + 4 * k)}L${r1(x)} ${r1(top - 34 * k)}L${r1(x + 30 * k)} ${r1(top + 4 * k)}Z"/>`;
  return out;
}

/** The stacking toy: a base, rings narrowing upward, a ball on top. */
function ringStack(x: number, y: number, k: number, haze: number): string {
  const rings = [TOY.red, TOY.orange, TOY.yellow, TOY.green, TOY.blue];
  let out = `<rect fill="${mix(TOY.ivory, TOY_HAZE, haze)}" x="${r1(x - 40 * k)}" y="${r1(y - 12 * k)}" width="${r1(80 * k)}" height="${r1(12 * k)}" rx="${r1(5 * k)}"/>`;
  let top = y - 12 * k;
  rings.forEach((c, i) => {
    const w = (70 - i * 10) * k;
    out += `<rect fill="${mix(c, TOY_HAZE, haze)}" x="${r1(x - w / 2)}" y="${r1(top - 18 * k)}" width="${r1(w)}" height="${r1(18 * k)}" rx="${r1(9 * k)}"/>`;
    top -= 18 * k;
  });
  return out + `<circle fill="${mix(TOY.purple, TOY_HAZE, haze)}" cx="${r1(x)}" cy="${r1(top - 10 * k)}" r="${r1(12 * k)}"/>`;
}

/** A spinning top resting on its point at (x, y): painted wedges around its rim, a handle above. */
function spinTop(x: number, y: number, k: number, haze: number): string {
  const h = (c: string) => mix(c, TOY_HAZE, haze);
  const w = 34 * k;
  const cy = y - 30 * k;
  let wedges = '';
  TOY_COLORS.forEach((c, i) => {
    const x0 = x - w + (2 * w * i) / 6;
    wedges += `<path fill="${h(c)}" d="M${r1(x0)} ${r1(cy)}L${r1(x0 + (2 * w) / 6)} ${r1(cy)}L${r1(x + (x0 + w / 6 - x) * 0.3)} ${r1(y - 4 * k)}Z"/>`;
  });
  return `<rect fill="${h(TOY.ivory)}" x="${r1(x - 3 * k)}" y="${r1(cy - 22 * k)}" width="${r1(6 * k)}" height="${r1(22 * k)}" rx="${r1(3 * k)}"/>` +
    `<ellipse fill="${h(TOY.ivory)}" cx="${r1(x)}" cy="${r1(cy)}" rx="${r1(w)}" ry="${r1(7 * k)}"/>${wedges}` +
    `<path fill="${h('#5a4a5e')}" d="M${r1(x - 4 * k)} ${r1(y - 5 * k)}L${r1(x)} ${r1(y)}L${r1(x + 4 * k)} ${r1(y - 5 * k)}Z"/>`;
}

/** The little train: an engine with a chimney and three cars on a raised track, facing +x. */
function toyTrain(k: number, haze: number): string {
  const h = (c: string) => mix(c, TOY_HAZE, haze);
  const wheel = h('#2c2a33');
  let out = '';
  const cars = [TOY.yellow, TOY.green, TOY.blue];
  // Steam trailing back over the cars, and the headlamp's glow.
  [[36, -66, 7], [22, -78, 9], [2, -88, 11], [-24, -95, 12], [-54, -99, 9]].forEach(([x, y, r], i) => {
    out += `<circle fill="#fff4ee" opacity="${r1(0.85 - i * 0.14)}" cx="${r1(x * k)}" cy="${r1(y * k)}" r="${r1(r * k)}"/>`;
  });
  out += `<circle fill="url(#bd-toy-glow)" cx="${r1(64 * k)}" cy="${r1(-22 * k)}" r="${r1(34 * k)}"/>`;
  cars.forEach((c, i) => {
    const x = -(i + 1) * 62 * k;
    out += `<rect fill="${h(c)}" x="${r1(x)}" y="${r1(-30 * k)}" width="${r1(54 * k)}" height="${r1(24 * k)}" rx="${r1(5 * k)}"/>`;
    out += `<circle fill="${wheel}" cx="${r1(x + 12 * k)}" cy="${r1(-6 * k)}" r="${r1(6 * k)}"/><circle fill="${wheel}" cx="${r1(x + 42 * k)}" cy="${r1(-6 * k)}" r="${r1(6 * k)}"/>`;
  });
  out += `<rect fill="${h(TOY.red)}" x="0" y="${r1(-34 * k)}" width="${r1(60 * k)}" height="${r1(28 * k)}" rx="${r1(6 * k)}"/>`;
  out += `<rect fill="${h(TOY.blue)}" x="${r1(4 * k)}" y="${r1(-56 * k)}" width="${r1(24 * k)}" height="${r1(24 * k)}" rx="${r1(4 * k)}"/>`;
  out += `<rect fill="${h('#2c2a33')}" x="${r1(40 * k)}" y="${r1(-50 * k)}" width="${r1(9 * k)}" height="${r1(18 * k)}" rx="${r1(2 * k)}"/>`;
  out += `<circle fill="${wheel}" cx="${r1(14 * k)}" cy="${r1(-6 * k)}" r="${r1(7 * k)}"/><circle fill="${wheel}" cx="${r1(46 * k)}" cy="${r1(-6 * k)}" r="${r1(7 * k)}"/>`;
  return out;
}

const shaded = (c: string, haze: number, dark = 0.25) => mix(mix(c, '#3a1c4a', dark), TOY_HAZE, haze);

/** A bulb: a soft glow with a bright heart. */
const bulb = (x: number, y: number, k = 1) => `<circle fill="url(#bd-toy-glow)" cx="${r1(x)}" cy="${r1(y)}" r="${r1(11 * k)}"/><circle fill="#fff3cf" cx="${r1(x)}" cy="${r1(y)}" r="${r1(2.7 * k)}"/>`;

/** The Ferris wheel, its hub at (x, y): legs, what turns round it, and each cabin on a way of its own, hanging straight down. */
function ferrisWheel(x: number, y: number, R: number, haze: number, foot: number): string {
  const h = (c: string) => mix(c, TOY_HAZE, haze);
  const seconds = 64;
  const leg = (side: number, c: string, dx: number) => `<path stroke="${c}" stroke-width="13" stroke-linecap="round" d="M${dx} 0L${dx + side * R * 0.62} ${foot - y}"/>`;
  let turning = `<g fill="none"><circle r="${R}" stroke="${shaded(TOY.red, haze)}" stroke-width="12"/><circle r="${R}" stroke="${h(TOY.red)}" stroke-width="7"/><circle r="${r1(R * 0.6)}" stroke="${h(TOY.yellow)}" stroke-width="5"/></g>`;
  let bulbs = '';
  let cabins = '';
  const colors = [TOY.red, TOY.yellow, TOY.green, TOY.blue, TOY.orange, TOY.purple, TOY.ivory, '#e978a5'];
  colors.forEach((c, i) => {
    const a = (i / 8) * Math.PI * 2;
    const [cx, cy] = [Math.cos(a) * R, Math.sin(a) * R];
    turning += `<path stroke="${h(TOY.ivory)}" stroke-width="4" d="M0 0L${r1(cx)} ${r1(cy)}"/>`;
    cabins += `<g data-live="1.4" class="bd-orbit" style="--from:${i * 45}deg;--r:${R}px;--dur:${seconds}s">
      <path stroke="${h(TOY.ivory)}" stroke-width="2.5" d="M-13 10V28M13 10V28"/><path fill="${h(c)}" d="M-20 12L0 -5L20 12Z"/><path fill="${h(c)}" d="M-18 24H18L14 42Q0 46 -14 42Z"/><path fill="${shaded(c, haze)}" d="M-16 33H16L14 42Q0 46 -14 42Z"/></g>`;
  });
  for (let i = 0; i < 32; i++) bulbs += bulb(Math.cos(((i + 0.5) / 32) * Math.PI * 2) * R, Math.sin(((i + 0.5) / 32) * Math.PI * 2) * R, 0.9);
  return `<g transform="translate(${x} ${y})">${leg(-1, shaded(TOY.red, haze), 8)}${leg(1, shaded(TOY.red, haze), 8)}</g>
    <g transform="translate(${x} ${y})"><g data-live="1.4" class="bd-spin" style="--dur:${seconds}s">${turning}${bulbs}</g></g>
    <g transform="translate(${x} ${y})">${leg(-1, h(TOY.red), -6)}${leg(1, h(TOY.red), -6)}<circle r="15" fill="${h(TOY.yellow)}"/><circle r="7" fill="${h(TOY.orange)}"/></g>
    <g transform="translate(${x} ${y})">${cabins}</g>`;
}

/** A painted wooden horse facing +x, its saddle at the origin. */
function toyHorse(coat: string, haze: number): string {
  const h = (c: string) => mix(c, TOY_HAZE, haze);
  return `<g stroke="${shaded(coat, haze, 0.2)}" stroke-width="5" stroke-linecap="round"><path d="M14 10L27 22"/><path d="M-14 10L-27 21"/></g>
    <path fill="${h('#8a4a35')}" d="M-20 0Q-34 2 -33 16Q-25 12 -19 6Z"/>
    <g stroke="${h(coat)}" stroke-width="5.5" stroke-linecap="round"><path d="M12 10L18 25"/><path d="M-12 10L-19 24"/></g>
    <path fill="${h(coat)}" d="M-21 0Q-20 -9 -8 -8L8 -9Q14 -14 17 -25L19 -32L24 -27Q34 -23 36 -15Q32 -11 26 -15Q24 -4 20 6Q14 14 0 13Q-19 14 -21 0Z"/>
    <path fill="${h('#8a4a35')}" d="M19 -30Q8 -24 6 -9L12 -10Q14 -18 21 -26Z"/>
    <path fill="${h(TOY.red)}" d="M-9 -9H6Q8 2 -2 4Q-11 2 -9 -9Z"/><circle fill="#2c2a33" cx="26" cy="-22" r="1.7"/>`;
}

/** The carousel, the middle of its floor at (x, y): horses go across the front of it, narrow as they come round each side. */
function carousel(x: number, y: number, k: number, haze: number): string {
  const h = (c: string) => mix(c, TOY_HAZE, haze);
  const [w, top] = [150, -190];
  let canopy = '';
  let skirt = '';
  let bulbs = '';
  const n = 10;
  // Stripes narrower toward the sides, as on a round roof.
  const edge = (i: number) => -Math.cos((i / n) * Math.PI) * w;
  for (let i = 0; i < n; i++) {
    const [a, b] = [edge(i), edge(i + 1)];
    canopy += `<path fill="${h(i % 2 ? TOY.ivory : TOY.red)}" d="M${r1(a * 0.07)} ${top - 82}L${r1(a)} ${top}L${r1(b)} ${top}L${r1(b * 0.07)} ${top - 82}Z"/>`;
    skirt += `<path fill="${h(i % 2 ? TOY.yellow : TOY.blue)}" d="M${r1(a)} ${top}H${r1(b)}V${top + 16}Q${r1((a + b) / 2)} ${top + 30} ${r1(a)} ${top + 16}Z"/>`;
    bulbs += bulb((a + b) / 2, top + 1);
  }
  const horses = [[0.03, '#fbf1e4'], [0.35, '#f7cf7a'], [0.67, '#a9c8ee']] as const;
  return `<g transform="translate(${x} ${y}) scale(${k})">
      <path fill="${shaded(TOY.blue, haze)}" d="M${-w} 0H${w}L${w - 8} 60H${8 - w}Z"/><ellipse fill="${h(TOY.blue)}" rx="${w}" ry="20"/><ellipse fill="${h(TOY.ivory)}" cy="-5" rx="${w - 8}" ry="16"/>
      <rect fill="${mix('#8a4c86', TOY_HAZE, haze + 0.15)}" x="-118" y="${top}" width="236" height="${-top - 12}"/>
      <rect fill="${h(TOY.yellow)}" x="-34" y="${top}" width="68" height="${-top - 6}"/><rect fill="${h(TOY.purple)}" x="-34" y="-120" width="68" height="34"/><circle fill="${TOY_LAMP}" cy="-103" r="9"/>
      <ellipse fill="url(#bd-toy-glow)" cy="-90" rx="150" ry="90" opacity="0.7"/></g>
    ${horses.map(([at, coat], i) => `<g transform="translate(${x} ${y}) scale(${k})"><g data-live="1 ${at}" class="bd-ride" style="--dur:22s;--delay:${r1(-at * 22)}s"><path stroke="${h(TOY.yellow)}" stroke-width="4" d="M0 ${top}V-8"/><g transform="translate(0 ${[-62, -78, -68][i]})">${toyHorse(coat, haze)}</g></g></g>`).join('')}
    <g transform="translate(${x} ${y}) scale(${k})">${canopy}${skirt}<circle fill="${h(TOY.yellow)}" cy="${top - 88}" r="13"/>${bulbs}</g>`;
}

/** The castle over its little town, a light in every window, the middle of its foot at (x, y). */
function toyCastle(x: number, y: number, k: number, haze: number): string {
  const h = (c: string) => mix(c, TOY_HAZE, haze);
  const [wall, pale] = ['#f0dcd4', '#fbeee0'];
  const lit = (px: number, py: number, w = 9, tall = 17) => `<ellipse fill="url(#bd-toy-glow)" cx="${px}" cy="${py}" rx="${w * 2.4}" ry="${tall * 1.7}"/><path fill="${TOY_LAMP}" d="M${px - w / 2} ${py + tall / 2}V${py - tall / 4}A${w / 2} ${w / 2} 0 0 1 ${px + w / 2} ${py - tall / 4}V${py + tall / 2}Z"/>`;
  const tower = (tx: number, w: number, tall: number, roof: string) => `<rect fill="${h(pale)}" x="${tx - w / 2}" y="${-tall}" width="${w}" height="${tall + 40}"/><rect fill="${shaded(wall, haze, 0.18)}" x="${tx + w * 0.2}" y="${-tall}" width="${w * 0.3}" height="${tall + 40}"/>
    <rect fill="${h(TOY.yellow)}" x="${tx - w * 0.58}" y="${-tall - 5}" width="${w * 1.16}" height="10" rx="3"/><path fill="${h(roof)}" d="M${tx - w * 0.66} ${-tall - 5}L${tx} ${-tall - w * 1.5}L${tx + w * 0.66} ${-tall - 5}Z"/><path fill="${shaded(roof, haze)}" d="M${tx + w * 0.2} ${-tall - 5}L${tx} ${-tall - w * 1.5}L${tx + w * 0.66} ${-tall - 5}Z"/>
    <path stroke="${h(TOY.ivory)}" stroke-width="2.5" d="M${tx} ${-tall - w * 1.45}v-24"/><path fill="${h(TOY.yellow)}" d="M${tx} ${-tall - w * 1.45 - 24}l19 6l-19 7Z"/>${lit(tx - 3, -tall + 34)}${lit(tx - 3, -tall + 76)}`;
  const crenels = (from: number, to: number, cy: number, c: string) => {
    let d = '';
    for (let cx = from; cx < to; cx += 22) d += `M${cx} ${cy}h13v-13h-13Z`;
    return `<path fill="${c}" d="${d}"/>`;
  };
  const colors = [TOY.blue, TOY.yellow, TOY.green, TOY.orange, TOY.red, TOY.purple, TOY.ivory];
  const roofs = [TOY.red, TOY.blue, TOY.purple];
  let town = '';
  [[-190, 44, 58], [-134, 50, 74], [134, 48, 70], [188, 46, 56], [-98, 42, 44], [98, 44, 46]].forEach(([hx, w, tall], i) => {
    town += `<rect fill="${h(colors[i])}" x="${hx - w / 2}" y="${-tall}" width="${w}" height="${tall + 50}"/><path fill="${h(roofs[i % 3])}" d="M${hx - w * 0.64} ${-tall + 2}L${hx} ${-tall - 26}L${hx + w * 0.64} ${-tall + 2}Z"/>${lit(hx - 10, -tall + 20, 8, 12)}${lit(hx + 10, -tall + 20, 8, 12)}`;
  });
  return `<g transform="translate(${x} ${y}) scale(${k})">
    ${tower(0, 66, 268, TOY.red)}
    <rect fill="${h(wall)}" x="-62" y="-176" width="124" height="180"/>${crenels(-62, 60, -175, h(wall))}${lit(-32, -142, 13, 24)}${lit(0, -142, 13, 24)}${lit(32, -142, 13, 24)}
    <rect fill="${h(pale)}" x="-116" y="-104" width="232" height="150"/>${crenels(-94, 90, -103, h(pale))}
    ${tower(-116, 52, 168, TOY.blue)}${tower(116, 52, 168, TOY.blue)}
    <path fill="${h(TOY.orange)}" d="M-34 40V-46A34 34 0 0 1 34 -46V40Z"/><path fill="${TOY_LAMP}" d="M-22 40V-42A22 22 0 0 1 22 -42V40Z"/><circle fill="url(#bd-toy-glow)" cy="-30" r="72"/>
    ${town}</g>`;
}

/** A jack sprung out of its box, swaying on its spring; the box's foot at (x, y). */
function jackInTheBox(x: number, y: number, k: number, haze: number): string {
  const h = (c: string) => mix(c, TOY_HAZE, haze);
  let coils = '';
  for (let i = 0; i < 6; i++) coils += `<rect fill="${h(i % 2 ? TOY.yellow : TOY.green)}" x="-16" y="${-14 - i * 10}" width="32" height="8" rx="4"/>`;
  return `<g transform="translate(${x} ${y}) scale(${k})"><path fill="${shaded(TOY.yellow, haze)}" d="M-34 -62L-44 -118L32 -128L34 -62Z"/></g>
    <g transform="translate(${x} ${y - 58 * k}) scale(${k})"><g data-live="1" class="bd-sway" style="transform-origin:50% 100%">${coils}
      <path fill="${h(TOY.purple)}" d="M-32 -66Q0 -88 32 -66L22 -80H-22Z"/><circle fill="${h('#f6d3b4')}" cy="-98" r="23"/>
      <path fill="${h(TOY.blue)}" d="M-23 -104Q-30 -138 -56 -128Q-38 -122 -28 -98Z"/><path fill="${h(TOY.green)}" d="M23 -104Q30 -138 56 -128Q38 -122 28 -98Z"/><path fill="${h(TOY.red)}" d="M-24 -103Q-16 -130 2 -156Q18 -130 24 -103Q0 -113 -24 -103Z"/>
      <g fill="${h(TOY.ivory)}"><circle cx="-57" cy="-127" r="5"/><circle cx="57" cy="-127" r="5"/><circle cx="2" cy="-157" r="5"/></g>
      <circle fill="${h(TOY.red)}" cy="-95" r="5.5"/><circle fill="#2c2a33" cx="-9" cy="-101" r="2.8"/><circle fill="#2c2a33" cx="9" cy="-101" r="2.8"/></g></g>
    <g transform="translate(${x} ${y}) scale(${k})"><rect fill="${h(TOY.red)}" x="-36" y="-64" width="72" height="66" rx="5"/><rect fill="${shaded(TOY.red, haze)}" x="-36" y="-14" width="72" height="16" rx="5"/><circle fill="${h(TOY.yellow)}" cy="-34" r="17"/><circle fill="${h(TOY.orange)}" cy="-34" r="8"/></g>`;
}

/** The rocking horse, rocking; its rockers' foot at (x, y). */
function rockingHorse(x: number, y: number, k: number, haze: number): string {
  const h = (c: string) => mix(c, TOY_HAZE, haze);
  return `<g transform="translate(${x} ${y}) scale(${k})"><g data-live="1" class="bd-sway" style="transform-origin:50% 100%">
    <g transform="translate(0 -34)">${toyHorse('#fbf1e4', haze)}</g><path fill="none" stroke="${h(TOY.blue)}" stroke-width="6" stroke-linecap="round" d="M-44 -16Q0 10 44 -16"/><path stroke="${h(TOY.yellow)}" stroke-width="4" stroke-linecap="round" d="M-20 -9V-4M20 -9V-4"/></g></g>`;
}

/** A toy hot-air balloon in stripes, round its own middle. */
function toyBalloon(a: string, b: string, haze: number): string {
  const h = (c: string) => mix(c, TOY_HAZE, haze);
  const gore = (w: number, c: string) => `<path fill="${c}" d="M0 -62C${w * 1.35} -62 ${w * 1.35} 10 ${w * 0.22} 50H${-w * 0.22}C${-w * 1.35} 10 ${-w * 1.35} -62 0 -62Z"/>`;
  return `<path stroke="${h(TOY.ivory)}" stroke-width="2" d="M-10 48L-8 70M10 48L8 70"/>${gore(48, h(a))}${gore(35, h(b))}${gore(21, h(a))}${gore(8, h(b))}<rect fill="${h('#a8683a')}" x="-11" y="69" width="22" height="16" rx="3"/>`;
}

/** Loose toys lying in drifts: bricks, rings, balls and cones, hazier the farther up the picture they lie. */
function looseToys(count: number, x0: number, x1: number, y0: (x: number) => number, y1: number, small: number, near: number, seed: number): string {
  const rand = seeded(seed);
  const spots = Array.from({ length: count }, (_, i) => {
    const x = x0 + ((i * 0.618034) % 1) * (x1 - x0);
    return { x, t: rand() };
  }).sort((a, b) => a.t - b.t);
  return spots
    .map(({ x, t }) => {
      const y = y0(x) + 8 + t * (y1 - y0(x));
      const [k, haze] = [small + t * near, 0.36 - t * 0.26];
      const c = TOY_COLORS[Math.floor(rand() * 6)];
      const [f, d] = [mix(c, TOY_HAZE, haze), shaded(c, haze)];
      const kind = rand();
      const body =
        kind < 0.55
          ? toyBrick(-32, 16, 64, 30, f, d)
          : kind < 0.72
            ? `<circle fill="${d}" r="19"/><circle fill="${f}" cx="-1.500" cy="-2" r="17"/><circle fill="#fff" opacity="0.55" cx="-7" cy="-8" r="4"/>`
            : kind < 0.88
              ? `<ellipse fill="none" stroke="${d}" stroke-width="12" rx="20" ry="14" cy="2"/><ellipse fill="none" stroke="${f}" stroke-width="10" rx="20" ry="14"/>`
              : `<path fill="${f}" d="M-20 16L0 -24L20 16Q0 24 -20 16Z"/><path fill="${d}" d="M6 19L0 -24L20 16Z"/>`;
      return `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${Math.round((rand() - 0.5) * 56)}) scale(${r1(k * 100) / 100})">${body}</g>`;
    })
    .join('');
}

/** Bulbs on a string swagged between posts. */
function festoon(posts: [number, number][], foot: number): string {
  let out = '';
  posts.forEach(([x, y], i) => {
    out += `<rect fill="${mix(TOY.ivory, TOY_HAZE, 0.2)}" x="${x - 3}" y="${y}" width="6" height="${foot - y}"/><circle fill="${mix(TOY.yellow, TOY_HAZE, 0.1)}" cx="${x}" cy="${y}" r="7"/>`;
    if (!i) return;
    const [px, py] = posts[i - 1];
    const sag = 46;
    out += `<path fill="none" stroke="#6a4a78" stroke-width="2" d="M${px} ${py}Q${(px + x) / 2} ${(py + y) / 2 + sag * 2} ${x} ${y}"/>`;
    const n = Math.round((x - px) / 26);
    for (let j = 1; j < n; j++) out += bulb(px + ((x - px) * j) / n, py + ((y - py) * j) / n + sag * 4 * (j / n) * (1 - j / n) + 4);
  });
  return out;
}

function toyboxBackdrop(): string {
  const rand = seeded(8);
  const HAZE = TOY_HAZE;
  // The far sea of toys: a soft heap with hazy towers and ring stacks poking out of it.
  const heapPts = [640, 610, 628, 596, 618, 604, 632, 600, 622, 612, 636];
  let farToys = '';
  for (let i = 0; i < 16; i++) {
    const x = -360 + i * 160 + rand() * 60;
    const y = ridgeAt(heapPts, -400, 2000, x) + 14;
    farToys += i % 3 === 1 ? ringStack(x, y, 0.55, 0.5) : toyTower(x, y, 0.5, 0.5, rand);
  }
  // Mid: towers with tops spinning on them, the track and its train.
  const trackY = 590;
  let posts = '';
  for (let x = -400; x <= 2000; x += 90) posts += `<rect x="${x}" y="${trackY}" width="8" height="26" rx="3"/>`;
  const midHeap = [760, 700, 730, 760, 780, 790, 780, 760, 726, 696, 750];
  const tower = (x: number, k: number) => {
    const y = ridgeAt(midHeap, -400, 2000, x) + 10;
    const r = seeded(Math.round(x));
    let t = toyTower(x, y, k, 0.32, r);
    const n = 4 + Math.floor(seeded(Math.round(x))() * 3);
    t += spinTop(x, y - n * 24 * k - 34 * k - 2, k * 1.1, 0.32);
    return t;
  };
  const fair = `
      ${looseToys(110, -400, 2000, (x) => ridgeAt(heapPts, -400, 2000, x), 660, 0.34, 0.16, 31)}
      ${toyCastle(800, 610, 1.12, 0.12)}
      ${ferrisWheel(385, 380, 172, 0.1, 680)}
      ${carousel(1215, 600, 1.08, 0.1)}
      ${jackInTheBox(212, 652, 0.9, 0.06)}${rockingHorse(955, 676, 1.05, 0.06)}
      ${festoon([[-300, 470], [-60, 455], [145, 470], [568, 452], [1036, 452], [1435, 470], [1660, 455], [1900, 470]], 690)}
      ${looseToys(170, -400, 2000, () => 668, 800, 0.46, 0.2, 37)}`;
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-toy-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7357b8"/><stop offset="0.2" stop-color="#a673c4"/><stop offset="0.44" stop-color="#e08cae"/><stop offset="0.7" stop-color="#f7a488"/><stop offset="1" stop-color="#fbc08d"/>
      </linearGradient>
      <radialGradient id="bd-toy-sun" cx="0.5" cy="0.66" r="0.4">
        <stop offset="0" stop-color="#ffd9a0" stop-opacity="0.85"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="bd-toy-glow">
        <stop offset="0" stop-color="#ffe9b0" stop-opacity="0.85"/><stop offset="0.35" stop-color="#ffd27a" stop-opacity="0.4"/><stop offset="1" stop-color="#ffc060" stop-opacity="0"/>
      </radialGradient>
      <pattern id="bd-toy-paper" width="64" height="64" patternUnits="userSpaceOnUse">
        <rect width="64" height="64" fill="#d793b8"/><rect x="28" width="8" height="64" fill="#cd86b0"/>
        <g fill="#b273ab"><circle cx="10" cy="16" r="3.4"/><circle cx="6" cy="12" r="2.4"/><circle cx="14" cy="12" r="2.4"/><circle cx="6" cy="20" r="2.4"/><circle cx="14" cy="20" r="2.4"/>
        <circle cx="50" cy="48" r="3.4"/><circle cx="46" cy="44" r="2.4"/><circle cx="54" cy="44" r="2.4"/><circle cx="46" cy="52" r="2.4"/><circle cx="54" cy="52" r="2.4"/></g>
      </pattern>
      <linearGradient id="bd-toy-wallfade" x1="-400" y1="0" x2="2000" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff"/><stop offset="0.26" stop-color="#fff"/><stop offset="0.36" stop-color="#000"/><stop offset="0.64" stop-color="#000"/><stop offset="0.74" stop-color="#fff"/><stop offset="1" stop-color="#fff"/>
      </linearGradient>
      <linearGradient id="bd-toy-wallfall" x1="0" y1="0" x2="0" y2="900" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff" stop-opacity="0.9"/><stop offset="0.75" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <mask id="bd-toy-wallmask" maskUnits="userSpaceOnUse" x="-400" y="0" width="2400" height="900">
        <rect x="-400" width="2400" height="900" fill="url(#bd-toy-wallfade)"/>
      </mask>
    </defs>
    <rect width="1600" height="900" fill="url(#bd-toy-sky)"/>
    <g class="bd-layer" data-depth="0.05">
      <g mask="url(#bd-toy-wallmask)" opacity="0.85">
        <rect x="-400" width="2400" height="900" fill="url(#bd-toy-paper)"/>
        <rect x="-400" width="2400" height="900" fill="url(#bd-toy-sky)" opacity="0.35"/>
      </g>
      <rect width="1600" height="900" fill="url(#bd-toy-sun)"/>
      <g data-drift="back" fill="#ffd9d2" opacity="0.55"><ellipse cx="300" cy="230" rx="200" ry="22"/><ellipse cx="1260" cy="180" rx="240" ry="20"/><ellipse cx="820" cy="120" rx="160" ry="14"/></g>
    </g>
    <g class="bd-layer" data-depth="0.14">
      ${farToys}
      <path fill="#c98aa0" d="${ridge(heapPts, -400, 2000, 940)}"/>
    </g>
    <g class="bd-layer" data-depth="0.2">
      <g data-live="2 0.33" class="bd-drift bd-swim" style="--x:-420px;--y:200px;--dur:150s;--delay:-50s">${toyBalloon(TOY.red, TOY.yellow, 0.08)}</g>
      ${fair}
    </g>
    <g class="bd-layer" data-depth="0.3">
      ${tower(110, 0.95)}${tower(1500, 1)}
      <path fill="#a5688f" d="${ridge(midHeap, -400, 2000, 960)}"/>
      ${looseToys(150, -400, 2000, (x) => ridgeAt(midHeap, -400, 2000, x), 900, 0.62, 0.7, 23)}
      <g fill="${mix('#8f8794', HAZE, 0.3)}">${posts}</g>
      <rect x="-400" y="${trackY - 6}" width="2400" height="8" rx="3" fill="${mix('#6f6578', HAZE, 0.3)}"/>
      <g data-drift="cross" class="bd-drift bd-train" style="--x:-500px;--y:${trackY - 6}px;--delay:-14s;--dur:46s">${toyTrain(1, 0.25)}</g>
    </g>
  </svg>`;
}

// ---------------------------------------------------------------------------
// Splatter Studio: the grand atelier at golden hour, as in the level (render/atelier.ts, atelierart.ts). Arched windows
// with the low sun in one, a mural half painted behind its scaffold, tins sorted by color, a bust and a pot on the
// wheel against the light, the cat on its sofa, and real splats running down the plaster.

const MESS = ['#b8473e', '#3e64b0', '#d9b84a', '#7b52a0', '#d4803e', '#4e8f57'];

/** Paint thrown at a surface: a ragged blob with fingers, beads beyond them, and trickles `run` long. `flat` squashes it onto the floor. */
function thrownPaint(x: number, y: number, r: number, color: string, rand: () => number, run = 0, flat = 1): string {
  const n = 9 + Math.floor(rand() * 5);
  const rim = Array.from({ length: n }, (_, i) => [((i + rand() * 0.5) / n) * Math.PI * 2, r * (rand() < 0.35 ? 1.3 + rand() * 0.6 : 0.85 + rand() * 0.3)]);
  const p = (a: number, out: number) => `${r1(x + Math.cos(a) * out)} ${r1(y + Math.sin(a) * out * flat)}`;
  let d = `M${p(rim[0][0] - 0.09, rim[0][1])}`;
  rim.forEach(([a, out], i) => {
    const [b, next] = rim[(i + 1) % n];
    const mid = (a + b + (b < a ? Math.PI * 2 : 0)) / 2;
    d += `Q${p(a, out * 1.12)} ${p(a + 0.09, out)}Q${p(mid, r * 0.7)} ${p(b - 0.09, next)}`;
  });
  let beads = '';
  for (let i = 0; i < 8; i++) {
    const [a, out] = [rand() * Math.PI * 2, r * (1.4 + rand() * 1.1)];
    beads += `<circle cx="${r1(x + Math.cos(a) * out)}" cy="${r1(y + Math.sin(a) * out * flat)}" r="${r1(r * (0.03 + rand() * 0.07))}"/>`;
  }
  let runs = '';
  for (let i = 0; run && i < 3; i++) {
    const [dx, w, l] = [x + (i - 1) * r * 0.5 + rand() * r * 0.2, r * (0.09 + rand() * 0.07), r * 0.6 + run * (0.35 + rand() * 0.65)];
    runs += `<rect x="${r1(dx - w)}" y="${r1(y)}" width="${r1(w * 2)}" height="${r1(l)}" rx="${r1(w)}"/><circle cx="${r1(dx)}" cy="${r1(y + l - w)}" r="${r1(w * 1.5)}"/>`;
  }
  return `<g fill="${color}"><path d="${d}Z"/>${beads}${runs}</g>`;
}

/** An arched window, its middle at x, from the top of its arch down to the sill: evening sky and hills, `sunny` with the sun low in it. */
function archWindow(x: number, top: number, w: number, sill: number, sunny: boolean): string {
  const h = w / 2;
  const spring = top + h;
  const arch = (g: number) => `M${x - h - g} ${sill}V${spring}A${h + g} ${h + g} 0 0 1 ${x + h + g} ${spring}V${sill}Z`;
  const rows = [1, 2, 3].map((i) => `M${x - h} ${r1(spring + ((sill - spring) * i) / 4)}H${x + h}`).join('');
  const rays = [0.25, 0.5, 0.75].map((a) => {
    const [c, s] = [Math.cos(a * Math.PI), Math.sin(a * Math.PI)];
    return `M${r1(x + c * h * 0.38)} ${r1(spring - s * h * 0.38)}L${r1(x + c * h)} ${r1(spring - s * h)}`;
  }).join('');
  const id = `bd-paint-pane${Math.round(x)}`;
  const [far, near] = sunny ? ['#dda75f', '#b77c42'] : ['#b58f8a', '#7f7560'];
  const poplars = [-0.62, -0.42, 0.3, 0.7].map((k, i) => `<ellipse cx="${r1(x + k * h)}" cy="${sill - 62}" rx="7" ry="${26 + (i % 3) * 8}"/>`).join('');
  return `<ellipse cx="${x}" cy="${r1((top + sill) / 2)}" rx="${w * 1.5}" ry="${r1((sill - top) * 0.85)}" fill="url(#bd-paint-glow)" opacity="${sunny ? 1 : 0.5}"/>
    <path fill="#ecd6b0" d="${arch(22)}"/><path fill="#a8845f" d="${arch(13)}"/>
    <clipPath id="${id}"><path d="${arch(0)}"/></clipPath>
    <g clip-path="url(#${id})">
      <rect x="${x - h}" y="${top}" width="${w}" height="${sill - top}" fill="url(#bd-paint-${sunny ? 'gold' : 'dusk'})"/>
      <g fill="${sunny ? '#fff6d6' : '#ffe2c8'}" opacity="0.5"><ellipse cx="${x - h * 0.4}" cy="${top + 120}" rx="${h * 0.7}" ry="7"/><ellipse cx="${x + h * 0.5}" cy="${top + 175}" rx="${h * 0.6}" ry="9"/><ellipse cx="${x - h * 0.2}" cy="${top + 225}" rx="${h * 0.8}" ry="6"/></g>
      ${sunny ? `<circle cx="${x - h * 0.3}" cy="${sill - 130}" r="120" fill="url(#bd-paint-sun)"/><circle cx="${x - h * 0.3}" cy="${sill - 130}" r="30" fill="#fffbe6"/>` : ''}
      <path fill="${far}" d="M${x - h} ${sill}V${sill - 66}Q${x - h * 0.4} ${sill - 104} ${x + h * 0.1} ${sill - 70}T${x + h} ${sill - 84}V${sill}Z"/>
      <g fill="${near}">${poplars}<path d="M${x - h} ${sill}V${sill - 40}Q${x} ${sill - 68} ${x + h} ${sill - 34}V${sill}Z"/></g>
      <g fill="none" stroke="#7a5636"><path stroke-width="5" d="${rows}${rays}M${x - h / 2} ${spring}V${sill}M${x + h / 2} ${spring}V${sill}M${r1(x - h * 0.38)} ${spring}A${r1(h * 0.38)} ${r1(h * 0.38)} 0 0 1 ${r1(x + h * 0.38)} ${spring}"/><path stroke-width="10" d="M${x} ${spring}V${sill}M${x - h} ${spring}H${x + h}"/><path stroke-width="12" d="${arch(0)}"/></g>
    </g>
    <rect x="${x - h - 30}" y="${sill - 2}" width="${w + 60}" height="15" rx="3" fill="#f0ddb9"/><rect x="${x - h - 24}" y="${sill + 13}" width="${w + 48}" height="8" fill="#92704f"/>`;
}

/** The mural: islands afloat over cloud at sunrise. Painted on the left; on the right only the painter's grid and charcoal. */
function muralWall(x0: number, y0: number, w: number, h: number, rand: () => number): string {
  const islands = [[0.1, 0.3, 58], [0.33, 0.13, 46], [0.57, 0.2, 52], [0.83, 0.13, 44], [0.92, 0.42, 48], [0.06, 0.68, 42], [0.95, 0.76, 40]].map(([x, y, r]) => [x0 + x * w, y0 + y * h, r]);
  const rock = ([x, y, r]: number[]) => `M${r1(x - r)} ${r1(y)}L${r1(x - r * 0.62)} ${r1(y + r * 0.36)}L${r1(x - r * 0.42)} ${r1(y + r * 0.42)}L${r1(x - r * 0.08)} ${r1(y + r * 0.92)}L${r1(x + r * 0.2)} ${r1(y + r * 0.6)}L${r1(x + r * 0.56)} ${r1(y + r * 0.4)}L${r1(x + r)} ${r1(y)}Z`;
  const trees = [[-0.5, 0.42], [-0.08, 0.62], [0.42, 0.36]];
  const painted = islands.map(([x, y, r]) => `<path fill="#7d5a4b" d="${rock([x, y, r])}"/><path fill="#a5785c" d="M${r1(x + r * 0.05)} ${r1(y)}L${r1(x - r * 0.08)} ${r1(y + r * 0.92)}L${r1(x + r * 0.2)} ${r1(y + r * 0.6)}L${r1(x + r * 0.56)} ${r1(y + r * 0.4)}L${r1(x + r)} ${r1(y)}Z"/><ellipse fill="#7f9a5c" cx="${r1(x)}" cy="${r1(y)}" rx="${r1(r * 1.03)}" ry="${r1(r * 0.2)}"/>` +
    trees.map(([dx, s]) => {
      const [tx, k] = [x + dx * r, r * s];
      return `<rect fill="#6a4a38" x="${r1(tx - k * 0.06)}" y="${r1(y - k * 0.65)}" width="${r1(k * 0.12)}" height="${r1(k * 0.65)}"/><circle fill="#4f7350" cx="${r1(tx)}" cy="${r1(y - k * 0.98)}" r="${r1(k * 0.44)}"/><circle fill="#86a263" cx="${r1(tx + k * 0.12)}" cy="${r1(y - k * 1.08)}" r="${r1(k * 0.27)}"/>`;
    }).join('')).join('');
  const charcoal = islands.map(([x, y, r]) => `<path d="${rock([x, y, r])}"/><ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(r * 1.03)}" ry="${r1(r * 0.2)}"/>` +
    trees.map(([dx, s]) => `<path d="M${r1(x + dx * r)} ${r1(y)}v${r1(-r * s * 0.55)}"/><circle cx="${r1(x + dx * r)}" cy="${r1(y - r * s * 0.97)}" r="${r1(r * s * 0.42)}"/>`).join('')).join('');
  let grid = '';
  for (let i = 1; i < 10; i++) grid += `M${r1(x0 + (i * w) / 10)} ${y0}V${y0 + h}`;
  for (let i = 1; i < 8; i++) grid += `M${x0} ${r1(y0 + (i * h) / 8)}H${x0 + w}`;
  // The painted part ends in the brush's own strokes.
  let edge = `M${x0} ${y0}`;
  for (let i = 0; i < 22; i++) {
    const [y, x] = [y0 + (i / 22) * h, x0 + w * 0.66 - i * 3];
    edge += `L${r1(x + 16 + rand() * 44)} ${r1(y + 2)}L${r1(x + 12 + rand() * 40)} ${r1(y + h / 44)}L${r1(x - 14 + rand() * 14)} ${r1(y + h / 22)}`;
  }
  let strokes = '';
  for (let i = 0; i < 34; i++) strokes += `M${r1(x0 + rand() * w * 0.7)} ${r1(y0 + rand() * h * 0.75)}q${r1(20 + rand() * 30)} -5 ${r1(50 + rand() * 60)} ${r1(rand() * 5)}`;
  let clouds = '';
  ['#e9cdb2', '#dcb7a4', '#c49c98'].forEach((c, row) => {
    clouds += `<g fill="${c}">`;
    for (let i = 0; i < 9; i++) clouds += `<circle cx="${r1(x0 + (i / 8) * w * 0.8 + rand() * 20)}" cy="${r1(y0 + h * (0.83 + row * 0.07) + rand() * 10)}" r="${r1(28 + rand() * 18)}"/>`;
    clouds += `<rect x="${x0}" y="${r1(y0 + h * (0.87 + row * 0.07))}" width="${w}" height="${h}"/></g>`;
  });
  let runs = '';
  for (let i = 0; i < 15; i++) {
    const [x, l] = [x0 + 8 + rand() * w * 0.56, 12 + rand() * 46];
    runs += `<path fill="none" stroke="${['#c49c98', '#dcb7a4', '#a5785c', '#7f9cae'][i % 4]}" stroke-width="${r1(4 + rand() * 3)}" stroke-linecap="round" d="M${r1(x)} ${y0 + h - 4}v${r1(l)}"/>`;
  }
  return `${runs}<clipPath id="bd-paint-mural"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="4"/></clipPath><clipPath id="bd-paint-done"><path d="${edge}L${x0} ${y0 + h}Z"/></clipPath>
    <g clip-path="url(#bd-paint-mural)">
      <rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#e9dcc2"/>
      <path fill="none" stroke="#6e5c4a" stroke-opacity="0.22" stroke-width="2" d="${grid}"/>
      <g fill="none" stroke="#463a32" stroke-opacity="0.72" stroke-width="3" stroke-linejoin="round">${charcoal}</g>
      <g clip-path="url(#bd-paint-done)">
        <rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="url(#bd-paint-dawn)"/>
        <path fill="none" stroke="#fff0d6" stroke-opacity="0.17" stroke-width="10" stroke-linecap="round" d="${strokes}"/>
        <g fill="#f8dfa2"><circle cx="${r1(x0 + w * 0.3)}" cy="${r1(y0 + h * 0.74)}" r="78" opacity="0.35"/><circle cx="${r1(x0 + w * 0.3)}" cy="${r1(y0 + h * 0.74)}" r="54"/></g>
        ${clouds}${painted}
      </g>
    </g>`;
}

/** A tin of paint, its foot at (x, y): its color round the middle, on top, and run over the lip. */
const tin = (x: number, y: number, r: number, c: string) =>
  `<rect x="${r1(x - r)}" y="${r1(y - r * 2)}" width="${r1(r * 2)}" height="${r1(r * 2)}" rx="${r1(r * 0.18)}" fill="#c9c3b8"/><rect x="${r1(x - r)}" y="${r1(y - r * 1.5)}" width="${r1(r * 2)}" height="${r1(r * 1.1)}" fill="${c}"/><rect x="${r1(x + r * 0.35)}" y="${r1(y - r * 1.5)}" width="${r1(r * 0.65)}" height="${r1(r * 1.1)}" fill="#3a2418" opacity="0.16"/>` +
  `<ellipse cx="${r1(x)}" cy="${r1(y - r * 2)}" rx="${r1(r)}" ry="${r1(r * 0.28)}" fill="#e3ddd0"/><ellipse cx="${r1(x)}" cy="${r1(y - r * 2)}" rx="${r1(r * 0.84)}" ry="${r1(r * 0.2)}" fill="${c}"/><rect x="${r1(x - r * 0.6)}" y="${r1(y - r * 1.95)}" width="${r1(r * 0.3)}" height="${r1(r * 0.8)}" rx="${r1(r * 0.15)}" fill="${c}"/>`;

/** Shelves of tins sorted by color, their foot on the floor. */
function tinShelves(x: number, y: number, w: number, h: number): string {
  const rows = [
    ['#9e3a34', '#b8473e', '#c86a4e', '#d4803e', '#d99a48'],
    ['#d9b84a', '#e0cc7a', '#a9a552', '#7c9a55', '#4e8f57'],
    ['#3f7a6a', '#4a8791', '#4f7bb4', '#3e64b0', '#3b4f8c'],
    ['#5c4b96', '#7b52a0', '#9a6aa6', '#b06f8c', '#c48f98'],
    ['#e6dcc6', '#d8cdb4', '#b39a78', '#8a6a4a', '#5a4a40'],
  ];
  const step = h / rows.length;
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#4a3222"/>`;
  rows.forEach((colors, i) => {
    const shelf = y + (i + 1) * step - 12;
    for (let k = 0; k < 6; k++) out += tin(x + 30 + (k * (w - 60)) / 5, shelf, 16.5, colors[Math.floor((k / 6) * 5)]);
    out += `<rect x="${x}" y="${r1(shelf)}" width="${w}" height="11" fill="#7a5638"/><rect x="${x}" y="${r1(shelf)}" width="${w}" height="3" fill="#a67d57"/>`;
  });
  return `${out}<rect x="${x - 8}" y="${y - 10}" width="${w + 16}" height="12" rx="2" fill="#7a5638"/><rect x="${x - 6}" y="${y}" width="12" height="${h}" fill="#6a4a30"/><rect x="${x + w - 6}" y="${y}" width="12" height="${h}" fill="#5a3d29"/>`;
}

/** The bookcase, full. */
function bookcase(x: number, y: number, w: number, h: number, rand: () => number): string {
  const books = ['#7a4a3c', '#9b958c', '#b98f4e', '#5e6b72', '#dccba6', '#74805e', '#86603f'];
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#4a3222"/>`;
  for (let i = 0; i < 5; i++) {
    const shelf = y + ((i + 1) * h) / 5 - 8;
    for (let bx = x + 10; bx < x + w - 22; ) {
      const [bw, bh] = [9 + rand() * 9, 44 + rand() * 24];
      out += `<rect x="${r1(bx)}" y="${r1(shelf - bh)}" width="${r1(bw)}" height="${r1(bh)}" fill="${books[Math.floor(rand() * 7)]}"/>`;
      bx += bw + (rand() < 0.1 ? 20 : 1.5);
    }
    out += `<rect x="${x}" y="${r1(shelf)}" width="${w}" height="8" fill="#6a4a30"/>`;
  }
  return `${out}<rect x="${x - 6}" y="${y - 9}" width="${w + 12}" height="11" rx="2" fill="#7a5638"/><rect x="${x - 4}" y="${y}" width="10" height="${h}" fill="#6a4a30"/><rect x="${x + w - 6}" y="${y}" width="10" height="${h}" fill="#5a3d29"/>`;
}

/** A plaster head and shoulders on a stand, the sun behind it: its middle at x, the stand's foot at y. */
function plasterBust(x: number, y: number, k: number): string {
  let curls = '';
  for (let i = 0; i < 9; i++) curls += `<circle cx="${r1(-23 + (i / 8) * 46)}" cy="${r1(-262 - Math.sin((i / 8) * Math.PI) * 27)}" r="11"/>`;
  return `<g transform="translate(${x} ${y}) scale(${k})">
    <path fill="#c4b59a" d="M-38 0V-12H-32V-150H-40V-164H40V-150H32V-12H38V0Z"/><path fill="#a08f76" d="M8 0V-164H40V-150H32V-12H38V0Z"/>
    <path fill="#e4dccd" d="M-14 -164C-14 -172 -58 -176 -56 -196C-54 -212 -22 -212 -13 -220V-236H13V-220C22 -212 54 -212 56 -196C58 -176 14 -172 14 -164Z"/>
    <path fill="#c2b49c" d="M4 -164C14 -178 30 -190 26 -210C46 -208 55 -206 56 -196C58 -176 14 -172 14 -164ZM-13 -224Q2 -214 13 -226V-236H-13Z"/>
    <path fill="#e4dccd" d="M-24 -262C-24 -290 24 -290 24 -262C24 -244 14 -226 0 -226C-14 -226 -24 -244 -24 -262Z"/>
    <path fill="#c2b49c" d="M9 -282C20 -280 24 -272 24 -262C24 -244 14 -226 0 -226C12 -236 14 -260 9 -282Z"/>
    <path fill="none" stroke="#a3937b" stroke-width="2.4" stroke-linecap="round" d="M-15 -259Q-10 -263 -5 -259M6 -259Q11 -263 16 -259M0 -258L-3 -247H3M-6 -239Q0 -236 6 -239"/>
    <g fill="#d9cfbc">${curls}</g>
  </g>`;
}

/** The potter's wheel with a pot on it, its foot at (x, y): a thumb mark in the clay goes round with it. */
function pottersWheel(x: number, y: number): string {
  return `<g transform="translate(${x} ${y})">
    <path fill="#5a3d29" d="M-62 -84H-48V0H-62ZM48 -84H62V0H48Z"/><rect x="-8" y="-84" width="16" height="76" fill="#8f8a82"/><ellipse cx="0" cy="-12" rx="44" ry="9" fill="#75695d"/><ellipse cx="0" cy="-15" rx="44" ry="9" fill="#93867a"/>
    <rect x="-76" y="-98" width="152" height="18" rx="4" fill="#b48b5c"/><rect x="-76" y="-88" width="152" height="8" rx="3" fill="#8d6440"/>
    <ellipse cx="0" cy="-102" rx="60" ry="12" fill="#7e6a58"/><ellipse cx="0" cy="-105" rx="46" ry="8" fill="#c0b6a8"/>
    <path fill="#b98a6c" d="M-22 -106C-46 -130 -44 -160 -18 -176C-12 -181 -13 -188 -19 -196H19C13 -188 12 -181 18 -176C44 -160 46 -130 22 -106Z"/>
    <path fill="#8f6348" opacity="0.55" d="M6 -106C26 -130 26 -160 6 -178C4 -184 5 -190 8 -196H19C13 -188 12 -181 18 -176C44 -160 46 -130 22 -106Z"/>
    <ellipse cx="0" cy="-196" rx="19" ry="5" fill="#6f4a36"/><path fill="none" stroke="#8f6348" stroke-width="2.4" opacity="0.7" d="M-36 -146Q0 -136 36 -146M-33 -128Q0 -118 33 -128"/>
    <g transform="translate(0 -137) scale(0.27)"><g data-live="1 0.2" class="bd-ride" style="--dur:1.5s;--delay:0s"><path fill="none" stroke="#97694d" stroke-width="12" stroke-linecap="round" d="M-26 -62Q30 -10 -6 74M20 -70Q62 -8 26 70"/></g></g>
  </g>`;
}

/** A hoop on a thread from above, drops of paint hanging round it, turning a little one way and the other. */
function paintMobile(x: number, y: number, k: number, delay: number): string {
  const drops = [[-62, 30, 0], [-34, 62, 2], [0, 92, 4], [33, 50, 1], [62, 36, 5]].map(([dx, hang, c]) => {
    const at = Math.abs(dx) < 50 && dx ? 9 : 0;
    return `<path stroke="#cbb28e" stroke-width="1.6" d="M${dx} ${at}V${hang}"/><path fill="${MESS[c]}" d="M${dx} ${hang}C${dx + 4} ${hang + 14} ${dx + 13} ${hang + 21} ${dx + 13} ${hang + 32}A13 13 0 0 1 ${dx - 13} ${hang + 32}C${dx - 13} ${hang + 21} ${dx - 4} ${hang + 14} ${dx} ${hang}Z"/><ellipse fill="#fff6e4" opacity="0.4" cx="${dx - 5}" cy="${hang + 30}" rx="2.6" ry="5"/>`;
  }).join('');
  return `<g transform="translate(${x} ${y}) scale(${k})"><g data-live="1.6" class="bd-hang" style="--delay:${delay}s"><path stroke="#cbb28e" stroke-width="1.8" d="M0 -300V0"/><path fill="none" stroke="#6a4a30" stroke-width="5" d="M-64 0A64 13 0 0 1 64 0"/>${drops}<path fill="none" stroke="#a67d57" stroke-width="6" d="M-64 0A64 13 0 0 0 64 0"/></g></g>`;
}

/** The scaffold before the mural's bare end, from x to x + w, with a tin tipped over at its edge, dripping. */
function scaffold(x: number, y: number, w: number, deck: number): string {
  const steel = '#9a948a';
  const foot = y - 8;
  return `<g fill="none" stroke-linecap="round"><path stroke="#7f786e" stroke-width="5" d="M${x} ${foot - 30}L${x + w} ${deck}M${x + w} ${foot - 30}L${x} ${deck}"/><path stroke="${steel}" stroke-width="8" d="M${x} ${foot}V${deck - 128}M${x + w} ${foot}V${deck - 128}"/><path stroke="${steel}" stroke-width="6" d="M${x} ${deck - 120}H${x + w}M${x} ${deck - 64}H${x + w}M${x} ${foot - 30}H${x + w}"/></g>
    <circle cx="${x}" cy="${foot}" r="8" fill="#4b4540"/><circle cx="${x + w}" cy="${foot}" r="8" fill="#4b4540"/>
    <rect x="${x - 16}" y="${deck}" width="${w + 32}" height="13" rx="2" fill="#b48b5c"/><rect x="${x - 16}" y="${deck + 8}" width="${w + 32}" height="5" fill="#8d6440"/>
    ${tin(x + 34, deck, 15, MESS[1])}${tin(x + 72, deck, 13, MESS[5])}
    <g transform="translate(${x + w - 4} ${deck - 14}) rotate(90)"><rect x="-14" y="0" width="28" height="34" rx="3" fill="#c9c3b8"/><rect x="-14" y="8" width="28" height="18" fill="${MESS[4]}"/><ellipse rx="14" ry="4.5" fill="#e3ddd0"/><ellipse rx="11" ry="3.4" fill="${MESS[4]}"/></g>
    <path fill="${MESS[4]}" d="M${x + w - 6} ${deck - 4}H${x + w + 14}Q${x + w + 22} ${deck - 2} ${x + w + 21} ${deck + 10}V${deck + 32}a5 5 0 0 1 -10 0V${deck + 14}a4 4 0 0 0 -7 0V${deck + 20}a4 4 0 0 1 -8 0Z"/>
    <g transform="translate(${x + w + 16} ${deck + 36})"><g data-live="1 0.1" class="bd-drip" style="--fall:${y - deck - 34}px"><path fill="${MESS[4]}" d="M0 -4C2 4 7 8 7 14A7 7 0 0 1 -7 14C-7 8 -2 4 0 -4Z"/></g></g>`;
}

/** An easel of light wood, feet at y, with a picture on it: `cat` the studio's own cat, sat for its portrait, or else hills. */
function easel(x: number, y: number, k: number, cat: boolean): string {
  const art = cat
    ? '<rect x="-70" y="-232" width="140" height="160" fill="#7f958d"/><path fill="#f0e9dc" d="M-50 -72Q-52 -128 0 -130Q52 -128 50 -72Z"/><path fill="#b97a48" d="M-50 -72Q-51 -110 -30 -122Q-16 -104 -28 -72Z"/><path fill="#2a2625" d="M50 -72Q51 -106 34 -118Q18 -96 24 -72Z"/><path fill="#b97a48" d="M-36 -160L-31 -204L-5 -182Z"/><path fill="#2a2625" d="M36 -160L31 -204L5 -182Z"/><path fill="#d99a94" d="M-29 -172L-27 -193L-14 -181ZM29 -172L27 -193L14 -181Z"/><circle cy="-152" r="37" fill="#f0e9dc"/><path fill="#b97a48" d="M-2 -189A37 37 0 0 0 -34 -133Q-14 -138 -4 -160Z"/><path fill="#2a2625" d="M2 -189A37 37 0 0 1 34 -133Q14 -138 4 -160Z"/><g fill="#161414"><ellipse cx="-17" cy="-157" rx="9.4" ry="8.4"/><ellipse cx="17" cy="-157" rx="9.4" ry="8.4"/></g><g fill="#c4d65a"><ellipse cx="-17" cy="-157" rx="8" ry="7"/><ellipse cx="17" cy="-157" rx="8" ry="7"/></g><g fill="#161414"><ellipse cx="-17" cy="-157" rx="2.8" ry="6"/><ellipse cx="17" cy="-157" rx="2.8" ry="6"/></g><path fill="#d99a94" d="M-4 -147H4L0 -142Z"/>'
    : '<rect x="-70" y="-232" width="140" height="160" fill="#b9cbc6"/><circle cx="32" cy="-196" r="14" fill="#e9c777"/><path fill="#9caf74" d="M-70 -72V-138Q-20 -168 70 -128V-72Z"/><path fill="#7f9a5c" d="M-70 -72V-108Q10 -132 70 -98V-72Z"/><path fill="#4b6a46" d="M-46 -128L-37 -164L-28 -128ZM-24 -124L-16 -156L-8 -124ZM34 -112L43 -148L52 -112Z"/>';
  return `<g transform="translate(${x} ${y}) scale(${k})"><path fill="none" stroke="#7a5638" stroke-width="8" stroke-linecap="round" d="M0 -262L8 -8"/><path fill="none" stroke="#b48b5c" stroke-width="9" stroke-linecap="round" d="M-54 0L-8 -262M54 0L8 -262"/>
    <rect x="-76" y="-238" width="152" height="172" rx="2" fill="#e9dcc4"/>${art}<rect x="-84" y="-68" width="168" height="12" rx="3" fill="#a67d57"/></g>`;
}

/** The calico curled on the sofa's seat at (x, y), facing the viewer's left, its coat as in cat.ts; its tail swishes. */
function sofaCat(x: number, y: number, k: number): string {
  const [white, ginger, black] = ['#f0e9dc', '#b97a48', '#2a2625'];
  // The tail is placed by its own numbers: its swish would replace a transform on it.
  const s = (n: number) => r1(n * k);
  const eye = (cx: number) =>
    `<ellipse cx="${cx}" cy="-40" rx="5" ry="5.6" fill="#0c0c0c"/><ellipse cx="${cx}" cy="-40" rx="4" ry="4.6" fill="#bfd64e"/><ellipse cx="${cx}" cy="-40" rx="1.3" ry="3.4" fill="#0c0c0c"/>`;
  return `<g>
    <path data-live="2" class="bd-sway" fill="none" stroke="${black}" stroke-width="${s(9)}" stroke-linecap="round" d="M${r1(x + 40 * k)} ${r1(y - 10 * k)}q${s(34)} ${s(4)} ${s(40)} ${s(-26)}q${s(4)} ${s(-18)} ${s(-8)} ${s(-24)}"/>
    <g transform="translate(${x} ${y}) scale(${k})">
      <path fill="${white}" d="M-46 -4Q-52 -32 -22 -36Q4 -48 30 -40Q56 -30 52 -4Q50 0 44 0H-40Q-45 0 -46 -4Z"/>
      <path fill="${ginger}" d="M-22 -36Q-8 -42 2 -43Q12 -26 -6 -17Q-24 -16 -22 -36Z"/>
      <path fill="${black}" d="M12 -43Q22 -43 30 -40Q53 -31 52.5 -10Q38 -10 32 -21Q14 -24 12 -43Z"/>
      <path fill="none" stroke="#cfc4b2" stroke-width="1.6" stroke-linecap="round" d="M20 -3Q14 -20 30 -23"/>
      <ellipse cx="-38" cy="-3.5" rx="11" ry="5.5" fill="${white}"/><ellipse cx="-18" cy="-2.5" rx="11" ry="5.5" fill="${white}"/>
      <path fill="${ginger}" d="M-62 -46l4 -24l14 14Z"/><path fill="${black}" d="M-26 -46l-4 -24l-14 14Z"/>
      <circle cx="-44" cy="-38" r="20" fill="${white}"/>
      <path fill="${ginger}" d="M-45 -58A20 20 0 0 0 -62.5 -30Q-51 -31 -46 -42Z"/><path fill="${black}" d="M-43 -58A20 20 0 0 1 -25.5 -30Q-37 -31 -42 -42Z"/>
      ${eye(-52)}${eye(-36)}
      <path fill="#d99a94" d="M-46.2 -32h4.4l-2.2 3Z"/>
    </g>
  </g>`;
}

function splatterBackdrop(): string {
  const rand = seeded(13);
  const floor = 700;
  // Boards running to the wall, opening out toward us, their joints staggered.
  let boards = '';
  for (let i = -26; i <= 26; i++) boards += `M${800 + i * 62} ${floor}L${800 + i * 118} 960`;
  let joints = '';
  for (let i = -26; i < 26; i++) {
    const t = 0.12 + rand() * 0.8;
    joints += `M${r1(800 + i * (62 + 56 * t))} ${r1(floor + 260 * t)}H${r1(800 + (i + 1) * (62 + 56 * t))}`;
  }
  let sweeps = '';
  for (let i = 0; i < 26; i++) sweeps += `<ellipse fill="${i % 2 ? '#f0d9b0' : '#94704c'}" opacity="0.08" cx="${r1(-400 + rand() * 2400)}" cy="${r1(40 + rand() * 600)}" rx="${r1(70 + rand() * 130)}" ry="${r1(18 + rand() * 36)}" transform="rotate(${r1(-14 + rand() * 28)} 800 350)"/>`;
  // The sun through a window, its panes laid out long over the boards.
  const panes = (x: number) => {
    let d = '';
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      const at = (u: number, v: number) => `${r1(x + (u - 2) * (44 + v * 15) - v * 74)} ${r1(floor + 14 + v * 42)}`;
      d += `M${at(c + 0.06, r + 0.07)}L${at(c + 0.94, r + 0.07)}L${at(c + 0.94, r + 0.93)}L${at(c + 0.06, r + 0.93)}Z`;
    }
    return d;
  };
  const wall = [[500, 372, 13, 5], [1098, 298, 22, 0], [1116, 404, 11, 2], [140, 190, 28, 1], [70, 120, 17, 4], [1455, 95, 20, 5], [-250, 300, 34, 4], [1760, 260, 32, 3]]
    .map(([x, y, r, c]) => thrownPaint(x, y, r, MESS[c], rand, r * 3.4)).join('');
  const spilt = [[610, 738, 24, 2], [980, 742, 22, 4], [1105, 765, 26, 0], [560, 800, 30, 1], [90, 770, 26, 3], [1420, 775, 30, 5], [1540, 835, 34, 2], [240, 850, 34, 4], [1240, 850, 32, 1], [-200, 800, 34, 0], [1780, 800, 34, 3]]
    .map(([x, y, r, c]) => thrownPaint(x, y, r, MESS[c], rand, 0, 0.36)).join('');
  const shade = (x: number, y: number, rx: number) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${r1(rx * 0.1 + 4)}" fill="#3a2114" opacity="0.32"/>`;
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-paint-wall" x1="0" y1="0" x2="0" y2="${floor}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#b0885f"/><stop offset="0.5" stop-color="#c9a57a"/><stop offset="1" stop-color="#bd966c"/>
      </linearGradient>
      <linearGradient id="bd-paint-dusk" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8fa3c2"/><stop offset="0.4" stop-color="#d3b3ac"/><stop offset="0.75" stop-color="#f5c78f"/><stop offset="1" stop-color="#f7d9a4"/>
      </linearGradient>
      <linearGradient id="bd-paint-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f0b25e"/><stop offset="0.45" stop-color="#ffd584"/><stop offset="0.8" stop-color="#fff0bf"/><stop offset="1" stop-color="#ffd98f"/>
      </linearGradient>
      <linearGradient id="bd-paint-dawn" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#4a6a8f"/><stop offset="0.35" stop-color="#7f9cae"/><stop offset="0.62" stop-color="#dba883"/><stop offset="0.8" stop-color="#e6c391"/><stop offset="1" stop-color="#d9b59a"/>
      </linearGradient>
      <linearGradient id="bd-paint-floor" x1="0" y1="${floor}" x2="0" y2="900" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#7f5535"/><stop offset="1" stop-color="#9d6e47"/>
      </linearGradient>
      <linearGradient id="bd-paint-shine" x1="0" y1="${floor}" x2="0" y2="900" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#ffcf7c" stop-opacity="0.75"/><stop offset="1" stop-color="#ffba66" stop-opacity="0.3"/>
      </linearGradient>
      <linearGradient id="bd-paint-ray" x1="1290" y1="200" x2="820" y2="800" gradientUnits="userSpaceOnUse">
        <stop offset="0.1" stop-color="#ffe7a8" stop-opacity="0"/><stop offset="0.38" stop-color="#ffe7a8" stop-opacity="0.3"/><stop offset="1" stop-color="#ffd58a" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="bd-paint-glow"><stop offset="0.3" stop-color="#ffe0a0" stop-opacity="0.7"/><stop offset="1" stop-color="#ffd890" stop-opacity="0"/></radialGradient>
      <radialGradient id="bd-paint-sun"><stop offset="0" stop-color="#fffdf0"/><stop offset="0.3" stop-color="#fff4cc" stop-opacity="0.8"/><stop offset="1" stop-color="#fff0c0" stop-opacity="0"/></radialGradient>
    </defs>
    <g class="bd-layer" data-depth="0.06">
      <rect x="-400" width="2400" height="${floor + 40}" fill="url(#bd-paint-wall)"/>
      ${sweeps}
      ${archWindow(340, 52, 224, 500, false)}${archWindow(1285, 52, 224, 500, true)}
      ${muralWall(560, 36, 480, 520, rand)}
      ${wall}
    </g>
    <g class="bd-layer" data-depth="0.12">${paintMobile(496, 112, 0.92, 0)}${paintMobile(1112, 60, 0.85, -2)}</g>
    <g class="bd-layer" data-depth="0.2">
      <rect x="-400" y="${floor - 26}" width="2400" height="30" fill="#7a563a"/><rect x="-400" y="${floor - 26}" width="2400" height="5" fill="#a67d57"/>
      <rect x="-400" y="${floor}" width="2400" height="300" fill="url(#bd-paint-floor)"/>
      <path fill="none" stroke="#55361f" stroke-opacity="0.55" stroke-width="2.4" d="${boards}${joints}"/>
      <path fill="url(#bd-paint-shine)" d="${panes(1230)}${panes(820)}${panes(400)}"/>
      ${spilt}
      ${shade(-10, floor + 8, 110)}${shade(1510, floor + 8, 140)}${shade(320, floor + 14, 230)}${shade(1215, floor + 8, 60)}${shade(1352, floor + 10, 90)}${shade(1020, floor + 8, 90)}
      ${bookcase(-95, 262, 172, floor - 262, rand)}${bookcase(-330, 262, 200, floor - 262, rand)}
      ${tinShelves(1420, 196, 206, floor - 196)}${tinShelves(1680, 196, 206, floor - 196)}
      ${scaffold(960, floor + 8, 118, 470)}
      ${plasterBust(1212, floor + 6, 1.12)}
      ${pottersWheel(1346, floor + 12)}
      <g>
        <path stroke="#6a4a30" stroke-width="6" d="M548 ${floor + 4}V500"/><ellipse cx="548" cy="${floor + 5}" rx="30" ry="6" fill="#6a4a30"/><circle cx="548" cy="482" r="90" fill="url(#bd-paint-glow)"/><path fill="#ffe3a8" d="M526 450H570L590 510H506Z"/><path fill="#ecc582" d="M556 450H570L590 510H564Z"/>
        <rect x="150" y="556" width="360" height="100" rx="30" fill="#66714f"/><rect x="160" y="562" width="166" height="80" rx="24" fill="#7c8866"/><rect x="334" y="562" width="166" height="80" rx="24" fill="#7c8866"/>
        <rect x="150" y="640" width="360" height="56" rx="14" fill="#5d6748"/><rect x="164" y="628" width="164" height="36" rx="15" fill="#87936f"/><rect x="332" y="628" width="164" height="36" rx="15" fill="#87936f"/>
        <rect x="426" y="574" width="60" height="58" rx="14" fill="#c79a4d" transform="rotate(12 456 603)"/>
        <rect x="126" y="590" width="48" height="108" rx="22" fill="#748060"/><rect x="486" y="590" width="48" height="108" rx="22" fill="#6c7857"/><path fill="#a9533f" d="M482 598q28 -18 56 0V668H482Z"/>
        <path fill="#5a3d29" d="M160 694h12v18h-12zM488 694h12v18h-12z"/>
      </g>
      ${sofaCat(266, 634, 1.08)}
    </g>
    <path fill="url(#bd-paint-ray)" d="M1190 170L1370 90L1110 ${floor + 170}L650 ${floor + 170}Z"/>
    <g class="bd-layer" data-depth="0.4">
      ${shade(40, 846, 74)}${easel(40, 842, 1.02, true)}
      ${shade(1520, 852, 76)}${easel(1522, 848, 1, false)}
      ${tin(150, 868, 26, MESS[1])}${tin(205, 884, 21, MESS[2])}${tin(1408, 870, 25, MESS[0])}${tin(1352, 888, 20, MESS[3])}${tin(1640, 884, 26, MESS[4])}
      <g data-drift="back" fill="#ffedbd">${Array.from({ length: 34 }, () => {
        const k = rand();
        return `<circle cx="${r1(1290 - k * 470 + (rand() - 0.5) * 300)}" cy="${r1(130 + k * 640 + (rand() - 0.5) * 110)}" r="${r1(1.2 + rand() * 2)}" opacity="${r1(0.4 + rand() * 0.5)}"/>`;
      }).join('')}</g>
    </g>
  </svg>`;
}

// ---------------------------------------------------------------------------
// The Hollow Deep: the ruined city down its chasm walls, with no light but the wisps (render/city.ts, render/hollow.ts).
// Every stone is shaded here by how near a wisp it lies, and the rest is a breath off black. A wisp gutters with a disc
// of darkness laid over its pool of light (`bd-shut`), which costs far less than lighting anything anew.

/** The wisps: where each hovers, how far its light reaches, how strong; `wave` is when it wakes on the arrival (0 is there from the start). */
const HOLLOW_WISPS = [
  { x: 262, y: 262, r: 250, k: 1, wave: 0 },
  { x: 508, y: 505, r: 200, k: 0.85, wave: 1 },
  { x: 830, y: 214, r: 230, k: 0.95, wave: 2 },
  { x: 1064, y: 452, r: 215, k: 0.95, wave: 1 },
  { x: 1192, y: 205, r: 225, k: 0.95, wave: 2 },
  { x: 1452, y: 440, r: 215, k: 0.9, wave: 1 },
  { x: 690, y: 600, r: 150, k: 0.6, wave: 2 },
  { x: 78, y: 545, r: 180, k: 0.75, wave: 2 },
];
const STONE_DARK = '#050909';
const STONE_LIT = '#5fb8a8';
const STONE_STEPS = 14;

/** Stone laid in one go: each piece takes the light where it lies, and pieces of a shade share a path. */
class Masonry {
  private shades = new Map<number, string>();
  /** `far` dims it all, for what stands farther back. */
  constructor(
    private far: number,
    private rand: () => number,
  ) {}

  light(x: number, y: number): number {
    let sum = 0;
    for (const w of HOLLOW_WISPS) sum += w.k * Math.max(0, 1 - Math.hypot(x - w.x, (y - w.y) * 1.08) / w.r) ** 1.7;
    return (sum / (1 + 0.35 * sum)) * this.far;
  }

  poly(points: [number, number][], tone = 1): this {
    const n = points.length;
    const [cx, cy] = [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n];
    return this.lay(cx, cy, tone, `M${points.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}Z`);
  }

  private lay(cx: number, cy: number, tone: number, d: string): this {
    const step = Math.max(0, Math.min(STONE_STEPS, Math.round((0.045 + this.light(cx, cy)) * tone * STONE_STEPS)));
    this.shades.set(step, (this.shades.get(step) ?? '') + d);
    return this;
  }

  /** The dark body of a thing, under its courses: one shade all over, since a light on one side of it would tint the lot. */
  body(points: [number, number][]): this {
    this.shades.set(-1, (this.shades.get(-1) ?? '') + `M${points.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}Z`);
    return this;
  }

  box(x: number, y: number, w: number, h: number, tone = 1): this {
    return this.lay(x + w / 2, y + h / 2, tone, `M${Math.round(x)} ${Math.round(y)}h${Math.round(w)}v${Math.round(h)}h${-Math.round(w)}z`);
  }

  /** Courses of brick over a wall, inside `within`; only where there's light to see them by. Some have fallen out. */
  courses(x0: number, y0: number, x1: number, y1: number, tone: number, within: (x: number, y: number) => boolean = () => true, brick = 30, course = 13): this {
    for (let row = 0, y = y0; y < y1 - 3; row++, y += course) {
      for (let x = x0 - (row % 2 ? brick / 2 : 0); x < x1; x += brick) {
        const [a, b] = [Math.max(x, x0), Math.min(x + brick, x1)];
        const [cx, cy] = [(a + b) / 2, y + course / 2];
        const shade = this.rand();
        if (b - a < 5 || this.light(cx, cy) < 0.045 || shade < 0.045 || !within(cx, cy)) continue;
        this.box(a + 0.9, y + 0.9, b - a - 1.8, Math.min(course, y1 - y) - 1.8, tone * (0.72 + shade * 0.5));
      }
    }
    return this;
  }

  /** What's been laid since the last time, as paths; what lies over it comes after. */
  done(): string {
    const out = [...this.shades].sort((a, b) => a[0] - b[0]).map(([step, d]) => `<path fill="${step < 0 ? '#040808' : mix(STONE_DARK, STONE_LIT, step / STONE_STEPS)}" d="${d}"/>`).join('');
    this.shades.clear();
    return out;
  }
}

/** A dark opening: round on top, or a hole knocked through. */
const hollowDoor = (x: number, foot: number, w: number, h: number) =>
  `M${r1(x - w / 2)} ${r1(foot)}V${r1(foot - h + w / 2)}a${r1(w / 2)} ${r1(w / 2)} 0 0 1 ${r1(w)} 0V${r1(foot)}Z`;
function hollowBreach(x: number, y: number, r: number, rand: () => number): string {
  // Course by course, wherever a brick has gone.
  const h = 13;
  const rows = Math.max(2, Math.round((r * 2) / h));
  let [left, right] = ['', ''];
  for (let i = 0; i < rows; i++) {
    const half = r * Math.sqrt(1 - (((i + 0.5) / rows) * 2 - 1) ** 2);
    const [a, b, top] = [x - half * (0.75 + rand() * 0.6), x + half * (0.75 + rand() * 0.6), y - r + i * h];
    right += `L${r1(b)} ${r1(top)}L${r1(b)} ${r1(top + h)}`;
    left = `L${r1(a)} ${r1(top + h)}L${r1(a)} ${r1(top)}${left}`;
  }
  return `M${(right + left).slice(1)}Z`;
}
const dark = (d: string) => `<path fill="#010303" d="${d}"/>`;

/** A crack: straight runs, turning sharply, forking once. */
function hollowCrack(x: number, y: number, length: number, rand: () => number): string {
  let d = `M${r1(x)} ${r1(y)}`;
  const n = 5;
  for (let i = 1; i <= n; i++) {
    x += (rand() - 0.5) * length * 0.32;
    y += length / n;
    d += `L${r1(x)} ${r1(y)}`;
    if (i === 3) d += `l${r1((rand() - 0.5) * length * 0.5)} ${r1(length * 0.2)}M${r1(x)} ${r1(y)}`;
  }
  return d;
}

/** Dead vines hanging from a line. */
function hollowVines(m: Masonry, x0: number, x1: number, y: (x: number) => number, long: number, rand: () => number): void {
  for (let x = x0; x < x1; x += 9 + rand() * 26) {
    const [top, l, lean] = [y(x), long * (0.3 + rand() * 0.7), (rand() - 0.5) * 8];
    m.poly([[x - 1.8, top], [x + 1.8, top], [x + lean + 0.5, top + l], [x + lean - 0.5, top + l]], 0.55);
    for (let k = 0.2; k < 0.95; k += 0.22) {
      const [cx, cy, s] = [x + lean * k, top + l * k, rand() < 0.5 ? -1 : 1];
      m.poly([[cx, cy], [cx + s * 6, cy + 6], [cx + s * 1, cy + 9]], 0.6);
    }
  }
}

/** Stones where they fell, heaped highest in the middle. */
function hollowRubble(m: Masonry, x: number, y: number, spread: number, count: number, rand: () => number): void {
  for (let i = 0; i < count; i++) {
    const off = (rand() + rand() - 1) * spread;
    const s = 7 + rand() ** 2 * 20;
    const [cx, cy, a] = [x + off, y - (1 - Math.abs(off) / spread) * rand() * spread * 0.34, rand() * 1.2 - 0.6];
    const [c, n] = [Math.cos(a) * s, Math.sin(a) * s];
    const corner = (u: number, v: number): [number, number] => [cx + u * c - v * n * 0.65, cy + u * n + v * c * 0.65];
    m.poly([corner(-0.6, -0.5), corner(0.6, -0.5), corner(0.6, 0.1), corner(-0.6, 0.1)], 1.1);
    m.poly([corner(-0.6, 0.1), corner(0.6, 0.1), corner(0.6, 0.5), corner(-0.6, 0.5)], 0.6);
  }
}

/** The city stepping up the far wall: house after house, half of them roofless. */
function hollowCity(m: Masonry, rand: () => number): string {
  let out = '';
  for (const [foot, tall, tone] of [[330, 200, 0.75], [470, 120, 0.75], [640, 130, 0.85]]) {
    let holes = '';
    let cracks = '';
    for (let x = -400; x < 2000; ) {
      const w = 62 + rand() * 80;
      const h = tall * (0.6 + rand() * 0.75);
      const shell = rand() < 0.5;
      const [low, lean, seed] = [0.35 + rand() * 0.4, rand() < 0.5, rand() * 9];
      // Where its broken top runs, in whole courses.
      const top = (at: number) => {
        const k = (at - x) / w;
        return foot - (shell ? Math.round((h * Math.min(1, low + (lean ? k : 1 - k) * 0.8 + Math.sin(k * 9 + seed) * 0.09)) / 13) * 13 : h);
      };
      const n = 7;
      const line: [number, number][] = [];
      for (let i = 0; i < n; i++) line.push([x + (i / n) * w, top(x + ((i + 0.5) / n) * w)], [x + ((i + 1) / n) * w, top(x + ((i + 0.5) / n) * w)]);
      m.body([[x, foot], ...line, [x + w, foot]]);
      m.courses(x, foot - Math.ceil((h * 1.1) / 13) * 13, x + w, foot, tone, (_x, cy) => cy > top(_x) + 4, 24);
      if (!shell && rand() < 0.75) m.poly([[x - 5, foot - h], [x + w / 2, foot - h - w * 0.3], [x + w * (rand() < 0.5 ? 1.04 : 0.66), foot - h * 0.99]], tone * 0.95);
      for (let y = foot - 48; y > foot - h + 24; y -= 40)
        for (let c = x + 18; c < x + w - 14; c += 30) if (y - 24 > top(c) + 6 && rand() < 0.8) holes += hollowDoor(c, y, 11, 21);
      holes += hollowDoor(x + w * (0.35 + rand() * 0.3), foot, 18, 34);
      if (rand() < 0.3) holes += hollowBreach(x + w * 0.5, foot - h * 0.5, 9 + rand() * 9, rand);
      if (rand() < 0.4) cracks += hollowCrack(x + w * rand(), foot - h * 0.9, h * 0.7, rand);
      x += w + (rand() < 0.3 ? 14 + rand() * 26 : 1);
    }
    hollowRubble(m, -400 + rand() * 300, foot, 60, 5, rand);
    for (let x = -300; x < 1950; x += 130 + rand() * 170) hollowRubble(m, x, foot + 2, 46, 9, rand);
    // The ledge it stands on, lengths of it gone.
    out += m.done() + dark(holes) + `<path fill="none" stroke="#010303" stroke-width="1.8" d="${cracks}"/>`;
    m.body([[-400, foot], [2000, foot], [2000, foot + 60], [-400, foot + 60]]);
    for (let x = -400; x < 2000; x += 58) if (rand() < 0.75) m.box(x, foot, 57, 8, 1.15);
    m.courses(-400, foot + 10, 2000, foot + 62, tone * 0.7);
    hollowVines(m, -400, 2000, () => foot + 6, 46, rand);
    out += m.done();
  }
  return out;
}

/** The aqueduct across the back, its middle spans long gone. */
function hollowAqueduct(m: Masonry, rand: () => number): string {
  const [deck, step, foot] = [356, 118, 760];
  let out = '';
  for (let i = 0; i < 7; i++) {
    const x = 392 + i * step;
    // From the break: a pier standing alone, its arches down.
    const gone = i === 5;
    const top = gone ? 520 : deck;
    m.body([[x, top], [x + 34, top], [x + 34, foot], [x, foot]]).courses(x, top, x + 34, foot, 1, undefined, 17);
    if (!gone && i !== 4) {
      // The arch to the next pier, and the wall over it.
      const [cx, r, spring] = [x + 34 + (step - 34) / 2, (step - 34) / 2, 446];
      const over = (at: number) => spring - Math.sqrt(Math.max(0, r * r - (at - cx) ** 2));
      const curve = Array.from({ length: 13 }, (_, k): [number, number] => [cx - r + (k / 12) * 2 * r, over(cx - r + (k / 12) * 2 * r)]);
      if (i < 6) {
        m.body([[x + 33, deck], [x + step + 1, deck], [x + step + 1, spring], ...curve.reverse(), [x + 33, spring]]);
        m.courses(x + 34, deck, x + step, spring, 1, (px, py) => py < over(px) - 9, 24);
        for (let k = 0; k < 9; k++) {
          const [a, b] = [Math.PI - (k / 9) * Math.PI, Math.PI - ((k + 0.88) / 9) * Math.PI];
          const at = (q: number, rr: number): [number, number] => [cx + Math.cos(q) * rr, spring - Math.sin(q) * rr];
          m.poly([at(a, r), at(a, r + 10), at(b, r + 10), at(b, r)], 1.3);
        }
      }
      for (let k = 0; k < 4; k++) if (rand() < 0.7) m.box(x + k * (step / 4), deck - 12, step / 4 - 1, 13, 1.25);
      if (i < 6) hollowVines(m, x, x + step, () => deck + 4, 80, rand);
    } else if (!gone) {
      // The spring of an arch that leads nowhere.
      m.poly([[x + 33, deck], [x + 62, deck], [x + 54, deck + 16], [x + 44, deck + 20], [x + 42, deck + 46], [x + 33, deck + 62]], 1.2);
      m.box(x - 4, deck - 12, 52, 13, 1.25);
    }
    out += m.done();
  }
  return out;
}

/** The temple: its right side come down over its own steps. */
function hollowTemple(m: Masonry, rand: () => number): string {
  const [x0, x1, eave, floor] = [72, 508, 292, 590];
  const mid = (x0 + x1) / 2;
  let out = '';
  // The hall behind the columns, broken down to the right.
  const wall = (x: number) => (x < 345 ? eave : Math.round((eave + 26 + (x - 345) * 1.15 + Math.sin(x * 0.11) * 14) / 13) * 13);
  const top: [number, number][] = [];
  for (let x = 96; x < 490; x += 26) top.push([x, wall(x + 13)], [x + 26, wall(x + 13)]);
  m.body([[96, floor], ...top, [486, floor]]);
  m.courses(96, eave + 4, 486, floor, 0.62, (x, y) => y > wall(x) + 6);
  out += m.done() + dark(hollowDoor(mid - 10, floor, 82, 214) + hollowDoor(158, floor - 70, 30, 88) + hollowBreach(402, 500, 26, rand)) + `<path fill="none" stroke="#010303" stroke-width="2.4" d="${hollowCrack(212, 320, 190, rand)}${hollowCrack(350, 330, 170, rand)}"/>`;
  // Columns, fluted: four standing, one snapped, one a stump.
  const heights = [1, 1, 1, 1, 0.56, 0.2];
  heights.forEach((h, i) => {
    const [x, w] = [x0 + 28 + i * 76, 38];
    const y = floor - 12 - (floor - 12 - eave - 14) * h;
    for (let k = 0; k < 5; k++) {
      const [a, b] = [x - w / 2 + (k * w) / 5, x - w / 2 + ((k + 1) * w) / 5 - 1.5];
      const tone = [0.75, 1.15, 1.35, 1, 0.6][k];
      for (let s = y; s < floor - 12; s += 48) m.poly([[a, h < 1 && s === y ? s + (k % 2 ? 7 : -3) + k * 2 : s], [b, h < 1 && s === y ? s + (k % 2 ? 3 : 6) + k * 2 : s], [b, Math.min(s + 47, floor - 12)], [a, Math.min(s + 47, floor - 12)]], tone);
    }
    m.box(x - 25, floor - 13, 50, 13, 1.2);
    if (h === 1) m.box(x - 25, eave, 50, 15, 1.35);
  });
  hollowVines(m, x0, 340, () => eave, 90, rand);
  out += m.done();
  // The beam and the pediment, ending in the air over the snapped column.
  const slope = (x: number) => eave - 34 - 116 * (1 - Math.abs(x - mid) / (mid - x0 + 18));
  m.poly([[x0 - 14, eave], [x0 - 14, eave - 22], [372, eave - 22], [358, eave - 12], [366, eave]], 0.55);
  for (let x = x0 - 14; x < 340; x += 44) m.box(x, eave - 22, 42.5, 21, 1.15 + rand() * 0.25);
  const roof = [x0 - 18, 150, 230, mid, 330, 352].map((x): [number, number] => [x, slope(x)]);
  m.body([[x0 - 18, eave - 22], ...roof, [366, 214], [350, 226], [372, 244], [356, eave - 22]]);
  m.courses(x0 - 14, eave - 154, 356, eave - 22, 0.85, (x, y) => y > slope(x) + 19 && x < 346);
  for (let i = 0; i < roof.length - 1; i++) {
    const [[a, ya], [b, yb]] = [roof[i], roof[i + 1]];
    m.poly([[a, ya - 6], [b - 2, yb - 6], [b - 2, yb + 13], [a, ya + 13]], 1.45);
  }
  out += m.done() + dark(hollowBreach(206, eave - 60, 15, rand)) + `<path fill="none" stroke="#010303" stroke-width="2.2" d="${hollowCrack(300, 178, 100, rand)}${hollowCrack(150, 238, 50, rand)}"/>`;
  // The steps, and all that fell on them.
  for (let i = 0; i < 5; i++) for (let x = x0 - 22 - i * 13; x < x1 + 22 + i * 13; x += 62) if (rand() < 0.93) m.box(x, floor + i * 13, 60.5, 11.5, 1.25 - (i % 2) * 0.2);
  const drum = (x: number, y: number, l: number, r: number, a: number) => {
    const [c, n] = [Math.cos(a), Math.sin(a)];
    const at = (u: number, v: number): [number, number] => [x + u * c - v * n, y + u * n + v * c];
    for (let k = 0; k < 4; k++) m.poly([at(0, -r + (k * r) / 2), at(l, -r + (k * r) / 2), at(l, -r + ((k + 1) * r) / 2 - 1.5), at(0, -r + ((k + 1) * r) / 2 - 1.5)], [1.4, 1.15, 0.85, 0.55][k]);
    m.poly(Array.from({ length: 10 }, (_, k) => at(Math.cos((k / 5) * Math.PI) * r * 0.42, Math.sin((k / 5) * Math.PI) * r)), 1.5);
  };
  hollowRubble(m, 430, floor + 6, 110, 34, rand);
  out += m.done();
  drum(372, floor + 8, 66, 19, 0.16);
  out += m.done();
  drum(474, floor + 34, 58, 19, -0.3);
  out += m.done();
  m.poly([[398, 566], [512, 520], [520, 541], [406, 588]], 1.4).poly([[406, 588], [520, 541], [521, 549], [408, 597]], 0.7);
  return out + m.done();
}

/** The great arch, a river pouring out of it into the dark, one of its towers snapped off. */
function hollowFalls(m: Masonry, rand: () => number): string {
  const [cx, r, spring, sill] = [1306, 92, 262, 386];
  let out = '';
  const crown = (x: number) => Math.round((124 + (x > 1370 ? (x - 1370) * 0.9 : 0) + Math.sin(x * 0.09) * 11) / 13) * 13;
  const line: [number, number][] = [];
  for (let x = 1168; x < 1444; x += 23) line.push([x, crown(x + 11)], [x + 23, crown(x + 11)]);
  m.body([[1168, 800], ...line, [1444, 800]]);
  m.courses(1168, 104, 1444, 780, 0.85, (x, y) => y > crown(x) + 5 && !(y > spring - 4 && y < sill && Math.abs(x - cx) < r + 14) && Math.hypot(x - cx, y - spring) > r + 24);
  for (let k = 0; k < 13; k++) {
    const [a, b] = [Math.PI - (k / 13) * Math.PI, Math.PI - ((k + 0.9) / 13) * Math.PI];
    const at = (q: number, rr: number): [number, number] => [cx + Math.cos(q) * rr, spring - Math.sin(q) * rr];
    if (k !== 9) m.poly([at(a, r), at(a, r + 23), at(b, r + 23), at(b, r)], 1.35 + rand() * 0.2);
  }
  for (const s of [-1, 1]) for (let y = spring; y < sill; y += 25) m.box(s < 0 ? cx - r - 22 : cx + r, y, 22, 23.5, 1.25 + rand() * 0.2);
  // Its towers: the left near its height, the right broken off.
  for (const [x, w, y] of [[1118, 62, 92], [1436, 66, 330]]) {
    const jag = (at: number) => Math.round((y + ((at - x) / w) * (y > 200 ? 44 : 18) + Math.sin(at * 0.3) * 8) / 13) * 13;
    const rim: [number, number][] = [];
    for (let k = 0; k < 4; k++) rim.push([x + (k * w) / 4, jag(x + ((k + 0.5) * w) / 4)], [x + ((k + 1) * w) / 4, jag(x + ((k + 0.5) * w) / 4)]);
    m.body([[x, 800], ...rim, [x + w, 800]]);
    m.courses(x, y - 13, x + w, 780, 1.1, (px, py) => py > jag(px) + 4);
  }
  out += m.done();
  out += dark(hollowDoor(cx, sill, r * 2, sill - spring + r) + hollowDoor(1149, 236, 16, 44) + hollowDoor(1149, 372, 16, 44) + hollowDoor(1470, 474, 18, 46) + hollowBreach(1398, 470, 24, rand) + hollowBreach(1216, 520, 19, rand));
  out += `<path fill="none" stroke="#010303" stroke-width="2.4" d="${hollowCrack(1196, 160, 150, rand)}${hollowCrack(1420, 250, 160, rand)}${hollowCrack(1186, 400, 130, rand)}"/>`;
  hollowVines(m, cx - r - 60, cx + r + 40, (x) => (Math.abs(x - cx) < r ? spring - Math.sqrt(r * r - (x - cx) ** 2) : crown(x) + 8), 84, rand);
  m.box(cx - r - 8, sill, r * 2 + 16, 11, 1.3);
  hollowRubble(m, 1420, 640, 70, 16, rand);
  out += m.done();
  // The water: threads, each as bright as the light on it, spreading as they fall.
  const water = new Map<number, string>();
  for (let i = 0; i < 46; i++) {
    const k = rand() * 2 - 1;
    for (let y = sill - 6; y < 760; y += 34) {
      if (rand() < 0.2) continue;
      const [a, b] = [cx + k * (62 + (y - sill) * 0.05), cx + k * (62 + (y + 34 - sill) * 0.05)];
      const step = Math.round(Math.min(1, 0.07 + m.light(a, y) * 1.5) * 8);
      water.set(step, (water.get(step) ?? '') + `M${r1(a)} ${y}L${r1(b)} ${y + 30}`);
    }
  }
  out += `<path fill="#04100f" opacity="0.8" d="M${cx - 70} ${sill - 4}H${cx + 70}L${cx + 92} 780H${cx - 92}Z"/>`;
  for (const [step, d] of water) out += `<path fill="none" stroke="#a8f0e2" stroke-linecap="round" stroke-width="3" opacity="${r1((step / 8) * 7) / 10}" d="${d}"/>`;
  return out;
}

/** A wisp: a hot heart in a soft glow, with the motes it trails. */
function hollowWisp(x: number, y: number, k: number, way: number): string {
  let motes = '';
  for (let i = 1; i < 8; i++) motes += `<circle cx="${r1(x - way * i * 9 * k)}" cy="${r1(y + i * i * 0.55 * k)}" r="${r1((3.6 - i * 0.4) * k)}" opacity="${r1(8 - i) / 10}"/>`;
  return `<circle cx="${x}" cy="${y}" r="${r1(54 * k)}" fill="url(#bd-hollow-wisp)"/><g fill="#a5ecdf">${motes}</g><circle cx="${x}" cy="${y}" r="${r1(6.5 * k)}" fill="#eafff9"/>`;
}

function hollowBackdrop(arriving = false): string {
  const rand = seeded(29);
  const far = new Masonry(0.62, rand);
  const near = new Masonry(1, rand);
  const shade = (w: (typeof HOLLOW_WISPS)[number]) => `<circle cx="${w.x}" cy="${w.y}" r="${r1(w.r * 1.12)}" fill="url(#bd-hollow-shut)"/>`;
  const wisp = (w: (typeof HOLLOW_WISPS)[number], i: number) => hollowWisp(w.x, w.y, 0.75 + w.k * 0.4, i % 2 ? 1 : -1);
  let lights = '';
  if (arriving) {
    // One wisp in the black; then the others wake, and the dark lifts round each.
    for (const wave of [1, 2]) lights += `<g data-drift="dark${wave}">${HOLLOW_WISPS.filter((w) => w.wave === wave).map(shade).join('')}</g>`;
    for (const wave of [0, 1, 2]) lights += `<g data-drift="${wave ? `wake${wave}` : 'swim'}">${HOLLOW_WISPS.map((w, i) => (w.wave === wave ? wisp(w, i) : '')).join('')}</g>`;
  } else {
    HOLLOW_WISPS.forEach((w, i) => {
      const time = `style="--dur:${r1(9 + ((i * 3.7) % 6))}s;--delay:${r1(-i * 4.3)}s"`;
      lights += `<g class="bd-shut" ${time}>${shade(w)}</g>`;
    });
    HOLLOW_WISPS.forEach((w, i) => {
      const time = `style="--dur:${r1(9 + ((i * 3.7) % 6))}s;--delay:${r1(-i * 4.3)}s"`;
      lights += `<g class="bd-stray" style="--dur:${r1(7 + ((i * 2.3) % 5))}s;--delay:${r1(-i * 2.9)}s"><g class="bd-gutter" ${time}>${wisp(w, i)}</g></g>`;
    });
  }
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-hollow-deep" x1="0" y1="560" x2="0" y2="770" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#000000" stop-opacity="0"/><stop offset="0.6" stop-color="#000000" stop-opacity="0.8"/><stop offset="1" stop-color="#000000"/>
      </linearGradient>
      <radialGradient id="bd-hollow-wisp" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#d8fff4" stop-opacity="0.85"/><stop offset="0.25" stop-color="#8fe6d6" stop-opacity="0.4"/><stop offset="1" stop-color="#5fc9b8" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="bd-hollow-shut" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#010303"/><stop offset="0.55" stop-color="#010303" stop-opacity="0.96"/><stop offset="0.8" stop-color="#010303" stop-opacity="0.6"/><stop offset="1" stop-color="#010303" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect x="-400" width="2400" height="900" fill="#010303"/>
    <g class="bd-layer" data-depth="0.08">${hollowCity(far, rand)}</g>
    <g class="bd-layer" data-depth="0.15">${hollowAqueduct(new Masonry(0.8, rand), rand)}</g>
    <g class="bd-layer" data-depth="0.24">
      ${hollowTemple(near, rand)}${hollowFalls(near, rand)}
      <rect x="-400" y="560" width="2400" height="340" fill="url(#bd-hollow-deep)"/>
      ${lights}
    </g>
  </svg>`;
}

// ---------------------------------------------------------------------------
// Cinderfall: the waking volcano, as in play (render/volcano.ts, crater.ts, salamander.ts). Facets of black rock under
// a ruddy ash cloud; the volcano erupting from its lit mouth, lava down its flanks; basalt columns; pale ledges with
// a pool pouring off and fire salamanders on them; a black lake cracked with lava below. The dark is what lets the lava
// shine (the user, 2026-12-26: "more darkness and higher contrast").

type Dot = [number, number];
const outline = (pts: Dot[]) => `M${pts.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join('L')}Z`;
/** Facets gathered by color, so a cliff of a hundred is a handful of paths; a hair of stroke closes the seams between. */
class Facets {
  private tones = new Map<string, string>();
  add(color: string, ...pts: Dot[]): void {
    this.tones.set(color, (this.tones.get(color) ?? '') + outline(pts));
  }
  svg(): string {
    return [...this.tones].map(([c, d]) => `<path fill="${c}" stroke="${c}" stroke-width="0.8" d="${d}"/>`).join('');
  }
}

/** Cliffs of upright shards from x0 to x1: each a peak with a lit face and a shaded one, broken once on the way down. */
function cinderCliffs(x0: number, x1: number, top: (x: number) => number, step: number, floor: number, lit: string, dark: string, rand: () => number): string {
  const f = new Facets();
  const tone = (k: number) => toward(dark, lit, Math.round(k * 6) / 6);
  const broken = (y: number) => y + (floor - y) * (0.2 + rand() * 0.55);
  let [x, dip, low] = [x0, top(x0) + step, broken(top(x0) + step)];
  while (x < x1) {
    const w = step * (0.6 + rand() * 0.9);
    const px = x + w * (0.3 + rand() * 0.4);
    const py = top(px) - step * rand() * 1.3;
    const next = top(x + w) + step * (0.5 + rand() * 1.1);
    const mid = broken(py);
    const far = broken(next);
    const mx = px + (rand() - 0.5) * w * 0.6;
    const k = rand() * 0.3;
    f.add(tone(0.7 + k), [x, dip], [px, py], [mx, mid], [x, low]);
    f.add(tone(0.15 + k), [px, py], [x + w, next], [x + w, far], [mx, mid]);
    f.add(tone(0.42 + k), [x, low], [mx, mid], [px, floor], [x, floor]);
    f.add(tone(k * 0.8), [mx, mid], [x + w, far], [x + w, floor], [px, floor]);
    [x, dip, low] = [x + w, next, far];
  }
  return f.svg();
}

/** Lava's way down through `at` (x, y, width), ragged at its banks, islands of crust riding on it. */
function cinderStream(id: string, at: [number, number, number][], rand: () => number): string {
  const spots: [number, number, number][] = [];
  for (let i = 1; i < at.length; i++)
    for (let k = 0; k < 6; k++) {
      const [a, b, t] = [at[i - 1], at[i], k / 6];
      spots.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  spots.push(at[at.length - 1]);
  const bank = (side: number, k: number) => spots.map(([x, y, w]): Dot => [x + side * w * 0.5 * k * (0.9 + rand() * 0.2), y]);
  const shape = outline([...bank(-1, 1), ...bank(1, 1).reverse()]);
  const [top, foot] = [at[0][1], at[at.length - 1][1]];
  const len = 96;
  // The same crusts every `len` down, so they slide on without a jump.
  const crusts = Array.from({ length: 5 }, (_, i) => [(rand() - 0.5) * 1.05, (i + rand() * 0.9) * (len / 5), 0.1 + rand() * 0.24, 4 + rand() * 10, rand() * 9]);
  let rafts = '';
  for (let y = top - len; y < foot; y += len)
    for (const [side, down, wide, tall, turn] of crusts) {
      const [x, , w] = spots.reduce((a, b) => (Math.abs(b[1] - y - down) < Math.abs(a[1] - y - down) ? b : a));
      rafts += cayBlob(x + side * w, y + down, w * wide, tall, 0.3, turn);
    }
  return `<path fill="#ff5a1c" opacity="0.18" d="${outline([...bank(-1, 2.3), ...bank(1, 2.3).reverse()])}"/><path fill="#1a0d0b" d="${outline([...bank(-1, 1.3), ...bank(1, 1.3).reverse()])}"/>
      <clipPath id="bd-cinder-${id}"><path d="${shape}"/></clipPath><path fill="url(#bd-cinder-lava)" d="${shape}"/>
      <g clip-path="url(#bd-cinder-${id})"><g class="bd-pour" style="--len:${len}px"><path fill="#a8300c" opacity="0.75" d="${rafts}"/></g></g>`;
}

/** Half the cone's width, from its rim (0) to the foot of the painting (1). */
const coneHalf = (t: number) => 88 + 260 * t ** 1.5;

/** The volcano: a cone of facets, its mouth broken open toward you with the lava standing in it. */
function cinderVolcano(rand: () => number): string {
  const [cx, rimY, foot] = [452, 222, 910];
  const half = coneHalf;
  const [ways, beds] = [11, 6];
  const grid: Dot[][] = Array.from({ length: beds + 1 }, (_, j) =>
    Array.from({ length: ways + 1 }, (_, i) => {
      const [t, u] = [j / beds, (i / ways) * 2 - 1];
      const loose = i % ways ? 1 : 0.4;
      return [cx + t * 22 + u * half(t) + (rand() - 0.5) * 26 * loose * (0.4 + t), rimY + (foot - rimY) * t + (j ? (rand() - 0.5) * 34 : (i % 2 ? 5 : -3) + (1 - u * u) * 20)];
    }),
  );
  const f = new Facets();
  for (let j = 0; j < beds; j++)
    for (let i = 0; i < ways; i++) {
      const u = ((i + 0.5) / ways) * 2 - 1;
      // Lit by its own lava: warmest near the mouth and toward the middle, near black at its edges.
      const warm = 0.72 * (1 - Math.abs(u - 0.1) * 0.85) * (1 - (j / beds) * 0.55) + ([0.36, 0.14][j] ?? 0);
      const shade = (k: number) => toward('#1d1415', '#7a3020', Math.round(Math.max(0, Math.min(1, warm + k)) * 9) / 9);
      const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
      const k = (rand() - 0.5) * 0.24;
      f.add(shade(k + 0.07), a, b, d);
      f.add(shade(k - 0.09), b, c, d);
    }
  const back: Dot[] = [[366, 240], [374, 212], [386, 198], [398, 202], [414, 184], [432, 192], [454, 178], [472, 191], [492, 182], [506, 200], [518, 196], [530, 212], [540, 240]];
  return `
      <circle cx="452" cy="196" r="250" fill="url(#bd-cinder-hot)" opacity="0.8"/>
      <path fill="#5a2217" d="${outline(back)}"/><path fill="#7c2912" d="${outline([[384, 238], [392, 214], [414, 203], [452, 198], [488, 202], [512, 214], [522, 238]])}"/>
      <path fill="#ff7a1e" d="${cayBlob(452, 230, 68, 21, 0.05, 3)}"/><path fill="#ffc650" d="${cayBlob(450, 229, 58, 15, 0.08, 1)}"/>
      <path fill="#e8590f" d="${cayBlob(424, 226, 13, 3.6, 0.2, 2)}${cayBlob(462, 223, 15, 3.4, 0.2, 5)}${cayBlob(488, 231, 10, 3.4, 0.2, 1)}${cayBlob(446, 236, 11, 2.8, 0.2, 7)}"/>
      ${f.svg()}
      ${cinderStream('left', [[395, 236, 13], [378, 330, 12], [352, 470, 15], [326, 640, 20], [292, 930, 32]], rand)}
      ${cinderStream('main', [[470, 238, 40], [484, 330, 34], [478, 450, 42], [510, 620, 50], [524, 930, 78]], rand)}
      <path fill="#ffc650" d="M446 232Q470 242 494 232L492 250Q470 262 449 250Z"/>
      <circle cx="455" cy="232" r="96" fill="url(#bd-cinder-hot)" opacity="0.7"/>`;
}

/** An eruption: burning rock thrown out of the mouth, one on another, falling back down the slopes and cooling there. */
function cinderBombs(rand: () => number): string {
  let out = '';
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1;
    const [far, high, r] = [side * (24 + rand() * 118), 90 + rand() * 85, 4.5 + rand() * 5.5];
    const wait = i * 0.3 + rand() * 0.2;
    // Down on the slope, wherever the cone is wide enough to catch it.
    const land = 44 + 688 * (Math.max(0, Math.abs(far) - 72) / 260) ** (1 / 1.5);
    // In the arrival they fly as the name comes up, one after another.
    out += `<g transform="translate(${r1(440 + rand() * 28)} 226)"><g data-live="1 ${r1((1 - wait / 11) * 1000) / 1000}" class="bd-drift bd-bomb" style="--far:${r1(far)}px;--high:${r1(-high)}px;--land:${r1(land)}px;--delay:${r1((3 + wait) * 10) / 10}s"><circle r="${r1(r * 2.6)}" fill="url(#bd-cinder-hot)"/><path fill="#ff8420" d="${cayBlob(0, 0, r, r * 0.9, 0.25, i)}"/><path fill="#ffe28a" d="${cayBlob(-r * 0.15, -r * 0.15, r * 0.55, r * 0.5, 0.2, i + 3)}"/></g></g>`;
  }
  return out;
}

/** Basalt columns shoulder to shoulder, each with its flat six-sided top, their heights in broken steps. */
function cinderColumns(spots: [x: number, top: number][], w: number, lit: string, dark: string): string {
  const f = new Facets();
  for (const [x, top] of spots) {
    const h = w * 0.2;
    f.add(toward(dark, lit, 0.55), [x, top], [x + w * 0.27, top + h], [x + w * 0.27, 900], [x, 900]);
    f.add(toward(dark, lit, 0.3), [x + w * 0.27, top + h], [x + w * 0.76, top + h], [x + w * 0.76, 900], [x + w * 0.27, 900]);
    f.add(dark, [x + w * 0.76, top + h], [x + w, top], [x + w, 900], [x + w * 0.76, 900]);
    f.add(lit, [x, top], [x + w * 0.24, top - h], [x + w * 0.73, top - h], [x + w, top], [x + w * 0.76, top + h], [x + w * 0.27, top + h]);
  }
  return f.svg();
}

/** A pale ledge jutting from the rock, from `x0` to `x1` with its front lip at `y`, its underside broken into hanging points. */
function cinderLedge(x0: number, x1: number, y: number, rand: () => number): string {
  const deep = 58;
  const n = Math.round((x1 - x0) / 42);
  const along = (k: number) => x0 + ((x1 - x0) * k) / n;
  const lip: Dot[] = Array.from({ length: n + 1 }, (_, i) => [along(i), y + (i % n ? (rand() - 0.5) * 13 : -16)]);
  const rear: Dot[] = Array.from({ length: n + 1 }, (_, i) => [along(i) + (i ? (i === n ? -26 : 0) : 26), y - deep + (rand() - 0.5) * 12]);
  const f = new Facets();
  lip.slice(1).forEach(([x, ly], i) => {
    const [ax, ay] = lip[i];
    const [d1, d2] = [16 + rand() * 9, 16 + rand() * 9];
    f.add(i % 2 ? '#4a3a38' : '#3d3030', [ax, ay], [x, ly], [x - 3, ly + d1], [ax + 3, ay + d2]);
    const tip = 26 + rand() * 52 * Math.sin(((i + 0.8) / (n + 0.6)) * Math.PI);
    f.add(i % 2 ? '#1f1718' : '#2a1f1f', [ax + 3, ay + d2], [x - 3, ly + d1], [(ax + x) / 2 + 5, ly + d1 + tip]);
  });
  let cracks = '';
  for (let i = 1; i < n; i++) cracks += `M${r1(lip[i][0])} ${r1(lip[i][1])}l${r1((rand() - 0.5) * 24)} ${r1(-deep * 0.4)}l${r1((rand() - 0.5) * 30)} ${r1(-deep * 0.3)}`;
  return `${f.svg()}<path fill="#7d706a" d="${outline([...lip, ...rear.reverse()])}"/><path fill="#94867e" d="${cayBlob((x0 + x1) / 2 - 20, y - 32, (x1 - x0) * 0.32, 13, 0.16, 4)}"/><path fill="none" stroke="#544845" stroke-width="2" stroke-linejoin="round" d="${cracks}"/><path fill="none" stroke="#b3a298" stroke-width="2" d="M${lip.map(([x, ly]) => `${r1(x)} ${r1(ly)}`).join('L')}"/>`;
}

/** A tumbled rock: a lit top and two darker sides. */
const cinderRock = (x: number, y: number, k: number) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="2" cy="1" rx="25" ry="6" fill="#2a2020" opacity="0.5"/><path fill="#2b2223" d="M-22 0L-19 -16L-2 -12L4 2Z"/><path fill="#1c1617" d="M4 2L-2 -12L18 -17L23 -2Z"/><path fill="#51403d" d="M-19 -16L-6 -25L11 -25L18 -17L-2 -12Z"/></g>`;

/** A pool standing on a ledge, sulfur yellow round it, pouring off the front into the lake. */
function cinderPool(x: number, y: number, rand: () => number): string {
  return `<path fill="#94763a" opacity="0.7" d="${cayBlob(x, y - 27, 82, 24, 0.12, 2)}"/>
      ${cinderStream('pool', [[x - 4, y - 24, 36], [x - 6, y + 6, 30], [x - 14, y + 60, 20], [x - 8, y + 370, 32]], rand)}
      <path fill="#33191a" d="${cayBlob(x, y - 29, 60, 17, 0.1, 5)}"/><path fill="#ff7a1e" d="${cayBlob(x, y - 27, 53, 13, 0.08, 5)}"/><path fill="#ffc650" d="${cayBlob(x - 2, y - 27, 42, 9, 0.12, 2)}"/>
      <path fill="#e8590f" d="${cayBlob(x - 18, y - 29, 10, 2.4, 0.2, 2)}${cayBlob(x + 14, y - 25, 12, 2.4, 0.2, 5)}"/>
      <path fill="#ffc650" d="M${x - 21} ${y - 20}Q${x - 4} ${y - 12} ${x + 13} ${y - 20}L${x + 9} ${y + 2}H${x - 20}Z"/>
      <circle cx="${x}" cy="${y - 24}" r="118" fill="url(#bd-cinder-hot)" opacity="0.65"/>`;
}

/** The lake: black plates of crust, lava in the cracks between, larger toward you. */
function cinderLake(rand: () => number): string {
  const rows: Dot[][] = [];
  for (let y = 664, cell = 46; y < 1040; y += cell * 0.42, cell *= 1.2)
    rows.push(Array.from({ length: 53 }, (_, i): Dot => [800 + (i - 26 + (rand() - 0.5) * 0.5) * cell, y + (rand() - 0.5) * cell * 0.3]));
  let [thin, wide] = ['', ''];
  rows.forEach((row, n) =>
    row.forEach((at, i) => {
      const run = (to: Dot | undefined) => {
        if (!to || Math.max(at[0], to[0]) < -400 || Math.min(at[0], to[0]) > 2000) return;
        const [mx, my] = [(at[0] + to[0]) / 2 + (rand() - 0.5) * 16, (at[1] + to[1]) / 2 + (rand() - 0.5) * 5];
        const d = `M${Math.round(at[0])} ${Math.round(at[1])}L${Math.round(mx)} ${Math.round(my)}L${Math.round(to[0])} ${Math.round(to[1])}`;
        if (rand() < 0.45) wide += d;
        else thin += d;
      };
      if (rand() < 0.9) run(row[i + 1]);
      if ((i + n) % 2 === 0) run(rows[n + 1]?.reduce((a, b) => (Math.abs(b[0] - at[0]) < Math.abs(a[0] - at[0]) ? b : a)));
    }),
  );
  const strokes = [[wide, 15, '#7a1e08', 0.5], [thin, 6, '#8a240a', 0.55], [thin, 2.4, '#e8590f', 0.9], [wide, 5.5, '#ff6a18', 1], [wide, 2, '#ffc650', 1]] as const;
  return `<rect x="-400" y="640" width="2400" height="260" fill="url(#bd-cinder-lake)"/><g fill="none" stroke-linejoin="round" stroke-linecap="round">${strokes.map(([d, w, c, o]) => `<path stroke="${c}" stroke-width="${w}" opacity="${o}" d="${d}"/>`).join('')}</g>`;
}

function cinderBackdrop(): string {
  const rand = seeded(29);
  // The ash cloud's lobes, their undersides lit by the mouth.
  let ash = '';
  for (const [x, y, rx, ry, c] of [[-120, 96, 330, 74, '#3a2422'], [560, 100, 380, 66, '#5a2c22'], [1120, 92, 360, 72, '#432723'], [1700, 108, 360, 80, '#3a2422'], [250, 62, 340, 62, '#30201f'], [860, 56, 360, 58, '#38211f'], [1430, 54, 380, 62, '#2c1d1d'], [500, 14, 520, 48, '#221718'], [1240, 8, 560, 46, '#201617'], [-120, 16, 420, 50, '#201617']] as const)
    ash += `<path fill="${c}" d="${cayBlob(x, y, rx, ry, 0.16, x * 0.01 + y)}"/>`;
  let embers = '';
  for (let i = 0; i < 24; i++) {
    const x = -200 + rand() * 2000;
    embers += `<circle class="bd-drift bd-ember" r="${r1(2 + rand() * 2.5)}" fill="url(#bd-cinder-spark)" style="--x:${r1(x)}px;--y:${r1(900 + rand() * 60)}px;--delay:${r1(-rand() * 24)}s;--dur:${r1(12 + rand() * 12)}s"/>`;
  }
  const columns: [number, number][] = [];
  for (let x = 1262, i = 0; x < 2000; x += 41, i++) columns.push([x, 470 - Math.min(i, 9) * 34 + [0, 26, -22, 12, -34, 18][i % 6]]);
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-cinder-sky" x1="0" y1="0" x2="0" y2="420" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#1a1213"/><stop offset="0.45" stop-color="#4a241d"/><stop offset="1" stop-color="#8a3a1e"/>
      </linearGradient>
      <linearGradient id="bd-cinder-lake" x1="0" y1="640" x2="0" y2="900" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#4a180c"/><stop offset="0.25" stop-color="#1c1010"/><stop offset="1" stop-color="#141011"/>
      </linearGradient>
      <linearGradient id="bd-cinder-heat" x1="0" y1="430" x2="0" y2="690" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#b8330e" stop-opacity="0"/><stop offset="1" stop-color="#b8330e" stop-opacity="0.45"/>
      </linearGradient>
      <linearGradient id="bd-cinder-lava" x1="0" y1="220" x2="0" y2="860" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#ffc650"/><stop offset="0.3" stop-color="#ff9a30"/><stop offset="1" stop-color="#f0620f"/>
      </linearGradient>
      <radialGradient id="bd-cinder-hot" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ff9a3a" stop-opacity="0.75"/><stop offset="0.45" stop-color="#ff5a1c" stop-opacity="0.3"/><stop offset="1" stop-color="#ff5a1c" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="bd-cinder-spark" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#fff0c0"/><stop offset="0.4" stop-color="#ffa040" stop-opacity="0.9"/><stop offset="1" stop-color="#ff6a1e" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect x="-400" width="2400" height="900" fill="url(#bd-cinder-sky)"/>
    <g class="bd-layer" data-depth="0.05">
      ${ash}
      <g class="bd-drift bd-bolt"><circle cx="1130" cy="120" r="210" fill="#ffb090" opacity="0.16"/><path fill="none" stroke="#ffd9c4" stroke-width="3.5" stroke-linejoin="round" d="M1118 74L1140 112L1124 130L1152 172L1138 188L1160 236M1152 172L1182 192L1190 214"/></g>
    </g>
    <g class="bd-layer" data-depth="0.1">
      ${cinderCliffs(-400, 2000, (x) => 292 + Math.sin(x * 0.008) * 34, 62, 700, '#4a2c28', '#241718', rand)}
      <rect x="-400" y="430" width="2400" height="270" fill="url(#bd-cinder-heat)"/>
    </g>
    <g class="bd-layer" data-depth="0.16">${cinderLake(rand)}</g>
    <g class="bd-layer" data-depth="0.2">
      ${cinderVolcano(rand)}
      ${cinderBombs(rand)}
    </g>
    <g class="bd-layer" data-depth="0.3">
      ${cinderCliffs(-400, 96, (x) => 250 + Math.max(0, x) * 2.4, 74, 900, '#3b2b2b', '#140e0f', rand)}
      ${cinderColumns(columns.map(([x, top]): [number, number] => [x + 21, top - 46]), 41, '#40312f', '#130d0e')}
      ${cinderColumns(columns.slice(0, 3), 41, '#574541', '#1a1213')}
      ${cinderLedge(-420, 268, 612, rand)}${cinderRock(40, 566, 1.1)}${cinderRock(84, 574, 0.7)}
      ${cinderLedge(1010, 1420, 572, rand)}
      ${cinderPool(1322, 566, rand)}
      ${cinderColumns(columns.slice(3), 41, '#574541', '#1a1213')}
      <g transform="translate(380 0) scale(-1 1)">${cinderSalamander(222, 590, 1.05, 0)}</g>
      ${cinderSalamander(1140, 555, 1.12, 48)}
    </g>
    <g class="bd-layer" data-depth="0.5">
      <g data-drift="rise">${embers}</g>
    </g>
  </svg>`;
}

/**
 * A fire salamander, as in play: chunky, matte black with bold orange patches, big dark eyes. It walks its ledge
 * (`bd-patrol`) and turns at each end, its legs stepping in diagonal pairs and its tail swaying; with `walk` 0 it
 * rests. Faces west at `x`, its feet at `y`.
 */
function cinderSalamander(x: number, y: number, k: number, walk: number): string {
  // Local coordinates: head toward -x, the tail out to +104, feet at y = 14.
  const leg = (hx: number, far: boolean, delay: number) =>
    `<g${walk ? ` class="bd-leg" style="--delay:${delay}s"` : ''}><path fill="none" stroke="${far ? '#171314' : '#2b2628'}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" d="M${hx} 2L${hx + 3} 8L${hx - 3} 12"/><path fill="none" stroke="${far ? '#171314' : '#2b2628'}" stroke-width="2.6" stroke-linecap="round" d="M${hx - 3} 12l-6 1M${hx - 3} 12l-4 3M${hx - 2} 12l0 4"/></g>`;
  const patch = (list: [number, number, number, number][]) => list.map(([px, py, rx, ry]) => cayBlob(px, py, rx, ry, 0.12, px)).join('');
  const body = `
            ${leg(-6, true, -0.35)}${leg(30, true, 0)}
            <g${walk ? ' class="bd-tail"' : ''}><path fill="#2b2628" d="M30 -9C52 -12 78 -2 104 9C80 11 54 11 30 8Z"/><path fill="#f7a325" d="${patch([[48, -3, 6, 3.6], [64, 0.5, 5, 3], [79, 4, 4, 2.2]])}"/></g>
            <path fill="#2b2628" d="M-14 -9C4 -15 26 -14 36 -8C40 -3 39 5 34 8C18 13 0 12 -14 7Z"/>
            <path fill="#1b1718" d="M-14 4C2 8 22 9 37 3C37 6 36 7 34 8C18 13 0 12 -14 7Z"/>
            <path fill="#2b2628" d="M-10 -9C-18 -14 -32 -13 -40 -6C-45 -1 -43 5 -36 7C-26 10 -16 9 -10 7Z"/>
            <path fill="#1b1718" d="M-42 2C-32 5 -22 5 -12 4L-10 7C-16 9 -26 10 -36 7C-40 6 -42 4 -42 2Z"/>
            <path fill="#f7a325" d="${patch([[-3, -5, 6, 4], [12, -7, 7.5, 4.2], [28, -4, 6, 4], [4, 3, 4, 2.4], [20, 3.5, 4.4, 2.4], [-17, -7.5, 4.4, 2.8]])}"/>
            <circle cx="-31" cy="-9.5" r="4.8" fill="#2b2628"/><circle cx="-31.6" cy="-9.8" r="3.7" fill="#0b0809"/><circle cx="-32.9" cy="-11.2" r="1.2" fill="#ffffff"/>
            ${leg(-6, false, 0)}${leg(30, false, -0.35)}`;
  return `
      <g transform="translate(${r1(x)} ${r1(y - 14 * k)}) scale(${k})">
        <ellipse cx="26" cy="15" rx="66" ry="5" fill="#2a2020" opacity="${walk ? 0 : 0.45}"/>
        ${walk ? `<g data-live="2 0.12" class="bd-patrol" style="--walk:${r1(-walk / k)}px"><g class="bd-face">${body}</g></g>` : body}
      </g>`;
}

// Copperhill Mines: the working copper mine, as in play (render/mineshaft.ts, workings.ts, bats.ts): a closed timber
// shaft, no sky. A great seam of raw copper broken through the planks over the island, weathered green in places; the
// waterwheel turning under its flume in the gap to the left, the lift riding beside its landing to the right; loaded
// carts crossing a trestle from wall to wall; galleries below, their lanterns shrinking into the dark. Little brown bats
// fly and hang asleep. The bottom corners stay clear.

/** Where the shaft's walls run to: its far corners' lines meet here. */
const SHAFT_VP = { x: 800, y: 470 };
/** The far wall's corners, and where the trestle runs out of one side wall and into the other. */
const SHAFT = { left: 230, right: 1370, mouthL: 176, mouthR: 1424, track: 600 };
const minePoly = (color: string, ...pts: Dot[]) => `<path fill="${color}" d="${outline(pts)}"/>`;
/** A squared timber from a to b: a dark side, a face, a worn light edge. */
function timber(a: Dot, b: Dot, w: number, face = '#5d4731', edge = '#94744e', side = '#33251a'): string {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [nx, ny] = [(-(b[1] - a[1]) / l) * w * 0.5, ((b[0] - a[0]) / l) * w * 0.5];
  // The light edge is whichever looks up, or left on an upright.
  const s = ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0) ? -1 : 1;
  const strip = (from: number, to: number, c: string) =>
    minePoly(c, [a[0] + nx * from * s, a[1] + ny * from * s], [b[0] + nx * from * s, b[1] + ny * from * s], [b[0] + nx * to * s, b[1] + ny * to * s], [a[0] + nx * to * s, a[1] + ny * to * s]);
  return strip(-1, 1, face) + strip(-1, -0.45, side) + strip(0.72, 1, edge);
}

/** Long planks from post to post, no two courses alike, their grain running along them. */
function mineWall(rand: () => number): string {
  const f = new Facets();
  let [seams, grain] = ['', ''];
  for (let y = -6, h = 0; y < 900; y += h) {
    h = 22 + rand() * 9;
    for (let x = -340; x < 2000; x += 285) f.add(toward('#33271c', '#57442f', Math.round(rand() * 5) / 5), [x, y], [x + 285, y], [x + 285, y + h], [x, y + h]);
    seams += `M-400 ${r1(y)}H2000`;
    for (let i = 0; i < 9; i++) grain += `M${Math.round(-380 + rand() * 2300)} ${r1(y + 5 + rand() * (h - 9))}q50 ${r1(rand() * 5 - 2.5)} ${Math.round(70 + rand() * 90)} 0`;
  }
  let frame = '';
  for (const y of [18, 296, 560, 742]) frame += timber([-400, y], [2000, y], 22);
  for (const x of [-55, 515, 800, 1085, 1655]) frame += timber([x, -10], [x, 910], 24);
  return `${f.svg()}<path fill="none" stroke="#150e09" stroke-width="2.6" d="${seams}"/><path fill="none" stroke="#1d140d" stroke-opacity="0.55" stroke-width="1.3" d="${grain}"/>${frame}`;
}

/** A side wall, its planks running from the far corner out past the screen's edge, posts growing toward you. */
function mineSide(corner: number, outer: number, rand: () => number): string {
  const t = (outer - SHAFT_VP.x) / (corner - SHAFT_VP.x);
  const far = (y: number) => SHAFT_VP.y + (y - SHAFT_VP.y) * t;
  const f = new Facets();
  let [seams, beams, posts] = ['', '', ''];
  for (let y = -30; y < 930; y += 26) {
    f.add(toward('#2a1f16', '#4d3b29', Math.round(rand() * 5) / 5), [corner, y], [corner, y + 26], [outer, far(y + 26)], [outer, far(y)]);
    seams += `M${corner} ${y}L${outer} ${Math.round(far(y))}`;
  }
  for (const y of [18, 296, 742]) beams += minePoly('#5a452f', [corner, y - 11], [corner, y + 11], [outer, far(y + 11)], [outer, far(y - 11)]) + minePoly('#8a6c48', [corner, y - 11], [corner, y - 8], [outer, far(y - 8)], [outer, far(y - 11)]);
  const way = Math.sign(outer - corner);
  for (const [out, w] of [[118, 30], [330, 46]]) posts += timber([corner + way * out, -10], [corner + way * out, 910], w);
  return `${f.svg()}<path fill="none" stroke="#120c08" stroke-width="3" d="${seams}"/>${beams}${posts}${timber([corner, -10], [corner, 910], 28, '#654d35', '#a08059')}`;
}

/** The seam: broken facets of raw copper in a bed of dark slate, green where it has weathered. Its body lies between `top` and `foot`. */
function mineSeam(rand: () => number): string {
  const [x0, x1, ways, beds] = [286, 1106, 34, 13];
  const top = (x: number) => 34 + 0.00016 * (x - 640) ** 2 + Math.sin(x * 0.021) * 15;
  const foot = (x: number) => 446 - 0.00102 * (x - 760) ** 2 + Math.sin(x * 0.017 + 1) * 24;
  const f = new Facets();
  const grid = Array.from({ length: beds + 1 }, (_, j) =>
    Array.from({ length: ways + 1 }, (_, i) => {
      const x = x0 + ((x1 - x0) * i) / ways;
      const [a, b] = [top(x) - 20, foot(x) + 24];
      const rim = j === 0 || j === beds;
      return { x: x + (rand() - 0.5) * 22, y: a + ((b - a) * j) / beds + (rand() - 0.5) * (rim ? 34 : 20), z: 0 };
    }),
  );
  // Bosses of rock stand out of the face, each lit on its upper left and dark in the hollows round it.
  const bosses = Array.from({ length: 21 }, (_, i): [number, number, number] => {
    const x = x0 + 40 + ((x1 - x0 - 80) * ((i * 0.618) % 1));
    return [x, top(x) + (foot(x) - top(x)) * (0.1 + rand() * 0.8), 44 + rand() * 46];
  });
  const swell = (x: number, y: number) => Math.max(0, ...bosses.map(([bx, by, r]) => 1 - ((x - bx) ** 2 + ((y - by) * 1.2) ** 2) / r ** 2));
  for (const row of grid) for (const p of row) p.z = Math.sqrt(swell(p.x, p.y)) * 1.9 + rand() * 0.75;
  type Knot = (typeof grid)[number][number];
  const facet = (a: Knot, b: Knot, c: Knot) => {
    const [x, y] = [(a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3];
    // Which way it faces, from its corners' heights; lit from the upper left.
    const [ux, uy, uz, vx, vy, vz] = [b.x - a.x, b.y - a.y, (b.z - a.z) * 30, c.x - a.x, c.y - a.y, (c.z - a.z) * 30];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(...n) * (Math.sign(n[2]) || 1);
    const lit = Math.max(0, Math.min(1, 0.5 + (-n[0] * 0.45 - n[1] * 0.62) / l + (n[2] / l - 0.7) * 0.3 - (swell(x, y) < 0.12 ? 0.24 : 0)));
    // In the bed: 0 at the middle of the seam, 1 at its rim. A bar of slate runs through it.
    const across = Math.abs((y - top(x)) / (foot(x) - top(x)) - 0.5) * 2;
    const along = Math.abs((x - (x0 + x1) / 2) / ((x1 - x0) / 2));
    const bar = Math.abs(y - (250 + Math.sin(x * 0.012) * 46 + (x - 700) * 0.12)) < 17 + Math.sin(x * 0.03) * 13;
    // Brightest at its heart, darker out toward the rock.
    const k = Math.round(Math.max(0, lit * (1.12 - 0.42 * across ** 2 - 0.3 * along ** 3)) * 7) / 7;
    const green = Math.sin(x * 0.0165 + 0.6) + Math.sin(y * 0.03 + x * 0.006) > 1.34;
    if (across > 0.86 || along > 0.92 || bar) f.add(toward('#181414', '#4f4743', k), [a.x, a.y], [b.x, b.y], [c.x, c.y]);
    else if (green) f.add(toward('#1f5145', '#86c4a6', k), [a.x, a.y], [b.x, b.y], [c.x, c.y]);
    else f.add(k < 0.5 ? toward('#5f2818', '#b4552a', k * 2) : toward('#b4552a', '#f7a570', k * 2 - 1), [a.x, a.y], [b.x, b.y], [c.x, c.y]);
  };
  for (let j = 0; j < beds; j++)
    for (let i = 0; i < ways; i++) {
      const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
      if ((i + j) % 2) facet(a, b, d), facet(b, c, d);
      else facet(a, b, c), facet(a, c, d);
    }
  // The hole it broke: black behind it, the planks' torn ends sticking out over the rock.
  const hole: Dot[] = [...grid[0].map((p): Dot => [p.x, p.y - 12]), ...grid[beds].map((p): Dot => [p.x, p.y + 12]).reverse()];
  let torn = '';
  for (let i = 0; i < 9; i++)
    for (const side of [0, 1]) {
      const row = side ? grid.map((r) => r[ways]) : grid.map((r) => r[0]);
      const p = row[1 + i];
      const [way, long, h] = [side ? -1 : 1, 16 + rand() * 40, 13];
      const x = p.x - way * 14;
      torn += minePoly(i % 2 ? '#4a3827' : '#58432e', [x, p.y - h], [x + way * long, p.y - h + 3], [x + way * long * 0.6, p.y - 2], [x + way * long * 0.85, p.y + h - 4], [x, p.y + h]);
    }
  return `${minePoly('#0d0907', ...hole)}${f.svg()}${torn}<circle cx="700" cy="230" r="430" fill="url(#bd-mine-sheen)"/>`;
}

/** A light on something: a glow, and a lantern hung in it. */
const mineGlow = (x: number, y: number, r: number, o = 1) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r}" fill="url(#bd-mine-lamp)" opacity="${o}"/>`;
function mineLantern(x: number, y: number, k = 1): string {
  return `${mineGlow(x, y, 104 * k)}<g transform="translate(${x} ${y}) scale(${k})"><path fill="none" stroke="#17100b" stroke-width="2" d="M0 -24V-13M-5 -10A5 5 0 0 1 5 -10"/><path fill="#ffd590" d="M-6 -7H6L7 8H-7Z"/><path fill="#fff3cf" d="M-3 -3H3V6H-3Z"/><path fill="#2a1d14" d="M-9 -7L-4 -12H4L9 -7ZM-9 8H9V12H-9Z"/></g>`;
}

/** A side tunnel, its sill at (x, y): timber sets running back to a far lantern, track coming out of it. */
function mineTunnel(x: number, y: number, k: number): string {
  let sets = '';
  for (const [s, c] of [[0.8, '#4a3624'], [0.62, '#3b2a1c'], [0.47, '#2c1f15']] as const) sets += `<path fill="none" stroke="${c}" stroke-width="${r1(11 * s)}" d="M${r1(-52 * s)} ${r1(-20 * (1 - s))}V${r1(-112 * s - 14 * (1 - s))}H${r1(52 * s)}V${r1(-20 * (1 - s))}"/>`;
  return `<g transform="translate(${x} ${y}) scale(${k})"><path fill="#0a0705" d="M-58 0V-116H58V0Z"/><path fill="#261a12" d="M-58 0H58L20 -20H-20Z"/>${sets}${mineGlow(0, -58, 52, 0.9)}<circle cy="-58" r="4" fill="#ffd590"/>
      <path fill="none" stroke="#77706a" stroke-width="3" d="M-22 0L-8 -19M22 0L8 -19"/>${timber([-60, 0], [-60, -118], 17)}${timber([60, 0], [60, -118], 17)}${timber([-78, -122], [78, -122], 19, '#6b5239', '#a08059')}</g>`;
}

/** A deck with its rail, from x0 to x1, its front edge at y. */
function mineDeck(x0: number, x1: number, y: number, k: number, rail = true): string {
  let [boards, posts] = ['', ''];
  for (let x = x0 + 19 * k; x < x1; x += 21 * k) boards += `M${r1(x)} ${y}L${r1(x + (800 - x) * 0.03)} ${r1(y - 26 * k)}`;
  for (let x = x0 + 14; x < x1; x += 92 * k) posts += timber([x, y - 2], [x, y - 42 * k], 6 * k);
  return `${minePoly('#6d5740', [x0, y], [x1, y], [x1 + (800 - x1) * 0.03, y - 26 * k], [x0 + (800 - x0) * 0.03, y - 26 * k])}<path fill="none" stroke="#2c2016" stroke-width="${r1(1.8 * k)}" d="${boards}"/>${timber([x0 - 4, y + 5 * k], [x1 + 4, y + 5 * k], 13 * k)}${rail ? posts + timber([x0, y - 42 * k], [x1, y - 42 * k], 6 * k) + timber([x0, y - 24 * k], [x1, y - 24 * k], 4 * k) : ''}`;
}

/** Cut ore heaped on a floor: rock, copper and a little green. Its foot is at (x, y), `w` wide. */
function mineOre(x: number, y: number, w: number, h: number, rand: () => number): string {
  const f = new Facets();
  const tones = [['#6d2f1b', '#c8683a', '#f09a64'], ['#6d2f1b', '#c8683a', '#f09a64'], ['#26211f', '#4f4845', '#6f6762'], ['#255a4c', '#4fa088', '#86c4a6']];
  const rows = Math.max(2, Math.round(h / 11));
  for (let j = rows - 1; j >= 0; j--) {
    const [cy, half] = [y - ((h - 8) * j) / rows, (w / 2) * (1 - (j / rows) ** 1.3)];
    const n = Math.max(1, Math.round(half / 9));
    for (let i = 0; i < n; i++) {
      const [cx, r] = [x - half + ((i + 0.5) / n) * half * 2 + (rand() - 0.5) * 5, 9 + rand() * 4];
      const [dark, mid, lit] = tones[Math.floor(rand() ** 1.2 * 4)];
      const p = Array.from({ length: 6 }, (_, q): Dot => [cx + Math.cos((q / 6) * Math.PI * 2 + 0.3) * r * (0.8 + rand() * 0.35), Math.min(y, cy - r * 0.4 + Math.sin((q / 6) * Math.PI * 2 + 0.3) * r * (0.75 + rand() * 0.3))]);
      const c: Dot = [cx - r * 0.1, cy - r * 0.55];
      f.add(dark, p[0], p[1], p[2], c), f.add(mid, p[2], p[3], c), f.add(mid, p[5], p[0], c), f.add(lit, p[3], p[4], p[5], c);
    }
  }
  return f.svg();
}

/** An iron ore cart, heaped, its wheels on the rails at y = 0. */
function mineCart(x: number, rand: () => number): string {
  return `<g transform="translate(${x} 0)">${mineOre(0, -42, 66, 26, rand)}${minePoly('#7a4a34', [-39, -46], [39, -46], [30, -12], [-30, -12])}${minePoly('#543021', [-34, -29], [34, -29], [30, -12], [-30, -12])}${minePoly('#a2694a', [-42, -48], [42, -48], [41, -42], [-41, -42])}<path fill="none" stroke="#3b231a" stroke-width="3" d="M-18 -42L-14 -13M18 -42L14 -13"/>
      ${[-19, 19].map((w) => `<circle cx="${w}" cy="-8" r="9" fill="#2b2929"/><circle cx="${w}" cy="-8" r="5.5" fill="#5b595b"/><circle cx="${w}" cy="-8" r="2" fill="#2b2929"/>`).join('')}</g>`;
}

/** The trestle from wall to wall: splayed bents with their braces going down out of sight, sleepers and rails on top. */
function mineTrestle(): string {
  const { mouthL, mouthR, track } = SHAFT;
  let [bents, sleepers] = ['', ''];
  const step = (mouthR - mouthL) / 9;
  for (let i = 0; i < 9; i++) {
    const x = mouthL + step * (i + 0.5);
    const at = (side: number, y: number): Dot => [x + side * (16 + (y - track) * 0.13), y];
    bents += timber(at(-1, track + 12), at(-1, 910), 13) + timber(at(1, track + 12), at(1, 910), 13);
    for (const y of [664, 760, 860]) bents += timber([at(-1, y)[0] - 9, y], [at(1, y)[0] + 9, y], 9);
    bents += timber(at(-1, 672), at(1, 752), 6) + timber(at(1, 672), at(-1, 752), 6);
    // Braces to the next bent.
    if (i < 8) bents += timber([x + 28, 668], [x + step - 26, track + 26], 8, '#4c3926', '#775c3d');
  }
  for (let x = mouthL + 8; x < mouthR; x += 26) sleepers += minePoly('#7d6549', [x, track + 7], [x + 15, track + 7], [x + 15, track - 1], [x, track - 1]) + minePoly('#4a3725', [x, track + 7], [x + 15, track + 7], [x + 15, track + 14], [x, track + 14]);
  return `${bents}${timber([mouthL, track + 20], [mouthR, track + 20], 16, '#5d4731', '#8f7150')}${sleepers}<path stroke="#8d8782" stroke-width="4" d="M${mouthL} ${track - 1}H${mouthR}"/><path stroke="#3a3637" stroke-width="2" d="M${mouthL} ${track + 2}H${mouthR}"/>`;
}

/** Where the trestle's track goes into a side wall, seen at a slant: `at` its near edge, `corner` the far one. */
function mineMouth(at: number, corner: number): string {
  const way = Math.sign(at - corner);
  const [near, back] = [at + way * 26, at - way * 24];
  const { track } = SHAFT;
  return `${minePoly('#090605', [near, track + 25], [near, track - 128], [back, track - 128], [back, track + 13])}${mineGlow(at + way * 6, track - 62, 60, 0.55)}${timber([near, track + 27], [near, track - 130], 17)}${timber([back, track + 15], [back, track - 130], 11)}${timber([near + way * 12, track - 134], [back - way * 7, track - 133], 16, '#6b5239', '#a08059')}`;
}

/** The waterwheel on its bearers, its hub at (x, y): the flume over it, its water down one side and away down the shaft. */
function mineWheel(x: number, y: number, R: number): string {
  const spokes = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2);
  const at = (a: number, r: number): Dot => [Math.cos(a) * r, Math.sin(a) * r];
  let [buckets, arms] = ['', ''];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    buckets += minePoly(i % 2 ? '#6f5a42' : '#5f4b36', at(a, R - 25), at(a + 0.07, R - 25), at(a + 0.16, R + 3), at(a + 0.08, R + 3));
  }
  for (const a of spokes) arms += timber(at(a, 14), at(a, R - 22), 9);
  const ring = (r: number, w: number, c: string) => `<circle r="${r}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  const wheel = `${ring(R - 11, 25, '#2a1f16')}${buckets}${ring(R - 25, 8, '#7b6246')}${ring(R, 5, '#8c7152')}${ring(R - 11, 2, '#3a2b1d')}${arms}<circle r="19" fill="#3d3b3e"/><circle r="12" fill="#66646a"/><circle r="5" fill="#2b2929"/>`;
  const legs = (o: number, c: string, e: string) => timber([x + o - 8, y], [x + o - 82, y + R + 34], 14, c, e) + timber([x + o + 8, y], [x + o + 82, y + R + 34], 14, c, e);
  const lip = y - R - 14;
  const fall = `M${x + 4} ${lip}C${x + R * 0.62} ${lip + 2} ${x + R + 14} ${y - R * 0.55} ${x + R + 13} ${y + 14}L${x + R - 3} ${y + 14}C${x + R - 6} ${y - R * 0.45} ${x + R * 0.5} ${lip + 24} ${x + 4} ${lip + 17}Z`;
  let streaks = '';
  for (let i = 0; i < 9; i++) for (const lap of [-1, 0, 1, 2, 3, 4]) streaks += `M${r1(x + R - 6 + i * 4.6 + Math.sin(i * 7) * 2)} ${r1(y + 30 + ((i * 37) % 90) + lap * 90)}v${r1(24 + (i % 3) * 13)}`;
  const tail: Dot[] = [[x + R - 5, y + 6], [x + R + 13, y + 6], [x + R + 24, y + 90], [x + R + 32, 910], [x + R - 16, 910], [x + R - 10, y + 90]];
  let trough = '';
  for (let i = 0; i < 5; i++) trough += timber([240 + i * 44, lip + 22], [240 + i * 44, lip - 14], 6);
  return `${minePoly('#0e0a07', [x - R - 14, y + R + 36], [x + R + 10, y + R + 36], [x + R + 10, y - 20], [x - R - 14, y - 20])}${timber([x - R - 14, y + R + 36], [x - R - 14, y - 26], 13)}${timber([x + R + 10, y + R + 36], [x + R + 10, y - 26], 13)}${timber([x - R - 24, y - 24], [x + R + 20, y - 24], 15)}
      ${legs(-9, '#3d2d1f', '#5d4731')}
      <clipPath id="bd-mine-fall"><path d="${outline(tail)}"/></clipPath>${minePoly('#5d8f99', ...tail)}<g clip-path="url(#bd-mine-fall)"><g class="bd-pour bd-mill" style="--len:90px"><path fill="none" stroke="#b9dcde" stroke-width="2.4" stroke-linecap="round" opacity="0.8" d="${streaks}"/></g></g>
      <g transform="translate(${x} ${y})"><g data-live="1.6" class="bd-spin" style="--dur:30s">${wheel}</g></g>
      <path fill="#6fa3ab" opacity="0.9" d="${fall}"/><path fill="none" stroke="#d3ebea" stroke-width="2.6" stroke-linecap="round" opacity="0.85" d="M${x + 20} ${lip + 5}C${x + R * 0.6} ${lip + 8} ${x + R + 5} ${y - R * 0.5} ${x + R + 6} ${y - 4}M${x + 46} ${lip + 13}C${x + R * 0.62} ${lip + 22} ${x + R - 1} ${y - R * 0.4} ${x + R} ${y - 22}"/>
      ${timber([228, lip + 21], [x + 16, lip + 21], 12)}${minePoly('#6fa3ab', [228, lip - 1], [x + 14, lip - 1], [x + 14, lip + 6], [228, lip + 6])}${timber([228, lip + 9], [x + 10, lip + 9], 13, '#6b5239', '#a08059')}${trough}
      ${legs(7, '#654d35', '#a08059')}<circle cx="${x}" cy="${y}" r="9" fill="#4b4a4c"/>${timber([x - R - 20, y + R + 38], [x + R - 24, y + R + 38], 18, '#654d35', '#a08059')}`;
}

/** The lift: its winding wheel up under the beams, guide posts down the shaft, the cage between them with its lantern lit. */
function mineLift(x: number, rand: () => number): string {
  const [w, h, y] = [104, 122, 262];
  const cage = `
        <path fill="none" stroke="#1c1715" stroke-width="3.5" d="M0 ${y - 32}V${y - 122}"/><path fill="none" stroke="#4b4a4c" stroke-width="4" d="M-42 ${y - 2}L0 ${y - 32}L42 ${y - 2}"/>
        ${minePoly('#1a120c', [-w / 2, y], [w / 2, y], [w / 2, y + h], [-w / 2, y + h])}${mineGlow(0, y + 44, 84)}
        ${mineOre(4, y + h - 4, 74, 38, rand)}
        ${[-1, 1].map((s) => timber([s * (w / 2 - 4), y], [s * (w / 2 - 4), y + h], 10, '#7d6245', '#b8956a')).join('')}${timber([-w / 2, y + 74], [w / 2, y + 74], 7, '#7d6245', '#b8956a')}
        ${minePoly('#8a4530', [-w / 2 - 10, y + 5], [w / 2 + 10, y + 5], [w / 2 - 6, y - 17], [-w / 2 + 6, y - 17])}${minePoly('#5e2d20', [-w / 2 - 10, y + 5], [w / 2 + 10, y + 5], [w / 2 + 10, y + 12], [-w / 2 - 10, y + 12])}
        ${timber([-w / 2 - 6, y + h], [w / 2 + 6, y + h], 13, '#7d6245', '#b8956a')}
        <path fill="none" stroke="#17100b" stroke-width="2" d="M0 ${y + 12}V${y + 28}"/><path fill="#ffd590" d="M-6 ${y + 30}H6L7 ${y + 45}H-7Z"/><path fill="#fff3cf" d="M-3 ${y + 34}H3V${y + 43}H-3Z"/><path fill="#2a1d14" d="M-9 ${y + 30}L-4 ${y + 25}H4L9 ${y + 30}ZM-9 ${y + 45}H9V${y + 49}H-9Z"/>`;
  const sheave = Array.from({ length: 6 }, (_, i) => `M0 0L${r1(Math.cos((i / 6) * Math.PI * 2) * 31)} ${r1(Math.sin((i / 6) * Math.PI * 2) * 31)}`).join('');
  const deck = y + h + 98;
  return `
      ${minePoly('#0c0806', [x - 66, 60], [x + 66, 60], [x + 66, 910], [x - 66, 910])}
      ${timber([x - 118, 66], [x - 62, 128], 11)}${timber([x + 118, 66], [x + 62, 128], 11)}
      ${timber([x - 66, 40], [x - 66, 910], 17, '#654d35', '#a08059')}${timber([x + 66, 40], [x + 66, 910], 17, '#654d35', '#a08059')}
      <g transform="translate(${x + 31} 92)"><circle r="33" fill="none" stroke="#2f3c4a" stroke-width="8"/><circle r="33" fill="none" stroke="#5d7186" stroke-width="3"/><path stroke="#46586a" stroke-width="5" d="${sheave}"/><circle r="7" fill="#8d8782"/></g>
      <path stroke="#1c1715" stroke-width="3.5" d="M${x} 92V${y - 32}"/>
      ${timber([x - 128, 58], [x + 128, 58], 20, '#6b5239', '#a08059')}
      <g transform="translate(${x} 0)"><g data-live="3 0.1" class="bd-lift">${cage}</g></g>
      ${mineDeck(x + 76, 1372, deck, 1, false)}${timber([x + 96, deck + 10], [x + 78, deck + 74], 10)}${timber([1340, deck + 10], [1364, deck + 74], 10)}
      ${mineOre(x + 160, deck - 7, 104, 48, rand)}
      <g transform="translate(${x + 98} ${deck - 8})"><path fill="#6b5239" d="M-13 0V-30H13V0Z"/><path fill="#8c6f4e" d="M-13 -30H-5V0H-13Z"/><path fill="#4b4a4c" d="M-14 -25H14V-21H-14ZM-14 -9H14V-5H-14Z"/><ellipse cy="-30" rx="13" ry="4" fill="#a08059"/></g>`;
}

/** A little brown bat as in play: round ears, a pale belly, dark wings with their finger bones showing. It loops (`bd-bat`), beating. */
function mineBat(x: number, y: number, k: number, delay: number, dur: number): string {
  const wing = `<path fill="#594638" d="M3 -5L18 -14L34 -10L47 2C41 0 36 2 33 8C28 4 22 4 18 10C13 6 8 6 4 8Z"/><path fill="#453529" d="M18 -14L33 8C28 4 22 4 18 10Z"/><path fill="none" stroke="#8a6d52" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" d="M3 -5L18 -14L34 -10L47 2M18 -14L33 8M18 -14L18 10"/>`;
  return `
      <g data-live="2" class="bd-drift bd-bat" style="--x:${x}px;--y:${y}px;--delay:${delay}s;--dur:${dur}s">
        <g transform="scale(${k})"><g class="bd-wings bd-flit">${wing}<g transform="scale(-1 1)">${wing}</g></g>
        <path fill="#6d4b31" d="${cayBlob(0, 3, 7.5, 11, 0.06, 1)}"/><path fill="#c79f74" d="${cayBlob(0, 4, 4.6, 7.5, 0.08, 2)}"/>
        <path fill="#8b6240" d="M-7 -8L-9.5 -20L-1.5 -13ZM7 -8L9.5 -20L1.5 -13Z"/><path fill="#a06c58" d="M-6.2 -11L-8 -17L-3.4 -13ZM6.2 -11L8 -17L3.4 -13Z"/>
        <path fill="#8b6240" d="${cayBlob(0, -8, 7.6, 6.8, 0.04, 3)}"/><path fill="#4a3226" d="${cayBlob(0, -5.4, 3.4, 2.6, 0.05, 1)}"/><circle cx="-3.5" cy="-8.6" r="1.5" fill="#0b0807"/><circle cx="3.5" cy="-8.6" r="1.5" fill="#0b0807"/></g>
      </g>`;
}
/** One asleep, hanging by its feet from (x, y), wrapped in its wings. */
function mineBatAsleep(x: number, y: number, k: number): string {
  return `<g transform="translate(${x} ${y}) scale(${k})"><path stroke="#4a3226" stroke-width="2" d="M-3 0V8M3 0V8"/><path fill="#8b6240" d="M-5 38L-9 51L-1 45ZM5 38L9 51L1 45Z"/><path fill="#8b6240" d="${cayBlob(0, 39, 7, 6.5, 0.04, 3)}"/><path fill="#4a3226" d="${cayBlob(0, 41.5, 3, 2.4, 0.05, 1)}"/><path fill="none" stroke="#0b0807" stroke-width="1.3" stroke-linecap="round" d="M-5 38q1.5 1.2 3 0M2 38q1.5 1.2 3 0"/>
      <path fill="#a98058" d="M-3.5 12H3.500V35H-3.500Z"/><path fill="#5a4637" d="M-1 5C-10 8 -13 20 -10 33L0.5 27Z"/><path fill="#48382c" d="M1 5C10 8 13 20 10 33L-0.5 27Z"/><path fill="none" stroke="#7a604a" stroke-width="1" d="M-1 5C-10 8 -13 20 -10 33L0 27M-3 8L-6 30M1 5C10 8 13 20 10 33L0 27M3 8L6 30"/></g>`;
}

function mineBackdrop(): string {
  const rand = seeded(31);
  const { mouthL, mouthR, track, left, right } = SHAFT;
  let dust = '';
  for (let i = 0; i < 26; i++)
    dust += `<circle class="bd-drift bd-dust" r="${r1(1.2 + rand() * 1.6)}" fill="#ffdca6" style="--x:${r1(260 + rand() * 1100)}px;--y:${r1(rand() * 420)}px;--delay:${r1(-rand() * 30)}s;--dur:${r1(18 + rand() * 14)}s"/>`;
  // The seam's glints, flashing one after another.
  let glints = '';
  for (const [x, y, k] of [[372, 118, 1], [470, 186, 0.8], [566, 92, 1.1], [668, 142, 0.8], [742, 84, 1], [862, 118, 1.1], [958, 176, 0.8], [1040, 232, 1], [630, 356, 0.9], [900, 372, 1]])
    glints += `<g class="bd-drift bd-glint" style="--x:${x}px;--y:${y}px;--delay:${r1(-rand() * 9)}s;--dur:${r1(5 + rand() * 5)}s"><path fill="#fff0cf" d="M0 ${-15 * k}L${2.6 * k} ${-2.6 * k}L${15 * k} 0L${2.6 * k} ${2.6 * k}L0 ${15 * k}L${-2.6 * k} ${2.6 * k}L${-15 * k} 0L${-2.6 * k} ${-2.6 * k}Z"/></g>`;
  // The galleries below: each lower one smaller and dimmer.
  let below = '';
  for (const [y, k, lamps] of [[706, 0.95, [300, 640, 960, 1290]], [806, 0.78, [420, 700, 900, 1180]], [878, 0.6, [560, 800, 1040]]] as const) {
    below += mineDeck(left, right, y, k);
    for (const x of lamps) below += mineLantern(x, y - 34 * k, 0.62 * k);
  }
  const train = `${[0, 92, 184].map((x) => mineCart(x, rand)).join('')}<path stroke="#2b2929" stroke-width="4" d="M34 -14H58M126 -14H150"/>${mineLantern(236, -40, 0.7)}<path stroke="#2b2929" stroke-width="3" d="M214 -16L236 -28"/>`;
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-mine-deep" x1="0" y1="0" x2="0" y2="900" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#070403" stop-opacity="0.5"/><stop offset="0.14" stop-color="#070403" stop-opacity="0"/><stop offset="0.52" stop-color="#070403" stop-opacity="0"/><stop offset="0.76" stop-color="#070403" stop-opacity="0.45"/><stop offset="1" stop-color="#070403" stop-opacity="0.92"/>
      </linearGradient>
      <linearGradient id="bd-mine-shade" x1="0" y1="0" x2="1600" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#070403" stop-opacity="0.6"/><stop offset="0.15" stop-color="#070403" stop-opacity="0.12"/><stop offset="0.85" stop-color="#070403" stop-opacity="0.12"/><stop offset="1" stop-color="#070403" stop-opacity="0.6"/>
      </linearGradient>
      <radialGradient id="bd-mine-sheen" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ff9a4a" stop-opacity="0.2"/><stop offset="1" stop-color="#ff9a4a" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="bd-mine-lamp" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffd48a" stop-opacity="0.85"/><stop offset="0.3" stop-color="#f0a04a" stop-opacity="0.34"/><stop offset="1" stop-color="#c8773a" stop-opacity="0"/>
      </radialGradient>
      <clipPath id="bd-mine-track"><path d="M${mouthL - 4} 300H${mouthR + 4}V700H${mouthL - 4}Z"/></clipPath>
    </defs>
    <rect x="-400" width="2400" height="900" fill="#0a0705"/>
    <g class="bd-layer" data-depth="0.08">
      ${mineWall(rand)}
      ${below}
      ${mineSeam(rand)}
      ${glints}
      ${timber([612, 520], [588, 30], 26, '#6b5239', '#a88660')}${timber([1002, 520], [1026, 30], 26, '#6b5239', '#a88660')}${timber([548, 52], [1066, 52], 28, '#6b5239', '#a88660')}
      ${mineTunnel(800, 548, 0.78)}${mineDeck(588, 1026, 552, 0.9)}
      ${mineLantern(602, 330)}${mineLantern(1012, 322)}
    </g>
    <g class="bd-layer" data-depth="0.12">
      ${mineWheel(420, 398, 122)}
      ${mineLift(1150, rand)}
      ${mineLantern(322, 236, 0.9)}${mineLantern(1296, 262, 1.1)}
      ${timber([1232, 132], [1380, 132], 14)}${mineBatAsleep(1268, 138, 1)}${mineBatAsleep(1302, 138, 1.1)}${mineBatAsleep(1338, 138, 0.95)}
    </g>
    <g class="bd-layer" data-depth="0.14">
      ${mineSide(left, -400, rand)}${mineSide(right, 2000, rand)}
      ${mineMouth(mouthL, left)}${mineMouth(mouthR, right)}
      ${mineTrestle()}
      <g clip-path="url(#bd-mine-track)"><g data-live="1.5 0.24" class="bd-drift bd-train" style="--x:-260px;--y:${track - 2}px;--delay:-9s;--dur:40s">${train}</g></g>
      ${mineLantern(110, 236, 1.2)}${mineLantern(1494, 236, 1.2)}
    </g>
    <rect width="1600" height="900" fill="url(#bd-mine-shade)"/>
    <rect width="1600" height="900" fill="url(#bd-mine-deep)"/>
    <g class="bd-layer" data-depth="0.5">
      <g data-drift="fall">${dust}</g>
      ${mineBat(196, 236, 1.05, -3, 17)}${mineBat(1240, 330, 0.9, -11, 20)}${mineBat(1010, 178, 0.75, -7, 23)}
    </g>
  </svg>`;
}

// ---------------------------------------------------------------------------
// Amethyst Spires: crystal spires rising out of a rose haze, a geode island with an armadillo by its pool, and the whale with her
// calf (render/spires.ts, render/spirelife.ts). A laser runs between two islands, the world's puzzles in one line.

/** A six-sided spire: three facets under a pointed cap, sinking into the haze at its foot. `layer` names its colors. */
function amethystSpire(x: number, base: number, w: number, h: number, lean: number, layer: string): string {
  const at = (u: number, v: number) => `${r1(x + u * w * (1 - v * 0.18) + lean * h * v)} ${r1(base - h * v)}`;
  const cap = 1 - Math.min(0.32, (w * 1.5) / h);
  const tip = at(0.06, 1);
  return `<path fill="url(#bd-spire-${layer}-lit)" d="M${at(-0.5, 0)}L${at(-0.5, cap - 0.02)}L${tip}L${at(-0.16, cap - 0.06)}L${at(-0.16, 0)}Z"/><path fill="url(#bd-spire-${layer}-mid)" d="M${at(-0.17, 0)}L${at(-0.17, cap - 0.06)}L${tip}L${at(0.24, cap - 0.04)}L${at(0.24, 0)}Z"/><path fill="url(#bd-spire-${layer}-dim)" d="M${at(0.23, 0)}L${at(0.23, cap - 0.04)}L${tip}L${at(0.5, cap)}L${at(0.5, 0)}Z"/>`;
}

/** Spires of one distance: each `[x, width, height, lean]`, with a shorter one leaning out from its foot. */
function spires(list: [number, number, number, number][], base: number, layer: string): string {
  return list.map(([x, w, h, lean]) => amethystSpire(x + w * 0.75, base, w * 0.6, h * 0.55, lean + 0.16, layer) + amethystSpire(x - w * 0.6, base, w * 0.5, h * 0.42, lean - 0.18, layer) + amethystSpire(x, base, w, h, lean, layer)).join('');
}

/** The three facets' colors for one distance, tip to foot, the foot gone into the haze. */
function spireInk(layer: string, facets: [string, string][], strength: number): string {
  return facets
    .map(([tip, foot], i) => `<linearGradient id="bd-spire-${layer}-${['lit', 'mid', 'dim'][i]}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tip}" stop-opacity="${strength}"/><stop offset="0.5" stop-color="${foot}" stop-opacity="${strength}"/><stop offset="1" stop-color="${foot}" stop-opacity="0"/></linearGradient>`)
    .join('');
}

/** The armadillo on its island's shore, facing west, its shell banded pink crystal; about 60 long, its feet at 0. */
const ARMADILLO = (() => {
  const at = (deg: number, k = 1) => `${r1(-Math.cos((deg * Math.PI) / 180) * 21 * k)} ${r1(-9 - Math.sin((deg * Math.PI) / 180) * 21 * k)}`;
  let shell = `<path fill="#d0489c" d="M-21 -7C-22 -40 22 -40 21 -7C12 -2 -12 -2 -21 -7Z"/>`;
  const tones = ['#e05aa8', '#f078bc', '#ff9ccc', '#f48ac4', '#ee74b8', '#e464ae', '#d8509f'];
  for (let i = 0; i < 7; i++) {
    const [a, b] = [i ? 38 + i * 19 : 4, i === 6 ? 176 : 57 + i * 19];
    const foot = (deg: number) => r1(-Math.cos((deg * Math.PI) / 180) * 10);
    shell += `<path fill="${tones[i]}" stroke="#fff0f8" stroke-width="1.5" stroke-linejoin="round" d="M${at(a, 1.06)}Q${at((a + b) / 2, 1.14)} ${at(b, 1.06)}Q${r1((foot(b) - Math.cos((b * Math.PI) / 180) * 21) / 1.6)} -10 ${foot(b)} -4L${foot(a)} -4Q${r1((foot(a) - Math.cos((a * Math.PI) / 180) * 21) / 1.6)} -10 ${at(a, 1.06)}Z"/>`;
  }
  return `<path fill="#d8947c" d="M17 -13C27 -12 34 -7 41 -1C32 -3 24 -4 17 -6Z"/><path fill="none" stroke="#f070b8" stroke-width="2" d="M24 -11.5L23 -4.6M30 -8.6L28.6 -4"/><path fill="#c4806c" d="M-13 -6H-5L-6 0H-15ZM7 -6H15L14 0H5Z"/><path fill="#e0a58c" d="M-16 -18C-26 -21 -33 -15 -42 -7C-42 -4 -39 -4 -36 -5C-28 -6 -20 -6 -14 -8Z"/><path fill="#b87868" d="M-26 -18C-30 -25 -28 -30 -25 -30C-22 -28 -21 -22 -22 -18Z"/><circle cx="-31" cy="-13" r="1.5" fill="#20142c"/><circle cx="-41.4" cy="-5.8" r="1.7" fill="#6a4454"/>${shell}`;
})();

/** A geode broken open toward us: rough knobbly stone, bands of agate, and a glowing bed of amethyst points. */
function geode(x: number, y: number, r: number, delay: number): string {
  const rand = seeded(Math.round(x + y * 3));
  const N = 20;
  const knobs = Array.from({ length: N }, () => 0.94 + rand() * 0.14);
  const wander = Array.from({ length: N }, () => 0.985 + rand() * 0.03);
  const at = (i: number, k: number, dy = 0, lumps = wander) => {
    const a = (i / N) * Math.PI * 2 + 0.2;
    return `${r1(Math.cos(a) * r * k * lumps[i % N])} ${r1(Math.sin(a) * r * k * 0.9 * lumps[i % N] + dy)}`;
  };
  const ring = (k: number, dy = 0, lumps = wander) => 'M' + Array.from({ length: N }, (_, i) => at(i, k, dy, lumps)).join('L') + 'Z';
  // The stone's side showing under the rim, facet by facet.
  let stone = `<path fill="#5c5068" d="${ring(1.17, r * 0.2, knobs)}"/>`;
  const tones = ['#8d7f8c', '#766879', '#9c8c93', '#82737f'];
  for (let i = 0; i < N; i++) {
    const low = Math.sin(((i + 0.5) / N) * Math.PI * 2 + 0.2) > 0.1;
    const tone = tones[Math.floor(rand() * tones.length)];
    stone += `<path fill="${low ? toward(tone, '#4e4460', 0.35) : tone}" d="M${at(i, 0.99)}L${at(i, 1.17, r * 0.12, knobs)}L${at(i + 1, 1.17, r * 0.12, knobs)}L${at(i + 1, 0.99)}Z"/>`;
  }
  const bands = ([[1, '#54475f'], [0.96, '#f3e6e4'], [0.915, '#a3a2d6'], [0.885, '#fbf4fa'], [0.835, '#cf9be2'], [0.8, '#f0d8f6'], [0.77, '#6a32b4']] as [number, string][]).map(([k, c]) => `<path fill="${c}" d="${ring(k)}"/>`).join('');
  // Points growing in from the wall, ring inside ring, paler the deeper they stand.
  let points = '';
  const rows: [number, number, number, string, string][] = [[0.76, 0.3, 22, '#a856ee', '#6a2cc0'], [0.55, 0.28, 16, '#cb7cf6', '#8a44d8'], [0.34, 0.26, 10, '#f3b4ff', '#b566ee']];
  for (const [from, long, count, lit, dim] of rows)
    for (let i = 0; i < count; i++) {
      const a = ((i + rand() * 0.6) / count) * Math.PI * 2;
      const [c, s] = [Math.cos(a) * r, Math.sin(a) * r * 0.9];
      const inner = from - long * (0.75 + rand() * 0.5);
      const w = (2.1 / count) * from;
      const p = (k: number, side: number) => `${r1(c * k - s * side)} ${r1(s * k + c * side)}`;
      points += `<path fill="${lit}" d="M${p(from, -w)}L${p(inner + 0.07, -w * 0.8)}L${p(inner, 0)}L${p(from, w * 0.1)}Z"/><path fill="${dim}" d="M${p(from, w * 0.1)}L${p(inner, 0)}L${p(inner + 0.09, w * 0.8)}L${p(from, w)}Z"/>`;
    }
  return `
      <g transform="translate(${x} ${y})"><g class="bd-bob" style="animation-delay:${delay}s">
        ${stone}${bands}<path fill="url(#bd-spire-glow)" d="${ring(0.76)}"/>${points}
      </g></g>`;
}

/** The natural arch of crystal: one great bent, faceted crystal standing over the whole scene, its feet lost in the haze. */
function crystalArch(cx: number, crown: number, span: number, foot: number): string {
  const rand = seeded(83);
  const N = 26;
  const ribs = Array.from({ length: N + 1 }, (_, i) => {
    const a = Math.PI * (1 - i / N);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const mid: [number, number] = [cx + Math.sign(c) * Math.abs(c) ** 0.72 * span, crown + (1 - s) ** 1.2 * (foot - crown)];
    const out: [number, number] = [c * 0.9 + (Math.abs(c) > 0.98 ? Math.sign(c) * 0.1 : 0), -s];
    const thick = 34 + 30 * Math.abs(i / N - 0.5) * 2 + rand() * 9;
    // Across the band: outer edge, two ridges, inner edge.
    return [1, 0.35 + rand() * 0.14, -0.35 + rand() * 0.14, -1].map((k): [number, number] => [mid[0] + out[0] * thick * k, mid[1] + out[1] * thick * k]);
  });
  let faces = '';
  for (let i = 0; i < N; i++)
    for (let k = 0; k < 3; k++) {
      const quad = [ribs[i][k], ribs[i + 1][k], ribs[i + 1][k + 1], ribs[i][k + 1]];
      const y = quad.reduce((t, q) => t + q[1], 0) / 4;
      const t = Math.min(1, Math.max(0, (y - crown + 40) / (foot - crown)));
      const base = [['#dcbcf8', '#b99aec'], ['#c8a0f2', '#ab88e4'], ['#a988e6', '#957cda']][k];
      const color = toward(toward(toward(base[0], base[1], t), '#8f78d4', rand() * 0.14), '#d6bce8', t ** 1.6 * 0.85);
      // The feet thin away to nothing in the haze.
      const show = Math.min(1, Math.max(0, (0.98 - t) / 0.4));
      faces += `<path fill="${color}" ${show < 1 ? `opacity="${r1(show * 10) / 10}"` : `stroke="${color}" stroke-width="1" stroke-linejoin="round"`} d="M${quad.map(([a, b]) => `${r1(a)} ${r1(b)}`).join('L')}Z"/>`;
    }
  const sprout = (x: number, y: number, w: number, h: number, lean: number) => amethystSpire(x, y, w, h, lean, 'arch');
  return `${sprout(cx - span * 0.86, crown + 150, 34, 150, -0.24)}${sprout(cx - span * 0.74, crown + 92, 42, 158, -0.1)}${sprout(cx - span * 0.6, crown + 56, 30, 104, 0.05)}${sprout(cx + span * 0.68, crown + 74, 38, 126, 0.12)}${sprout(cx + span * 0.82, crown + 126, 32, 124, 0.26)}${faces}`;
}

/** The geode island: a huge geode broken open like a bowl, crystals standing at its back, a spring running down to its pool, and the pool spilling through the break in its rim, down into the haze. The armadillo stands on the shore. */
function geodeIsland(x: number, y: number, w: number, long: number): string {
  const rand = seeded(29);
  const [N, rx, ry] = [28, w / 2, w * 0.23];
  const jag = Array.from({ length: N }, () => (rand() - 0.5) * 0.035);
  const BREAK = 0.98;
  const near = (a: number) => Math.exp(-(((a - BREAK) / 0.24) ** 2));
  const at = (a: number, k: number, dy = 0): [number, number] => [Math.cos(a) * rx * k, Math.sin(a) * ry * k + dy];
  const pt = (p: [number, number]) => `${r1(p[0])} ${r1(p[1])}`;
  const way = (i: number) => (i / N) * Math.PI * 2;
  const ring = (k: number, dy = 0) => 'M' + Array.from({ length: N }, (_, i) => pt(at(way(i), k * (1 + jag[i]), dy))).join('L') + 'Z';
  // The crust, facet by facet, down to a blunt foot.
  const LEVELS: [number, number][] = [[1, 0], [1.05, 0.1], [0.92, 0.27], [0.62, 0.42], [0.2, 0.52]];
  const knob = Array.from({ length: 5 * N }, () => 0.94 + rand() * 0.12);
  const side = (i: number, l: number): [number, number] => at(way(i), LEVELS[l][0] * (l ? knob[l * N + (i % N)] : 1 + jag[i % N]), LEVELS[l][1] * w * (l ? knob[l * N + ((i * 7) % N)] : 1));
  let crust = '';
  for (let l = 3; l >= 0; l--)
    for (let i = 0; i < N / 2; i++) {
      const tone = toward(['#8d7f8c', '#766879', '#9c8c93', '#82737f'][Math.floor(rand() * 4)], '#4e4460', 0.12 + l * 0.17);
      crust += `<path fill="${tone}" stroke="${tone}" stroke-width="0.8" d="M${pt(side(i, l))}L${pt(side(i + 1, l))}L${pt(side(i + 1, l + 1))}L${pt(side(i, l + 1))}Z"/>`;
    }
  const point = (px: number, py: number, wx: number, wy: number, lean = 0) => `<path fill="#e79cff" d="M${r1(px - wx)} ${r1(py)}L${r1(px + lean)} ${r1(py - wy)}L${r1(px + wx * 0.15)} ${r1(py)}Z"/><path fill="#a050e0" d="M${r1(px + wx * 0.15)} ${r1(py)}L${r1(px + lean)} ${r1(py - wy)}L${r1(px + wx)} ${r1(py)}Z"/>`;
  let hung = '';
  for (const [k, d, l] of [[-0.62, 0.3, 26], [-0.2, 0.45, 32], [0.16, 0.47, 24], [0.74, 0.24, 20]]) for (const s of [-1, 0, 1]) hung += point(k * rx + s * 7, d * w - Math.abs(s) * 3, 4.5, -l * (s ? 0.6 : 1), s * 7 + k * 8);
  const bands = ([[1, '#54475f'], [0.975, '#f3e6e4'], [0.95, '#a3a2d6'], [0.93, '#fbf4fa'], [0.9, '#cf9be2'], [0.875, '#f0d8f6'], [0.85, '#5a2cb4']] as [number, string][]).map(([k, c]) => `<path fill="${c}" d="${ring(k)}"/>`).join('');
  // Points lining the wall: the far ones stand behind everything inside, the near ones in front.
  let [far, front] = ['', ''];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    if (near(a) > 0.1) continue;
    const [px, py] = at(a, 0.8, w * 0.03);
    const piece = point(px, py, w * 0.014, w * (0.05 + rand() * 0.03), -Math.cos(a) * w * 0.02);
    if (Math.sin(a) > 0.2) front += piece;
    else far += piece;
  }
  const stand = ([[-0.56, 17, 52, -0.16], [-0.38, 22, 92, -0.1], [-0.2, 18, 70, -0.05], [0.02, 28, 134, 0], [0.22, 20, 84, 0.06], [0.4, 23, 104, 0.1], [0.58, 16, 58, 0.18]] as [number, number, number, number][]).map(([k, cw, h, lean]) => amethystSpire(k * rx, -ry * 0.62 * Math.sqrt(1 - k * k) + 8, (cw * w) / 230, (h * w) / 230, lean, 'isle')).join('');
  const shore = Array.from({ length: 40 }, (_, i) => {
    const a = way((i / 40) * N);
    return pt(at(a, Math.min(0.99, 0.45 + 0.04 * Math.sin(a * 3 + 0.6) + 0.75 * Math.exp(-(((a - BREAK) / 0.2) ** 2))), w * 0.02));
  });
  const water = `M${shore.join('L')}Z`;
  // Three broken slabs, each lying skewed on the one below, crystal at their ends, and the water running down over them unbroken.
  const step = w * 0.052;
  const slab = (cy: number, left: number, right: number, h: number) => `${point(-left - 2, cy + h, w * 0.013, w * 0.07, -5)}${point(right + 2, cy + h, w * 0.013, w * 0.085, 6)}<path fill="#6c6072" d="M${r1(-left)} ${r1(cy + 1)}L${r1(-left * 0.3)} ${r1(cy + 3)}L${r1(right)} ${r1(cy - 1)}L${r1(right + 4)} ${r1(cy + h - 2)}L${r1(right * 0.4)} ${r1(cy + h + 3)}L${r1(-left - 3)} ${r1(cy + h)}Z"/><path fill="#5c5066" d="M${r1(right * 0.45)} ${r1(cy + 1)}L${r1(right)} ${r1(cy - 1)}L${r1(right + 4)} ${r1(cy + h - 2)}L${r1(right * 0.4)} ${r1(cy + h + 3)}Z"/><path fill="#a093a4" d="M${r1(-left)} ${r1(cy + 1)}L${r1(-left * 0.6)} ${r1(cy - 7)}L${r1(right * 0.7)} ${r1(cy - 8)}L${r1(right)} ${r1(cy - 1)}L${r1(-left * 0.3)} ${r1(cy + 3)}Z"/>`;
  const topY = -ry * 0.62;
  const run = (k: number) => w * (0.022 + k * 0.004);
  const down = [0, 1, 2, 3].map((k) => [run(k), topY + k * step] as const);
  const ledges = ([[0.055, 0.068], [0.088, 0.074], [0.096, 0.112]] as const).map(([l, q], k) => slab(topY + k * step, w * l, w * q, step)).join('')
    + `<path fill="#f3d9fc" d="M${r1(-run(0))} ${r1(topY - 6)}${down.slice(0, 3).map(([q, y]) => `L${r1(-q)} ${r1(y)}L${r1(-q - 1)} ${r1(y + step - 5)}`).join('')}L${r1(-run(3) - 2)} ${r1(topY + 3 * step + 3)}H${r1(run(3) + 2)}${down.slice(0, 3).reverse().map(([q, y]) => `L${r1(q + 1)} ${r1(y + step - 5)}L${r1(q)} ${r1(y)}`).join('')}L${r1(run(0))} ${r1(topY - 6)}Z"/><path fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" d="${[0, 1, 2].map((k) => `M-3 ${r1(topY + k * step + 1)}v${r1(step * 0.55)}M2.5 ${r1(topY + k * step + 3)}v${r1(step * 0.4)}`).join('')}"/><path fill="none" stroke="#c48af0" stroke-width="1.2" d="${[0, 1, 2].map((k) => `M${r1(-run(k))} ${r1(topY + k * step)}q${r1(run(k))} 3 ${r1(2 * run(k))} 0`).join('')}"/>`;
  const [lx, ly] = at(BREAK, 0.99, w * 0.02);
  const fw = w * 0.17;
  const body = `M${r1(-fw / 2)} -4C${r1(-fw / 2 + 2)} 34 ${r1(-fw * 0.62)} ${r1(long * 0.5)} ${r1(-fw * 0.78)} ${long}H${r1(fw * 0.8)}C${r1(fw * 0.66)} ${r1(long * 0.5)} ${r1(fw / 2 + 3)} 34 ${r1(fw / 2)} -8Z`;
  const lap = 110;
  let streaks = '';
  for (let i = 0; i < 8; i++) {
    const sx = (rand() - 0.5) * fw * 1.25;
    const [sy, sl] = [rand() * lap, 26 + rand() * 44];
    for (let k = -1; k * lap < long; k++) streaks += `M${r1(sx)} ${r1(sy + k * lap)}v${r1(sl)}`;
  }
  const [ax, ay] = at(2.25, 0.63, w * 0.03);
  return `
      <g transform="translate(${x} ${y})"><g class="bd-bob" style="animation-delay:-2s">${hung}${crust}${bands}<path fill="#d9c0ee" d="${ring(0.8, w * 0.025)}"/>${stand}${far}
        <path fill="#8a62c8" stroke="#8a62c8" stroke-width="7" stroke-linejoin="round" d="${water}"/><path fill="#c48af0" d="${water}"/><ellipse cx="-4" cy="${r1(w * 0.03)}" rx="${r1(w * 0.15)}" ry="${r1(ry * 0.27)}" fill="#ecc6fb"/><path fill="none" stroke="#fff4ff" stroke-width="1.6" opacity="0.8" d="${water}M${r1(-w * 0.13)} ${r1(w * 0.03)}q${r1(w * 0.05)} -5 ${r1(w * 0.1)} 0t${r1(w * 0.1)} 0M${r1(w * 0.02)} ${r1(w * 0.065)}q${r1(w * 0.04)} -4 ${r1(w * 0.08)} 0"/>
        ${ledges}<g transform="translate(${pt([ax, ay])}) scale(${r1((w / 230) * 8.5) / 10})">${ARMADILLO}</g>${front}
        <clipPath id="bd-spire-pour"><path d="${body}"/></clipPath><mask id="bd-spire-thin"><rect x="${r1(-w)}" y="-10" width="${r1(w * 2)}" height="${long}" fill="url(#bd-spire-gone)"/></mask>
        <g transform="translate(${pt([lx, ly])})"><g mask="url(#bd-spire-thin)"><path fill="#f0ccfa" opacity="0.9" d="${body}"/><g clip-path="url(#bd-spire-pour)"><g class="bd-pour" style="--len:${lap}px"><path fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" opacity="0.9" d="${streaks}"/></g></g></g></g>
      </g></g>`;
}

/** The whale, facing east in a 200x90 box, amethyst along her back, a pale throat with its long grooves under the line of her mouth. */
const WHALE = `<path fill="#5c5cae" d="M190 46C187 31 162 22 130 22C94 22 62 35 28 41C20 36 14 28 6 20C3 32 8 42 17 47C9 52 4 61 7 72C16 67 24 59 33 53C66 63 110 68 148 63C174 60 191 56 190 46Z"/><path fill="#7676c2" d="M190 46C180 42 150 40 120 43C90 46 60 50 33 53C66 63 110 68 148 63C174 60 191 56 190 46Z"/><path fill="#d9cdf0" d="M190 46.6C181 50.6 169 51.6 159 49.4C150 56 130 60 100 61C120 66 136 65 148 63C174 60 191 56 190 46.6Z"/><path fill="none" stroke="#a294d2" stroke-width="0.9" stroke-linecap="round" d="M186 52C172 56 152 58 130 61M183 54.8C170 58.6 152 60.6 134 62.8M176 57.6C164 60.4 152 62 142 63.4"/><path fill="none" stroke="#2c2858" stroke-width="1.3" stroke-linecap="round" d="M189.6 46.8C181 50.6 169 51.6 158.6 48.6"/><path fill="#6c6cbc" d="M138 55C133 66 121 78 107 86.4C105 88 107 90 110 89.4C130 85 149 73 158 57Z"/><path fill="#8a88d0" d="M138 55C133 66 121 78 107 86.4C122 80 138 69 146 56Z"/><path fill="#a050d8" d="M57.4 37.8L56.3 34.0L57.8 32.0L60.4 37.0zM63.4 36.2L61.5 30.6L62.4 27.4L66.4 35.4zM69.4 34.5L68.0 30.1L69.3 27.7L72.4 33.7zM74.6 32.9L72.0 25.5L73.0 21.1L78.4 32.1zM82.4 31.2L80.5 25.6L81.4 22.4L85.4 30.4zM87.6 29.7L84.2 20.5L84.7 14.9L91.4 28.9zM94.6 28.4L92.2 21.6L93.5 17.6L98.4 27.6zM100.6 27.4L96.6 17.0L96.8 10.6L104.4 26.6zM107.6 26.3L105.0 18.9L106.0 14.5L111.4 25.5zM113.6 25.8L110.2 16.6L110.7 11.0L117.4 25.0zM121.4 25.2L119.5 19.6L120.4 16.4L124.4 24.4zM126.6 25.2L124.2 18.4L125.5 14.4L130.4 24.4zM133.4 25.6L132.0 21.2L133.3 18.8L136.4 24.8z"/><path fill="#ffb4e6" d="M60.2 37.0L57.8 32.0L61.2 34.3L62.6 37.0zM66.2 35.4L62.4 27.4L66.5 31.0L68.6 35.4zM72.2 33.7L69.3 27.7L73.0 30.4L74.6 33.7zM78.2 32.1L73.0 21.1L78.6 26.1L81.4 32.1zM85.2 30.4L81.4 22.4L85.5 26.0L87.6 30.4zM91.2 28.9L84.7 14.9L90.9 21.2L94.4 28.9zM98.2 27.6L93.5 17.6L98.8 22.1L101.4 27.6zM104.2 26.6L96.8 10.6L103.5 17.8L107.4 26.6zM111.2 25.5L106.0 14.5L111.6 19.5L114.4 25.5zM117.2 25.0L110.7 11.0L116.9 17.3L120.4 25.0zM124.2 24.4L120.4 16.4L124.5 20.0L126.6 24.4zM130.2 24.4L125.5 14.4L130.8 18.9L133.4 24.4zM136.2 24.8L133.3 18.8L137.0 21.5L138.6 24.8z"/><path fill="#c9c4f4" d="M156 32h3v2h-3zM144 36h2.4v2h-2.4zM168 37h2.4v2h-2.4zM130 33h2.4v2h-2.4zM118 38h3v2h-3zM104 34h2.4v2h-2.4zM92 41h3v2h-3zM76 41h2.4v2h-2.4zM150 45h2.4v2h-2.4zM60 45h2.4v2h-2.4z"/><ellipse cx="154.5" cy="44.6" rx="4" ry="2.9" fill="#a9a5e6"/><ellipse cx="154.8" cy="44.8" rx="2.7" ry="2.2" fill="#1c1838"/><circle cx="155.8" cy="44" r="0.7" fill="#ffffff"/>`;

/** A floating island of the board's stone, amethyst hanging beneath, with a crystal standing on it if `gem` gives its colors. */
function crystalSlab(x: number, y: number, w: number, gem?: [string, string, string]): string {
  const [dep, face] = [w * 0.24, w * 0.09];
  const [x0, x1, sk] = [x - w / 2, x + w / 2, w * 0.07];
  let shards = '';
  for (let i = 0; i < 7; i++) {
    const [a, b] = [x0 + (w * (i + 0.12)) / 7, x0 + (w * (i + 0.88)) / 7];
    const len = w * (0.13 + 0.2 * Math.sin(((i + 0.5) / 7) * Math.PI) * (i % 2 ? 1 : 0.7));
    shards += `<path fill="#7a4aa0" d="M${r1(a)} ${r1(y + face)}H${r1(b)}L${r1((a + b) / 2)} ${r1(y + face + len)}Z"/><path fill="#a86cc4" d="M${r1(a)} ${r1(y + face)}H${r1((a + b) / 2)}V${r1(y + face + len)}Z"/>`;
  }
  let seams = `M${r1(x0 + sk / 2)} ${r1(y - dep / 2)}H${r1(x1 - sk / 2)}`;
  for (let i = 1; i < 4; i++) seams += `M${r1(x0 + (w * i) / 4)} ${r1(y)}L${r1(x0 + sk + ((w - 2 * sk) * i) / 4)} ${r1(y - dep)}`;
  let stand = '';
  if (gem) {
    const [lit, mid, dim] = gem;
    const shard = (cx: number, by: number, cw: number, h: number, lean: number) => `<path fill="${lit}" d="M${r1(cx - cw)} ${r1(by)}L${r1(cx - cw + lean)} ${r1(by - h * 0.72)}L${r1(cx + lean)} ${r1(by - h)}L${r1(cx - cw * 0.1)} ${r1(by)}Z"/><path fill="${mid}" d="M${r1(cx - cw * 0.1)} ${r1(by)}L${r1(cx + lean)} ${r1(by - h)}L${r1(cx + cw * 0.5)} ${r1(by)}Z"/><path fill="${dim}" d="M${r1(cx + cw * 0.5)} ${r1(by)}L${r1(cx + lean)} ${r1(by - h)}L${r1(cx + cw + lean)} ${r1(by - h * 0.68)}L${r1(cx + cw)} ${r1(by)}Z"/>`;
    const g = y - dep * 0.42;
    stand = `<ellipse cx="${x}" cy="${r1(g)}" rx="${r1(w * 0.24)}" ry="${r1(w * 0.07)}" fill="#77708a"/>${shard(x - w * 0.14, g, w * 0.05, w * 0.28, -w * 0.06)}${shard(x + w * 0.14, g, w * 0.05, w * 0.26, w * 0.06)}${shard(x, g + w * 0.02, w * 0.1, w * 0.55, 0)}`;
  }
  return `<g>${shards}<rect x="${r1(x0)}" y="${r1(y)}" width="${w}" height="${r1(face)}" fill="#75658a"/><path fill="#bfb3cb" d="M${r1(x0)} ${y}H${r1(x1)}L${r1(x1 - sk)} ${r1(y - dep)}H${r1(x0 + sk)}Z"/><path fill="none" stroke="#9b8cab" stroke-width="2" d="${seams}"/>${stand}</g>`;
}

/** Still water on the floor among the spires' feet, the islands' own purple: a stone shore round it that crystal grows out of, rings if a fall lands there. */
function mistPool(x: number, y: number, w: number, lands = false): string {
  const h = w * 0.27;
  // The water's edge, wandering; `k` times as big, for the shore round it.
  const edge = (k: number, dy = 0) => {
    const at = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2;
      const r = 0.58 * (1 + 0.09 * Math.sin(a * 2 + x) + 0.05 * Math.sin(a * 3 - x));
      return `${r1(Math.cos(a) * r * w * k)} ${r1(Math.sin(a) * r * h * k + dy)}`;
    });
    return `M${at.join('L')}Z`;
  };
  // Each clump stands in its own stones.
  const clump = (k: number, dy: number, s: number) =>
    amethystSpire(k * w - 7 * s, dy * h, 9 * s, 26 * s, -0.22, 'isle') + amethystSpire(k * w + 8 * s, dy * h + 1, 8 * s, 20 * s, 0.26, 'isle') + amethystSpire(k * w, dy * h + 2, 12 * s, 42 * s, 0.02, 'isle') +
    `<path fill="#a884c8" d="M${r1(k * w - 19 * s)} ${r1(dy * h + 6 * s)}l${r1(5 * s)} ${r1(-7 * s)}l${r1(9 * s)} ${r1(-2 * s)}l${r1(7 * s)} ${r1(3 * s)}l${r1(9 * s)} ${r1(-3 * s)}l${r1(8 * s)} ${r1(8 * s)}l${r1(-9 * s)} ${r1(5 * s)}h${r1(-20 * s)}z"/>`;
  const rings = lands
    ? [0.12, 0.23, 0.35].map((k, i) => `<ellipse rx="${r1(w * k)}" ry="${r1(h * k)}" fill="none" stroke="#ffffff" stroke-width="2.4" opacity="${0.9 - i * 0.25}"/>`).join('')
    : `<path fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.6" d="M${r1(-w * 0.2)} ${r1(-h * 0.08)}q${r1(w * 0.07)} -4 ${r1(w * 0.14)} 0t${r1(w * 0.14)} 0M${r1(-w * 0.04)} ${r1(h * 0.2)}q${r1(w * 0.06)} -4 ${r1(w * 0.12)} 0"/>`;
  return `<g transform="translate(${x} ${y})"><path fill="#b48fd0" d="${edge(1.42, 9)}"/><path fill="#d2aade" d="${edge(1.38)}"/><path fill="#e6c6ea" d="${edge(1.1)}"/>${clump(-0.6, -0.42, w / 260)}${clump(0.44, -0.62, w / 330)}<path fill="url(#bd-spire-pool)" stroke="#f8e6ff" stroke-width="2.5" d="${edge(1)}"/>${rings}${clump(0.68, 0.36, w / 300)}</g>`;
}

function spiresBackdrop(arriving = false): string {
  const rand = seeded(47);
  let glints = '';
  for (let i = 0; i < 16; i++) {
    const k = 5 + rand() * 7;
    glints += `<path class="bd-drift bd-glint" fill="#ffffff" d="M0 ${r1(-k)}L${r1(k * 0.18)} ${r1(-k * 0.18)}L${r1(k)} 0L${r1(k * 0.18)} ${r1(k * 0.18)}L0 ${r1(k)}L${r1(-k * 0.18)} ${r1(k * 0.18)}L${r1(-k)} 0L${r1(-k * 0.18)} ${r1(-k * 0.18)}Z" style="--x:${r1(40 + rand() * 1520)}px;--y:${r1(110 + rand() * 560)}px;--delay:${r1(-rand() * 9)}s;--dur:${r1(6 + rand() * 5)}s"/>`;
  }
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-spire-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7fb0f0"/><stop offset="0.2" stop-color="#a9b9f0"/><stop offset="0.45" stop-color="#c6b8ea"/><stop offset="0.72" stop-color="#dcbfe6"/><stop offset="1" stop-color="#eccde2"/>
      </linearGradient>
      <linearGradient id="bd-spire-haze" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f3dcec" stop-opacity="0"/><stop offset="1" stop-color="#f3dcec" stop-opacity="0.85"/>
      </linearGradient>
      <linearGradient id="bd-spire-beam" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ff1f9c" stop-opacity="0"/><stop offset="0.35" stop-color="#ff1f9c" stop-opacity="0.5"/><stop offset="0.5" stop-color="#ffe3f4"/><stop offset="0.65" stop-color="#ff1f9c" stop-opacity="0.5"/><stop offset="1" stop-color="#ff1f9c" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="bd-spire-glow"><stop offset="0" stop-color="#f7bcff"/><stop offset="0.45" stop-color="#b45cf0"/><stop offset="1" stop-color="#4a1f9a"/></radialGradient>
      <radialGradient id="bd-spire-pool"><stop offset="0" stop-color="#cf96f8"/><stop offset="0.6" stop-color="#ac68ec"/><stop offset="1" stop-color="#7c3cd4"/></radialGradient>
      <linearGradient id="bd-spire-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfa6dc" stop-opacity="0"/><stop offset="0.3" stop-color="#c99fd8" stop-opacity="0.85"/><stop offset="1" stop-color="#b98fd0"/></linearGradient>
      <linearGradient id="bd-spire-gone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="0.45" stop-color="#ccc"/><stop offset="1" stop-color="#000"/></linearGradient>
      ${spireInk('arch', [['#ecc4f8', '#cda6ee'], ['#d2a6f2', '#b48ce6'], ['#ac86e2', '#9a7cda']], 1)}
      ${spireInk('far', [['#c4b0f0', '#b9a8ea'], ['#b5a2ea', '#ae9ee4'], ['#a596e2', '#a295de']], 0.6)}
      ${spireInk('mid', [['#f0b4ea', '#c48ee4'], ['#d79ae6', '#ab7adc'], ['#b482da', '#9068cc']], 0.82)}
      ${spireInk('isle', [['#ffc4f4', '#a458e0'], ['#ea98ee', '#8644cc'], ['#bc70e0', '#5f2fb0']], 1).replace(/stop-opacity="0"/g, '')}
      ${spireInk('near', [['#ffc4ec', '#cc80e4'], ['#ee9ce4', '#a864d8'], ['#c078dc', '#7c4cc0']], 1)}
    </defs>
    <rect width="1600" height="900" fill="url(#bd-spire-sky)"/>
    <g class="bd-layer" data-depth="0.06">
      ${spires([[-300, 90, 640, 0.02], [-60, 70, 520, -0.03], [150, 96, 760, 0.03], [390, 64, 560, -0.02], [600, 84, 660, 0.02], [800, 56, 470, 0], [990, 88, 700, -0.02], [1210, 66, 560, 0.03], [1420, 94, 780, -0.03], [1660, 72, 600, 0.02], [1880, 88, 700, 0]], 900, 'far')}
    </g>
    <g class="bd-layer" data-depth="0.1">
      ${crystalArch(800, 92, 505, 660)}
    </g>
    <g class="bd-layer" data-depth="0.14">
      <g class="bd-drift bd-swim" data-live="5 0.29" style="--x:-640px;--y:34px;--delay:-46s;--dur:120s"><g opacity="0.9"><g transform="translate(230 0) scale(2.1)">${WHALE}</g><g transform="translate(40 120) scale(0.9)">${WHALE}</g></g></g>
      ${geode(1424, 168, 46, -3)}
      ${geode(196, 196, 38, -6)}
    </g>
    <g class="bd-layer" data-depth="0.22">
      ${spires([[-260, 120, 620, 0.04], [40, 130, 700, 0.05], [300, 84, 400, -0.04], [1290, 92, 430, 0.05], [1540, 136, 720, -0.05], [1830, 120, 640, 0.02]], 930, 'mid')}
      <rect x="-400" y="520" width="2400" height="380" fill="url(#bd-spire-haze)"/>
      <path fill="url(#bd-spire-floor)" d="M-400 640l170 -14l210 22l190 -26l240 20l230 -24l250 22l210 -18l240 24l200 -20l260 16l400 -10V900H-400z"/>
      <path fill="#dbb6e4" opacity="0.35" d="M40 700l190 -26l150 30l-200 22zM660 690l170 -22l200 26l-190 20zM1080 800l220 -24l160 34l-230 18zM520 830l150 -18l130 26l-170 14z"/>
      ${mistPool(560, 640, 190)}${mistPool(330, 760, 250)}${mistPool(900, 742, 230)}
    </g>
    <g class="bd-layer" data-depth="0.38">
      ${mistPool(arriving ? 1330 : 1236, 706, 300, true)}
      ${geodeIsland(arriving ? 1262 : 1168, 392, 250, 300)}
      ${geode(418, 420, 62, 0)}
      ${
        // The arrival has its own laser under the name.
        arriving
          ? ''
          : `      <rect x="292" y="577" width="1016" height="26" fill="url(#bd-spire-beam)"/>
      ${crystalSlab(270, 640, 200, ['#ffc0e8', '#e07cc8', '#9a4fc4'])}
      ${crystalSlab(1330, 640, 200, ['#a8f0b8', '#4fcf74', '#2a9450'])}`
      }
    </g>
    <g class="bd-layer" data-depth="0.56">
      ${spires([[-330, 170, 620, 0.08], [-20, 150, 470, 0.1], [1640, 160, 500, -0.1], [1940, 170, 640, -0.06]], 990, 'near')}
      ${glints}
    </g>
  </svg>`;
}

/** Backdrops by chapter id. */
export const BACKDROPS: Record<string, (arriving?: boolean) => string> = {
  glade: gladeBackdrop,
  frost: frostBackdrop,
  wind: peaksBackdrop,
  star: starfallBackdrop,
  toy: toyboxBackdrop,
  paint: splatterBackdrop,
  hollow: hollowBackdrop,
  cay: cayBackdrop,
  cinder: cinderBackdrop,
  mine: mineBackdrop,
  crystal: spiresBackdrop,
};
