export const COLORS = { cyan: '0, 229, 255', purple: '176, 96, 255', green: '57, 255, 136' };

export type Deleted = { key: string; chat: string; text: string; at: number };

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

export function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* xotira yopiq yoki to'la */ }
}

export const settings = {
  glass: true,
  color: 'cyan' as keyof typeof COLORS,
  blur: 14,
  isPrivate: false,
  antiDelete: true,
  translate: true,
  sendGuard: true,
  history: true,
  newsFeed: true,
  ...read<object>('zelgram', {}),
};

export const getArchive = () => read<Deleted[]>('zelgram-deleted', []);

export function apply(patch: Partial<typeof settings> = {}) {
  Object.assign(settings, patch);
  const root = document.documentElement;
  root.classList.toggle('zg-glass', settings.glass);
  root.classList.toggle('zg-private', settings.isPrivate);
  root.style.setProperty('--zg-blur', `${settings.blur}px`);
  root.style.setProperty('--zg-neon', COLORS[settings.color] || COLORS.cyan);
  write('zelgram', settings);
}

export function toast(text: string) {
  const el = document.createElement('div');
  el.className = 'zg-toast';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}
