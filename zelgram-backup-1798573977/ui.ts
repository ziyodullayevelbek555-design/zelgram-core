import { openFeed } from './feed';
import {
  apply, COLORS, getArchive, settings, write,
} from './store';
import { canGo, go } from './watch';

const TITLE = 'Zelgram — BY ELBEK';
const SWITCHES = [
  ['glass', 'Gorilla Glass Neon'],
  ['newsFeed', '📰 Lenta (News) bo‘limi'],
  ['isPrivate', 'Privacy Mirror (Alt+X)'],
  ['antiDelete', 'Anti-Delete arxivi'],
  ['translate', 'O‘zbekcha tarjimon'],
  ['sendGuard', 'Send Guard'],
  ['history', 'Chat tarixi (Alt+Shift+←/→)'],
] as const;

let dialog: HTMLDialogElement | undefined;

function render() {
  if (!dialog) return;
  dialog.innerHTML = `<h3>⚡ Zelgram Sozlamalari</h3>
    ${SWITCHES.map(([key, name]) => `<label>${name}<input type="checkbox" data-key="${key}"
      ${settings[key] ? 'checked' : ''}></label>`).join('')}
    <div class="zg-row">${Object.keys(COLORS).map((c) => `<button data-color="${c}"
      aria-pressed="${c === settings.color}">${c}</button>`).join('')}</div>
    <label>Blur<input type="range" min="0" max="30" value="${Number(settings.blur)}"></label>
    <div class="zg-row">
      <button data-act="feed">📰 Lentani ochish</button>
      <button data-act="classic">Classic Telegram</button>
    </div>
    <div class="zg-row"><button data-go="-1" ${canGo(-1) ? '' : 'disabled'}>← Oldingi chat</button>
      <button data-go="1" ${canGo(1) ? '' : 'disabled'}>Keyingi chat →</button></div>
    <details><summary>O‘chirilgan xabarlar (${getArchive().length})</summary>
      <div data-list></div><div class="zg-row"><button data-act="clear">Arxivni tozalash</button></div></details>
    <div class="zg-row"><button data-act="close">Yopish</button></div>`;

  const list = dialog.querySelector('[data-list]')!;
  getArchive().forEach((item) => {
    const row = document.createElement('div');
    row.className = 'zg-item';
    row.textContent = `${item.chat}, ${new Date(item.at).toLocaleString()}\n${item.text}`;
    list.appendChild(row);
  });
}

function open() {
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'zg-dialog';
    dialog.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest('button');
      if (!button) return;
      const { color, act, go: step } = button.dataset;
      if (act === 'close' || step) {
        dialog!.close();
        if (step) go(Number(step));
        return;
      }
      if (act === 'feed') {
        dialog!.close();
        openFeed();
        return;
      }
      if (color) apply({ color: color as keyof typeof COLORS, glass: true });
      if (act === 'classic') apply({ glass: false });
      if (act === 'clear') write('zelgram-deleted', []);
      render();
    });
    dialog.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.type === 'range') apply({ blur: Number(input.value) });
      else {
        apply({ [input.dataset.key!]: input.checked });
        syncMenuButtons();
      }
    });
    document.body.appendChild(dialog);
  }
  render();
  if (!dialog.open) dialog.showModal();
}

function makeButton(cls: string, label: string, onClick: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `zg-menu ${cls}`;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

function syncMenuButtons() {
  if (!settings.newsFeed) {
    document.querySelectorAll('.zg-menu-feed').forEach((el) => el.remove());
  }
}

function inject() {
  const anchor = Array.from(document.querySelectorAll('.MenuItem .icon-saved-messages'))
    .map((icon) => icon.closest('.MenuItem')!.parentElement!)
    .find((menu) => menu.querySelector('.icon-user'));

  [anchor, document.querySelector('.settings-main-scroll')].forEach((host) => {
    if (!host) return;
    if (!host.querySelector(':scope > .zg-menu-settings')) {
      host.appendChild(makeButton('zg-menu-settings', '⚡ Zelgram Sozlamalari', open));
    }
    if (settings.newsFeed && !host.querySelector(':scope > .zg-menu-feed')) {
      host.appendChild(makeButton('zg-menu-feed', '📰 Lenta (News)', openFeed));
    }
  });

  syncMenuButtons();
  if (document.title !== TITLE) document.title = TITLE;
}

export function initUi() {
  apply();
  new MutationObserver(inject).observe(document.documentElement, {
    childList: true, subtree: true, characterData: true,
  });
  inject();

  window.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyX') {
      apply({ isPrivate: !settings.isPrivate });
      render();
    } else if (e.code === 'KeyN' && settings.newsFeed) {
      openFeed();
    } else if (e.shiftKey && e.code === 'ArrowLeft') go(-1);
    else if (e.shiftKey && e.code === 'ArrowRight') go(1);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}
