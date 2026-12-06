// The Haptics switch in Settings (style.md §11.4): on unless turned off.

const KEY = 'habitual.haptics';

function load(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'false';
  } catch {
    return true;
  }
}

export const haptics = $state<{ on: boolean }>({ on: load() });

export function setHaptics(on: boolean) {
  haptics.on = on;
  try {
    localStorage.setItem(KEY, String(on));
  } catch {
    // Private mode: the choice lasts until the app closes.
  }
}
