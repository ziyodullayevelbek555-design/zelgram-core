import { getActions, getGlobal } from '../global';
import { ApiMediaFormat } from '../api/types/media';

import type { ApiChat, ApiChatFolder, ApiFormattedText, ApiMessage } from '../api/types';
import { MAIN_THREAD_ID } from '../api/types';

import * as mediaLoader from '../util/mediaLoader';
import { callApi } from '../api/gramjs/index';

import './feed.css';

type Saved = { chatId: string; id: number; title: string; text: string; date: number; views?: number };
type Post = Saved & { msg?: ApiMessage; unread: boolean; isMedia: boolean; album: number };

const TTL = 5 * 60_000;
const BATCH = 30;
const DELAY = 900;

const safe = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn() ?? fallback;
  } catch {
    return fallback;
  }
};
const g = () => safe(() => getGlobal(), undefined as any);
const key = (name: string) => `zelgram.feed.${name}.${g()?.currentUserId || ''}`;
const load = <T>(name: string, fallback: T): T => safe(() => JSON.parse(localStorage.getItem(key(name))!), fallback);
const save = (name: string, value: unknown) => safe(
  () => localStorage.setItem(key(name), JSON.stringify(value)), undefined,
);
const isEnabled = () => load('enabled', true);

const fetched = new Map<string, { at: number; list: ApiMessage[] }>();
const cards = new Map<string, { sig: string; node: HTMLElement }>();
const expanded = new Set<string>();
const translated = new Set<string>();

let root: HTMLElement | undefined;
let listEl: HTMLElement;
let chipsEl: HTMLElement;
let statusEl: HTMLElement;
let filter = 'all';
let query = '';
let limit = 40;
let run = 0;
let budget = BATCH;
let timer: number | undefined;
let ownBlur = false;
let seenPrivacyMarker = false;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', onClick?: (e: Event) => void) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text) node.textContent = text;
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

function channels(): ApiChat[] {
  return safe(() => {
    const global = g();
    const ids: string[] = [...(global.chats.listIds.active || []), ...(global.chats.listIds.archived || [])];
    const last = global.chats.lastMessageIds.all || {};
    return [...new Set(ids)]
      .map((id) => global.chats.byId[id] as ApiChat)
      .filter((c) => c && c.type === 'chatTypeChannel' && !c.isNotJoined && !c.isForbidden && !c.isRestricted)
      .sort((a, b) => (global.messages.byChatId[b.id]?.byId[last[b.id]]?.date || 0)
        - (global.messages.byChatId[a.id]?.byId[last[a.id]]?.date || 0));
  }, []);
}

const readState = (chatId: string) => safe(
  () => g().messages.byChatId[chatId].threadsById[MAIN_THREAD_ID].readState, {} as any,
);

function inFolder(chatId: string, folder: ApiChatFolder) {
  if (folder.excludedChatIds.includes(chatId)) return false;
  if (folder.includedChatIds.includes(chatId) || folder.pinnedChatIds?.includes(chatId)) return true;
  if (!folder.channels) return false;
  if (folder.excludeRead && !readState(chatId).unreadCount) return false;
  return !(folder.excludeArchived && g().chats.listIds.archived?.includes(chatId));
}

function textOf(msg: ApiMessage): ApiFormattedText | undefined {
  return safe(() => {
    const { content } = msg;
    if (translated.has(`${msg.chatId}:${msg.id}`)) {
      const done = g().translations.byChatId[msg.chatId]?.byLangCode.uz?.[msg.id];
      if (done?.text) return done.text;
    }
    return content.text;
  }, undefined);
}

function mediaLabel(msg?: ApiMessage) {
  return safe(() => {
    const c = msg!.content;
    if (c.photo) return '🖼 Rasm';
    if (c.video) return '🎬 Video';
    if (c.document) return `📎 ${c.document.fileName}`;
    if (c.pollId) return `📊 ${g().messages.pollById[c.pollId]?.summary.question.text || 'So‘rovnoma'}`;
    if (c.voice) return '🎤 Ovozli xabar';
    if (c.audio) return `🎵 ${c.audio.title || c.audio.fileName}`;
    if (c.sticker) return `${c.sticker.emoji || ''} Stiker`;
    return '';
  }, '');
}

