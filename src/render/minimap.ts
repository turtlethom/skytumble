// A flat SVG drawing of a level's grid: the level index cards and the campaign map's preview.
import { bridgeOut, isBridge, isWall, lavaOf, lavaRuns, wallUp } from '../game/rules';
import { DIRS, Level, Tile } from '../game/types';
import { CONVEYOR_COLORS, cssColor } from './palette';

const CELL = 14;
const GROUP_COLORS = ['#f4a940', '#b57edc', '#4fc3f7', '#ef6f6c'];
const HEDGE = '#2f6b2c';
const HEDGE_LEAF = '#46883a';
const FILL: Partial<Record<Tile, string>> = {
  [Tile.Floor]: '#86d07a',
  [Tile.Fragile]: '#e2b26f',
  [Tile.Goal]: '#1d1a2b',
  [Tile.SoftSwitch]: '#86d07a',
  [Tile.HeavySwitch]: '#86d07a',
  [Tile.Ice]: '#bfe6ff',
  [Tile.Conveyor]: '#4a5266',
  [Tile.Pad]: '#dfe5ec',
  [Tile.Flip]: '#d57cf5',
  [Tile.FlipLocked]: '#6a6188',
  [Tile.Door]: '#2457c5',
  [Tile.ShapeSwitch]: '#f6f1e6',
  [Tile.ExtraHeavy]: '#86d07a',
  [Tile.HoldSwitch]: '#86d07a',
  [Tile.Lamp]: '#86d07a',
  [Tile.Water]: '#3fb8c9',
  [Tile.SluiceUp]: '#3fb8c9',
  [Tile.SluiceDown]: '#3fb8c9',
  [Tile.Spring]: '#8a8478',
  [Tile.Arch]: '#3fb8c9',
  [Tile.Lava]: '#e8521a',
  [Tile.Vent]: '#4b4144',
  [Tile.Fuse]: '#86d07a',
  [Tile.Cracked]: '#86d07a',
  [Tile.Slinger]: '#86d07a',
  [Tile.Mine]: '#86d07a',
  [Tile.Charge]: '#86d07a',
  [Tile.Dispenser]: '#86d07a',
  [Tile.Splitter]: '#86d07a',
  [Tile.Tray]: '#86d07a',
  [Tile.Gate]: '#86d07a',
  [Tile.Wash]: '#86d07a',
  [Tile.Ash]: '#86d07a',
  [Tile.Emitter]: '#d9cfe2',
  [Tile.Receiver]: '#d9cfe2',
  [Tile.Mirror]: '#d9cfe2',
  [Tile.Prism]: '#d9cfe2',
  [Tile.CrystalWall]: '#86d07a',
  [Tile.Pane]: '#fbe6f4',
  [Tile.Gem]: '#86d07a',
  [Tile.Crank]: '#86d07a',
  [Tile.Portal]: '#86d07a',
};
/** Paint colors 1-7 (`Paint`): red, blue, yellow, purple, orange, green, mud. */
const PAINTS = ['#ffffff', '#d8302a', '#2357d6', '#f4cf2e', '#8a3fc4', '#f28a1e', '#2f9e44', '#6e5a3e'];
export const PAD_ARROW = '#2fa8e8';
/** Arrow glyph rotation per DIRS entry (up, down, left, right), for a "→" drawn pointing right. */
export const ARROW_DEG = [-90, 90, 180, 0];

