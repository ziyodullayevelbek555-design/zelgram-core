export type ScriptMode = 'off' | 'latin' | 'cyrillic';

// Links, e-mails, @user, #tag, /command and code are never changed
const PROTECTED = /(```[\s\S]*?```|`[^`]*`|(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|\b[\w-]+\.(?:com|uz|ru|org|net|me|io)\b\S*|[@#/][\w]+)/gi;

const APOS = "['ʻʼ‘’`]";
const TO_CYR: Record<string, string> = {
  "yo'": 'йў', "o'": 'ў', "g'": 'ғ', "s'h": 'сҳ', sh: 'ш', ch: 'ч', yo: 'ё', yu: 'ю', ya: 'я', ye: 'е',
  a: 'а', b: 'б', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м',
  n: 'н', o: 'о', p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', "'": 'ъ',
};
const LAT_TOKEN = new RegExp(`yo${APOS}|[og]${APOS}|s${APOS}h|sh|ch|yo|yu|ya|ye|[abdefghijklmnopqrstuvxyz]|${APOS}`, 'gi');

const TO_LAT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k',
  л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts',
  ч: 'ch', ш: 'sh', ъ: 'ʼ', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'oʻ', қ: 'q', ғ: 'gʻ', ҳ: 'h',
};

// Guess the language, so that English and Russian messages stay as they are
const UZ_LATIN = new RegExp(`[og]${APOS}|\\b(salom|rahmat|yaxshi|qalay|bilan|uchun|kerak|emas|bor|men|sen|siz|nima|qachon|qayerda|bugun|ertaga)\\b`, 'i');
const UZ_CYR = /[ўқғҳ]|(^|[^а-яё])(салом|рахмат|яхши|билан|учун|керак|эмас|мен|сен|сиз|нима|качон|бугун|эртага)(?![а-яё])/i;

function withCase(src: string, out: string) {
  if (!out || src[0] === src[0].toLowerCase()) return out;
  if (src.length > 1 && src === src.toUpperCase()) return out.toUpperCase();
  return out[0].toUpperCase() + out.slice(1);
}

function toCyrillic(text: string) {
  return text.replace(LAT_TOKEN, (m: string, i: number, s: string) => {
    const key = m.toLowerCase().replace(new RegExp(APOS, 'g'), "'");
    const startsWord = i === 0 || !/[a-z'ʻʼ‘’]/i.test(s[i - 1]);
    if (key === "'" && startsWord) return m;
    const out = key === 'e' && startsWord ? 'э' : TO_CYR[key];
    return out === undefined ? m : withCase(m, out);
  });
}

function toLatin(text: string) {
  return text.replace(/[а-яёўқғҳ]/gi, (m: string, i: number, s: string) => {
    const key = m.toLowerCase();
    const prev = (s[i - 1] || '').toLowerCase();
    const startsWord = !/[а-яёўқғҳ]/.test(prev);
    let out = TO_LAT[key];
    if (key === 'е' && (startsWord || /[аеёиоуэюяўъь]/.test(prev))) out = 'ye';
    if (key === 'ц' && startsWord) out = 's';
    return out === undefined ? m : withCase(m, out);
  });
}

export function convertScript(text: string, mode: ScriptMode): string {
  if (mode === 'off') return text;
  const parts = text.split(PROTECTED);
  const plain = parts.filter((_, i) => i % 2 === 0).join(' ');
  const isUzbek = mode === 'cyrillic' ? UZ_LATIN.test(plain) : UZ_CYR.test(plain) && !/[ыщ]/i.test(plain);
  if (!isUzbek) return text;
  const convert = mode === 'cyrillic' ? toCyrillic : toLatin;
  return parts.map((p, i) => (i % 2 ? p : convert(p))).join('');
}
