import { getGlobal } from '../global';

import { MAIN_THREAD_ID } from '../api/types';

import { selectCurrentMessageList } from '../global/selectors/messages';

export function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn() ?? fallback;
  } catch {
    return fallback;
  }
}

export type Settings = {
  ghost: boolean;
  voice: boolean;
  voiceLang: string;
  auto: boolean;
  autoText: string;
  autoRules: string;
  autoCooldown: number;
  fake: boolean;
  fakeType: 'typing' | 'recordAudio' | 'recordRound' | 'playingGame';
  snippets: string;
  seconds: boolean;
};

const KEY = 'zelgram.extras';
const DEFAULTS: Settings = {
  ghost: false,
  voice: true,
  voiceLang: 'uz-UZ',
  auto: false,
  autoText: 'Hozir bandman, tez orada javob yozaman ⚡',
  autoRules: '',
  autoCooldown: 30,
  fake: false,
  fakeType: 'typing',
  snippets: '/salom=Assalomu alaykum!',
  seconds: false,
};

let cache: Settings | undefined;
window.addEventListener('storage', () => {
  cache = undefined;
});

export function settings(): Settings {
  cache ||= { ...DEFAULTS, ...safe(() => JSON.parse(localStorage.getItem(KEY)!), {}) };
  return cache!;
}

export function update(patch: Partial<Settings>) {
  cache = { ...settings(), ...patch };
  safe(() => localStorage.setItem(KEY, JSON.stringify(cache)), undefined);
}

export function parsePairs(value: string): [string, string][] {
  return value.split('\n')
    .map((line): [string, string] => {
      const at = line.indexOf('=');
      return at > 0 ? [line.slice(0, at).trim(), line.slice(at + 1).trim()] : ['', ''];
    })
    .filter(([k, v]) => k && v);
}

export function currentChat() {
  return safe(() => {
    const global = getGlobal();
    const list = selectCurrentMessageList(global)!;
    return { global, chat: global.chats.byId[list.chatId], threadId: list.threadId || MAIN_THREAD_ID };
  }, undefined);
}

export function toast(text: string) {
  const node = document.createElement('div');
  node.className = 'zx-toast';
  node.textContent = text;
  document.body.append(node);
  setTimeout(() => node.remove(), 3500);
}
