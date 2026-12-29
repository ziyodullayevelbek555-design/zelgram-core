import { callApi } from '../api/gramjs';
import { currentChat, settings } from './shared';

let target: { peer: any; threadId: any } | undefined;

function tick() {
  const s = settings();
  const current = !s.ghost && s.fake && !document.hidden ? currentChat() : undefined;
  const next = current?.chat && current.chat.type !== 'chatTypeChannel'
    && current.chat.id !== current.global.currentUserId
    ? { peer: current.chat, threadId: current.threadId } : undefined;
  if (target && target.peer.id !== next?.peer.id) {
    void callApi('sendMessageAction', { ...target, action: { type: 'cancel' } });
  }
  target = next;
  if (next) void callApi('sendMessageAction', { ...next, action: { type: s.fakeType } });
}

export function initFakeStatus() {
  setInterval(tick, 4000);
}
