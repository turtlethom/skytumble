import { Chapter, HandmadeLevel, parseChapter } from './format';
import frost from './frost.txt?raw';
import gravlab from './gravlab.txt?raw';
import lab from './lab.txt?raw';
import shapelab from './shapelab.txt?raw';
import star from './star.txt?raw';
import toy from './toy.txt?raw';
import paint from './paint.txt?raw';
import hollow from './hollow.txt?raw';
import wind from './wind.txt?raw';
import windlab from './windlab.txt?raw';
import tutorial from './tutorial.txt?raw';
import glade from './glade.txt?raw';
import gladelab from './gladelab.txt?raw';
import frostlab from './frostlab.txt?raw';
import peakslab from './peakslab.txt?raw';
import starlab from './starlab.txt?raw';
import toylab from './toylab.txt?raw';
import splitlab from './splitlab.txt?raw';
import paintlab from './paintlab.txt?raw';
import chasmlab from './chasmlab.txt?raw';
import tidelab from './tidelab.txt?raw';
import cay from './cay.txt?raw';
import lavalab from './lavalab.txt?raw';
import minelab from './minelab.txt?raw';
import crystallab from './crystallab.txt?raw';
import turnlab from './turnlab.txt?raw';
import portallab from './portallab.txt?raw';
import beltlab from './beltlab.txt?raw';
import seedlab from './seedlab.txt?raw';
import newglade from './newglade.txt?raw';
import oldfrost from './oldfrost.txt?raw';
import mine from './mine.txt?raw';
import cinder from './cinder.txt?raw';
import crystal from './crystal.txt?raw';

/** Every chapter: the Tutorial, then the campaign in play order, then the labs. Add a chapter by adding its .txt file here. */
export const CHAPTERS: Chapter[] = [
  parseChapter('tutorial', tutorial),
  parseChapter('glade', glade),
  parseChapter('frost', frost),
  parseChapter('wind', wind),
  parseChapter('star', star),
  parseChapter('toy', toy),
  // Splatter Studio: splitting and paint. Its island shows on the map before its levels exist.
  parseChapter('paint', paint),
  // The Hollow Deep: dark tiles, lights and held switches. Its island shows on the map before its levels exist.
  parseChapter('hollow', hollow),
  // World 8: water currents, pushable stones and walls (2026-11-27).
  parseChapter('cay', cay),
  // World 9, Cinderfall: lava streams that switches cut and restart, and stones that cool in them (2026-12-06).
  parseChapter('cinder', cinder),
  // World 10, Copperhill Mines: the powder crate, fuses, cracked walls, slingers, mines, charges and buried pieces (2026-12-20).
  parseChapter('mine', mine),
  // World 11, Amethyst Spires: lasers, shadows, mirrors, prisms, crystal walls, light panes and the crystal block (2026-12-25).
  parseChapter('crystal', crystal),
  // The rule prototypes from the ice lab playtest.
  parseChapter('lab', lab),
  // Launch-pad prototypes for the Windy Peaks lab playtest.
  parseChapter('windlab', windlab),
  // Gravity-flip prototypes for the Starfall camera and lab playtests.
  parseChapter('gravlab', gravlab),
  // Shape-changing prototypes for the Toybox lab playtest.
  parseChapter('shapelab', shapelab),
  // Wall and knock-down hedge prototypes for the First Glade lab playtest.
  parseChapter('gladelab', gladelab),
  // Walls with ice and belts, for the Frost Isle wall lab playtest.
  parseChapter('frostlab', frostlab),
  // Walls with launch pads, for the Windy Peaks wall lab playtest.
  parseChapter('peakslab', peakslab),
  // Walls with flip rings, for the Starfall wall lab playtest.
  parseChapter('starlab', starlab),
  // Walls with shapes, for the Toybox wall lab playtest.
  parseChapter('toylab', toylab),
  // Splitting into two cubes, for Splatter Studio's split lab playtest.
  parseChapter('splitlab', splitlab),
  // Paint trays, gates and two-tone blocks, for Splatter Studio's paint lab playtest.
  parseChapter('paintlab', paintlab),
  // Dark tiles, lights and held switches, for the Chasm's lab playtest (world 7).
  parseChapter('chasmlab', chasmlab),
  // Pushable stones and water, for world 8's lab playtests.
  parseChapter('tidelab', tidelab),
  // Lava, streams a switch cuts and stones that cool in them, for world 9's lab playtest.
  parseChapter('lavalab', lavalab),
  // The powder crate, fuse switches and cracked walls, for world 10's lab playtest.
  parseChapter('minelab', minelab),
  // Light beams, receivers and mirrors, for world 11's lab playtest (phase 1).
  parseChapter('crystallab', crystallab),
  parseChapter('turnlab', turnlab),
  parseChapter('portallab', portallab),
  // Belts a switch turns round, for Frost Isle.
  parseChapter('beltlab', beltlab),
  // Seedlings, for First Glade's reworks (2026-12-25).
  parseChapter('seedlab', seedlab),
  // First Glade's reworks, each numbered for the slot it will take (2026-12-25).
  parseChapter('newglade', newglade),
  // The Archive: levels a redesign replaces, word for word, each numbered as it was in its world (`oldfrost-13` was `frost-13`).
  parseChapter('oldfrost', oldfrost),
];

