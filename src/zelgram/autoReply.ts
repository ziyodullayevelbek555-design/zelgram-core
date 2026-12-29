import { addActionHandler, getActions, getGlobal } from '../global';

import { MAIN_THREAD_ID } from '../api/types';

import { callApi } from '../api/gramjs';
import { parsePairs, safe, settings } from './shared';

const startedAt = Date.now() / 1000;

function handle(chatId: string, message: any) {
  const s = settings();
  if (!s.auto || message.isOutgoing || message.content?.action || message.isScheduled) return;
  // Qayta ulanishda kelgan eski xabarlarga javob berilmaydi
  if (message.date < startedAt || Date.now() / 1000 - message.date > 60) return;
  const global = getGlobal();
  const chat = global.chats.byId[chatId];
  const user = global.users.byId[chatId];
  if (chat?.type !== 'chatTypePrivate' || !user || user.type !== 'userTypeRegular' || user.isSelf) return;
  if (chatId === global.currentUserId || chatId === '777000') return;

  const key = `zelgram.replied.${global.currentUserId}.${chatId}`;
  const last = Number(safe(() => localStorage.getItem(key), '0'));
  if (Date.now() - last < s.autoCooldown * 60000) return;

  const text = (message.content?.text?.text || '').toLowerCase();
  const rule = parsePairs(s.autoRules).find(([word]) => text.includes(word.toLowerCase()));
  const reply = rule ? rule[1] : s.autoText;
  if (!reply.trim()) return;
  localStorage.setItem(key, String(Date.now()));

  void callApi('sendMessageAction', { peer: chat, threadId: MAIN_THREAD_ID, action: { type: 'typing' } });
  setTimeout(() => {
    if (!settings().auto) return;
    getActions().sendMessage({
      messageList: { chatId, threadId: MAIN_THREAD_ID, type: 'thread' },
      text: reply,
    });
  }, 1500);
}

export function initAutoReply() {
  addActionHandler('apiUpdate', (global, actions, update): undefined => {
    if (update['@type'] === 'newMessage') {
      const { chatId, message } = update;
      // Handler tugagach ishlaydi, xato ilovaga ta’sir qilmaydi
      setTimeout(() => safe(() => handle(chatId, message), undefined), 0);
    }
    return undefined;
  });
}
