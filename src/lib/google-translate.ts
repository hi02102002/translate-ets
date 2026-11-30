/**
 * TypeScript Browser / Service-Worker implementation of:
 * https://github.com/matheuss/google-translate-api
 * & https://github.com/matheuss/google-translate-token
 */

export interface GoogleDictDetail {
  word: string;
  reverseTranslations: string[];
  score: number;
}

export interface GoogleDictEntry {
  pos: string;
  terms: string[];
  detailed: GoogleDictDetail[];
}

export interface GoogleTranslateResult {
  text: string;
  pronunciation: string;
  from: {
    language: {
      didYouMean: boolean;
      iso: string;
    };
    text: {
      autoCorrected: boolean;
      value: string;
      didYouMean: boolean;
    };
  };
  dict: GoogleDictEntry[];
  alternatives: string[];
  raw?: unknown;
}

export interface GoogleTranslateOptions {
  from?: string;
  to?: string;
  raw?: boolean;
}

export const languages: Record<string, string> = {
  auto: 'Automatic',
  af: 'Afrikaans',
  sq: 'Albanian',
  am: 'Amharic',
  ar: 'Arabic',
  hy: 'Armenian',
  az: 'Azerbaijani',
  eu: 'Basque',
  be: 'Belarusian',
  bn: 'Bengali',
  bs: 'Bosnian',
  bg: 'Bulgarian',
  ca: 'Catalan',
  ceb: 'Cebuano',
  ny: 'Chichewa',
  'zh-CN': 'Chinese (Simplified)',
  'zh-TW': 'Chinese (Traditional)',
  co: 'Corsican',
  hr: 'Croatian',
  cs: 'Czech',
  da: 'Danish',
  nl: 'Dutch',
  en: 'English',
  eo: 'Esperanto',
  et: 'Estonian',
  tl: 'Filipino',
  fi: 'Finnish',
  fr: 'French',
  fy: 'Frisian',
  gl: 'Galician',
  ka: 'Georgian',
  de: 'German',
  el: 'Greek',
  gu: 'Gujarati',
  ht: 'Haitian Creole',
  ha: 'Hausa',
  haw: 'Hawaiian',
  iw: 'Hebrew',
  he: 'Hebrew',
  hi: 'Hindi',
  hmn: 'Hmong',
  hu: 'Hungarian',
  is: 'Icelandic',
  ig: 'Igbo',
  id: 'Indonesian',
  ga: 'Irish',
  it: 'Italian',
  ja: 'Japanese',
  jw: 'Javanese',
  kn: 'Kannada',
  kk: 'Kazakh',
  km: 'Khmer',
  ko: 'Korean',
  ku: 'Kurdish (Kurmanji)',
  ky: 'Kyrgyz',
  lo: 'Lao',
  la: 'Latin',
  lv: 'Latvian',
  lt: 'Lithuanian',
  lb: 'Luxembourgish',
  mk: 'Macedonian',
  mg: 'Malagasy',
  ms: 'Malay',
  ml: 'Malayalam',
  mt: 'Maltese',
  mi: 'Maori',
  mr: 'Marathi',
  mn: 'Mongolian',
  my: 'Myanmar (Burmese)',
  ne: 'Nepali',
  no: 'Norwegian',
  ps: 'Pashto',
  fa: 'Persian',
  pl: 'Polish',
  pt: 'Portuguese',
  pa: 'Punjabi',
  ro: 'Romanian',
  ru: 'Russian',
  sm: 'Samoan',
  gd: 'Scots Gaelic',
  sr: 'Serbian',
  st: 'Sesotho',
  sn: 'Shona',
  sd: 'Sindhi',
  si: 'Sinhala',
  sk: 'Slovak',
  sl: 'Slovenian',
  so: 'Somali',
  es: 'Spanish',
  su: 'Sundanese',
  sw: 'Swahili',
  sv: 'Swedish',
  tg: 'Tajik',
  ta: 'Tamil',
  te: 'Telugu',
  th: 'Thai',
  tr: 'Turkish',
  uk: 'Ukrainian',
  ur: 'Urdu',
  uz: 'Uzbek',
  vi: 'Vietnamese',
  cy: 'Welsh',
  xh: 'Xhosa',
  yi: 'Yiddish',
  yo: 'Yoruba',
  zu: 'Zulu'
};

export function getCode(desiredLang?: string): string | false {
  if (!desiredLang) return false;
  const lower = desiredLang.toLowerCase();
  if (languages[desiredLang]) return desiredLang;
  const keys = Object.keys(languages).filter((key) => {
    return key.toLowerCase() === lower || languages[key].toLowerCase() === lower;
  });
  return keys[0] || false;
}

