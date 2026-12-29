import { openFeed } from './feed';
import { getLang, type Lang, setLang, t } from './i18n';
import { initPro, prefs, setPref } from './pro';
import { settings as extra, update } from './shared';
import {
  apply, COLORS, getArchive, settings, write,
} from './store';
import { paintSeconds } from './tools';
import { showPicker } from './voice';
import { canGo, go } from './watch';

import './panel.css';

type Tab = 'design' | 'privacy' | 'messages' | 'voice' | 'interface';
const TABS: [Tab, string][] = [['design', '🎨'], ['privacy', '🔒'], ['messages', '💬'], ['voice', '🎙️'],
  ['interface', '🛠️']];

let dialog: HTMLDialogElement | undefined;
let tab: Tab = 'design';

const say = (en: string, uz: string, ru: string) => ({ en, uz, ru })[getLang()];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function button(text: string, onClick: () => void, className = '') {
  const node = el('button', className, text);
  node.type = 'button';
  node.onclick = onClick;
  return node;
}

function row(label: string, control: HTMLElement) {
  const node = el('label', 'zp-row');
  node.append(el('span', '', label), control);
  return node;
}

function toggle(label: string, value: boolean, onChange: (value: boolean) => void) {
  const input = el('input', 'zp-switch');
  input.type = 'checkbox';
  input.checked = value;
  input.onchange = () => onChange(input.checked);
  return row(label, input);
}

function select(label: string, value: string, options: [string, string][], onChange: (value: string) => void) {
  const node = el('select');
  node.append(...options.map(([v, name]) => new Option(name, v)));
  node.value = value;
  node.onchange = () => onChange(node.value);
  return row(label, node);
}

function field(label: string, value: string | number, onChange: (value: string) => void, isArea = false) {
  const node = isArea ? el('textarea') : el('input');
  if (node instanceof HTMLInputElement) node.type = 'number';
  else node.rows = 3;
  node.value = String(value);
  node.onchange = () => onChange(node.value);
  return row(label, node);
}

function section(): HTMLElement[] {
  const local = (key: 'glass' | 'isPrivate' | 'antiDelete' | 'translate' | 'sendGuard' | 'history' | 'newsFeed',
    label: string) => toggle(label, settings[key], (v) => apply({ [key]: v }));

  if (tab === 'design') {
    const colors = el('div', 'zp-actions');
    Object.keys(COLORS).forEach((c) => colors.append(button(`${c === settings.color ? '✓ ' : ''}${c}`, () => {
      apply({ color: c as keyof typeof COLORS, glass: true });
      render();
    })));
    const blur = el('input');
    blur.type = 'range';
    blur.max = '30';
    blur.value = String(settings.blur);
    blur.oninput = () => apply({ blur: Number(blur.value) });
    return [local('glass', 'Gorilla Glass Neon'), colors, row('Blur', blur)];
  }
  if (tab === 'privacy') {
    return [
      local('isPrivate', 'Privacy Mirror (Alt+X)'),
      local('sendGuard', 'Send Guard'),
      el('p', '', say('Chat Lock: open a chat and press 🔓 in its header.',
        'Chat Lock: chatni oching va tepadagi 🔓 tugmasini bosing.',
        'Chat Lock: откройте чат и нажмите 🔓 в шапке.')),
    ];
  }
  if (tab === 'messages') {
    const archive = el('details');
    archive.append(el('summary', '', `${say('Deleted messages', "O'chirilgan xabarlar", 'Удалённые')} (${
      getArchive().length})`));
    getArchive().forEach((item) => {
      archive.append(el('div', 'zg-item', `${item.chat}, ${new Date(item.at).toLocaleString()}\n${item.text}`));
    });
    return [
      local('antiDelete', 'Anti-Delete'),
      toggle(say('Edit history', 'Tahrirlar tarixi', 'История правок'), prefs.editHistory,
        (v) => setPref({ editHistory: v })),
      local('translate', say('Translate on double tap', '2 marta bosib tarjima', 'Перевод по двойному нажатию')),
      select(say('Alphabet (Uzbek)', 'Alifbo', 'Алфавит (узбекский)'), prefs.script, [
        ['off', say('As typed', 'Yozganimdek', 'Как набрано')], ['latin', 'Lotin'], ['cyrillic', 'Кирилл'],
      ], (v) => setPref({ script: v as typeof prefs.script })),
      toggle(say('Confirm voice', 'Ovozni tasdiqlash', 'Подтверждать голосовые'), prefs.confirmVoice,
        (v) => setPref({ confirmVoice: v })),
      toggle(say('Confirm stickers', 'Stikerni tasdiqlash', 'Подтверждать стикеры'), prefs.confirmStickers,
        (v) => setPref({ confirmStickers: v })),
      toggle(say('Confirm GIFs', 'GIFni tasdiqlash', 'Подтверждать GIF'), prefs.confirmGifs,
        (v) => setPref({ confirmGifs: v })),
      field(say('Templates (/key=text)', 'Shablonlar (/kalit=matn)', 'Шаблоны (/ключ=текст)'), extra().snippets,
        (v) => update({ snippets: v }), true),
      archive,
    ];
  }
  if (tab === 'voice') {
    return [
      button('Voice Changer', () => {
        dialog!.close();
        showPicker();
      }),
      toggle(say('Hold to dictate', 'Bosib turib yozdirish', 'Диктовка удержанием'), extra().voice,
        (v) => update({ voice: v })),
      select(say('Dictation language', 'Diktovka tili', 'Язык диктовки'), extra().voiceLang,
        [['uz-UZ', 'O‘zbekcha'], ['ru-RU', 'Русский'], ['en-US', 'English']], (v) => update({ voiceLang: v })),
      toggle(say('Auto reply', 'Aqlli avtojavob', 'Автоответ'), extra().auto, (v) => update({ auto: v })),
      field(say('Away message', 'Bandlik xabari', 'Сообщение'), extra().autoText,
        (v) => update({ autoText: v }), true),
      field(say('Keyword rules (key=reply)', 'Kalit so‘z qoidalari', 'Правила (ключ=ответ)'), extra().autoRules,
        (v) => update({ autoRules: v }), true),
      field(say('Cooldown, min', 'Qayta javob, daqiqa', 'Пауза, мин'), extra().autoCooldown,
        (v) => update({ autoCooldown: Math.max(1, Number(v) || 30) })),
      toggle('Fake status', extra().fake, (v) => update({ fake: v })),
      select(say('Status type', 'Status turi', 'Тип статуса'), extra().fakeType, [['typing', 'typing'],
        ['recordAudio', 'voice'], ['recordRound', 'video'], ['playingGame', 'game']],
      (v) => update({ fakeType: v as ReturnType<typeof extra>['fakeType'] })),
    ];
  }
  const nav = el('div', 'zp-actions');
  [-1, 1].forEach((step) => {
    const node = button(step < 0 ? '← Chat' : 'Chat →', () => {
      dialog!.close();
      go(step);
    });
    node.disabled = !canGo(step);
    nav.append(node);
  });
  return [
    local('newsFeed', t('news')),
    local('history', say('Chat history', 'Chat tarixi', 'История чатов')),
    nav,
    toggle(say('Hide stories', 'Story’larni yashirish', 'Скрыть истории'), prefs.hideStories,
      (v) => setPref({ hideStories: v })),
    toggle(say('Hide folder tabs', 'Papkalarni yashirish', 'Скрыть папки'), prefs.hideFolders,
      (v) => setPref({ hideFolders: v })),
    toggle(say('Show seconds', 'Soniyalar', 'Секунды'), extra().seconds, (v) => {
      update({ seconds: v });
      paintSeconds();
    }),
    toggle(say('Unread reminder', 'O‘qilmagan eslatmasi', 'Напоминание'), prefs.reminder,
      (v) => setPref({ reminder: v })),
    field(say('After, min', 'Necha daqiqadan keyin', 'Через, мин'), prefs.reminderMinutes,
      (v) => setPref({ reminderMinutes: Math.max(1, Number(v) || 5) })),
    button(say('Clear Zelgram cache', 'Arxivlarni tozalash', 'Очистить кэш'), () => {
      write('zelgram-deleted', []);
      write('zelgram-edits', {});
      render();
    }),
  ];
}

