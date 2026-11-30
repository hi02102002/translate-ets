/**
 * OpenAI-Compatible Contextual AI Translation Client (TypeScript)
 * Supports 4 specialized AI modes: context, tech, grammar, summary
 */

import { DEFAULT_SYSTEM_PROMPT, type ExtensionSettings } from './storage';
import { languages } from './google-translate';

export type AiPromptMode = 'context' | 'tech' | 'grammar' | 'summary';

export const AI_MODE_PROMPTS: Record<AiPromptMode, string> = {
  context: DEFAULT_SYSTEM_PROMPT,
  tech: `Bạn là kỹ sư phần mềm cao cấp và chuyên gia dịch thuật tài liệu kỹ thuật / khoa học máy tính.
Nhiệm vụ: Giải thích thuật ngữ hoặc đoạn văn kỹ thuật được bôi đen dựa trên ngữ cảnh trang sách / tài liệu (Context).

Hãy trình bày ngắn gọn, rõ ràng theo cấu trúc sau (dùng Markdown, không dùng emoji):
1. **Thuật ngữ & Nghĩa chuyên ngành**: Bản dịch tiếng Việt chuẩn xác nhất kèm thuật ngữ gốc (nếu là thuật ngữ IT thường giữ nguyên tiếng Anh thì nêu rõ cách gọi thông dụng).
2. **Bản chất kỹ thuật trong ngữ cảnh**: Giải thích ngắn gọn cơ chế, vai trò hoặc ý nghĩa kỹ thuật của khái niệm này trong đoạn văn đang đọc.
3. **Dịch cả câu/đoạn ngữ cảnh**: Bản dịch tiếng Việt mượt mà, chuẩn văn phong kỹ thuật cho toàn bộ câu chứa phần bôi đen.`,
  grammar: `Bạn là chuyên gia ngôn ngữ và ngữ pháp chuyên phân tích cấu trúc câu học thuật / chuyên ngành.
Nhiệm vụ: Phân tích ngữ pháp, từ vựng và dịch phần được bôi đen trong câu ngữ cảnh (Context).

Hãy trình bày ngắn gọn, rõ ràng theo cấu trúc sau (dùng Markdown, không dùng emoji):
1. **Nghĩa & Từ loại trong câu**: Từ loại và nghĩa chính xác của từ/cụm từ được bôi đen trong cấu trúc câu này.
2. **Phân tích cấu trúc & Collocation**: Giải thích cấu trúc ngữ pháp của câu (mệnh đề, cụm giới từ, phrasal verb, idiom hoặc collocation đáng chú ý).
3. **Dịch toàn bộ câu**: Bản dịch tự nhiên, chuẩn xác của cả câu ngữ cảnh.`,
  summary: `Bạn là trợ lý đọc hiểu nhanh tài liệu và sách chuyên ngành.
Nhiệm vụ: Tóm tắt và rút trích ý cốt lõi của đoạn văn được bôi đen (hoặc đoạn ngữ cảnh) sang ngôn ngữ đích.

Hãy trình bày ngắn gọn, rõ ràng theo cấu trúc sau (dùng Markdown, không dùng emoji):
1. **Tóm tắt cốt lõi**: 1–2 câu tóm lược thông điệp quan trọng nhất của đoạn văn.
2. **Các ý chính**: Gạch đầu dòng ngắn gọn các luận điểm hoặc bước quan trọng trong đoạn.
3. **Từ khóa / Thuật ngữ cần nhớ**: Giải thích nhanh 2–3 từ khóa hoặc thuật ngữ quan trọng xuất hiện trong đoạn.`
};

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ContextualPromptParams {
  selectedText: string;
  contextText?: string;
  pageTitle?: string;
  pageUrl?: string;
  targetLang?: string;
  systemPrompt?: string;
  aiMode?: AiPromptMode;
  followUpQuestion?: string;
}

export interface StreamAiParams extends ContextualPromptParams {
  settings: Partial<ExtensionSettings>;
}

export function resolveChatCompletionsUrl(rawBaseUrl?: string): string {
  let url = (rawBaseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }
  if (/\/chat\/completions$/i.test(url)) {
    return url;
  }
  try {
    const parsed = new URL(url);
    if (!parsed.pathname || parsed.pathname === '/') {
      return `${url}/v1/chat/completions`;
    }
  } catch {
    // ignore URL parse error
  }
  return `${url}/chat/completions`;
}

export function resolveModelsUrl(rawBaseUrl?: string): string {
  let url = (rawBaseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }
  url = url.replace(/\/chat\/completions$/i, '');
  try {
    const parsed = new URL(url);
    if (!parsed.pathname || parsed.pathname === '/') {
      return `${url}/v1/models`;
    }
  } catch {
    // ignore
  }
  return `${url}/models`;
}

