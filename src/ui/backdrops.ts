// Each world's painted backdrop for the world picker (the world picker revamp, 2026-11-28): layered
// silhouettes, far to near, traced from the world's real scenery so a friend knows the world from its
// backdrop alone. Layers are `<g class="bd-layer" data-depth>` groups that the strip slides at their
// depth's pace (parallax); `bd-drift` elements carry the one slow ambient touch. Drawn in a 1600×900 box,
// cropped to fill the screen, and every layer runs 400 past each side so parallax never shows an edge.
// The rule (DESIGN.md, *World picker revamp*): a playable world isn't finished without its backdrop.

/** A world whose backdrop is still to be painted, in the revamp's later steps; the test lets these pass. */
export const BACKDROP_PENDING = new Set(['frost', 'wind', 'star', 'toy', 'paint', 'hollow']);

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

/** An old round tree: a short trunk under a cloud of canopy, shaded below and lit on top. */
function gladeTree(x: number, ground: number, size: number, shade: string, mid: string, lit: string, bark: string): string {
  const r = size;
  const trunk = `<path fill="${bark}" d="M${r1(x - r * 0.12)} ${r1(ground + 4)}L${r1(x - r * 0.07)} ${r1(ground - r * 0.9)}L${r1(x + r * 0.07)} ${r1(ground - r * 0.9)}L${r1(x + r * 0.12)} ${r1(ground + 4)}Z"/>`;
  const cy = ground - r * 1.45;
  const blobs = [
    [0, 0, 1],
    [-0.62, 0.22, 0.7],
    [0.62, 0.2, 0.72],
    [-0.3, -0.42, 0.68],
    [0.34, -0.38, 0.62],
  ];
  const cloud = (dy: number, k: number, fill: string) =>
    `<g fill="${fill}">${blobs.map(([bx, by, br]) => `<circle cx="${r1(x + bx * r)}" cy="${r1(cy + by * r + dy)}" r="${r1(br * r * k)}"/>`).join('')}</g>`;
  return trunk + cloud(0, 1, shade) + cloud(-r * 0.12, 0.86, mid) + `<circle fill="${lit}" cx="${r1(x - r * 0.25)}" cy="${r1(cy - r * 0.45)}" r="${r1(r * 0.42)}"/>`;
}