const LAB_IDS = new Set(['lab', 'windlab', 'gravlab', 'shapelab', 'gladelab', 'frostlab', 'peakslab', 'starlab', 'toylab', 'splitlab', 'paintlab', 'chasmlab', 'tidelab', 'lavalab', 'minelab', 'crystallab', 'turnlab', 'portallab', 'beltlab', 'seedlab', 'newglade']);

const ARCHIVE_IDS = new Set(['oldfrost']);

/** Outside the story and off the sky map, opened from the main menu. */
export const TUTORIAL: Chapter = CHAPTERS.find((c) => c.id === 'tutorial')!;
/** The story: the chapters on the sky map. */
export const CAMPAIGN: Chapter[] = CHAPTERS.filter((c) => c !== TUTORIAL && !LAB_IDS.has(c.id) && !ARCHIVE_IDS.has(c.id));
/** Mechanic prototypes, on a screen of their own. */
export const LABS: Chapter[] = CHAPTERS.filter((c) => LAB_IDS.has(c.id));
/** Levels as they were before a redesign, on a dev-mode screen of their own (the user, 2026-12-24). */
export const ARCHIVE: Chapter[] = CHAPTERS.filter((c) => ARCHIVE_IDS.has(c.id));

/** The world a chapter belongs to: an archive chapter's is the one its levels came from, any other its own. */
export const worldOf = (chapter: string) => (ARCHIVE_IDS.has(chapter) ? chapter.replace(/^old/, '') : chapter);

/** Every handmade level, across chapters. */
export const HANDMADE: HandmadeLevel[] = CHAPTERS.flatMap((c) => c.levels);

/** A lesson opens once the one before it is done; the first is always open. */
export function lessonUnlocked(id: string, done: (id: string) => boolean): boolean {
  const i = TUTORIAL.levels.findIndex((l) => l.id === id);
  return i <= 0 || done(TUTORIAL.levels[i - 1].id);
}

/** The chapters a level's "next level" walks through: the Tutorial, the campaign, the labs, or the Archive. */
export function trackOf(id: string): Chapter[] {
  if (TUTORIAL.levels.some((l) => l.id === id)) return [TUTORIAL];
  return [CAMPAIGN, ARCHIVE].find((t) => t.some((c) => c.levels.some((l) => l.id === id))) ?? LABS;
}

/** The level after this one on its track; null at the end. */
export function nextOnTrack(id: string): HandmadeLevel | null {
  const levels = trackOf(id).flatMap((c) => c.levels);
  return levels[levels.findIndex((l) => l.id === id) + 1] ?? null;
}

/** The level before this one on its track; null at the start. */
export function prevOnTrack(id: string): HandmadeLevel | null {
  const levels = trackOf(id).flatMap((c) => c.levels);
  return levels[levels.findIndex((l) => l.id === id) - 1] ?? null;
}

export function chapterOf(id: string): Chapter | undefined {
  return CHAPTERS.find((c) => c.levels.some((l) => l.id === id));
}

export function findLevel(id: string): HandmadeLevel | undefined {
  return HANDMADE.find((h) => h.id === id);
}
