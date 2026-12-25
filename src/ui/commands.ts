// The `/` prompt (the user's design, 2026-11-29; DESIGN.md *Dev mode*): anyone can type a level id, a
// world, a screen or a level action to get there, and a phrase toggles dev mode. Phrases are kept only
// as hashes (src/ui/phrase.ts); anything else gets a list of what the prompt knows.
import { Chapter } from '../levels/format';
import { ARCHIVE, CAMPAIGN, LABS, chapterOf, findLevel } from '../levels';
import { normalizePhrase } from './phrase';

export type Screen = 'map' | 'labs' | 'archive' | 'settings' | 'howto' | 'menu' | 'tutorial';
export type LevelAction = 'restart' | 'next' | 'previous';

export type Command =
  | { kind: 'level'; id: string }
  | { kind: 'world'; chapter: string; on: 'map' | 'labs' | 'archive' }
  | { kind: 'screen'; screen: Screen }
  | { kind: 'action'; action: LevelAction }
  | { kind: 'dev' }
  /** Not a word the prompt knows: the caller checks it against the phrases, then shows `help`. */
  | { kind: 'phrase'; text: string };

/**
 * Phrase hashes and what they do: dev mode toggles; the three-star phrase gives every level three stars (the
 * user, 2026-12-21). A secret round would add a line here (typed every time, nothing on the map: the user's call).
 */
export type PhraseAction = 'dev' | 'stars';
export const PHRASES: Record<string, PhraseAction> = {
  // The user's dev-mode phrase (2026-11-29), from `npm run -s devhash`.
  bfbb748e1dd367e1f099ba8569314ee9d69904b183309e31cc919b6401a3de15: 'dev',
  // The user's three-star phrase (2026-12-21), from `npm run -s devhash`.
  '3ed1217fa7073c32d739a3522132e4da62a57cfeab1028f495b10a982ec491fc': 'stars',
};

const SCREENS: Record<string, Screen> = {
  map: 'map',
  'sky map': 'map',
  campaign: 'map',
  labs: 'labs',
  archive: 'archive',
  settings: 'settings',
  'how to play': 'howto',
  howto: 'howto',
  menu: 'menu',
  'main menu': 'menu',
  tutorial: 'tutorial',
  lessons: 'tutorial',
};

const ACTIONS: Record<string, LevelAction> = {
  restart: 'restart',
  next: 'next',
  previous: 'previous',
  prev: 'previous',
};

/** The names a world answers to: its id (`cay`), its title (`coral cay`), and the title without "the". */
function worldNames(c: Chapter): string[] {
  const title = c.title.toLowerCase();
  return [c.id, title, title.replace(/^the /, '')];
}

/** Read what was typed. The Labs and the Archive (their levels, worlds and screens) answer only in dev mode. */
export function parseCommand(typed: string, dev: boolean): Command {
  const text = normalizePhrase(typed);
  const level = findLevel(text);
  if (level && (dev || ![...LABS, ...ARCHIVE].includes(chapterOf(level.id)!))) return { kind: 'level', id: level.id };
  for (const [chapters, on] of [[CAMPAIGN, 'map'], [dev ? LABS : [], 'labs'], [dev ? ARCHIVE : [], 'archive']] as const) {
    const c = chapters.find((ch) => worldNames(ch).includes(text));
    if (c) return { kind: 'world', chapter: c.id, on };
  }
  const screen = SCREENS[text];
  if (screen && ((screen !== 'labs' && screen !== 'archive') || dev)) return { kind: 'screen', screen };
  if (ACTIONS[text]) return { kind: 'action', action: ACTIONS[text] };
  return { kind: 'phrase', text };
}

/** What the prompt says when it doesn't know a word. Phrases are never listed. */
export function promptHelp(dev: boolean): string {
  return `Try a level id (cay-10), a world (frost), map, ${dev ? 'labs, archive, ' : ''}tutorial, how to play, settings, menu, restart, next or previous.`;
}
