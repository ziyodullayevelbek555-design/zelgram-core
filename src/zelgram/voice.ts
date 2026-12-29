import { getLang } from './i18n';

const KEY = 'zelgram:voice';
const MODES = ['Off', 'Robot', 'Alien', 'Child', 'Man', 'Woman', 'Monster', 'Helium', 'Echo', 'Cave'];
const PITCH: Record<string, number> = { Alien: 1.3, Child: 1.45, Man: 0.82, Woman: 1.25, Monster: 0.65, Helium: 1.75 };
const RECORD_BUTTON = '.main-button.record';

let armedAt = 0;

function getMode() {
  try {
    return localStorage.getItem(KEY) || 'Off';
  } catch {
    return 'Off';
  }
}

function pitchShifter(ctx: AudioContext, ratio: number) {
  const node = ctx.createScriptProcessor(1024, 1, 1);
  const buf = new Float32Array(16384);
  const size = 2048;
  let w = 0;
  let phase = 0;
  node.onaudioprocess = (e) => {
    const input = e.inputBuffer.getChannelData(0);
    const output = e.outputBuffer.getChannelData(0);
    for (let i = 0; i < input.length; i++) {
      buf[w] = input[i];
      let out = 0;
      for (const p of [phase, (phase + 0.5) % 1]) {
        const pos = (w - p * size + buf.length) % buf.length;
        const a = Math.floor(pos);
        const sample = buf[a] + (buf[(a + 1) % buf.length] - buf[a]) * (pos - a);
        out += sample * Math.sin(Math.PI * p) ** 2;
      }
      output[i] = out;
      w = (w + 1) % buf.length;
      phase = (phase + (1 - ratio) / size + 1) % 1;
    }
  };
  return node;
}

function transform(raw: MediaStream, mode: string) {
  const ctx = new AudioContext();
  void ctx.resume();
  const source = ctx.createMediaStreamSource(raw);
  const dest = ctx.createMediaStreamDestination();
  let last: AudioNode = source;

  if (PITCH[mode]) {
    const shifter = pitchShifter(ctx, PITCH[mode]);
    last.connect(shifter);
    last = shifter;
  }
  if (mode === 'Robot' || mode === 'Alien') {
    const ring = ctx.createGain();
    const osc = ctx.createOscillator();
    ring.gain.value = 0;
    osc.frequency.value = mode === 'Robot' ? 50 : 180;
    osc.connect(ring.gain);
    osc.start();
    last.connect(ring);
    last = ring;
  }
  if (mode === 'Echo' || mode === 'Cave') {
    const delay = ctx.createDelay(1);
    const feedback = ctx.createGain();
    delay.delayTime.value = mode === 'Echo' ? 0.25 : 0.09;
    feedback.gain.value = mode === 'Echo' ? 0.4 : 0.65;
    last.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(dest);
  }
  last.connect(dest);

  dest.stream.getAudioTracks().forEach((track) => {
    const stop = track.stop.bind(track);
    track.stop = () => {
      stop();
      raw.getTracks().forEach((t) => t.stop());
      void ctx.close();
    };
  });
  return dest.stream;
}

export function showPicker() {
  document.getElementById('zg-voice')?.remove();
  const box = document.createElement('div');
  box.id = 'zg-voice';
  box.style.cssText = 'position:fixed;inset:auto 8px 80px;max-width:360px;margin:0 0 0 auto;z-index:10000;'
    + 'display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:10px;border-radius:14px;'
    + 'background:var(--color-background,#222);box-shadow:0 4px 24px #0006';
  const off = { en: 'Off', uz: "O'chiq", ru: 'Выкл' }[getLang()];
  MODES.forEach((mode) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${mode === getMode() ? '✓ ' : ''}${mode === 'Off' ? off : mode}`;
    button.style.cssText = 'min-height:42px;border:0;border-radius:10px;cursor:pointer;'
      + 'background:var(--color-background-secondary,#333);color:var(--color-text,#fff)';
    button.onclick = () => {
      try {
        localStorage.setItem(KEY, mode);
      } catch {
        // Storage may be unavailable
      }
      box.remove();
    };
    box.appendChild(button);
  });
  document.body.appendChild(box);
}

export function initVoice() {
  const media = navigator.mediaDevices;
  if (!media?.getUserMedia) return;
  const original = media.getUserMedia.bind(media);

  media.getUserMedia = async (constraints) => {
    // Only voice messages: calls and round videos stay untouched
    const isVoiceMessage = Date.now() - armedAt < 5000 && constraints?.audio && !constraints.video;
    armedAt = 0;
    const raw = await original(constraints);
    const mode = getMode();
    if (!isVoiceMessage || mode === 'Off') return raw;
    try {
      return transform(raw, mode);
    } catch {
      return raw;
    }
  };

  document.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest?.(RECORD_BUTTON)) armedAt = Date.now();
  }, true);
  document.addEventListener('contextmenu', (e) => {
    if (!(e.target as Element).closest?.(RECORD_BUTTON)) return;
    e.preventDefault();
    e.stopPropagation();
    showPicker();
  }, true);
}
