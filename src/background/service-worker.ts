/**
 * Background Service Worker (Manifest V3 - TypeScript)
 * Includes Smart LRU Caching for Google Translate, Dunno Dictionary, and AI Contextual Responses
 */

import { googleTranslate, fetchGoogleTtsDataUrl } from '../lib/google-translate';
import { searchDunnoDictionary, shouldLookupDunno } from '../lib/dunno-api';
import {
  streamAiContextualTranslation,
  fetchAiModels,
  testAiConnection,
  type AiPromptMode
} from '../lib/ai-translator';
import { getSettings, isAiConfigured } from '../lib/storage';

const CONTEXT_MENU_ID = 'translate-ets-selection';
const CONTEXT_MENU_PDF_ID = 'translate-ets-open-pdf-reader';

// Smart LRU Caches (in-memory inside service worker)
const MAX_BUNDLE_CACHE = 200;
const MAX_AI_CACHE = 120;
const bundleCache = new Map<string, { google: any; dunno: any }>();
const aiCache = new Map<string, { text: string; model: string }>();

function setLru<V>(map: Map<string, V>, key: string, value: V, max: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > max) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
}

function getPdfReaderUrl(params: Record<string, string> = {}): string {
  const manifest = chrome.runtime.getManifest();
  const popupPath = manifest.action?.default_popup || 'popup.html';
  const prefix = popupPath.startsWith('dist/') ? 'dist/' : '';
  const base = chrome.runtime.getURL(`${prefix}pdf-reader.html`);
  const qs = new URLSearchParams(params).toString();
  return qs ? `${base}?${qs}` : base;
}

function setupContextMenu(): void {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Dịch "%s" với Translate ETS',
      contexts: ['selection']
    });
    chrome.contextMenus.create({
      id: CONTEXT_MENU_PDF_ID,
      title: 'Mở trong Translate ETS PDF Reader (Bôi từ dịch trực tiếp)',
      contexts: ['page', 'frame', 'link']
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenu();
});

chrome.runtime.onStartup?.addListener(() => {
  setupContextMenu();
});

chrome.contextMenus?.onClicked.addListener((info, tab) => {
  if (info.menuItemId === CONTEXT_MENU_PDF_ID) {
    const targetUrl = info.linkUrl || info.pageUrl || tab?.url || '';
    const isHttpPdf = /^https?:\/\//i.test(targetUrl) && /\.pdf($|\?|#)/i.test(targetUrl);
    chrome.tabs.create({
      url: getPdfReaderUrl(isHttpPdf ? { url: targetUrl } : {})
    });
    return;
  }

  if (info.menuItemId === CONTEXT_MENU_ID && tab?.id) {
    const selectionText = (info.selectionText || '').trim();
    chrome.tabs.sendMessage(
      tab.id,
      {
        type: 'TRIGGER_SELECTION_TRANSLATE',
        selectionText
      },
      (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          const tabUrl = tab.url || '';
          const isHttpPdf = /^https?:\/\//i.test(tabUrl) && /\.pdf($|\?|#)/i.test(tabUrl);
          const params: Record<string, string> = {};
          if (selectionText) params.q = selectionText;
          if (isHttpPdf) params.url = tabUrl;
          chrome.tabs.create({
            url: getPdfReaderUrl(params)
          });
        }
      }
    );
  }
});

