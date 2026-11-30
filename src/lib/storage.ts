/**
 * Strongly-typed configuration and Chrome storage helpers for Translate ETS
 */

export type TriggerMode = 'icon' | 'instant' | 'manual';

export interface ExtensionSettings {
  targetLang: string;
  sourceLang: string;
  triggerMode: TriggerMode;
  doubleClickWord: boolean;
  enableDunno: boolean;
  dunnoMaxWords: number;
  aiEnabled: boolean;
  aiAutoTrigger: boolean;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  aiTemperature: number;
  aiSystemPrompt: string;
}

export const DEFAULT_SYSTEM_PROMPT = `Bạn là trợ lý dịch thuật và giải nghĩa theo ngữ cảnh chuyên sâu.
Nhiệm vụ: Dựa vào đoạn văn ngữ cảnh (Context) và tiêu đề trang web, hãy dịch và giải thích từ/cụm từ/câu được bôi đen sang ngôn ngữ đích.

Hãy trình bày ngắn gọn, rõ ràng theo cấu trúc sau (dùng Markdown, không dùng emoji):
1. **Nghĩa trong ngữ cảnh**: Bản dịch chính xác và tự nhiên nhất của phần được bôi đen khi đặt trong câu này.
2. **Giải thích & Sắc thái**: Giải thích vì sao dịch như vậy trong ngữ cảnh này (cấu trúc ngữ pháp, thuật ngữ chuyên ngành, thành ngữ/idiom hoặc sắc thái biểu cảm nếu có).
3. **Dịch cả câu chứa từ**: Bản dịch mượt mà của toàn bộ câu ngữ cảnh để người đọc hiểu trọn vẹn ý.`;

export const DEFAULT_SETTINGS: ExtensionSettings = {
  targetLang: 'vi',
  sourceLang: 'auto',
  triggerMode: 'icon',
  doubleClickWord: true,
  enableDunno: true,
  dunnoMaxWords: 3,
  aiEnabled: true,
  aiAutoTrigger: true,
  aiBaseUrl: 'https://api.openai.com/v1',
  aiApiKey: '',
  aiModel: 'gpt-4o-mini',
  aiTemperature: 0.3,
  aiSystemPrompt: DEFAULT_SYSTEM_PROMPT
};

export async function getSettings(): Promise<ExtensionSettings> {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    return new Promise((resolve) => {
      chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
        resolve({ ...DEFAULT_SETTINGS, ...(items as Partial<ExtensionSettings>) });
      });
    });
  }
  return { ...DEFAULT_SETTINGS };
}

export async function saveSettings(partial: Partial<ExtensionSettings>): Promise<boolean> {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    return new Promise((resolve) => {
      chrome.storage.local.set(partial, () => {
        resolve(true);
      });
    });
  }
  return false;
}

export function isAiConfigured(settings?: Partial<ExtensionSettings> | null): boolean {
  if (!settings || !settings.aiEnabled) return false;
  const baseUrl = (settings.aiBaseUrl || '').trim();
  if (!baseUrl) return false;
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?/i.test(baseUrl);
  if (isLocal) return true;
  return Boolean((settings.aiApiKey || '').trim());
}
