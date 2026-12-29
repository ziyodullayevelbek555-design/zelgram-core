import { getGlobal } from '../global';

import { MAIN_THREAD_ID } from '../api/types';

import { getLang } from './i18n';
import { currentChat, safe, toast } from './shared';
import { write } from './store';
import { convertScript, type ScriptMode } from './translit';

const DEFAULTS = {
  script: 'off' as ScriptMode,
  confirmVoice: true,
  confirmStickers: false,
  confirmGifs: false,
  editHistory: true,
  reminder: false,
  reminderMinutes: 5,
  hideStories: false,
  hideFolders: false,
};

export const prefs = { ...DEFAULTS, ...safe<object>(() => JSON.parse(localStorage.getItem('zelgram.pro')!), {}) };

export function setPref(patch: Partial<typeof DEFAULTS>) {
  Object.assign(prefs, patch);
  write('zelgram.pro', prefs);
  paintClasses();
}

function paintClasses() {
  document.documentElement.classList.toggle('zg-no-stories', prefs.hideStories);
  document.documentElement.classList.toggle('zg-no-folders', prefs.hideFolders);
}

const say = (en: string, uz: string, ru: string) => ({ en, uz, ru })[getLang()];

function stop(e: Event) {
  e.preventDefault();
  e.stopImmediatePropagation();
}

// Transliteration: convert first, then repeat the send action
let isReplaying = false;
function translitBeforeSend(e: Event, replay: () => void) {
  if (isReplaying || prefs.script === 'off') return;
  const editor = document.getElementById('editable-message-text');
  // Formatted messages are left alone, so that formatting is never lost
  if (!editor || editor.querySelector(':not(br):not(div)')) return;
  const text = editor.innerText;
  const next = convertScript(text, prefs.script);
  if (next === text) return;
  stop(e);
  editor.focus();
  window.getSelection()?.selectAllChildren(editor);
  document.execCommand('insertText', false, next);
  setTimeout(() => {
    isReplaying = true;
    try {
      replay();
    } finally {
      isReplaying = false;
    }
  }, 150);
}

function onClick(e: MouseEvent) {
  const target = e.target as HTMLElement;
  const isComposer = target.closest('.Composer, .SymbolMenu, .StickerTooltip, .GifTooltip');
  const main = target.closest<HTMLElement>('.main-button');

  let question: string | undefined;
  if (prefs.confirmVoice && main?.matches('.recording')) {
    question = say('Send this recording?', 'Yozuv yuborilsinmi?', 'Отправить запись?');
  } else if (prefs.confirmStickers && isComposer && target.closest('.StickerButton')) {
    question = say('Send sticker?', 'Stiker yuborilsinmi?', 'Отправить стикер?');
  } else if (prefs.confirmGifs && isComposer && target.closest('.GifButton')) {
    question = say('Send GIF?', 'GIF yuborilsinmi?', 'Отправить GIF?');
  }
  if (question) {
    if (!window.confirm(question)) stop(e);
    return;
  }
  if (main?.matches('.send, .schedule')) translitBeforeSend(e, () => main.click());

  // Privacy Mirror on touch screens: tap reveals for 4 seconds
  const hidden = document.documentElement.classList.contains('zg-private') && target.closest<HTMLElement>(
    '.ListItem .info, .MiddleHeader .info, .message-content, .HeaderPinnedMessage, .EmbeddedMessage, .zg-item',
  );
  if (hidden && window.matchMedia('(hover: none)').matches && !hidden.classList.contains('zg-peek')) {
    stop(e);
    hidden.classList.add('zg-peek');
    setTimeout(() => hidden.classList.remove('zg-peek'), 4000);
  }
}

// Edit history: only edits seen while the chat is open
type Edits = Record<string, string[]>;
const seen = new Map<string, string>();
const getEdits = () => safe<Edits>(() => JSON.parse(localStorage.getItem('zelgram-edits')!), {});

function trackEdits() {
  const current = prefs.editHistory ? currentChat() : undefined;
  const byId = safe<any>(() => current!.global.messages.byChatId[current!.chat.id].byId, undefined);
  const edits = getEdits();
  let changed = false;
  document.querySelectorAll<HTMLElement>('#MiddleColumn .MessageList [data-message-id]').forEach((node) => {
    const id = Number(node.dataset.messageId);
    const message = byId?.[id];
    const content = node.querySelector('.message-content');
    if (!message || !content || message.ttlPeriod || message.content?.ttlSeconds) return;
    const key = `${current!.global.currentUserId}:${current!.chat.id}:${id}`;
    const text: string = message.content?.text?.text || '';
    const old = seen.get(key);
    seen.set(key, text);
    if (old && old !== text) {
      edits[key] = [...(edits[key] || []), old].slice(-10);
      changed = true;
    }
    if (edits[key] && !content.querySelector(':scope > .zg-edits')) {
      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'zg-edits';
      badge.textContent = `✏️ ${say('history', 'tarix', 'история')}`;
      badge.onclick = (e) => {
        stop(e);
        window.alert((getEdits()[key] || []).join('\n———\n'));
      };
      content.appendChild(badge);
    }
  });
  if (changed) write('zelgram-edits', Object.fromEntries(Object.entries(edits).slice(-200)));
}

// Unread reminder for private chats
const unreadSince = new Map<string, number>();
let audio: AudioContext | undefined;

function beep() {
  safe(() => {
    audio ||= new AudioContext();
    void audio.resume();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    gain.gain.value = 0.05;
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.2);
  }, undefined);
}

function remind() {
  if (!prefs.reminder) {
    unreadSince.clear();
    return;
  }
  safe(() => {
    const global = getGlobal() as any;
    let due = 0;
    (global.chats.listIds.active || []).forEach((id: string) => {
      if (global.chats.byId[id]?.type !== 'chatTypePrivate') return;
      const state = global.messages.byChatId[id]?.threadsById?.[MAIN_THREAD_ID]?.readState;
      if (!state?.unreadCount) {
        unreadSince.delete(id);
        return;
      }
      const since = unreadSince.get(id) ?? Date.now();
      unreadSince.set(id, since);
      if (since && Date.now() - since >= prefs.reminderMinutes * 60000) {
        unreadSince.set(id, 0); // once per unread streak
        due++;
      }
    });
    if (due) {
      toast(`🔔 ${say('Unread chats', "O'qilmagan chatlar", 'Непрочитанные чаты')}: ${due}`);
      beep();
    }
  }, undefined);
}

export function initPro() {
  paintClasses();
  window.addEventListener('click', onClick, true);
  window.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || target.id !== 'editable-message-text') return;
    translitBeforeSend(e, () => target.dispatchEvent(new KeyboardEvent('keydown', e)));
  }, true);
  setInterval(() => safe(trackEdits, undefined), 1000);
  setInterval(remind, 30000);
}