export function isSupported(desiredLang?: string): boolean {
  return Boolean(getCode(desiredLang));
}

let cachedTKK = '406398.2087938574';
let lastTkkHour = 0;

function xr(a: number, b: string): number {
  for (let c = 0; c < b.length - 2; c += 3) {
    const ch = b.charAt(c + 2);
    const d = ch >= 'a' ? ch.charCodeAt(0) - 87 : Number(ch);
    const shifted = b.charAt(c + 1) === '+' ? a >>> d : a << d;
    a = b.charAt(c) === '+' ? (a + shifted) & 4294967295 : a ^ shifted;
  }
  return a;
}

export function generateTk(text: string, tkk: string = cachedTKK): string {
  const d = tkk.split('.');
  const b = Number(d[0]) || 0;
  const e: number[] = [];
  let f = 0;
  for (let g = 0; g < text.length; g++) {
    let l = text.charCodeAt(g);
    if (l < 128) {
      e[f++] = l;
    } else {
      if (l < 2048) {
        e[f++] = (l >> 6) | 192;
      } else {
        if (
          (l & 64512) === 55296 &&
          g + 1 < text.length &&
          (text.charCodeAt(g + 1) & 64512) === 56320
        ) {
          l = 65536 + ((l & 1023) << 10) + (text.charCodeAt(++g) & 1023);
          e[f++] = (l >> 18) | 240;
          e[f++] = ((l >> 12) & 63) | 128;
        } else {
          e[f++] = (l >> 12) | 224;
        }
        e[f++] = ((l >> 6) & 63) | 128;
      }
      e[f++] = (l & 63) | 128;
    }
  }
  let a = b;
  for (f = 0; f < e.length; f++) {
    a += e[f];
    a = xr(a, '+-a^+6');
  }
  a = xr(a, '+-3^+b+-f');
  a ^= Number(d[1]) || 0;
  if (a < 0) {
    a = (a & 2147483647) + 2147483648;
  }
  a %= 1e6;
  return `${a.toString()}.${a ^ b}`;
}

async function updateTKK(): Promise<string> {
  const nowHour = Math.floor(Date.now() / 3600000);
  if (nowHour === lastTkkHour) return cachedTKK;
  lastTkkHour = nowHour;
  try {
    const res = await fetch('https://translate.google.com', {
      method: 'GET',
      credentials: 'omit'
    });
    if (res.ok) {
      const html = await res.text();
      const match = html.match(/tkk:'(\d+\.\d+)'/i) || html.match(/TKK=['"](\d+\.\d+)['"]/i);
      if (match && match[1]) {
        cachedTKK = match[1];
      }
    }
  } catch {
    // Keep cachedTKK
  }
  return cachedTKK;
}

async function translateViaBatchExecute(
  text: string,
  fromCode: string,
  toCode: string
): Promise<GoogleTranslateResult> {
  const rpcPayload = JSON.stringify([
    [
      [
        'MkEWBc',
        JSON.stringify([[text, fromCode, toCode, true], [null]]),
        null,
        'generic'
      ]
    ]
  ]);
  const body = new URLSearchParams({ 'f.req': rpcPayload });
  const res = await fetch(
    'https://translate.google.com/_/TranslateWebserverUi/data/batchexecute',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
      },
      body: body.toString()
    }
  );
  if (!res.ok) {
    throw new Error(`Google Translate RPC failed (${res.status})`);
  }
  const rawText = await res.text();
  const lines = rawText.split('\n');
  for (const line of lines) {
    if (line.startsWith('[["wrb.fr","MkEWBc"')) {
      const outer = JSON.parse(line);
      const innerJson = outer?.[0]?.[2];
      if (innerJson) {
        const data = JSON.parse(innerJson);
        const sentences: unknown[][] = data?.[1]?.[0]?.[0]?.[5] || [];
        const translatedText = sentences.map((s) => String(s?.[0] || '')).join(' ');
        const detectedLang = String(data?.[0]?.[2] || data?.[1]?.[3] || fromCode);
        const phonetics = String(data?.[0]?.[0] || '');
        return {
          text: translatedText || String(data?.[1]?.[0]?.[0]?.[0] || ''),
          pronunciation: phonetics,
          from: {
            language: {
              didYouMean: false,
              iso: detectedLang
            },
            text: {
              autoCorrected: false,
              value: '',
              didYouMean: false
            }
          },
          dict: [],
          alternatives: [],
          raw: data
        };
      }
    }
  }
  throw new Error('Could not parse Google Translate batchexecute response');
}

