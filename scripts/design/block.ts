// Design blocks without the file system, so the tests (and the app's typecheck) can use them.
import { buryLevel, Flow, Lamp, lightLevel, parseFlows, parseLamps, parseLevel } from '../../src/game/ascii';
import { Level, Paint } from '../../src/game/types';
import { parseColors, parsePaint } from '../../src/levels/format';

/**
 * A design block: grid rows plus optional option lines.
 *   @name          label for output
 *   !switches 0 1  switch target groups in reading order
 *   !on 1          bridge groups that start extended
 *   !shape cube    the shape the block starts in (cube, normal, tall)
 *   !paint red     the block's paint at the start (a color, or two words: bottom then top)
 *   !gates red purple  gate colors in reading order
 *   !lamps 6 held/1    light switches in reading order (a timer or `held`, then `/color`)
 *   !ash 3         moves on lava an ash switch's press gives (default 3)
 *   !buried o1 - F what's under each cracked wall Z in reading order (`buryLevel`)
 *   !light e> /0 r1  what each crystal piece ` is in reading order (`lightLevel`)
 *   !flow > > v o >H   each water tile's flow in reading order (`o` an eddy, `>H` a sluice gate; lava too, `@`, `@H`, `@h` its sources)
 */
export function parseBlock(lines: string[]): { rows: string[]; switches: number[]; on: number[]; shape: number; paint?: [Paint, Paint]; gates?: number[]; lamps?: Lamp[]; flows?: Flow[]; ash?: number; buried?: string; light?: string } {
  const opt = (k: string) =>
    (lines.find((l) => l.startsWith(`!${k} `)) ?? '').split(/\s+/).slice(1).filter(Boolean).map(Number);
  const shapeWord = (lines.find((l) => l.startsWith('!shape ')) ?? '!shape normal').split(/\s+/)[1];
  const shape = { cube: 1, normal: 2, tall: 3 }[shapeWord] ?? 2;
  const paint = parsePaint((lines.find((l) => l.startsWith('!paint ')) ?? '').slice(7)) ?? undefined;
  const gates = parseColors((lines.find((l) => l.startsWith('!gates ')) ?? '').slice(7));
  const lamps = parseLamps((lines.find((l) => l.startsWith('!lamps ')) ?? '').slice(7));
  const flows = parseFlows((lines.find((l) => l.startsWith('!flow ')) ?? '').slice(6));
  const ash = opt('ash')[0];
  const buried = (lines.find((l) => l.startsWith('!buried ')) ?? '').slice(8).trim();
  const light = (lines.find((l) => l.startsWith('!light ')) ?? '').slice(7).trim();
  return { rows: lines.filter((l) => !l.startsWith('!') && !l.startsWith('@')), switches: opt('switches'), on: opt('on'), shape, ...(paint ? { paint } : {}), ...(gates.length ? { gates } : {}), ...(lamps.length ? { lamps } : {}), ...(flows.length ? { flows } : {}), ...(ash ? { ash } : {}), ...(buried ? { buried } : {}), ...(light ? { light } : {}) };
}

export function build(rows: string[], switches: number[], on: number[], shape = 2, paint?: [Paint, Paint], gates: number[] = [], lamps: Lamp[] = [], flows: Flow[] = [], ash?: number, buried = '', light = ''): Level {
  const level = parseLevel(rows, switches, on.reduce((mask, g) => mask | (1 << g), 0), shape, gates, lamps, flows);
  if (paint) level.startPaint = paint;
  if (ash) level.ash = ash;
  buryLevel(level, buried);
  lightLevel(level, light);
  return level;
}
