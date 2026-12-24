// A list of buttons driven by mouse or keyboard: the main menu, the Esc menu and Settings.
// Its root holds `[data-action]` buttons; Esc and M are handled by the game, which knows what's underneath.

import { sfx } from '../audio/sfx';

const STEP: Record<string, number> = { ArrowUp: -1, KeyW: -1, KeyK: -1, ArrowDown: 1, KeyS: 1, KeyJ: 1 };
const ADJUST: Record<string, number> = { ArrowLeft: -1, KeyA: -1, KeyH: -1, ArrowRight: 1, KeyD: 1, KeyL: 1 };

export class Menu {
  private selected: HTMLButtonElement | null = null;

  constructor(
    private root: HTMLElement,
    private onAction: (action: string) => void,
    /** Runs each time the menu opens, to refresh anything that depends on progress. */
    private beforeShow: (root: HTMLElement) => void = () => {},
    /** Runs whenever the keyboard or the pointer lands on an entry. */
    private onSelect: (button: HTMLButtonElement) => void = () => {},
    /** ← and → on an entry (Settings' volumes): true if the entry took it. */
    private onAdjust: (button: HTMLButtonElement, delta: number) => boolean = () => false,
    /** Where ↑ or ↓ goes from an entry, if not simply to the one above or below. */
    private onStep: (button: HTMLButtonElement, delta: number) => HTMLButtonElement | null = () => null,
  ) {
    root.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
      if (!button) return;
      this.select(button);
      this.act(button.dataset.action!);
    });
    root.addEventListener('mouseover', (e) => {
      const button = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-action]:not(:disabled)');
      if (button) this.select(button);
    });
  }

  private get items(): HTMLButtonElement[] {
    return [...this.root.querySelectorAll<HTMLButtonElement>('[data-action]:not(:disabled):not([hidden])')];
  }

  /** Opens where it was left, or else on the suggested entry, or else the first. */
  show(): void {
    this.beforeShow(this.root);
    this.root.classList.remove('hidden');
    this.select(this.selected ?? this.root.querySelector<HTMLButtonElement>('[data-action].suggested') ?? this.items[0]);
  }

  /** The next time it opens, start from the top, so a dangerous choice is never left selected. */
  forget(): void {
    this.selected?.classList.remove('selected');
    this.selected = null;
  }

  /** Select this entry from outside, keeping it in view (How To Play's sections). */
  choose(button: HTMLButtonElement): void {
    this.select(button, true);
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  /** Handle a key while the menu is open. Returns true if the menu used it. */
  key(e: KeyboardEvent): boolean {
    if (e.code in STEP) {
      const items = this.items;
      const at = items.indexOf(this.selected!);
      const to = this.selected && this.onStep(this.selected, STEP[e.code]);
      this.select(to || items[(at + STEP[e.code] + items.length) % items.length], true);
      sfx('menuMove');
    } else if (e.code in ADJUST && this.selected) {
      return this.onAdjust(this.selected, ADJUST[e.code]);
    } else if (e.code === 'Enter' || e.code === 'Space') {
      if (!e.repeat && this.selected) this.act(this.selected.dataset.action!);
    } else {
      return false;
    }
    return true;
  }

  /** A choice made: it sounds (the game sounds a step back itself, with Esc too), then acts. */
  private act(action: string): void {
    if (action !== 'back' && action !== 'cancel') sfx('menuSelect');
    this.onAction(action);
  }

  /** `scroll`: keep it in view (from the keyboard; the pointer is already on it). */
  private select(button: HTMLButtonElement, scroll = false): void {
    this.selected?.classList.remove('selected');
    this.selected = button;
    button.classList.add('selected');
    if (scroll) {
      // The first entry under a heading brings its heading into view too (How To Play's world groups).
      const head = button.previousElementSibling;
      if (head?.tagName === 'H3') head.scrollIntoView({ block: 'nearest' });
      button.scrollIntoView({ block: 'nearest' });
    }
    this.onSelect(button);
  }
}
