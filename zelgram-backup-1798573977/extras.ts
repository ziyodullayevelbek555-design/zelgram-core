import { initAutoReply } from './autoReply';
import { initFakeStatus } from './fakeStatus';
import { initGhost, toggleGhost } from './ghost';
import { safe, type Settings, settings, update } from './shared';
import { initTools, paintSeconds } from './tools';
import { createVoiceButton } from './voiceToText';

import './extras.css';

type Field = [keyof Settings, string, ('check' | 'area' | 'number' | [string, string][])];

const FIELDS: Field[] = [
  ['voice', '🎙️ Bosib turib yozdirish', 'check'],
  ['voiceLang', 'Ovoz tili', [['uz-UZ', 'O‘zbekcha'], ['ru-RU', 'Ruscha'], ['en-US', 'Inglizcha']]],
  ['auto', '🤖 Aqlli avtojavob', 'check'],
  ['autoText', 'Bandlik xabari', 'area'],
  ['autoRules', 'Kalit so‘z qoidalari (har qator: kalit=javob)', 'area'],
  ['autoCooldown', 'Bir odamga qayta javob (daqiqa)', 'number'],
  ['fake', '🎭 Fake status (ochiq chatga)', 'check'],
  ['fakeType', 'Status turi', [['typing', 'Yozyapti'], ['recordAudio', 'Ovozli yozmoqda'],
    ['recordRound', 'Video yozmoqda'], ['playingGame', 'O‘yin o‘ynamoqda']]],
  ['snippets', '⚡ Shablonlar (har qator: /kalit=matn)', 'area'],
  ['seconds', '⏱️ Vaqtda soniyalarni ko‘rsatish', 'check'],
];

export function openExtras() {
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
  if (document.querySelector('.zx-modal')) return;
  const overlay = document.createElement('div');
  overlay.className = 'zx-modal';
  const box = document.createElement('div');
  box.className = 'zx-box';
  const title = document.createElement('h3');
  title.textContent = '✨ Zelgram qo‘shimchalari';
  box.append(title);

  FIELDS.forEach(([key, label, kind]) => {
    const row = document.createElement('label');
    row.textContent = label;
    let input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
    if (Array.isArray(kind)) {
      input = document.createElement('select');
      input.append(...kind.map(([value, name]) => new Option(name, value)));
    } else if (kind === 'area') {
      input = document.createElement('textarea');
      input.rows = 3;
    } else {
      input = document.createElement('input');
      input.type = kind === 'check' ? 'checkbox' : 'number';
      row.className = kind === 'check' ? 'zx-check' : '';
    }
    if (kind === 'check') {
      (input as HTMLInputElement).checked = Boolean(settings()[key]);
    } else {
      input.value = String(settings()[key]);
    }
    input.addEventListener('change', () => {
      let value: string | number | boolean = input.value;
      if (kind === 'check') value = (input as HTMLInputElement).checked;
      if (kind === 'number') value = Math.max(1, Number(input.value) || 30);
      update({ [key]: value });
      paintSeconds();
    });
    row.append(input);
    box.append(row);
  });

  const done = document.createElement('button');
  done.textContent = 'Yopish';
  done.addEventListener('click', () => overlay.remove());
  box.append(done);
  overlay.append(box);
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') overlay.remove();
  });
  document.body.append(overlay);
}

function button(className: string, text: string, onClick: () => void) {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.textContent = text;
  node.addEventListener('click', onClick);
  return node;
}

function inject() {
  safe(() => {
    const header = document.querySelector('#LeftMainHeader, #LeftColumn .LeftMainHeader');
    let ghost = header?.querySelector<HTMLElement>('.zx-ghost');
    if (header && !ghost) {
      ghost = button('zx-ghost', '👻', () => {
        toggleGhost();
        inject();
      });
      header.insertBefore(ghost, header.children[1] || undefined as any);
    }
    if (ghost) {
      ghost.classList.toggle('on', settings().ghost);
      ghost.title = settings().ghost ? 'Ghost rejim yoqiq' : 'Ghost rejim o‘chiq';
    }

    document.querySelectorAll<HTMLElement>('#MiddleColumn .composer-wrapper .message-input-wrapper')
      .forEach((wrapper) => {
        const voice = wrapper.querySelector('.zx-voice');
        if (settings().voice && !voice) wrapper.append(createVoiceButton(wrapper));
        if (!settings().voice) voice?.remove();
      });

    const found = document.evaluate(
      '//body//*[not(*) and contains(., \'Zelgram Sozlamalari\')]', document.body,
      undefined, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
    );
    const heading = Array.from({ length: found.snapshotLength }, (_, i) => found.snapshotItem(i) as HTMLElement)
      .find((el) => !el.closest('.MenuItem, .Menu'));
    const panel = heading?.closest('dialog') || heading?.parentElement;
    if (panel && !panel.querySelector('.zx-open')) {
      panel.append(button('zx-open', '✨ Qo‘shimcha sozlamalar (Alt+E)', openExtras));
    }
    paintSeconds();
  }, undefined);
}

function init() {
  initGhost();
  initAutoReply();
  initFakeStatus();
  initTools();
  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.code === 'KeyE') {
      e.preventDefault();
      openExtras();
    }
  });
  setInterval(inject, 700);
}

init();
