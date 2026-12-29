import { EDITABLE_INPUT_CSS_SELECTOR } from '../config';
import { settings } from './store';

const INPUTS = '#editable-message-text, #caption-input-text';
let isBypassing = false;

export function findRisk(text: string) {
  const hasCard = (text.match(/\d(?:[ -]?\d){12,18}/g) || []).some((raw) => {
    const d = raw.replace(/\D/g, '');
    if (/^(8600|9860)\d{12}$/.test(d)) return true; // Uzcard, Humo
    const sum = d.split('').reverse().reduce((acc, ch, i) => {
      const n = Number(ch) * (i % 2 ? 2 : 1);
      return acc + (n > 9 ? n - 9 : n);
    }, 0);
    return sum % 10 === 0;
  });
  if (hasCard) return 'karta raqami';
  const hasSecret = /(parol\S*|password|пароль|pin|cvv|kod|код)\s*[:=]\s*\S+/i.test(text)
    || /(parol\S*|password|пароль)\s+\S*\d\S*/i.test(text);
  return hasSecret ? 'parol yoki maxfiy kod' : undefined;
}

function guard(e: Event, input: HTMLElement | null | undefined, replay: () => void) {
  if (isBypassing || !settings.sendGuard || !input) return;
  const risk = findRisk(input.innerText);
  if (!risk) return;
  e.preventDefault();
  e.stopImmediatePropagation();

  const dialog = document.createElement('dialog');
  dialog.className = 'zg-dialog';
  dialog.innerHTML = `<p>Xabarda <b>${risk}</b> bor. Baribir yuborilsinmi?</p>
    <form method="dialog" class="zg-row">
    <button value="no" autofocus>Bekor qilish</button><button value="yes">Yuborish</button></form>`;
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (dialog.returnValue !== 'yes') return;
    isBypassing = true;
    try {
      replay();
    } finally {
      isBypassing = false;
    }
  });
  document.body.appendChild(dialog);
  dialog.showModal();
}

export function initGuard() {
  window.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !target.matches?.(INPUTS)) return;
    guard(e, target, () => target.dispatchEvent(new KeyboardEvent('keydown', e)));
  }, true);

  window.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest?.('button');
    if (!button) return;
    let input: HTMLElement | null | undefined;
    if (button.matches('.main-button')) {
      input = document.querySelector<HTMLElement>(EDITABLE_INPUT_CSS_SELECTOR);
    } else if (/send/i.test(button.className)) {
      input = button.closest('.modal-dialog')?.querySelector<HTMLElement>('#caption-input-text');
    }
    guard(e, input, () => button.click());
  }, true);
}