function posts(): Post[] {
  return safe(() => {
    const global = g();
    const hidden = load<Record<string, string>>('hidden', {});
    const result: Post[] = [];
    channels().forEach((chat) => {
      if (hidden[chat.id]) return;
      const byId = new Map<number, ApiMessage>();
      fetched.get(chat.id)?.list.forEach((m) => byId.set(m.id, m));
      Object.values(global.messages.byChatId[chat.id]?.byId || {})
        .forEach((m: any) => byId.set(m.id, m));
      const state = readState(chat.id);
      const groups = new Map<string, ApiMessage[]>();
      [...byId.values()]
        .filter((m) => m.id > 0 && Number.isInteger(m.id) && !m.content.action)
        .sort((a, b) => b.id - a.id).slice(0, 12)
        .forEach((m) => {
          const group = m.groupedId || String(m.id);
          groups.set(group, [...(groups.get(group) || []), m]);
        });
      groups.forEach((items) => {
        const msg = items.find((m) => m.content.text) || items[items.length - 1];
        result.push({
          chatId: chat.id,
          id: msg.id,
          title: chat.title,
          date: msg.date,
          views: Math.max(0, ...items.map((m) => m.viewsCount || 0)) || undefined,
          text: textOf(msg)?.text || mediaLabel(msg),
          msg,
          unread: Boolean(state.unreadCount) && msg.id > (state.lastReadInboxMessageId || 0),
          isMedia: Boolean(mediaLabel(msg)),
          album: items.length,
        });
      });
    });
    return result;
  }, []);
}

function visible(): Post[] {
  const all = posts();
  let list = all;
  if (filter === 'saved') {
    list = load<Saved[]>('saved', []).map((s) => all.find((p) => p.chatId === s.chatId && p.id === s.id)
      || { ...s, unread: false, isMedia: false, album: 1 });
  } else if (filter === 'unread') list = all.filter((p) => p.unread);
  else if (filter === 'media') list = all.filter((p) => p.isMedia);
  else if (filter !== 'all') {
    const folder = g()?.chatFolders.byId[Number(filter)];
    if (folder) list = all.filter((p) => inFolder(p.chatId, folder));
  }
  const q = query.toLowerCase();
  return list.filter((p) => !q || `${p.title} ${p.text}`.toLowerCase().includes(q))
    .sort((a, b) => b.date - a.date);
}

// Entity offsetlari bo‘yicha xavfsiz DOM (innerHTML ishlatilmaydi)
function rich(value: ApiFormattedText) {
  const box = h('div', 'zf-text');
  const { text, entities = [] } = value;
  const points = [...new Set([0, text.length, ...entities.flatMap((e) => [e.offset, e.offset + e.length])])]
    .filter((n) => n <= text.length).sort((a, b) => a - b);
  points.slice(0, -1).forEach((from, i) => {
    let node: Node = document.createTextNode(text.slice(from, points[i + 1]));
    entities.filter((e) => e.offset <= from && e.offset + e.length >= points[i + 1]).forEach((e: any) => {
      const type = String(e.type).replace('MessageEntity', '');
      const tags: Record<string, string> = {
        Bold: 'b', Italic: 'i', Underline: 'u', Strike: 's', Code: 'code', Pre: 'code',
      };
      let wrap: HTMLElement | undefined = tags[type] ? document.createElement(tags[type]) : undefined;
      const url = type === 'TextUrl' ? e.url : type === 'Url' ? text.substr(e.offset, e.length) : '';
      if (url) {
        const href = /^[a-z]+:/i.test(url) ? url : `https://${url}`;
        if (/^https?:/i.test(href)) {
          wrap = h('a');
          Object.assign(wrap, { href, target: '_blank', rel: 'noopener noreferrer' });
        }
      }
      if (wrap) {
        wrap.appendChild(node);
        node = wrap;
      }
    });
    box.appendChild(node);
  });
  return box;
}

const lazy = new IntersectionObserver((entries) => entries.forEach(async ({ isIntersecting, target }) => {
  if (!isIntersecting) return;
  lazy.unobserve(target);
  try {
    const url = await mediaLoader.fetch((target as HTMLElement).dataset.hash!.BlobUrl);
    if (typeof url === 'string') (target as HTMLImageElement).src = url;
  } catch { /* kichik preview qoladi */ }
}), { rootMargin: '200px' });

