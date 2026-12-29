export type ZelgramThemeMode = 'classic' | 'gorilla-neon';

const STORAGE_KEY = 'zelgram_theme_mode_v1';

export function getZelgramTheme(): ZelgramThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'classic' ? 'classic' : 'gorilla-neon';
  } catch {
    return 'gorilla-neon';
  }
}

export function applyZelgramTheme(mode: ZelgramThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
  const root = document.documentElement;
  root.setAttribute('data-zelgram-theme', mode);
  document.body?.classList.add('zelgram-shell');
}

export function toggleZelgramTheme(): ZelgramThemeMode {
  const next: ZelgramThemeMode = getZelgramTheme() === 'gorilla-neon' ? 'classic' : 'gorilla-neon';
  applyZelgramTheme(next);
  return next;
}
