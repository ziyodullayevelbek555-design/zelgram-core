import type { MessageList } from '../types';

import { getActions } from '../global';

import { addCallback } from '../lib/teact/teactn';
import { selectCurrentMessageList, selectTabState } from '../global/selectors';
import {
  getArchive, settings, toast, write,
} from './store';

const stack: MessageList[] = [];
let index = -1;
const keyOf = (l?: MessageList) => l && `${l.chatId}_${l.threadId}_${l.type}`;

export const canGo = (step: number) => settings.history && Boolean(stack[index + step]);

export function go(step: number) {
  if (!canGo(step)) return;
  index += step;
  try {
    getActions().openThread({ ...stack[index] });
  } catch {
    toast('Chatni ochib bo‘lmadi');
  }
}

function track(list: MessageList) {
  if (keyOf(list) === keyOf(stack[index])) return;
  stack.splice(index + 1, stack.length, list);
  if (stack.length > 50) stack.shift();
  index = stack.length - 1;
}

function archiveDeleted(global: any, chatId: string) {
  const byId = global.messages?.byChatId?.[chatId]?.byId;
  if (!byId) return;
  const gone = Object.values<any>(byId).filter((m) => m?.isDeleting && !m.ttlPeriod && !m.content?.ttlSeconds);
  if (!gone.length) return;

  const archive = getArchive();
  const known = new Set(archive.map((item) => item.key));
  const fresh = gone.filter((m) => !known.has(`${chatId}:${m.id}`)).map((m) => ({
    key: `${chatId}:${m.id}`,
    chat: global.chats?.byId?.[chatId]?.title || chatId,
    text: m.content?.text?.text || '[media yoki boshqa turdagi xabar]',
    at: Date.now(),
  }));
  if (!fresh.length) return;
  write('zelgram-deleted', [...fresh, ...archive].slice(0, 200));
  toast(`O‘chirilgan xabar saqlandi (${fresh.length})`);
}

export function startWatching() {
  let lastKey: string | undefined;

  addCallback((global: any) => {
    try {
      // Ilova ochilayotganda joriy tab hali yaratilmagan bo'ladi
      if (!global?.byTabId || !selectTabState(global)) return;
      const list = selectCurrentMessageList(global);
      const key = keyOf(list);
      if (key !== lastKey) {
        lastKey = key;
        if (list) track(list);
      }
      if (list && settings.antiDelete) archiveDeleted(global, list.chatId);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('[Zelgram]', err);
    }
  });
}