function card(post: Post) {
  const { chatId, id, msg } = post;
  const k = `${chatId}:${id}`;
  const node = h('article', `zf-card${post.unread ? ' unread' : ''}`);
  const head = h('header', 'zf-head');
  head.append(h('strong', '', post.title), h('time', '', new Date(post.date * 1000).toLocaleString('uz-UZ', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  })));
  if (post.unread) head.append(h('span', 'zf-new', 'Yangi'));
  const body = h('div', 'zf-body');
  const value = (msg && textOf(msg)) || { text: post.text };
  const photo = msg?.content.photo;
  const video = msg?.content.video;
  const media = photo || video;
  if (media) {
    const img = h('img', 'zf-media');
    img.alt = mediaLabel(msg);
    if (media.thumbnail) img.src = media.thumbnail.dataUri;
    img.dataset.hash = photo ? `photo${photo.id}?size=x` : `document${video!.id}?size=m`;
    lazy.observe(img);
    body.append(img);
  }
  const label = mediaLabel(msg);
  if (translated.has(k) && value.text === msg?.content.text?.text) {
    body.append(h('div', 'zf-tag', 'Tarjima kutilmoqda…'));
  }
  if (label) body.append(h('div', 'zf-tag', post.album > 1 ? `${label} (albom: ${post.album})` : label));
  if (value.text && value.text !== label) {
    const text = rich(value);
    const long = value.text.length > 320 || value.text.split('\n').length > 6;
    if (long && !expanded.has(k)) text.classList.add('clamp');
    body.append(text);
    if (long) {
      const more = h('button', 'zf-more', expanded.has(k) ? 'Yig‘ish' : 'Davomini o‘qish', () => {
        const isOpen = !text.classList.toggle('clamp');
        if (isOpen) expanded.add(k);
        else expanded.delete(k);
        more.textContent = isOpen ? 'Yig‘ish' : 'Davomini o‘qish';
      });
      body.append(more);
    }
  }
  const isSaved = load<Saved[]>('saved', []).some((s) => s.chatId === chatId && s.id === id);
  const actions = h('footer', 'zf-actions');
  actions.append(
    h('span', 'zf-views', post.views ? `👁 ${post.views.toLocaleString('uz-UZ')}` : ''),
    h('button', '', translated.has(k) ? '🌐 Asl matn' : '🌐 Tarjima', () => {
      if (translated.delete(k)) return render();
      if (!msg?.content.text) return undefined;
      translated.add(k);
      // Telegramning o‘z tarjimasi: faqat xabar ID si yuboriladi
      safe(() => getActions().translateMessages({ chatId, messageIds: [id], toLanguageCode: 'uz' }), undefined);
      return render();
    }),
    h('button', '', isSaved ? '⭐ Saqlandi' : '☆ Saqlash', () => {
      const list = load<Saved[]>('saved', []).filter((s) => s.chatId !== chatId || s.id !== id);
      if (!isSaved) {
        const { title, text, date, views } = post;
        list.unshift({ chatId, id, title, text, date, views });
      }
      save('saved', list.slice(0, 200));
      render();
    }),
    h('button', '', '🔇 Yashirish', () => {
      save('hidden', { ...load('hidden', {}), [chatId]: post.title });
      render();
    }),
    h('button', '', '➡️ Kanalga o‘tish', () => {
      close();
      safe(() => getActions().focusMessage({ chatId, messageId: id }), undefined);
    }),
  );
  node.append(head, body, actions);
  return node;
}

function renderChips() {
  const folders = safe(() => {
    const { orderedIds = [], byId } = g().chatFolders;
    return orderedIds.map((id: number) => byId[id]).filter(Boolean) as ApiChatFolder[];
  }, []);
  const items = [['all', 'Hammasi'], ['unread', 'O‘qilmagan'], ['media', 'Faqat media'], ['saved', '⭐ Saqlanganlar'],
    ...folders.map((f) => [String(f.id), `📁 ${f.title.text}`])];
  chipsEl.replaceChildren(...items.map(([id, name]) => h('button', id === filter ? 'on' : '', name, () => {
    filter = id;
    limit = 40;
    listEl.scrollTop = 0;
    renderChips();
    render();
  })));
}