function render() {
  if (!dialog) return;
  const head = el('div', 'zp-head');
  head.append(el('h3', '', `⚡ ${t('settings')}`), button(getLang().toUpperCase(), () => {
    const order: Lang[] = ['en', 'uz', 'ru'];
    setLang(order[(order.indexOf(getLang()) + 1) % 3]);
    render();
  }), button('✕', () => dialog!.close()));
  const tabs = el('div', 'zp-tabs');
  TABS.forEach(([id, icon]) => {
    const node = button(icon, () => {
      tab = id;
      render();
    }, id === tab ? 'on' : '');
    node.title = t(id);
    tabs.append(node);
  });
  const body = el('div', 'zp-body');
  body.append(el('h4', '', t(tab)), ...section());
  dialog.replaceChildren(head, tabs, body);
}

function open() {
  if (!dialog) {
    dialog = el('dialog', 'zg-dialog zp');
    document.body.appendChild(dialog);
  }
  render();
  if (!dialog.open) dialog.showModal();
}

function inject() {
  const anchor = Array.from(document.querySelectorAll('.MenuItem .icon-saved-messages'))
    .map((icon) => icon.closest('.MenuItem')!.parentElement!)
    .find((menu) => menu.querySelector('.icon-user'));

  [anchor, document.querySelector('.settings-main-scroll')].forEach((host) => {
    if (!host) return;
    if (!host.querySelector(':scope > .zg-menu-settings')) {
      host.appendChild(button(`⚡ ${t('settings')}`, open, 'zg-menu zg-menu-settings'));
    }
    const feed = host.querySelector(':scope > .zg-menu-feed');
    if (settings.newsFeed && !feed) {
      host.appendChild(button(`📰 ${t('news')}`, openFeed, 'zg-menu zg-menu-feed'));
    } else if (!settings.newsFeed) feed?.remove();
  });
  if (document.title !== 'Zelgram — BY ELBEK') document.title = 'Zelgram — BY ELBEK';
}

export function initUi() {
  apply();
  initPro();
  new MutationObserver(inject).observe(document.documentElement, {
    childList: true, subtree: true, characterData: true,
  });
  inject();

  window.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyX') {
      apply({ isPrivate: !settings.isPrivate });
      render();
    } else if (e.code === 'KeyE') open();
    else if (e.code === 'KeyN' && settings.newsFeed) openFeed();
    else if (e.shiftKey && e.code === 'ArrowLeft') go(-1);
    else if (e.shiftKey && e.code === 'ArrowRight') go(1);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}
