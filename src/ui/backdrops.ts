// Each world's painted backdrop for the world picker (the world picker revamp, 2026-11-28): layered
// silhouettes, far to near, traced from the world's real scenery so a friend knows the world from its
// backdrop alone. Layers are `<g class="bd-layer" data-depth>` groups that the strip slides at their
// depth's pace (parallax); `bd-drift` elements carry the one slow ambient touch. Drawn in a 1600×900 box,
// cropped to fill the screen, and every layer runs 400 past each side so parallax never shows an edge.
// The rule (DESIGN.md, *World picker revamp*): a playable world isn't finished without its backdrop.

/** A world whose backdrop is still to be painted, in the revamp's later steps; the test lets these pass. */
export const BACKDROP_PENDING = new Set(['toy', 'paint', 'hollow']);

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

// ---------------------------------------------------------------------------
// Frost Isle: dawn over snowy summits sinking into rose-lilac haze, the long ridge with reindeer on its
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

/** A reindeer walking along +x, feet at (x, y). */
function reindeer(x: number, y: number, k: number, color: string, step = 0): string {
  const s = (n: number) => r1(n * k);
  const legs = [-7, -4, 5, 8].map((lx, i) => {
    const swing = (i % 2 ? 1 : -1) * step * 1.5;
    return `M${r1(x + lx * k)} ${r1(y - 9 * k)}L${r1(x + (lx + swing) * k)} ${r1(y)}`;
  });
  return `<g fill="${color}" stroke="${color}" stroke-linecap="round">
    <ellipse cx="${r1(x)}" cy="${r1(y - 11 * k)}" rx="${s(10)}" ry="${s(4.2)}" stroke="none"/>
    <path fill="none" stroke-width="${s(1.8)}" d="${legs.join('')}M${r1(x + 8 * k)} ${r1(y - 13 * k)}L${r1(x + 12 * k)} ${r1(y - 19 * k)}"/>
    <ellipse cx="${r1(x + 14 * k)}" cy="${r1(y - 19.5 * k)}" rx="${s(3.4)}" ry="${s(2)}" stroke="none" transform="rotate(20 ${r1(x + 14 * k)} ${r1(y - 19.5 * k)})"/>
    <path fill="none" stroke-width="${s(1.1)}" d="M${r1(x + 12.5 * k)} ${r1(y - 21 * k)}l${s(-3)} ${s(-6)}l${s(-3)} ${s(-1)}M${r1(x + 11 * k)} ${r1(y - 24 * k)}l${s(2)} ${s(-3)}M${r1(x + 13.5 * k)} ${r1(y - 21 * k)}l${s(1)} ${s(-6)}l${s(3)} ${s(-2)}"/>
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

function frostBackdrop(): string {
  const rand = seeded(5);
  const ridgePts = [585, 560, 548, 556, 540, 552, 566, 548, 560, 575, 562];
  const crest = (x: number) => ridgeAt(ridgePts, -400, 2000, x);
  // The far summits, back to front.
  let far = '';
  for (let i = 0; i < 14; i++) {
    const x = -380 + i * 180 + rand() * 80;
    far += summit(x, 640, 240 + rand() * 120, 170 + rand() * 120, '#c3b8d6', '#ad9fc6', '#fbf0f2', (rand() - 0.5) * 0.25);
  }
  let near = '';
  for (let i = 0; i < 9; i++) {
    const x = -360 + i * 300 + rand() * 120;
    near += summit(x, 760, 300 + rand() * 120, 170 + rand() * 90, '#a59cc8', '#8e85b8', '#f8ecee', (rand() - 0.5) * 0.3);
  }
  // Towers along the crest, slack cable between them.
  const towerXs = [250, 760, 1270];
  const towers = towerXs.map((x, i) => latticeTower(x, crest(x) + 6, 120 - i * 8, (i - 1) * 0.04, '#7b4a32')).join('');
  const tops = towerXs.map((x, i) => [x + ((i - 1) * 0.04) * (120 - i * 8), crest(x) + 6 - (120 - i * 8)]);
  let cable = `M${-400} ${r1(tops[0][1] + 40)}Q${r1((tops[0][0] - 400) / 2)} ${r1(tops[0][1] + 60)} ${r1(tops[0][0])} ${r1(tops[0][1])}`;
  for (let i = 1; i < tops.length; i++) {
    const [a, b] = [tops[i - 1], tops[i]];
    cable += `Q${r1((a[0] + b[0]) / 2)} ${r1(Math.max(a[1], b[1]) + 55)} ${r1(b[0])} ${r1(b[1])}`;
  }
  cable += `Q${r1((tops[2][0] + 2000) / 2)} ${r1(tops[2][1] + 60)} 2000 ${r1(tops[2][1] + 30)}`;
  const herd = [430, 470, 500, 1010, 1050].map((x, i) => reindeer(x, crest(x) + 2, 1.15, '#4f3f52', i % 2 ? 1 : -1)).join('');
  // Snowflakes drift down: the ambient touch.
  let flakes = '';
  for (let i = 0; i < 16; i++) {
    const x = rand() * 1600;
    flakes += `<circle class="bd-drift bd-snow" cx="0" cy="0" r="${r1(2 + rand() * 2.5)}" fill="#fffafa" opacity="0.85" style="--x:${r1(x)}px;--y:-20px;--delay:${r1(-rand() * 30)}s;--dur:${r1(22 + rand() * 16)}s"/>`;
  }
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-frost-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7fb0e8"/><stop offset="0.2" stop-color="#b6c7e6"/><stop offset="0.42" stop-color="#f3d2c2"/><stop offset="0.66" stop-color="#eccfd8"/><stop offset="1" stop-color="#e3cde3"/>
      </linearGradient>
      <radialGradient id="bd-frost-sun" cx="0.22" cy="0.44" r="0.32">
        <stop offset="0" stop-color="#fff4e2" stop-opacity="0.95"/><stop offset="1" stop-color="#fff4e2" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="bd-frost-haze" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e3cde3" stop-opacity="0"/><stop offset="1" stop-color="#e3cde3" stop-opacity="0.95"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#bd-frost-sky)"/>
    <rect width="1600" height="900" fill="url(#bd-frost-sun)"/>
    <g class="bd-layer" data-depth="0.1">
      ${far}
      <rect x="-400" y="520" width="2400" height="130" fill="url(#bd-frost-haze)"/>
      <rect x="-400" y="640" width="2400" height="300" fill="#e3cde3"/>
      <g fill="#fff0ea" opacity="0.9"><ellipse cx="120" cy="650" rx="260" ry="26"/><ellipse cx="700" cy="660" rx="320" ry="30"/><ellipse cx="1380" cy="648" rx="300" ry="24"/></g>
    </g>
    <g class="bd-layer" data-depth="0.3">
      <path fill="#8e88bc" d="${ridge(ridgePts.map((y) => y + 40), -400, 2000, 900)}"/>
      <path fill="#f2e3e6" d="${ridge(ridgePts, -400, 2000, 900)}"/>
      <path fill="#d9c9da" d="${ridge(ridgePts.map((y, i) => y + 26 + (i % 3) * 6), -400, 2000, 900)}"/>
      <path fill="none" stroke="#5c3a2a" stroke-width="1.6" d="${cable}"/>
      ${towers}
      ${herd}
    </g>
    <g class="bd-layer" data-depth="0.6">
      ${near}
      <path fill="#f6e4e6" d="${ridge([830, 810, 826, 806, 820, 812, 828], -400, 2000, 900)}"/>
    </g>
    ${flakes}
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
    <g class="bd-layer" data-depth="0.08">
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
      <rect x="-400" y="700" width="2400" height="200" fill="url(#bd-peaks-haze)"/>
    </g>
    <g class="bd-layer" data-depth="0.45">
      ${arch(-10, 400, 430, 980, 92, 58, -0.6, light, dark)}
      ${heather(150, 434, 120, rand)}${nest(300, 452, 1.15)}
      ${stack(1240, 470, 980, 80, -6, light, dark)}${stack(1340, 390, 980, 96, 4, light, dark)}${stack(1440, 520, 980, 70, 8, light, dark)}
      ${heather(1342, 392, 56, rand)}${nest(1443, 518, 1)}
      <rect x="-400" y="780" width="2400" height="140" fill="url(#bd-peaks-haze)"/>
      ${streamers(830, 6, 0.9)}
    </g>
    ${gusts}
  </svg>`;
}