function render() {
  if (!root) return;
  safe(() => {
    const list = visible();
    const saved = new Set(load<Saved[]>('saved', []).map((s) => `${s.chatId}:${s.id}`));
    const nodes: HTMLElement[] = list.slice(0, limit).map((post) => {
      const k = `${post.chatId}:${post.id}`;
      const sig = JSON.stringify([post.title, post.text, post.views, post.unread, saved.has(k),
        translated.has(k), post.msg && textOf(post.msg)?.text, post.msg && mediaLabel(post.msg)]);
      let entry = cards.get(k);
      if (!entry || entry.sig !== sig) {
        entry = { sig, node: card(post) };
        cards.set(k, entry);
      }
      return entry.node;
    });
    if (list.length > limit) {
      nodes.push(h('button', 'zf-load', 'Yana ko‘rsatish', () => {
        limit += 40;
        render();
      }));
    }
    if (!nodes.length) {
      nodes.push(h('div', 'zf-empty', filter === 'saved'
        ? 'Hali saqlangan post yo‘q. Postdagi ☆ Saqlash tugmasini bosing.'
        : 'Bu filtrda post topilmadi. Boshqa filtrni tanlang yoki ⟳ ni bosing.'));
    }
    // Faqat o‘zgargan tugunlar almashadi, scroll joyida qoladi
    nodes.forEach((n, i) => {
      if (listEl.children[i] !== n) listEl.insertBefore(n, listEl.children[i] || undefined as any);
    });
    while (listEl.children.length > nodes.length) listEl.lastElementChild!.remove();
  }, undefined);
}

const sleep = (ms: number) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});

// Navbat: birma-bir, pauza bilan; ketma-ket xatoda to‘xtaydi
async function pull(force = false) {
  const current = ++run;
  let done = 0;
  let failed = 0;
  safe(() => getActions().loadAllChats({ listType: 'active' }), undefined);
  const queue = channels()
    .filter((c) => force || Date.now() - (fetched.get(c.id)?.at || 0) > TTL)
    .sort((a, b) => (fetched.get(a.id)?.at || 0) - (fetched.get(b.id)?.at || 0))
    .slice(0, budget);
  for (const chat of queue) {
    if (current !== run || !root) return;
    while (document.hidden) await sleep(1000);
    statusEl.textContent = `Yuklanmoqda ${++done}/${queue.length}`;
    let result: any;
    try {
      result = await callApi('fetchMessages', { chat, threadId: MAIN_THREAD_ID, limit: 6 });
    } catch {
      result = undefined;
    }
    if (result?.messages) {
      failed = 0;
      fetched.set(chat.id, { at: Date.now(), list: result.messages });
      render();
    } else if (++failed >= 3) {
      statusEl.textContent = 'Telegram javob bermayapti. Bir daqiqadan so‘ng ⟳ ni bosing.';
      return;
    }
    await sleep(DELAY + Math.random() * 400);
  }
  if (current === run) statusEl.textContent = `${channels().length} ta kanal`;
}

