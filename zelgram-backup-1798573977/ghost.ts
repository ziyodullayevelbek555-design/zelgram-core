import { callApi } from '../api/gramjs';
import { settings, update } from './shared';

const BLOCKED = new Set(['markMessageListRead', 'markMessagesRead', 'markStoryRead']);
const NOOP = [{ peer: { id: '0' }, action: { type: 'zelgramBlocked' } }];

// API workerga ketayotgan chaqiruvlarni filtrlaydi. Oddiy xabar yuborishga tegilmaydi.
function filterPayload(payload: any) {
  if (payload?.type !== 'callMethod' || !settings().ghost) return payload;
  const { name, args } = payload;
  if (name === 'updateIsOnline') return { ...payload, args: [false] };
  if (BLOCKED.has(name) || (name === 'sendMessageAction' && args[0]?.action?.type !== 'cancel')) {
    // Noma’lum action turi uchun API hech narsa yubormaydi
    return { ...payload, name: 'sendMessageAction', args: NOOP };
  }
  return payload;
}

export function goOffline() {
  if (settings().ghost) void callApi('updateIsOnline', false);
}

export function toggleGhost() {
  const ghost = !settings().ghost;
  update({ ghost });
  void callApi('updateIsOnline', !ghost);
}

export function initGhost() {
  const original = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function patched(this: Worker, message: any, ...rest: any[]) {
    const data = message?.payloads ? { ...message, payloads: message.payloads.map(filterPayload) } : message;
    return (original as any).call(this, data, ...rest);
  };
  setInterval(goOffline, 25000);
  setTimeout(goOffline, 5000);
}