export async function googleTranslate(
  text: string,
  opts: GoogleTranslateOptions = {}
): Promise<GoogleTranslateResult> {
  const cleanText = (text || '').trim();
  if (!cleanText) {
    throw new Error('Empty text provided for translation');
  }

  const fromLang = opts.from || 'auto';
  const toLang = opts.to || 'vi';

  for (const lang of [fromLang, toLang]) {
    if (lang && !isSupported(lang)) {
      throw new Error(`The language '${lang}' is not supported`);
    }
  }

  const fromCode = getCode(fromLang) || 'auto';
  const toCode = getCode(toLang) || 'vi';

  try {
    const tkk = await updateTKK();
    const tk = generateTk(cleanText, tkk);

    const params = new URLSearchParams();
    params.set('client', 't');
    params.set('sl', fromCode);
    params.set('tl', toCode);
    params.set('hl', toCode);
    for (const dt of ['at', 'bd', 'ex', 'ld', 'md', 'qca', 'rw', 'rm', 'ss', 't']) {
      params.append('dt', dt);
    }
    params.set('ie', 'UTF-8');
    params.set('oe', 'UTF-8');
    params.set('otf', '1');
    params.set('ssel', '0');
    params.set('tsel', '0');
    params.set('kc', '7');
    params.set('q', cleanText);
    params.set('tk', tk);

    const url = `https://translate.google.com/translate_a/single?${params.toString()}`;
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'omit'
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const rawBody = await res.text();
    const body = JSON.parse(rawBody);

    const result: GoogleTranslateResult = {
      text: '',
      pronunciation: '',
      from: {
        language: {
          didYouMean: false,
          iso: ''
        },
        text: {
          autoCorrected: false,
          value: '',
          didYouMean: false
        }
      },
      dict: [],
      alternatives: [],
      raw: opts.raw ? rawBody : ''
    };

    if (Array.isArray(body[0])) {
      body[0].forEach((obj: unknown[]) => {
        if (obj && obj[0]) {
          result.text += String(obj[0]);
        }
        if (obj && !obj[0] && (obj[3] || obj[2])) {
          result.pronunciation = String(obj[3] || obj[2] || '');
        }
      });
    }

    if (body[2] === body?.[8]?.[0]?.[0]) {
      result.from.language.iso = String(body[2] || fromCode);
    } else {
      result.from.language.didYouMean = true;
      result.from.language.iso = String(body?.[8]?.[0]?.[0] || body[2] || fromCode);
    }

    if (body[7] && body[7][0]) {
      let str = String(body[7][0]);
      str = str.replace(/<b><i>/g, '[').replace(/<\/i><\/b>/g, ']');
      result.from.text.value = str;
      if (body[7][5] === true) {
        result.from.text.autoCorrected = true;
      } else {
        result.from.text.didYouMean = true;
      }
    }

    if (Array.isArray(body[1])) {
      result.dict = body[1]
        .map((entry: any): GoogleDictEntry => {
          const pos = String(entry?.[0] || '');
          const terms: string[] = Array.isArray(entry?.[1]) ? entry[1].map(String) : [];
          const detailed: GoogleDictDetail[] = Array.isArray(entry?.[2])
            ? entry[2].map((d: any) => ({
                word: String(d?.[0] || ''),
                reverseTranslations: Array.isArray(d?.[1]) ? d[1].map(String) : [],
                score: Number(d?.[3] || 0)
              }))
            : [];
          return { pos, terms, detailed };
        })
        .filter((d: GoogleDictEntry) => Boolean(d.pos) || d.terms.length > 0);
    }

    if (Array.isArray(body[5])) {
      const altSet = new Set<string>();
      body[5].forEach((segment: any) => {
        if (Array.isArray(segment?.[2])) {
          segment[2].forEach((cand: any) => {
            const altText = cand?.[0];
            if (altText && String(altText).toLowerCase() !== result.text.toLowerCase()) {
              altSet.add(String(altText));
            }
          });
        }
      });
      result.alternatives = Array.from(altSet).slice(0, 6);
    }

    return result;
  } catch {
    return translateViaBatchExecute(cleanText, fromCode, toCode);
  }
}

export async function fetchGoogleTtsDataUrl(text: string, lang: string = 'en'): Promise<string> {
  const clean = (text || '').trim().slice(0, 200);
  if (!clean) throw new Error('Empty text for TTS');
  const params = new URLSearchParams({
    ie: 'UTF-8',
    q: clean,
    tl: lang || 'en',
    client: 'tw-ob'
  });
  const url = `https://translate.google.com/translate_tts?${params.toString()}`;
  const res = await fetch(url, { credentials: 'omit' });
  if (!res.ok) {
    throw new Error(`TTS HTTP ${res.status}`);
  }
  const buffer = await res.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);
  return `data:audio/mpeg;base64,${base64}`;
}