function place() {
  if (!root) return;
  const rect = document.getElementById('MiddleColumn')?.getBoundingClientRect();
  const full = !rect || rect.width < 320 || rect.left >= window.innerWidth - 40;
  Object.assign(root.style, full
    ? { left: '0px', top: '0px', width: '100%', height: '100%' }
    : { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
}

// guard.ts qo‘ygan class/atributni aniqlaydi; topilmasa o‘z holatini ishlatadi
function syncBlur() {
  const marks = [document.documentElement, document.body].flatMap((el) => [
    ...el.classList, ...el.getAttributeNames().filter((n) => el.getAttribute(n) !== 'false'),
  ]);
  const found = marks.some((m) => /privacy|mirror/i.test(m));
  seenPrivacyMarker ||= found;
  root?.classList.toggle('blurred', seenPrivacyMarker ? found : ownBlur);
}

function manageHidden() {
  const hidden = load<Record<string, string>>('hidden', {});
  const names = Object.entries(hidden);
  listEl.replaceChildren(h('button', 'zf-load', 'Lentaga qaytish', () => render()), ...(names.length
    ? names.map(([id, name]) => h('button', 'zf-load', `${name}: qayta ko‘rsatish`, () => {
      delete hidden[id];
      save('hidden', hidden);
      manageHidden();
    }))
    : [h('div', 'zf-empty', 'Yashirilgan kanal yo‘q.')]));
}

function open() {
  if (root || !isEnabled() || !g()?.currentUserId) return;
  root = h('section', 'zf-root');
  const top = h('div', 'zf-top');
  const search = h('input', 'zf-search');
  search.type = 'search';
  search.placeholder = 'Kanal yoki matn bo‘yicha qidirish';
  search.value = query;
  search.addEventListener('input', () => {
    query = search.value.trim();
    limit = 40;
    render();
  });
  const icon = (text: string, title: string, fn: () => void) => {
    const button = h('button', 'zf-icon', text, fn);
    button.title = title;
    return button;
  };
  top.append(
    h('h2', '', '📰 Lenta'), search,
    icon('⟳', 'Yangi postlarni tortish', () => { pull(true); }),
    icon('＋', 'Yana kanallarni yuklash', () => {
      budget += BATCH;
      pull();
    }),
    icon('🔇', 'Yashirilgan kanallar', manageHidden),
    icon('✕', 'Yopish (Esc)', close),
  );
  chipsEl = h('nav', 'zf-chips');
  statusEl = h('div', 'zf-status');
  listEl = h('div', 'zf-list');
  cards.clear();
  root.append(top, chipsEl, statusEl, listEl);
  document.body.append(root);
  place();
  syncBlur();
  renderChips();
  render();
  timer = window.setInterval(() => {
    place();
    render();
  }, 3000);
  pull();
}

function close() {
  run++;
  clearInterval(timer);
  lazy.disconnect();
  root?.remove();
  root = undefined;
}

const toggle = () => (root ? close() : open());

function toggleEnabled() {
  save('enabled', !isEnabled());
  if (!isEnabled()) close();
  document.querySelectorAll('.zf-entry, .zf-setting').forEach((n) => n.remove());
  inject();
}

// ☰ menyu va Zelgram sozlamalariga band qo‘shish
function inject() {
  safe(() => {
    const menu = document.querySelector('#LeftColumn .Menu.open .bubble, #LeftColumn .Menu .bubble.open');
    if (menu && isEnabled() && !menu.querySelector('.zf-entry')) {
      menu.append(h('div', 'MenuItem compact zf-entry', '📰 Lenta (News)  Alt+N', () => {
        document.querySelector<HTMLElement>('#LeftColumn .Menu .backdrop')?.click();
        open();
      }));
    }
    const found = document.evaluate(
      '//body//*[not(*) and contains(., \'Zelgram Sozlamalari\')]', document.body,
      undefined, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
    );
    const heading = Array.from({ length: found.snapshotLength }, (_, i) => found.snapshotItem(i) as HTMLElement)
      .find((el) => !el.closest('.MenuItem, .Menu'));
    const panel = heading && (heading.parentElement?.closest<HTMLElement>(
      '[class*="panel"], [class*="modal-content"], [class*="dialog"]',
    ) || heading.parentElement?.parentElement);
    if (panel && !panel.querySelector('.zf-setting')) {
      const row = h('div', 'zf-setting');
      row.append(
        h('button', '', '📰 Lenta (News) ochish', () => open()),
        h('button', '', isEnabled() ? 'Lenta: yoqilgan' : 'Lenta: o‘chirilgan', toggleEnabled),
      );
      panel.append(row);
    }
  }, undefined);
}

function init() {
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      inject();
    }, 400);
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  new MutationObserver(syncBlur).observe(document.documentElement, { attributes: true });
  new MutationObserver(syncBlur).observe(document.body, { attributes: true });
  window.addEventListener('resize', place);
  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.code === 'KeyN') {
      e.preventDefault();
      toggle();
    } else if (e.altKey && e.code === 'KeyX') {
      ownBlur = !ownBlur;
      setTimeout(syncBlur, 100);
    } else if (e.key === 'Escape' && root) {
      e.stopPropagation();
      close();
    }
  }, true);
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest?.('#LeftColumn .Chat')) close();
  }, true);
}

if (document.body) {
  init();
} else {
  window.addEventListener('DOMContentLoaded', init);
}

export { open as openFeed };