/** `colors` are the four switch colors as the level's world draws them (`previewColors` in themes.ts). */
export function miniMap(level: Level, colors: string[] = GROUP_COLORS): string {
  const parts: string[] = [];
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const i = y * level.width + x;
      const t = level.tiles[i];
      const g = level.groups[i];
      const px = x * CELL;
      const py = y * CELL;
      if (t === Tile.Empty) continue;
      if (isWall(t)) {
        const up = wallUp(t, g, level.bridgesOn, level.bridgesOn);
        parts.push(`<rect x="${px + 0.5}" y="${py + 0.5}" width="${CELL - 1}" height="${CELL - 1}" rx="2" fill="${FILL[Tile.Floor]}"/>`);
        parts.push(
          `<rect x="${px + 2}" y="${py + 2}" width="${CELL - 4}" height="${CELL - 4}"` +
            (up ? ` fill="${colors[g % 4]}" stroke="#1d1a2b" stroke-width="1"/>` : ` fill="none" stroke="${colors[g % 4]}" stroke-width="1.5"/>`),
        );
        continue;
      }
      if (t === Tile.Hedge) {
        parts.push(`<rect x="${px + 0.5}" y="${py + 0.5}" width="${CELL - 1}" height="${CELL - 1}" rx="2" fill="${FILL[Tile.Floor]}"/>`);
        parts.push(`<rect x="${px + 2}" y="${py + 2}" width="${CELL - 4}" height="${CELL - 4}" rx="4" fill="${HEDGE}"/>`);
        parts.push(`<circle cx="${px + 5}" cy="${py + 6}" r="1.5" fill="${HEDGE_LEAF}"/><circle cx="${px + 9}" cy="${py + 8}" r="1.5" fill="${HEDGE_LEAF}"/>`);
        continue;
      }
      if (t === Tile.Seedling) {
        const [cx, cy] = [px + CELL / 2, py + CELL / 2];
        parts.push(`<rect x="${px + 0.5}" y="${py + 0.5}" width="${CELL - 1}" height="${CELL - 1}" rx="2" fill="${FILL[Tile.Floor]}"/>`);
        parts.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="#6b4a2c"/>`);
        parts.push(`<circle cx="${cx - 1.6}" cy="${cy - 0.8}" r="1.7" fill="${HEDGE_LEAF}"/><circle cx="${cx + 1.6}" cy="${cy - 0.8}" r="1.7" fill="${HEDGE_LEAF}"/>`);
        continue;
      }
      if (isBridge(t)) {
        const on = bridgeOut(t, g, level.bridgesOn);
        parts.push(
          `<rect x="${px + 1}" y="${py + 1}" width="${CELL - 2}" height="${CELL - 2}" rx="2" fill="${colors[g % 4]}"` +
            (on ? '/>' : ` fill-opacity="0.3" stroke="${colors[g % 4]}" stroke-dasharray="2 2"/>`),
        );
        continue;
      }
      if (t === Tile.Dark) {
        // Unseen in play: a dark tile drawn as an outline in its light's color.
        parts.push(`<rect x="${px + 1}" y="${py + 1}" width="${CELL - 2}" height="${CELL - 2}" rx="2" fill="#2b2838" stroke="${colors[g % 4]}" stroke-dasharray="2 1.5"/>`);
        continue;
      }
      if (t === Tile.Lava && !lavaRuns(g, level.bridgesOn, level.bridgesOn)) {
        // A stream that starts cut: its dry bed, outlined in lava.
        parts.push(`<rect x="${px + 1}" y="${py + 1}" width="${CELL - 2}" height="${CELL - 2}" rx="2" fill="#3a3335" stroke="${FILL[t]}" stroke-dasharray="2 1.5"/>`);
      } else parts.push(`<rect x="${px + 0.5}" y="${py + 0.5}" width="${CELL - 1}" height="${CELL - 1}" rx="2" fill="${FILL[t]}"/>`);
      const cx = px + CELL / 2;
      const cy = py + CELL / 2;
      if (t === Tile.Goal) {
        parts.push(`<rect x="${px + 1.5}" y="${py + 1.5}" width="${CELL - 3}" height="${CELL - 3}" fill="none" stroke="#ffd36b" stroke-width="2"/>`);
      } else if (t === Tile.SoftSwitch) {
        parts.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="${colors[g % 4]}"/>`);
      } else if (t === Tile.HeavySwitch) {
        parts.push(
          `<path d="M${cx - 4} ${cy - 4}L${cx + 4} ${cy + 4}M${cx + 4} ${cy - 4}L${cx - 4} ${cy + 4}" stroke="${colors[g % 4]}" stroke-width="2.5"/>`,
        );
      } else if (t === Tile.HoldSwitch) {
        parts.push(`<rect x="${cx - 4}" y="${cy - 4}" width="8" height="8" fill="${colors[g % 4]}" stroke="#1d1a2b" stroke-width="1"/>`);
      } else if (t === Tile.Lamp) {
        parts.push(`<circle cx="${cx}" cy="${cy}" r="4.5" fill="#fff6c8" stroke="${colors[g & 3]}" stroke-width="2"/>`);
      } else if (t === Tile.Fragile) {
        parts.push(`<path d="M${px + 5} ${py + 1}V${py + CELL - 1}M${px + 9} ${py + 1}V${py + CELL - 1}" stroke="#b98545" stroke-width="1"/>`);
      } else if (t === Tile.Pad) {
        parts.push(
          `<path d="M${cx - 4} ${cy - 1.2}H${cx}V${cy - 4}L${cx + 4.5} ${cy}L${cx} ${cy + 4}V${cy + 1.2}H${cx - 4}Z" fill="${PAD_ARROW}"` +
            ` transform="rotate(${ARROW_DEG[g]} ${cx} ${cy})"/>`,
        );
      } else if ((t === Tile.Water && g !== 4) || t === Tile.SluiceUp || t === Tile.SluiceDown) {
        // A current: a pale chevron the way it flows; a sluice adds a bar in its wall color, solid while raised.
        const d = t === Tile.Water ? g : g >> 2;
        parts.push(`<path d="M${cx - 2} ${cy - 3}L${cx + 2} ${cy}L${cx - 2} ${cy + 3}" stroke="#eafcff" stroke-width="1.4" fill="none" transform="rotate(${ARROW_DEG[d]} ${cx} ${cy})"/>`);
        if (t !== Tile.Water) {
          const col = colors[g & 3];
          const bar = `x="${cx - 1.5}" y="${py + 1}" width="3" height="${CELL - 2}" transform="rotate(${ARROW_DEG[d]} ${cx} ${cy})"`;
          parts.push(t === Tile.SluiceUp ? `<rect ${bar} fill="${col}"/>` : `<rect ${bar} fill="none" stroke="${col}" stroke-width="1"/>`);
        }
      } else if (t === Tile.Arch) {
        // A low arch: the current's chevron under a stone bar across it.
        parts.push(`<path d="M${cx - 2} ${cy - 3}L${cx + 2} ${cy}L${cx - 2} ${cy + 3}" stroke="#eafcff" stroke-width="1.4" fill="none" transform="rotate(${ARROW_DEG[g]} ${cx} ${cy})"/>`);
        parts.push(`<rect x="${cx - 1.5}" y="${py}" width="3" height="${CELL}" fill="#8d877d" transform="rotate(${ARROW_DEG[g]} ${cx} ${cy})"/>`);
      } else if (t === Tile.Water) {
        parts.push(`<circle cx="${cx}" cy="${cy}" r="3.5" stroke="#eafcff" stroke-width="1.2" fill="none"/>`);
      } else if (t === Tile.Lava || t === Tile.Vent) {
        // Streams point the way they flow; a source has its lava in a ring of its switch's color.
        const { dir, color } = lavaOf(g);
        if (t === Tile.Vent) parts.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="${FILL[Tile.Lava]}" stroke="${color === null ? '#8a8478' : colors[color]}" stroke-width="2"/>`);
        else if (dir !== 4) parts.push(`<path d="M${cx - 2} ${cy - 3}L${cx + 2} ${cy}L${cx - 2} ${cy + 3}" stroke="#ffe27a" stroke-width="1.4" fill="none" transform="rotate(${ARROW_DEG[dir]} ${cx} ${cy})"/>`);
      } else if (t === Tile.Fuse) {
        // A fuse switch: a dark plate with a flame on it.
        parts.push(`<circle cx="${cx}" cy="${cy}" r="5" fill="#3a2a1e" stroke="#e0913a" stroke-width="1.2"/><path d="M${cx} ${cy - 3}C${cx + 3} ${cy},${cx + 2} ${cy + 3},${cx} ${cy + 3}C${cx - 2} ${cy + 3},${cx - 3} ${cy},${cx} ${cy - 3}Z" fill="#ffb347"/>`);
      } else if (t === Tile.Dispenser) {
        // A dispense button: a square iron plate with a chevron rising.
        parts.push(`<rect x="${px + 2}" y="${py + 2}" width="${CELL - 4}" height="${CELL - 4}" fill="#3a3632" stroke="#c8c0b2" stroke-width="1"/><path d="M${cx - 3} ${cy + 1.5}L${cx} ${cy - 2}L${cx + 3} ${cy + 1.5}" stroke="#ffcf6a" stroke-width="1.5" fill="none"/>`);
      } else if (t === Tile.Mine) {
        // A mine: a dark domed lid in a pale steel ring, with a cap in the middle.
        parts.push(`<circle cx="${cx}" cy="${cy}" r="4.5" fill="#34302c" stroke="#c8c0b2" stroke-width="1.4"/><circle cx="${cx}" cy="${cy}" r="1.3" fill="#c8c0b2"/>`);
      } else if (t === Tile.Charge) {
        // A charge: a crate's square top in an iron frame, red straps crossed over it.
        parts.push(`<rect x="${px + 2}" y="${py + 2}" width="${CELL - 4}" height="${CELL - 4}" fill="#9a6a3c" stroke="#2c2824" stroke-width="1.2"/><path d="M${px + 3} ${py + 3}L${px + CELL - 3} ${py + CELL - 3}M${px + CELL - 3} ${py + 3}L${px + 3} ${py + CELL - 3}" stroke="#d0402e" stroke-width="1.4"/>`);
      } else if (t === Tile.Slinger) {
        // A slinger: a timber frame with an arrow its way.
        parts.push(`<rect x="${px + 2}" y="${py + 2}" width="${CELL - 4}" height="${CELL - 4}" rx="1" fill="#7a5232" stroke="#4a3220" stroke-width="1"/><path d="M${cx - 3} ${cy}H${cx + 2}M${cx} ${cy - 2.5}L${cx + 3} ${cy}L${cx} ${cy + 2.5}" stroke="#ffc46b" stroke-width="1.5" fill="none" transform="rotate(${ARROW_DEG[g]} ${cx} ${cy})"/>`);
      } else if (t === Tile.Cracked) {
        // A cracked wall: rock with a crack through it.
        parts.push(`<rect x="${px + 1.5}" y="${py + 1.5}" width="${CELL - 3}" height="${CELL - 3}" rx="1" fill="#7d7062" stroke="#4e443a" stroke-width="1"/><path d="M${cx - 3} ${py + 2}L${cx} ${cy}L${cx - 1} ${py + CELL - 2}M${cx} ${cy}L${cx + 4} ${cy + 1}" stroke="#2b241e" stroke-width="1" fill="none"/>`);
        // A piece buried under it (World 10, phase 3): a small mark in the corner, a switch's color or a fuse's flame.
        const under = level.cracks?.[g]?.under;
        if (under) {
          const fill = under.tile === Tile.Fuse ? '#ffb347' : colors[under.group % 4];
          const mark = under.tile === Tile.HoldSwitch
            ? `<rect x="${px + CELL - 6.5}" y="${py + 1.5}" width="5" height="5" fill="${fill}" stroke="#1d1a2b" stroke-width="0.8"/>`
            : `<circle cx="${px + CELL - 4}" cy="${py + 4}" r="2.6" fill="${fill}" stroke="#1d1a2b" stroke-width="0.8"/>`;
          parts.push(mark);
        }
      } else if (t === Tile.Splitter) {
        // A splitter: a cube each side of a cut, the new one (pale) on the side it pops out to.
        parts.push(`<g transform="rotate(${ARROW_DEG[g & 3]} ${cx} ${cy})"><rect x="${cx - 5}" y="${cy - 2.5}" width="4.4" height="5" fill="#c98a45"/><rect x="${cx + 0.6}" y="${cy - 2.5}" width="4.4" height="5" fill="#fff1d6" stroke="#8a6436" stroke-width="0.8"/></g>`);
      } else if (t === Tile.Tray) {
        // A tray of paint: a round pool of its color.
        parts.push(`<circle cx="${cx}" cy="${cy}" r="4.6" fill="${PAINTS[g]}" stroke="#f6f1e6" stroke-width="1.3"/>`);
      } else if (t === Tile.Wash) {
        // Water that strips paint.
        parts.push(`<circle cx="${cx}" cy="${cy}" r="4.6" fill="#9fdcf5" stroke="#f6f1e6" stroke-width="1.3"/>`);
      } else if (t === Tile.Gate) {
        // A paint gate: a frame in its color.
        parts.push(`<rect x="${px + 2.5}" y="${py + 2.5}" width="${CELL - 5}" height="${CELL - 5}" fill="${PAINTS[g]}" fill-opacity="0.35" stroke="${PAINTS[g]}" stroke-width="2"/>`);
      } else if (t === Tile.Ash) {
        // An ash switch: a heavy cross in ash grey.
        parts.push(`<circle cx="${cx}" cy="${cy}" r="5" fill="#4b4144"/><path d="M${cx - 2.6} ${cy - 2.6}L${cx + 2.6} ${cy + 2.6}M${cx + 2.6} ${cy - 2.6}L${cx - 2.6} ${cy + 2.6}" stroke="#d8d2cc" stroke-width="1.8"/>`);
      } else if (t === Tile.Emitter) {
        // A laser crystal: pink, with the beam leaving it its way; one a switch turns on has its color on the rim.
        const color = (g >> 2) - 1;
        parts.push(`<path d="M${cx} ${cy}H${px + CELL}" stroke="#ff1f9c" stroke-width="2" transform="rotate(${ARROW_DEG[g & 3]} ${cx} ${cy})"/><path d="M${cx} ${cy - 5}L${cx + 3.2} ${cy - 1.5}V${cy + 4.5}H${cx - 3.2}V${cy - 1.5}Z" fill="#e07cc8" stroke="${color < 0 ? '#8a3a9c' : colors[color]}" stroke-width="1.3"/>`);
      } else if (t === Tile.Receiver) {
        // A receiver: a crystal of its color.
        parts.push(`<path d="M${cx} ${cy - 5}L${cx + 3.2} ${cy - 1.5}V${cy + 4.5}H${cx - 3.2}V${cy - 1.5}Z" fill="${colors[g % 4]}" stroke="#3d2459" stroke-width="1"/>`);
      } else if (t === Tile.Mirror) {
        // A mirror: a silver bar at its slant, backed in the color that turns it.
        const color = (g >> 1) - 1;
        const bar = g & 1 ? `M${cx - 4} ${cy - 4}L${cx + 4} ${cy + 4}` : `M${cx - 4} ${cy + 4}L${cx + 4} ${cy - 4}`;
        parts.push(`<path d="${bar}" stroke="${color < 0 ? '#7a4aa0' : colors[color]}" stroke-width="4.5" stroke-linecap="round"/><path d="${bar}" stroke="#f2f7fc" stroke-width="1.8" stroke-linecap="round"/>`);
      } else if (t === Tile.Prism) {
        // A prism: a clear triangle pointing its way.
        const color = (g >> 2) - 1;
        parts.push(`<path d="M${cx + 5} ${cy}L${cx - 3.5} ${cy - 4.8}V${cy + 4.8}Z" fill="#fff2fb" stroke="${color < 0 ? '#c050b8' : colors[color]}" stroke-width="1.5" stroke-linejoin="round" transform="rotate(${ARROW_DEG[g & 3]} ${cx} ${cy})"/>`);
      } else if (t === Tile.CrystalWall) {
        // A crystal wall: a violet block with a pale facet.
        parts.push(`<rect x="${px + 1.5}" y="${py + 1.5}" width="${CELL - 3}" height="${CELL - 3}" rx="1" fill="#7d55cc" stroke="#4a2a8a" stroke-width="1"/><path d="M${px + 3} ${cy + 1}L${cx} ${py + 3}L${cx + 1} ${cy}Z" fill="#cdb6ff"/>`);
      } else if (t === Tile.Pane) {
        // A light pane: a pink outline, there only while light passes.
        parts.push(`<rect x="${px + 2}" y="${py + 2}" width="${CELL - 4}" height="${CELL - 4}" rx="1" fill="none" stroke="#e58ac8" stroke-width="1.4" stroke-dasharray="2.5 1.5"/>`);
      } else if (t === Tile.Gem) {
        // A crystal tile: a cut stone set in the floor.
        parts.push(`<path d="M${cx} ${cy - 4.5}L${cx + 4.5} ${cy}L${cx} ${cy + 4.5}L${cx - 4.5} ${cy}Z" fill="#ffd9f0" stroke="#b04ab0" stroke-width="1.3"/>`);
      } else if (t === Tile.Crank) {
        // A turn button: a brass disc with an arrow going round.
        parts.push(`<circle cx="${cx}" cy="${cy}" r="4.2" fill="#d9a441" stroke="#7a5516" stroke-width="1"/><path d="M${cx - 2} ${cy}A2 2 0 1 1 ${cx} ${cy + 2}" stroke="#4a3208" stroke-width="1.2" fill="none"/>`);
      } else if (t === Tile.Portal) {
        // A portal: pair 0 blue with a diamond, pair 1 pink with bars.
        parts.push(`<rect x="${cx - 5}" y="${cy - 5}" width="10" height="10" fill="#0d0a1e" stroke="${g ? '#ff3d8f' : '#3aa0ff'}" stroke-width="1.8"/>` + (g ? `<path d="M${cx - 1.2} ${cy - 1.8}V${cy + 1.8}M${cx + 1.2} ${cy - 1.8}V${cy + 1.8}" stroke="#ffa3c8" stroke-width="1"/>` : `<path d="M${cx} ${cy - 2}L${cx + 2} ${cy}L${cx} ${cy + 2}L${cx - 2} ${cy}Z" fill="#8fd0ff"/>`));
      } else if (t === Tile.Conveyor) {
        parts.push(
          `<path d="M${cx - 4} ${cy}H${cx + 3}M${cx} ${cy - 3}L${cx + 3.5} ${cy}L${cx} ${cy + 3}" stroke="${g >= 4 ? colors[((g >> 2) - 1) % 4] : cssColor(CONVEYOR_COLORS[DIRS[g]])}" stroke-width="1.8" fill="none"` +
            ` transform="rotate(${ARROW_DEG[g & 3]} ${cx} ${cy})"/>`,
        );
      }
    }
  }
  // Pushable stones: a grey block, smaller than its tile.
  for (const c of level.stones ?? []) parts.push(`<rect x="${c.x * CELL + 1.5}" y="${c.y * CELL + 1.5}" width="${CELL - 3}" height="${CELL - 3}" rx="1" fill="#8d877d" stroke="#5e5850" stroke-width="1.2"/>`);
  // The powder crate's start: a brown crate with a dark band.
  if (level.bomb && level.bombEmpty) {
    // An empty hatch: a dark square in a timber frame.
    const b = level.bomb;
    parts.push(`<rect x="${b.x * CELL + 2.5}" y="${b.y * CELL + 2.5}" width="${CELL - 5}" height="${CELL - 5}" fill="#1a120c" stroke="#5c3a20" stroke-width="1.5"/>`);
  } else if (level.bomb) {
    const b = level.bomb;
    parts.push(`<rect x="${b.x * CELL + 3}" y="${b.y * CELL + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="1" fill="#8a5a32" stroke="#3a2614" stroke-width="1.2"/><path d="M${b.x * CELL + 3} ${b.y * CELL + CELL / 2}H${b.x * CELL + CELL - 3}" stroke="#3a2614" stroke-width="1.2"/>`);
  }
  // A turntable's border (Turntable Lab), on the edge of its 3×3.
  for (const p of level.plates ?? []) parts.push(`<rect x="${(p.x - 1) * CELL + 1}" y="${(p.y - 1) * CELL + 1}" width="${CELL * 3 - 2}" height="${CELL * 3 - 2}" fill="none" stroke="#c08a2c" stroke-width="2"/>`);
  const s = level.start;
  parts.push(
    `<rect x="${s.x * CELL + 3}" y="${s.y * CELL + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="1.5" fill="#f0c987" stroke="#8a6436" stroke-width="1.5"/>`,
  );
  const w = level.width * CELL;
  const h = level.height * CELL;
  return `<svg class="map" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Level layout">${parts.join('')}</svg>`;
}