export function buildContextualMessages({
  selectedText,
  contextText,
  pageTitle,
  pageUrl,
  targetLang = 'vi',
  systemPrompt = DEFAULT_SYSTEM_PROMPT,
  aiMode = 'context',
  followUpQuestion = ''
}: ContextualPromptParams): ChatMessage[] {
  const targetLangName = languages[targetLang] || targetLang || 'Vietnamese';
  const basePrompt =
    aiMode && aiMode !== 'context'
      ? AI_MODE_PROMPTS[aiMode]
      : (systemPrompt || DEFAULT_SYSTEM_PROMPT).trim();

  const contextLines: string[] = [];
  contextLines.push(`- **Ngôn ngữ đích cần dịch sang**: ${targetLangName} (${targetLang})`);
  if (pageTitle) {
    contextLines.push(`- **Tiêu đề trang / Sách**: ${pageTitle}`);
  }
  if (pageUrl) {
    contextLines.push(`- **Nguồn trang**: ${pageUrl}`);
  }
  if (contextText && contextText.trim() && contextText.trim() !== selectedText.trim()) {
    contextLines.push(
      `- **Đoạn văn ngữ cảnh (Context chứa từ/câu được bôi đen)**:\n"""\n${contextText.trim()}\n"""`
    );
  } else {
    contextLines.push(
      `- **Ngữ cảnh**: (Không có đoạn văn bao quanh khác ngoài phần được bôi đen)`
    );
  }
  contextLines.push(
    `- **Từ / Cụm từ / Câu được bôi đen cần phân tích**:\n"""\n${selectedText.trim()}\n"""`
  );

  if (followUpQuestion && followUpQuestion.trim()) {
    contextLines.push(
      `\n- **Yêu cầu / Câu hỏi thêm của người dùng**: ${followUpQuestion.trim()}`
    );
  }

  return [
    { role: 'system', content: basePrompt },
    { role: 'user', content: contextLines.join('\n') }
  ];
}

export async function streamAiContextualTranslation(
  params: StreamAiParams,
  onChunk?: (delta: string, fullText: string) => void,
  signal?: AbortSignal
): Promise<{ text: string; model: string }> {
  const {
    settings,
    selectedText,
    contextText,
    pageTitle,
    pageUrl,
    targetLang,
    aiMode,
    followUpQuestion
  } = params;

  const endpoint = resolveChatCompletionsUrl(settings.aiBaseUrl);
  const apiKey = (settings.aiApiKey || '').trim();
  const model = (settings.aiModel || 'gpt-4o-mini').trim();
  const temperature =
    typeof settings.aiTemperature === 'number' ? settings.aiTemperature : 0.3;

  const messages = buildContextualMessages({
    selectedText,
    contextText,
    pageTitle,
    pageUrl,
    targetLang: targetLang || settings.targetLang || 'vi',
    systemPrompt: settings.aiSystemPrompt || DEFAULT_SYSTEM_PROMPT,
    aiMode: aiMode || 'context',
    followUpQuestion
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream, application/json'
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature,
      stream: true
    }),
    signal
  });

  if (!res.ok) {
    let errDetail = '';
    try {
      const errJson = await res.json();
      errDetail = errJson?.error?.message || JSON.stringify(errJson);
    } catch {
      errDetail = await res.text().catch(() => '');
    }
    throw new Error(
      `AI API lỗi (${res.status}): ${errDetail || res.statusText || 'Không thể kết nối tới endpoint'}`
    );
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();

  if (contentType.includes('application/json') || !res.body) {
    const data = await res.json();
    const fullText = String(data?.choices?.[0]?.message?.content || '');
    if (onChunk) onChunk(fullText, fullText);
    return { text: fullText, model: String(data?.model || model) };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith(':')) continue;

      if (line.startsWith('data:')) {
        const dataStr = line.slice(5).trim();
        if (dataStr === '[DONE]') {
          continue;
        }
        try {
          const parsed = JSON.parse(dataStr);
          const delta: string =
            parsed?.choices?.[0]?.delta?.content ??
            parsed?.choices?.[0]?.message?.content ??
            '';
          if (delta) {
            fullText += delta;
            if (onChunk) {
              onChunk(delta, fullText);
            }
          }
        } catch {
          // Ignore partial JSON line
        }
      }
    }
  }

  if (!fullText && buffer.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(buffer.trim());
      const content = String(parsed?.choices?.[0]?.message?.content || '');
      if (content) {
        fullText = content;
        if (onChunk) onChunk(content, fullText);
      }
    } catch {
      // ignore
    }
  }

  return { text: fullText, model };
}

export async function fetchAiModels({
  baseUrl,
  apiKey
}: {
  baseUrl: string;
  apiKey?: string;
}): Promise<string[]> {
  const url = resolveModelsUrl(baseUrl);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey && apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  const res = await fetch(url, { method: 'GET', headers });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const err = await res.json();
      msg = err?.error?.message || msg;
    } catch {
      // ignore
    }
    throw new Error(`Không thể tải danh sách model (${msg})`);
  }
  const data = await res.json();
  const list: any[] = Array.isArray(data?.data)
    ? data.data
    : Array.isArray(data?.models)
      ? data.models
      : [];
  return list
    .map((m) => (typeof m === 'string' ? m : String(m?.id || m?.name || '')))
    .filter(Boolean)
    .sort();
}

export async function testAiConnection({
  baseUrl,
  apiKey,
  model
}: {
  baseUrl: string;
  apiKey?: string;
  model: string;
}): Promise<{ ok: boolean; reply: string; model: string }> {
  const endpoint = resolveChatCompletionsUrl(baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json'
  };
  if (apiKey && apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: (model || 'gpt-4o-mini').trim(),
      messages: [
        {
          role: 'user',
          content:
            'Reply with a short greeting in Vietnamese (1 sentence, no emojis) to confirm the connection works.'
        }
      ],
      max_tokens: 60,
      temperature: 0.2,
      stream: false
    })
  });

  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      errMsg = errJson?.error?.message || JSON.stringify(errJson);
    } catch {
      errMsg = await res.text().catch(() => errMsg);
    }
    throw new Error(errMsg);
  }

  const data = await res.json();
  const reply = String(data?.choices?.[0]?.message?.content || 'Kết nối thành công');
  return {
    ok: true,
    reply,
    model: String(data?.model || model)
  };
}