// ---------------------------------------------------------------------------
// Starfall: the home world's curved horizon below with its city lights, the picture-book moon above,
// a satellite on its orbit, shooting stars (render/starfall.ts).

function starfallBackdrop(): string {
  const rand = seeded(21);
  let stars = '';
  for (let i = 0; i < 150; i++) {
    const big = rand() < 0.12;
    stars += `<circle cx="${r1(-400 + rand() * 2400)}" cy="${r1(rand() * 640)}" r="${r1(big ? 1.8 + rand() * 1.2 : 0.7 + rand() * 0.9)}" opacity="${r1(0.4 + rand() * 0.6)}"/>`;
  }
  // The home world: a huge sphere whose top shows as the horizon, land and sea, cloud, and towns' lights.
  const R = 1500;
  const cx = 800;
  const cy = 600 + R;
  const onWorld = (x: number, y: number) => Math.hypot(x - cx, y - cy) < R - 6;
  let land = '';
  for (let i = 0; i < 7; i++) {
    const x = -300 + i * 340 + rand() * 120;
    const y = 650 + rand() * 160;
    const w = 160 + rand() * 180;
    land += `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(w)}" ry="${r1(w * 0.18)}" transform="rotate(${r1((rand() - 0.5) * 8)} ${r1(x)} ${r1(y)})"/>`;
  }
  let lights = '';
  for (let c = 0; c < 22; c++) {
    const x = -300 + rand() * 2200;
    const y = 620 + rand() * 240;
    for (let i = 0; i < 6; i++) {
      const [px, py] = [x + (rand() - 0.5) * 40, y + (rand() - 0.5) * 8];
      if (onWorld(px, py)) lights += `<circle cx="${r1(px)}" cy="${r1(py)}" r="${r1(1.2 + rand() * 1.3)}"/>`;
    }
  }
  let clouds = '';
  for (let i = 0; i < 9; i++) clouds += `<ellipse cx="${r1(-300 + rand() * 2200)}" cy="${r1(630 + rand() * 160)}" rx="${r1(90 + rand() * 140)}" ry="${r1(5 + rand() * 6)}"/>`;
  // The moon: muted silver, soft darker seas, round craters with a lit rim.
  const mx = 420;
  const my = 150;
  const mr = 104;
  let craters = '';
  for (const [dx, dy, r] of [[-40, -30, 18], [30, 40, 14], [55, -20, 10], [-20, 55, 9], [-65, 20, 8], [10, -65, 7]]) {
    craters += `<circle cx="${mx + dx}" cy="${my + dy}" r="${r}" fill="#b4b8cf"/><path fill="none" stroke="#f1f2f8" stroke-width="2" d="M${mx + dx - r * 0.8} ${my + dy + r * 0.5}A${r} ${r} 0 0 0 ${mx + dx + r * 0.5} ${my + dy + r * 0.85}"/>`;
  }
  const satellite = (x: number, y: number) =>
    `<g transform="translate(${x} ${y}) rotate(-18)"><rect x="-26" y="-4" width="20" height="8" fill="#4f7fe8"/><rect x="6" y="-4" width="20" height="8" fill="#4f7fe8"/><rect x="-6" y="-1" width="12" height="2" fill="#c9cee0"/><rect x="-5" y="-5" width="10" height="10" fill="#e9c46a"/><path d="M0 -5l-3 -6h6z" fill="#eef0f7"/></g>`;
  return `
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="bd-star-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0b1035"/><stop offset="0.45" stop-color="#1a2157"/><stop offset="0.8" stop-color="#2c2f76"/><stop offset="1" stop-color="#232b6b"/>
      </linearGradient>
      <radialGradient id="bd-star-shine" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0.6" stop-color="#c9d2ee" stop-opacity="0.35"/><stop offset="1" stop-color="#c9d2ee" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="bd-star-world" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2a4f8c"/><stop offset="0.12" stop-color="#1b3466"/><stop offset="1" stop-color="#101d40"/>
      </linearGradient>
      <clipPath id="bd-star-clip"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>
    </defs>
    <rect width="1600" height="900" fill="url(#bd-star-sky)"/>
    <g class="bd-layer" data-depth="0.04" fill="#eef0ff">${stars}</g>
    <g class="bd-layer" data-depth="0.12">
      <circle cx="${mx}" cy="${my}" r="${mr * 1.7}" fill="url(#bd-star-shine)"/>
      <circle cx="${mx}" cy="${my}" r="${mr}" fill="#d9dceb"/>
      <g fill="#c2c6da"><ellipse cx="${mx - 30}" cy="${my + 10}" rx="46" ry="32"/><ellipse cx="${mx + 40}" cy="${my - 40}" rx="30" ry="22"/></g>
      ${craters}
    </g>
    <g class="bd-layer" data-depth="0.22">${satellite(1250, 210)}</g>
    <g class="bd-layer" data-depth="0.4">
      <circle cx="${cx}" cy="${cy}" r="${R + 26}" fill="none" stroke="#7fb6ff" stroke-opacity="0.18" stroke-width="40"/>
      <circle cx="${cx}" cy="${cy}" r="${R + 6}" fill="none" stroke="#7fb6ff" stroke-opacity="0.5" stroke-width="10"/>
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#bd-star-world)"/>
      <g clip-path="url(#bd-star-clip)">
        <g fill="#24474a">${land}</g>
        <g fill="#ffffff" opacity="0.16">${clouds}</g>
        <g fill="#ffd28a">${lights}</g>
      </g>
    </g>
    <g class="bd-drift bd-shoot" style="--x:200px;--y:80px;--delay:-3s;--dur:11s">
      <path d="M0 0L-120 -40" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.9"/>
    </g>
  </svg>`;
}

/** Backdrops by chapter id. */
export const BACKDROPS: Record<string, () => string> = {
  glade: gladeBackdrop,
  frost: frostBackdrop,
  wind: peaksBackdrop,
  star: starfallBackdrop,
  cay: cayBackdrop,
};
