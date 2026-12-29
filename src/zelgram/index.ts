import './style.css';

import { initGuard } from './guard';
import { initTranslate } from './translate';
import { initUi } from './ui';
import { startWatching } from './watch';

const flags = window as Window & { isZelgramStarted?: boolean };

if (!flags.isZelgramStarted) {
  flags.isZelgramStarted = true;
  initUi();
  initGuard();
  initTranslate();
  startWatching();
}

import('./feed').catch((e) => console.error('[Zelgram Feed]', e));

import './extras';

import { initChatLock } from './chatlock';
import { initVoice } from './voice';

initVoice();
initChatLock();