function gladeBackdrop(): string {
  const rand = seeded(11);
  const far = [560, 520, 545, 500, 530, 515, 550, 525, 540, 510, 535];
  const mid = [650, 610, 640, 600, 625, 660, 615, 640, 605, 645, 630];
  const nearL = [470, 520, 600, 690, 760, 820];
  const nearR = [830, 770, 700, 610, 540, 480];
  const trees = (pts: number[], x0: number, x1: number, n: number, size: [number, number], colors: string[]) => {
    let out = '';
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + 0.3 + rand() * 0.4) / n) * (x1 - x0);
      out += gladeTree(x, ridgeAt(pts, x0, x1, x) + 6, size[0] + rand() * (size[1] - size[0]), colors[0], colors[1], colors[2], colors[3]);
    }
    return out;
  };
  // Butterflies drift slowly across, wings beating: the ambient touch.
  const butterfly = (x: number, y: number, color: string, delay: number, dur: number) => `
    <g class="bd-drift bd-flutter" style="--x:${x}px;--y:${y}px;--delay:${delay}s;--dur:${dur}s">
      <g class="bd-wings"><path fill="${color}" d="M0 0C-9 -12 -16 -4 -10 3C-14 8 -6 12 0 2C6 12 14 8 10 3C16 -4 9 -12 0 0Z"/></g>
    </g>`;
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-glade-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5fb2f0"/><stop offset="0.38" stop-color="#9bd3f4"/><stop offset="0.68" stop-color="#d3ebe2"/><stop offset="1" stop-color="#cfe8dc"/>
      </linearGradient>
      <radialGradient id="bd-glade-sun" cx="0.78" cy="0.16" r="0.35">
        <stop offset="0" stop-color="#fffbe6" stop-opacity="0.9"/><stop offset="1" stop-color="#fffbe6" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#bd-glade-sky)"/>
    <rect width="1600" height="900" fill="url(#bd-glade-sun)"/>
    <g class="bd-layer" data-depth="0.12">
      <path fill="#b7dac6" d="${ridge(far, -400, 2000, 900)}"/>
      ${trees(far, -400, 2000, 26, [14, 22], ['#a9d1bb', '#b9dcc8', '#c6e4d1', '#a9c4b2'])}
    </g>
    <g class="bd-layer" data-depth="0.3">
      <path fill="#98c5a0" d="${ridge(mid, -400, 2000, 900)}"/>
      ${trees(mid, -400, 2000, 16, [26, 40], ['#7fae8e', '#98c5a0', '#c9e4b8', '#6b5240'])}
    </g>
    <g class="bd-layer" data-depth="0.6">
      <path fill="#86b57a" d="${ridge(nearL, -400, 420, 900)}"/>
      <path fill="#86b57a" d="${ridge(nearR, 1180, 2000, 900)}"/>
      ${gladeTree(160, ridgeAt(nearL, -400, 420, 160) + 8, 92, '#6f9f86', '#98c5a0', '#c9e4b8', '#4f3a2c')}
      ${gladeTree(330, ridgeAt(nearL, -400, 420, 330) + 8, 58, '#6f9f86', '#98c5a0', '#c9e4b8', '#6b5240')}
      ${gladeTree(1300, ridgeAt(nearR, 1180, 2000, 1300) + 8, 64, '#6f9f86', '#98c5a0', '#c9e4b8', '#6b5240')}
      ${gladeTree(1480, ridgeAt(nearR, 1180, 2000, 1480) + 8, 98, '#6f9f86', '#98c5a0', '#c9e4b8', '#4f3a2c')}
      <path fill="#a5cc8c" d="${ridge([880, 860, 872, 850, 868], -400, 2000, 900)}"/>
    </g>
    ${butterfly(-40, 300, '#f6d36b', 0, 46)}
    ${butterfly(-40, 420, '#f4f1ff', -19, 58)}
  </svg>`;
}

// ---------------------------------------------------------------------------
// Coral Cay: a bright lagoon far below, sandstone islands floating over it with palms on top and
// waterfalls pouring off, sailboats on the sea, gulls (render/lagoon.ts).

/** A palm: a leaning trunk and a crown of fronds. */
function palm(x: number, y: number, h: number, lean: number, trunk: string, frond: string): string {
  const tx = x + lean * h;
  const ty = y - h;
  const fronds = [-150, -115, -70, -30, 10, 45]
    .map((a) => {
      const rad = (a * Math.PI) / 180;
      const len = h * 0.55;
      const ex = tx + Math.cos(rad) * len;
      const ey = ty + Math.sin(rad) * len * 0.6 + len * 0.25;
      const cx = tx + Math.cos(rad) * len * 0.5;
      const cy = ty + Math.sin(rad) * len * 0.6 - len * 0.12;
      return `M${r1(tx)} ${r1(ty)}Q${r1(cx)} ${r1(cy - h * 0.05)} ${r1(ex)} ${r1(ey)}Q${r1(cx)} ${r1(cy + h * 0.06)} ${r1(tx)} ${r1(ty)}Z`;
    })
    .join('');
  return `<path fill="none" stroke="${trunk}" stroke-width="${r1(h * 0.07)}" stroke-linecap="round" d="M${x} ${y}Q${r1(x + lean * h * 0.2)} ${r1(y - h * 0.6)} ${r1(tx)} ${r1(ty)}"/><path fill="${frond}" d="${fronds}"/>`;
}

/** A floating island: sand top over sandstone narrowing to a point, palms, and a waterfall off its rim. */
function cayIsland(x: number, y: number, w: number, o: { sand: string; rock: string; rockDark: string; grass: string; trunk: string; frond: string; fall: string; fallTo: number; palms: [number, number, number][] }): string {
  const h = w * 0.62;
  const top = `M${r1(x - w / 2)} ${y}Q${r1(x - w * 0.3)} ${r1(y - w * 0.07)} ${x} ${r1(y - w * 0.075)}Q${r1(x + w * 0.32)} ${r1(y - w * 0.07)} ${r1(x + w / 2)} ${y}Q${r1(x + w * 0.2)} ${r1(y + w * 0.06)} ${x} ${r1(y + w * 0.06)}Q${r1(x - w * 0.25)} ${r1(y + w * 0.06)} ${r1(x - w / 2)} ${y}Z`;
  const rock = `M${r1(x - w / 2)} ${y}Q${x} ${r1(y + w * 0.12)} ${r1(x + w / 2)} ${y}L${r1(x + w * 0.3)} ${r1(y + h * 0.45)}L${r1(x + w * 0.08)} ${r1(y + h * 0.75)}L${r1(x - w * 0.02)} ${r1(y + h)}L${r1(x - w * 0.14)} ${r1(y + h * 0.66)}L${r1(x - w * 0.36)} ${r1(y + h * 0.4)}Z`;
  const shade = `M${r1(x + w * 0.05)} ${r1(y + w * 0.08)}L${r1(x + w / 2)} ${y}L${r1(x + w * 0.3)} ${r1(y + h * 0.45)}L${r1(x + w * 0.08)} ${r1(y + h * 0.75)}L${r1(x - w * 0.02)} ${r1(y + h)}Z`;
  const fx = x + w * 0.22;
  const fall = `<path fill="${o.fall}" opacity="0.85" d="M${r1(fx - w * 0.025)} ${r1(y + w * 0.04)}L${r1(fx + w * 0.025)} ${r1(y + w * 0.04)}L${r1(fx + w * 0.04)} ${o.fallTo}L${r1(fx - w * 0.04)} ${o.fallTo}Z"/><ellipse fill="${o.fall}" opacity="0.55" cx="${r1(fx)}" cy="${o.fallTo}" rx="${r1(w * 0.11)}" ry="${r1(w * 0.025)}"/>`;
  const grass = `<path fill="${o.grass}" d="M${r1(x - w * 0.3)} ${r1(y - w * 0.04)}Q${r1(x - w * 0.05)} ${r1(y - w * 0.14)} ${r1(x + w * 0.28)} ${r1(y - w * 0.045)}Q${x} ${r1(y - w * 0.02)} ${r1(x - w * 0.3)} ${r1(y - w * 0.04)}Z"/>`;
  const palms = o.palms.map(([px, ph, lean]) => palm(x + px * w, y - w * 0.05, ph * w, lean, o.trunk, o.frond)).join('');
  return `${fall}<path fill="${o.rock}" d="${rock}"/><path fill="${o.rockDark}" d="${shade}"/><path fill="${o.sand}" d="${top}"/>${grass}${palms}`;
}

function cayBackdrop(): string {
  const rand = seeded(8);
  let glints = '';
  for (let i = 0; i < 70; i++) {
    const y = 330 + Math.pow(rand(), 0.8) * 560;
    const x = -400 + rand() * 2400;
    const len = 10 + (y - 300) * 0.05 + rand() * 14;
    glints += `M${r1(x)} ${r1(y)}q${r1(len / 2)} -4 ${r1(len)} 0`;
  }
  const far = { sand: '#e9dcc0', rock: '#d6c2a6', rockDark: '#c7b39a', grass: '#a9c9a0', trunk: '#b3a28c', frond: '#9cbf96', fall: '#f2fbfb', fallTo: 420, palms: [] as [number, number, number][] };
  const mid = { sand: '#ecd29c', rock: '#cfa274', rockDark: '#b48760', grass: '#7fb062', trunk: '#9a7a58', frond: '#5c9d52', fall: '#f2fdff', fallTo: 640, palms: [] as [number, number, number][] };
  const near = { sand: '#e6c27e', rock: '#c99a68', rockDark: '#8e6644', grass: '#6aa84a', trunk: '#8a6a4a', frond: '#3f8f3c', fall: '#f2fdff', fallTo: 1000, palms: [] as [number, number, number][] };
  // A sailboat with its wake.
  const boat = (x: number, y: number, k: number) =>
    `<path fill="none" stroke="#e8fbf8" stroke-opacity="0.7" stroke-width="${r1(2 * k)}" d="M${r1(x - 46 * k)} ${r1(y + 6 * k)}q${r1(20 * k)} -3 ${r1(40 * k)} -1"/><path fill="#f5f2ea" d="M${r1(x - 12 * k)} ${r1(y)}L${r1(x + 12 * k)} ${r1(y)}L${r1(x + 9 * k)} ${r1(y + 6 * k)}L${r1(x - 9 * k)} ${r1(y + 6 * k)}Z"/><path fill="#fffbf0" d="M${r1(x)} ${r1(y - 34 * k)}L${r1(x)} ${r1(y - 2 * k)}L${r1(x - 16 * k)} ${r1(y - 2 * k)}Z"/><path fill="#d2563f" d="M${r1(x + 2 * k)} ${r1(y - 28 * k)}L${r1(x + 2 * k)} ${r1(y - 2 * k)}L${r1(x + 14 * k)} ${r1(y - 2 * k)}Z"/>`;
  // A gull glides slowly across, high up: the ambient touch.
  const gull = (y: number, delay: number, dur: number, k: number) => `
    <g class="bd-drift bd-glide" style="--x:-80px;--y:${y}px;--delay:${delay}s;--dur:${dur}s">
      <path fill="none" stroke="#f7f6f2" stroke-width="${r1(3.2 * k)}" stroke-linecap="round" stroke-linejoin="round" d="M${r1(-22 * k)} ${r1(-3 * k)}Q${r1(-10 * k)} ${r1(-12 * k)} 0 0Q${r1(10 * k)} ${r1(-12 * k)} ${r1(22 * k)} ${r1(-3 * k)}"/>
      <path fill="none" stroke="#26282a" stroke-width="${r1(3.2 * k)}" stroke-linecap="round" d="M${r1(-22 * k)} ${r1(-3 * k)}l${r1(4 * k)} ${r1(-3 * k)}M${r1(22 * k)} ${r1(-3 * k)}l${r1(-4 * k)} ${r1(-3 * k)}"/>
    </g>`;
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-cay-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3fa6ea"/><stop offset="0.16" stop-color="#8fd0f1"/><stop offset="0.3" stop-color="#cfeef0"/>
        <stop offset="0.36" stop-color="#9fe0dc"/><stop offset="0.55" stop-color="#52c3c6"/><stop offset="0.8" stop-color="#2fb3c0"/><stop offset="1" stop-color="#1f9bab"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#bd-cay-sky)"/>
    <g class="bd-layer" data-depth="0.08">
      <path fill="none" stroke="rgba(232,255,252,0.45)" stroke-width="2.5" stroke-linecap="round" d="${glints}"/>
      ${boat(1180, 520, 0.8)}
      ${boat(260, 760, 1.1)}
    </g>
    <g class="bd-layer" data-depth="0.18">
      ${cayIsland(-180, 300, 150, { ...far, palms: [[0.05, 0.28, 0.12]] })}
      ${cayIsland(500, 282, 120, { ...far, palms: [[-0.1, 0.3, -0.1]] })}
      ${cayIsland(1080, 290, 140, { ...far, palms: [[0.1, 0.26, 0.15]] })}
      ${cayIsland(1760, 296, 130, { ...far, palms: [[0, 0.3, 0.1]] })}
    </g>
    <g class="bd-layer" data-depth="0.36">
      ${cayIsland(170, 430, 300, { ...mid, palms: [[-0.12, 0.3, -0.12], [0.08, 0.24, 0.16]] })}
      ${cayIsland(1430, 420, 280, { ...mid, palms: [[0.05, 0.32, 0.14]] })}
    </g>
    <g class="bd-layer" data-depth="0.62">
      ${cayIsland(-60, 720, 560, { ...near, palms: [[0.02, 0.3, 0.1], [0.2, 0.22, 0.2]] })}
      ${cayIsland(1690, 700, 520, { ...near, palms: [[-0.2, 0.32, -0.14], [-0.04, 0.24, -0.06]] })}
    </g>
    ${gull(190, 0, 52, 1)}
    ${gull(250, -30, 64, 0.75)}
  </svg>`;
}

/** Backdrops by chapter id. */
export const BACKDROPS: Record<string, () => string> = {
  glade: gladeBackdrop,
  cay: cayBackdrop,
};
