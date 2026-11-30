/**
 * Dunno Dictionary API Client (TypeScript)
 * Endpoint: https://api.dunno.ai/api/search/vi/envi/<word>?limit=50&page=1
 */

export interface DunnoExample {
  en: string;
  vi: string;
  pronounce: string;
}

export interface DunnoMeaningItem {
  mean: string;
  examples: DunnoExample[];
}

export interface DunnoMeaningGroup {
  kind: string;
  field: string;
  means: DunnoMeaningItem[];
}

export interface DunnoWordFamilyGroup {
  label: string;
  words: string[];
}

export interface DunnoEntry {
  id: string | number;
  word: string;
  keyword: string;
  freq: number;
  pronounce: {
    gb: string;
    us: string;
    base: string;
  };
  meaningsGroups: DunnoMeaningGroup[];
  synonyms: string[];
  antonyms: string[];
  wordFamily: DunnoWordFamilyGroup[];
  level: number | null;
}

export interface DunnoSearchResult {
  found: boolean;
  query: string;
  total?: number;
  entries: DunnoEntry[];
}

export function cleanWordForLookup(rawText?: string): string {
  if (!rawText) return '';
  return rawText
    .trim()
    .replace(/^[\s.,!?;:"'“”‘’()[\]{}<>«»/\\|`~@#$%^&*_+=]+/, '')
    .replace(/[\s.,!?;:"'“”‘’()[\]{}<>«»/\\|`~@#$%^&*_+=]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function shouldLookupDunno(rawText?: string, maxWords: number = 3): boolean {
  const cleaned = cleanWordForLookup(rawText);
  if (!cleaned || cleaned.length > 45) return false;
  const words = cleaned.split(/\s+/);
  return words.length >= 1 && words.length <= maxWords;
}

function normalizeEntry(entry: any): DunnoEntry {
  const pronounceObj = entry.pronounce || {};
  const pronounce = {
    gb: String(pronounceObj.gb || pronounceObj.base || ''),
    us: String(pronounceObj.us || pronounceObj.base || ''),
    base: String(pronounceObj.base || pronounceObj.us || pronounceObj.gb || '')
  };

  const meaningsGroups: DunnoMeaningGroup[] = Array.isArray(entry.content)
    ? entry.content.map((group: any) => ({
        kind: String(group.kind || ''),
        field: String(group.field || ''),
        means: Array.isArray(group.means)
          ? group.means.map((m: any) => ({
              mean: String(m.mean || ''),
              examples: Array.isArray(m.examples)
                ? m.examples
                    .map((ex: any) => ({
                      en: String(ex.e || ''),
                      vi: String(ex.m || ''),
                      pronounce: String(ex.p || '')
                    }))
                    .filter((ex: DunnoExample) => Boolean(ex.en))
                : []
            }))
          : []
      }))
    : [];

  const synonyms: string[] = [];
  const antonyms: string[] = [];
  if (Array.isArray(entry.snym)) {
    entry.snym.forEach((group: any) => {
      if (Array.isArray(group.content)) {
        group.content.forEach((c: any) => {
          if (Array.isArray(c.syno)) {
            c.syno.forEach((s: string) => {
              if (s && !synonyms.includes(s)) synonyms.push(String(s));
            });
          }
          if (Array.isArray(c.anto)) {
            c.anto.forEach((a: string) => {
              if (a && !antonyms.includes(a)) antonyms.push(String(a));
            });
          }
        });
      }
    });
  }

  const wordFamily: DunnoWordFamilyGroup[] = [];
  if (Array.isArray(entry.word_family)) {
    entry.word_family.forEach((wf: any) => {
      const label = String(wf.kind || wf.field || 'related');
      const words: string[] = Array.isArray(wf.content)
        ? wf.content.slice(0, 12).map(String)
        : [];
      if (words.length > 0) {
        wordFamily.push({ label, words });
      }
    });
  }

  return {
    id: entry.id || entry._id || entry.word,
    word: String(entry.word || ''),
    keyword: String(entry.keyword || ''),
    freq: Number(entry.freq || 0),
    pronounce,
    meaningsGroups,
    synonyms: synonyms.slice(0, 12),
    antonyms: antonyms.slice(0, 10),
    wordFamily,
    level: entry.level_word?.vietnam ?? null
  };
}

export async function searchDunnoDictionary(
  rawQuery: string,
  opts: { dict?: string; limit?: number } = {}
): Promise<DunnoSearchResult> {
  const query = cleanWordForLookup(rawQuery);
  if (!query) {
    return { found: false, query: '', entries: [] };
  }

  const dict = opts.dict || 'envi';
  const limit = opts.limit || 50;
  const url = `https://api.dunno.ai/api/search/vi/${encodeURIComponent(dict)}/${encodeURIComponent(query)}?limit=${limit}&page=1`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json'
    },
    credentials: 'omit'
  });

  if (!res.ok) {
    throw new Error(`Dunno API HTTP ${res.status}`);
  }

  const data = await res.json();
  const rawResults: any[] = Array.isArray(data?.result) ? data.result : [];
  if (!data?.found || rawResults.length === 0) {
    return { found: false, query, total: 0, entries: [] };
  }

  const qLower = query.toLowerCase();

  const scored = rawResults.map((item, idx) => {
    const wLower = String(item.word || '').toLowerCase();
    const keywords = String(item.keyword || '')
      .toLowerCase()
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);

    let score = 0;
    if (wLower === qLower) {
      score += 100;
    } else if (keywords.includes(qLower)) {
      score += 85;
    } else if (wLower.startsWith(qLower + ' ') || wLower.endsWith(' ' + qLower)) {
      score += 40;
    }
    if (Array.isArray(item.content) && item.content.some((c: any) => !c.field)) {
      score += 15;
    }
    score -= idx * 0.5;
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const entries = scored.slice(0, 8).map((s) => normalizeEntry(s.item));

  return {
    found: entries.length > 0,
    query,
    total: Number(data.total || rawResults.length),
    entries
  };
}
