export type Lang = 'en' | 'uz' | 'ru';

const KEY = 'zelgram:lang';

const dict = {
  settings: ['Zelgram Settings', 'Zelgram sozlamalari', 'Настройки Zelgram'],
  design: ['Design', 'Dizayn', 'Дизайн'],
  privacy: ['Privacy', 'Maxfiylik', 'Приватность'],
  messages: ['Messages', 'Xabarlar', 'Сообщения'],
  voice: ['Voice & Auto', 'Ovoz va Avto', 'Голос и авто'],
  interface: ['Interface', 'Interfeys', 'Интерфейс'],
  news: ['News Feed', 'Lenta', 'Лента'],
};

const order: Lang[] = ['en', 'uz', 'ru'];

export function getLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY) as Lang;
    if (order.includes(saved)) return saved;
    const nav = navigator.language.slice(0, 2) as Lang;
    return order.includes(nav) ? nav : 'en';
  } catch {
    return 'en';
  }
}

export function setLang(lang: Lang) {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Storage may be unavailable
  }
}

export function t(key: keyof typeof dict): string {
  return dict[key][order.indexOf(getLang())];
}
