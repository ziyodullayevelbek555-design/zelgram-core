import { findRisk } from './guard';
import { getLang } from './i18n';
import { settings, toast } from './store';

async function toggle(body: HTMLElement) {
  const bubble = body.parentElement!;
  const old = bubble.querySelector(':scope > .zg-translation');
  if (old) {
    old.remove();
    return;
  }

  const copy = body.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('.MessageMeta, .Reactions').forEach((el) => el.remove());
  copy.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
  const text = copy.textContent?.trim();
  if (!text) return;
  if (findRisk(text)) {
    toast('Maxfiy ma’lumot Google’ga yuborilmadi');
    return;
  }

  const box = document.createElement('div');
  box.className = 'zg-translation';
  box.textContent = 'Tarjima qilinmoqda…';
  body.after(box);
  try {
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' + getLang() + '&dt=t&q=';
    const res = await fetch(url + encodeURIComponent(text));
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    box.textContent = data[0].map((part: string[]) => part[0]).join('');
  } catch {
    box.textContent = 'Tarjima olinmadi. Yopish uchun 2 marta bosing.';
  }
}

export function initTranslate() {
  window.addEventListener('dblclick', (e) => {
    if (!settings.translate) return;
    const target = e.target as HTMLElement;
    const bubble = target.closest?.('.MessageList .message-content');
    const body = bubble?.querySelector<HTMLElement>('.text-content');
    if (!body || !target.closest('.text-content, .zg-translation')) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // Telegram'ning 2 marta bosish amali ishlamasin
    void toggle(body);
  }, true);
}