chrome.commands?.onCommand.addListener((command, tab) => {
  if (command === 'translate-selection' && tab?.id) {
    chrome.tabs.sendMessage(
      tab.id,
      {
        type: 'TRIGGER_SELECTION_TRANSLATE'
      },
      () => {
        void chrome.runtime.lastError;
      }
    );
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;

  (async () => {
    switch (message.type) {
      case 'TRANSLATE_BUNDLE': {
        const settings = await getSettings();
        const text = String(message.text || '').trim();
        const from = String(message.from || settings.sourceLang || 'auto');
        const to = String(message.to || settings.targetLang || 'vi');
        const forceDunno = Boolean(message.forceDunno);
        const doDunno =
          forceDunno ||
          (settings.enableDunno && shouldLookupDunno(text, settings.dunnoMaxWords || 3));

        const cacheKey = `${from}|${to}|${doDunno ? '1' : '0'}|${text.toLowerCase()}`;
        const cached = !message.forceRefresh ? bundleCache.get(cacheKey) : undefined;

        if (cached) {
          sendResponse({
            ok: true,
            fromCache: true,
            settings: {
              targetLang: to,
              sourceLang: from,
              aiConfigured: isAiConfigured(settings),
              aiAutoTrigger: Boolean(settings.aiAutoTrigger),
              aiModel: settings.aiModel
            },
            google: cached.google,
            dunno: cached.dunno
          });
          break;
        }

        const [googleRes, dunnoRes] = await Promise.allSettled([
          googleTranslate(text, { from, to }),
          doDunno ? searchDunnoDictionary(text, { dict: 'envi' }) : Promise.resolve(null)
        ]);

        const googlePayload =
          googleRes.status === 'fulfilled'
            ? { ok: true, data: googleRes.value }
            : {
                ok: false,
                error: (googleRes.reason as Error)?.message || 'Lỗi Google Translate'
              };

        const dunnoPayload =
          dunnoRes.status === 'fulfilled' && dunnoRes.value
            ? { ok: true, data: dunnoRes.value }
            : dunnoRes.status === 'rejected'
              ? {
                  ok: false,
                  error: (dunnoRes.reason as Error)?.message || 'Lỗi Dunno API'
                }
              : null;

        if (googlePayload.ok) {
          setLru(
            bundleCache,
            cacheKey,
            { google: googlePayload, dunno: dunnoPayload },
            MAX_BUNDLE_CACHE
          );
        }

        sendResponse({
          ok: true,
          fromCache: false,
          settings: {
            targetLang: to,
            sourceLang: from,
            aiConfigured: isAiConfigured(settings),
            aiAutoTrigger: Boolean(settings.aiAutoTrigger),
            aiModel: settings.aiModel
          },
          google: googlePayload,
          dunno: dunnoPayload
        });
        break;
      }

      case 'SEARCH_DUNNO': {
        const data = await searchDunnoDictionary(String(message.word || ''), {
          dict: String(message.dict || 'envi')
        });
        sendResponse({ ok: true, data });
        break;
      }

      case 'TRANSLATE_GOOGLE': {
        const settings = await getSettings();
        const data = await googleTranslate(String(message.text || ''), {
          from: String(message.from || settings.sourceLang || 'auto'),
          to: String(message.to || settings.targetLang || 'vi')
        });
        sendResponse({ ok: true, data });
        break;
      }

      case 'FETCH_TTS_AUDIO': {
        const dataUrl = await fetchGoogleTtsDataUrl(
          String(message.text || ''),
          String(message.lang || 'en')
        );
        sendResponse({ ok: true, dataUrl });
        break;
      }

      case 'FETCH_AI_MODELS': {
        const models = await fetchAiModels({
          baseUrl: String(message.baseUrl || ''),
          apiKey: String(message.apiKey || '')
        });
        sendResponse({ ok: true, models });
        break;
      }

      case 'TEST_AI_CONNECTION': {
        const result = await testAiConnection({
          baseUrl: String(message.baseUrl || ''),
          apiKey: String(message.apiKey || ''),
          model: String(message.model || 'gpt-4o-mini')
        });
        sendResponse(result);
        break;
      }

      case 'OPEN_OPTIONS_PAGE': {
        chrome.runtime.openOptionsPage();
        sendResponse({ ok: true });
        break;
      }

      case 'OPEN_PDF_READER': {
        const rawUrl = String(message.url || '').trim();
        const isHttpPdf = /^https?:\/\//i.test(rawUrl) && /\.pdf($|\?|#)/i.test(rawUrl);
        chrome.tabs.create({
          url: getPdfReaderUrl(isHttpPdf ? { url: rawUrl } : {})
        });
        sendResponse({ ok: true });
        break;
      }

      default:
        sendResponse({ ok: false, error: `Unknown message type: ${message.type}` });
    }
  })().catch((err: unknown) => {
    sendResponse({
      ok: false,
      error: err instanceof Error ? err.message : String(err)
    });
  });

  return true;
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'ai-translate-stream') return;

  let abortController: AbortController | null = null;

  port.onMessage.addListener(async (msg) => {
    if (msg.type === 'ABORT') {
      abortController?.abort();
      return;
    }

    if (msg.type === 'START_AI_STREAM') {
      abortController?.abort();
      abortController = new AbortController();

      try {
        const settings = await getSettings();
        if (!isAiConfigured(settings)) {
          port.postMessage({
            type: 'ERROR',
            code: 'AI_NOT_CONFIGURED',
            error:
              'Chưa cấu hình AI (Base URL / API Key). Hãy mở Cài đặt để nhập OpenAI-compatible API Key.'
          });
          return;
        }

        const selectedText = String(msg.selectedText || '').trim();
        const contextText = String(msg.contextText || '').trim();
        const targetLang = String(msg.targetLang || settings.targetLang || 'vi');
        const aiMode = (String(msg.aiMode || 'context') as AiPromptMode) || 'context';
        const followUpQuestion = String(msg.followUpQuestion || '').trim();
        const forceRefresh = Boolean(msg.forceRefresh);

        const aiCacheKey = `${settings.aiModel}|${targetLang}|${aiMode}|${selectedText.toLowerCase()}|${contextText.slice(0, 160)}|${followUpQuestion}`;
        const cachedAi = !forceRefresh ? aiCache.get(aiCacheKey) : undefined;

        if (cachedAi) {
          port.postMessage({
            type: 'DONE',
            fullText: cachedAi.text,
            model: cachedAi.model,
            fromCache: true
          });
          return;
        }

        const result = await streamAiContextualTranslation(
          {
            settings,
            selectedText,
            contextText,
            pageTitle: String(msg.pageTitle || ''),
            pageUrl: String(msg.pageUrl || ''),
            targetLang,
            aiMode,
            followUpQuestion
          },
          (delta, fullText) => {
            try {
              port.postMessage({
                type: 'CHUNK',
                delta,
                fullText
              });
            } catch {
              abortController?.abort();
            }
          },
          abortController.signal
        );

        if (result.text) {
          setLru(aiCache, aiCacheKey, { text: result.text, model: result.model }, MAX_AI_CACHE);
        }

        try {
          port.postMessage({
            type: 'DONE',
            fullText: result.text,
            model: result.model,
            fromCache: false
          });
        } catch {
          // ignore
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        try {
          port.postMessage({
            type: 'ERROR',
            error: err instanceof Error ? err.message : String(err)
          });
        } catch {
          // ignore
        }
      }
    }
  });

  port.onDisconnect.addListener(() => {
    abortController?.abort();
  });
});
