import { currentChat, parsePairs, safe, settings } from './shared';

// "/kalit" + Space: beforeinput mobil klaviaturada ham ishlaydi
function expandSnippet(event: InputEvent) {
  const editor = (event.target as HTMLElement).closest?.('#editable-message-text');
  const selection = window.getSelection();
  if (!editor || event.data !== ' ' || !selection?.isCollapsed) return;
  const before = selection.anchorNode?.textContent?.slice(0, selection.anchorOffset) || '';
  const token = before.match(/(?:^|\s)(\/\S+)$/)?.[1];
  const found = token && parsePairs(settings().snippets).find(([key]) => key === token);
  if (!found) return;
  event.preventDefault();
  for (let i = 0; i < [...token].length; i++) {
    selection.modify('extend', 'backward', 'character');
  }
  document.execCommand('insertText', false, `${found[1].replace(/\\n/g, '\n')} `);
}

// Matnni o‘zgartirmaydi: soniya CSS ::after orqali chiqadi
export function paintSeconds() {
  const enabled = settings().seconds;
  const current = enabled ? currentChat() : undefined;
  const byId = safe(() => current!.global.messages.byChatId[current!.chat.id].byId, undefined);
  document.querySelectorAll<HTMLElement>('#MiddleColumn .message-time').forEach((node) => {
    const id = Number(node.closest<HTMLElement>('[data-message-id]')?.dataset.messageId);
    const message = byId?.[id];
    if (message) {
      const value = `:${String(new Date(message.date * 1000).getSeconds()).padStart(2, '0')}`;
      if (node.dataset.zsec !== value) node.dataset.zsec = value;
    } else if (node.dataset.zsec) {
      delete node.dataset.zsec;
    }
  });
}

export function initTools() {
  document.addEventListener('beforeinput', expandSnippet, true);
}
