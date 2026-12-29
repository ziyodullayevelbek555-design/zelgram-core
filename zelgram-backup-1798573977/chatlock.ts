import { getLang } from './i18n';

const KEY = 'zelgram:lock';
type Data = { salt: string; hash: string; chats: string[] };

const TEXT = {
  en: ['Enter PIN', 'New 4-digit PIN', 'Wrong PIN', 'Back'],
  uz: ['PIN kiriting', 'Yangi 4 xonali PIN', "PIN noto'g'ri", 'Orqaga'],
  ru: ['Введите PIN', 'Новый PIN из 4 цифр', 'Неверный PIN', 'Назад'],
};

let unlocked = '';

function load(): Data | undefined {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null') || undefined;
  } catch {
    return undefined;
  }
}

function save(data: Data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Storage may be unavailable
  }
}

async function digest(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

const chatId = () => window.location.hash.slice(1).split('_')[0];

function setInert(value: boolean) {
  document.querySelectorAll('#MiddleColumn > :not(#zg-lock), #RightColumn').forEach((el) => {
    if (value) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  });
}

function showLock(data: Data) {
  const column = document.getElementById('MiddleColumn');
  if (!column) return;
  const text = TEXT[getLang()];
  const box = document.createElement('div');
  box.id = 'zg-lock';
  box.style.cssText = 'position:absolute;inset:0;z-index:9999;display:flex;flex-direction:column;'
    + 'align-items:center;justify-content:center;gap:12px;backdrop-filter:blur(30px);'
    + 'background:rgba(20,20,30,.75);color:#fff';
  const label = document.createElement('div');
  label.textContent = `🔒 ${text[0]}`;
  const input = document.createElement('input');
  input.type = 'password';
  input.inputMode = 'numeric';
  input.maxLength = 4;
  input.style.cssText = 'width:140px;height:48px;text-align:center;font-size:24px;border-radius:12px;border:0';
  input.oninput = async () => {
    if (input.value.length !== 4) return;
    if (await digest(data.salt + input.value) === data.hash) {
      unlocked = chatId();
      box.remove();
      setInert(false);
    } else {
      label.textContent = text[2];
      input.value = '';
    }
  };
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = text[3];
  back.style.cssText = 'min-height:42px;padding:0 24px;border:0;border-radius:12px;cursor:pointer';
  back.onclick = () => window.history.back();
  box.append(label, input, back);
  (document.activeElement as HTMLElement | null)?.blur();
  column.appendChild(box);
  input.focus();
}

async function toggleLock() {
  const id = chatId();
  if (!id) return;
  let data = load();
  if (!data) {
    const pin = window.prompt(TEXT[getLang()][1]) || '';
    if (!/^\d{4}$/.test(pin)) return;
    const salt = String(Math.random()).slice(2);
    data = { salt, hash: await digest(salt + pin), chats: [] };
  }
  const isLocked = data.chats.includes(id);
  data.chats = isLocked ? data.chats.filter((c) => c !== id) : [...data.chats, id];
  unlocked = '';
  save(data);
}

function sync() {
  const id = chatId();
  if (unlocked && unlocked !== id) unlocked = '';
  const data = load();
  const isLocked = Boolean(data?.chats.includes(id));

  const tools = document.querySelector('.MiddleHeader .header-tools');
  if (tools) {
    let button = document.getElementById('zg-lock-btn');
    if (!button) {
      button = document.createElement('button');
      button.id = 'zg-lock-btn';
      button.style.cssText = 'min-width:42px;height:42px;border:0;background:none;cursor:pointer;font-size:20px';
      button.onclick = () => { void toggleLock(); };
      tools.prepend(button);
    }
    const icon = isLocked ? '🔒' : '🔓';
    if (button.textContent !== icon) button.textContent = icon;
  }

  const box = document.getElementById('zg-lock');
  if (data && isLocked && unlocked !== id) {
    if (!box) showLock(data);
    setInert(true);
  } else if (box) {
    box.remove();
    setInert(false);
  }
}

export function initChatLock() {
  window.setInterval(() => {
    try {
      sync();
    } catch {
      // The lock must never crash the app
    }
  }, 250);
}
