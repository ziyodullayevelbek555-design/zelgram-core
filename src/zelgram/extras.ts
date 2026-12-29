import { initAutoReply } from './autoReply';
import { initFakeStatus } from './fakeStatus';
import { initGhost, toggleGhost } from './ghost';
import { safe, settings } from './shared';
import { initTools, paintSeconds } from './tools';
import { createVoiceButton } from './voiceToText';

import './extras.css';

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

    paintSeconds();
  }, undefined);
}

function init() {
  initGhost();
  initAutoReply();
  initFakeStatus();
  initTools();
  setInterval(inject, 700);
}

init();
