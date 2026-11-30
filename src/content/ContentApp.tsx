import * as React from 'react';
import {
  Languages,
  Pin,
  Settings,
  X,
  Volume2,
  Copy,
  Check,
  Sparkles,
  RefreshCw,
  BookOpen,
  Globe,
  Send,
  Loader2,
  AlertCircle,
  FileText,
  Highlighter,
  Rows2
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Input } from '../components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { DEFAULT_SETTINGS, type ExtensionSettings } from '../lib/storage';
import type { GoogleTranslateResult } from '../lib/google-translate';
import type { DunnoSearchResult } from '../lib/dunno-api';
import type { AiPromptMode } from '../lib/ai-translator';
import type { HighlightColor } from '../lib/pdf-library';

interface SelectionDetails {
  selectedText: string;
  contextText: string;
  blockElement?: HTMLElement | null;
  pdfPageNumber?: number | null;
  rect: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
  pageTitle: string;
  pageUrl: string;
}

const AI_MODES: Array<{ id: AiPromptMode; label: string; desc: string }> = [
  { id: 'context', label: 'Ngữ cảnh', desc: 'Dịch sát ngữ cảnh & giải thích sắc thái' },
  { id: 'tech', label: 'Thuật ngữ / IT', desc: 'Giải thích thuật ngữ chuyên ngành / kỹ thuật' },
  { id: 'grammar', label: 'Ngữ pháp', desc: 'Phân tích cấu trúc câu & collocation' },
  { id: 'summary', label: 'Tóm tắt', desc: 'Rút trích ý chính & từ khóa của đoạn' }
];

const HIGHLIGHT_COLORS: Array<{ id: HighlightColor; label: string; bg: string }> = [
  { id: 'amber', label: 'Vàng', bg: 'bg-amber-400' },
  { id: 'emerald', label: 'Xanh lá', bg: 'bg-emerald-400' },
  { id: 'sky', label: 'Xanh dương', bg: 'bg-sky-400' },
  { id: 'rose', label: 'Hồng', bg: 'bg-rose-400' }
];

function extractSelectionDetails(): SelectionDetails | null {
  const activeEl = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;

  if (
    activeEl &&
    (activeEl.tagName === 'TEXTAREA' ||
      (activeEl.tagName === 'INPUT' &&
        /^(text|search|url|tel|email)$/i.test(activeEl.type || 'text')))
  ) {
    const start = activeEl.selectionStart;
    const end = activeEl.selectionEnd;
    if (typeof start === 'number' && typeof end === 'number' && end > start) {
      const fullVal = activeEl.value || '';
      const selectedText = fullVal.slice(start, end).trim();
      if (selectedText) {
        const ctxStart = Math.max(0, start - 220);
        const ctxEnd = Math.min(fullVal.length, end + 220);
        const contextText = fullVal.slice(ctxStart, ctxEnd).replace(/\s+/g, ' ').trim();
        const rect = activeEl.getBoundingClientRect();
        return {
          selectedText,
          contextText,
          blockElement: null,
          pdfPageNumber: null,
          rect: {
            left: rect.left + Math.min(rect.width / 2, 120),
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height
          },
          pageTitle: document.title || '',
          pageUrl: location.hostname || location.href || ''
        };
      }
    }
  }

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;

  const selectedText = sel.toString().trim();
  if (!selectedText || selectedText.length > 3500) return null;

  const range = sel.getRangeAt(0);
  let rect = range.getBoundingClientRect();
  if ((!rect || (rect.width === 0 && rect.height === 0)) && range.getClientRects().length > 0) {
    rect = range.getClientRects()[0];
  }

  let node: Node | null = range.commonAncestorContainer;
  if (node && node.nodeType === Node.TEXT_NODE) {
    node = node.parentElement;
  }

  const blockTags = new Set([
    'P',
    'LI',
    'BLOCKQUOTE',
    'TD',
    'TH',
    'DD',
    'DT',
    'FIGCAPTION',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'PRE',
    'ARTICLE',
    'SECTION',
    'DIV'
  ]);

  let blockEl = node as HTMLElement | null;
  let pdfPageNumber: number | null = null;

  const pdfPageWrapper = (node as HTMLElement | null)?.closest?.('[data-page-number]');
  if (pdfPageWrapper) {
    const pAttr = pdfPageWrapper.getAttribute('data-page-number');
    if (pAttr) pdfPageNumber = Number(pAttr) || null;
  }

  while (blockEl && blockEl !== document.body && blockEl !== document.documentElement) {
    if (blockTags.has(blockEl.tagName)) {
      const textLen = (blockEl.innerText || blockEl.textContent || '').trim().length;
      if (
        textLen >= Math.min(selectedText.length + 30, 120) ||
        blockEl.tagName === 'P' ||
        blockEl.tagName === 'LI' ||
        blockEl.classList.contains('textLayer')
      ) {
        break;
      }
    }
    blockEl = blockEl.parentElement;
  }

  let rawBlockText = '';
  if (blockEl && blockEl.classList.contains('textLayer')) {
    rawBlockText = Array.from(blockEl.querySelectorAll('span'))
      .map((s) => s.textContent || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  } else {
    rawBlockText = (blockEl?.innerText || blockEl?.textContent || selectedText)
      .replace(/\s+/g, ' ')
      .trim();
  }

  let contextText = rawBlockText;
  if (rawBlockText.length > 520) {
    const normSelected = selectedText.replace(/\s+/g, ' ');
    const idx = rawBlockText.indexOf(normSelected);
    if (idx !== -1) {
      const start = Math.max(0, idx - 220);
      const end = Math.min(rawBlockText.length, idx + normSelected.length + 220);
      contextText =
        (start > 0 ? '... ' : '') +
        rawBlockText.slice(start, end).trim() +
        (end < rawBlockText.length ? ' ...' : '');
    } else {
      contextText = rawBlockText.slice(0, 520) + ' ...';
    }
  }

  return {
    selectedText,
    contextText,
    blockElement: blockEl,
    pdfPageNumber,
    rect: {
      left: rect?.left || 100,
      top: rect?.top || 100,
      right: rect?.right || 140,
      bottom: rect?.bottom || 130,
      width: rect?.width || 40,
      height: rect?.height || 20
    },
    pageTitle: document.title || '',
    pageUrl: location.hostname || ''
  };
}

/**
 * Injects or toggles an inline bilingual translation block right below a DOM paragraph
 */
function injectInlineBilingualBlock(
  targetBlock: HTMLElement | null | undefined,
  sourceText: string,
  targetLang: string
) {
  if (!targetBlock || targetBlock.classList.contains('textLayer')) return;

  // If already has an inline block immediately following, toggle/remove it
  const nextEl = targetBlock.nextElementSibling as HTMLElement | null;
  if (nextEl && nextEl.classList.contains('ets-inline-bilingual-block')) {
    nextEl.remove();
    return;
  }

  const block = document.createElement('div');
  block.className = 'ets-inline-bilingual-block';
  block.style.cssText =
    'margin: 6px 0 12px 0; padding: 8px 12px; border-left: 3px solid #18181b; background: rgba(244, 244, 245, 0.85); color: #18181b; border-radius: 0 6px 6px 0; font-size: 0.94em; line-height: 1.55; position: relative;';
  block.textContent = 'Đang dịch đoạn văn song ngữ...';

  targetBlock.insertAdjacentElement('afterend', block);

  chrome.runtime.sendMessage(
    {
      type: 'TRANSLATE_GOOGLE',
      text: sourceText,
      to: targetLang
    },
    (res) => {
      if (!res || !res.ok || !res.data?.text) {
        block.textContent = res?.error || 'Không thể dịch đoạn văn này.';
        return;
      }

      block.innerHTML = '';
      const textSpan = document.createElement('span');
      textSpan.textContent = res.data.text;

      const closeBtn = document.createElement('button');
      closeBtn.textContent = '×';
      closeBtn.title = 'Ẩn bản dịch song ngữ';
      closeBtn.style.cssText =
        'margin-left: 8px; padding: 0 5px; border: 1px solid #d4d4d8; background: #ffffff; color: #52525b; border-radius: 4px; cursor: pointer; font-size: 12px; line-height: 1.2;';
      closeBtn.addEventListener('click', () => block.remove());

      block.appendChild(textSpan);
      block.appendChild(closeBtn);
    }
  );
}

function playTtsAudio(text: string, lang: string = 'en') {
  const clean = (text || '').trim();
  if (!clean) return;
  try {
    chrome.runtime.sendMessage({ type: 'FETCH_TTS_AUDIO', text: clean, lang }, (res) => {
      if (res && res.ok && res.dataUrl) {
        const audio = new Audio(res.dataUrl);
        audio.play().catch(() => {
          if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(clean);
            u.lang = lang;
            window.speechSynthesis.speak(u);
          }
        });
      }
    });
  } catch {
    // ignore
  }
}

export const ContentApp: React.FC<{ shadowHost: HTMLElement }> = ({ shadowHost }) => {
  const [settings, setSettings] = React.useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [triggerPos, setTriggerPos] = React.useState<{ x: number; y: number } | null>(null);
  const [pendingSelection, setPendingSelection] = React.useState<SelectionDetails | null>(null);

  const [activeSelection, setActiveSelection] = React.useState<SelectionDetails | null>(null);
  const [panelPos, setPanelPos] = React.useState<{ x: number; y: number }>({ x: 100, y: 100 });
  const [isPinned, setIsPinned] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<'all' | 'google' | 'ai' | 'dunno'>('all');
  const [aiMode, setAiMode] = React.useState<AiPromptMode>('context');

  const [googleState, setGoogleState] = React.useState<{
    loading: boolean;
    data?: GoogleTranslateResult;
    error?: string;
    fromCache?: boolean;
  }>({ loading: false });

  const [dunnoData, setDunnoData] = React.useState<DunnoSearchResult | null>(null);
  const [dunnoIdx, setDunnoIdx] = React.useState(0);

  const [aiState, setAiState] = React.useState<{
    started: boolean;
    loading: boolean;
    text: string;
    model: string;
    error: string;
    fromCache?: boolean;
  }>({
    started: false,
    loading: false,
    text: '',
    model: '',
    error: '',
    fromCache: false
  });

  const [followUp, setFollowUp] = React.useState('');
  const [copiedSource, setCopiedSource] = React.useState(false);
  const [copiedGoogle, setCopiedGoogle] = React.useState(false);
  const [savedHighlightToast, setSavedHighlightToast] = React.useState(false);
  const [isNativePdf, setIsNativePdf] = React.useState(false);
  const [isPdfReaderPage, setIsPdfReaderPage] = React.useState(false);
  const [hidePdfBanner, setHidePdfBanner] = React.useState(false);

  const aiPortRef = React.useRef<chrome.runtime.Port | null>(null);
  const isPinnedRef = React.useRef(isPinned);
  isPinnedRef.current = isPinned;
  const settingsRef = React.useRef(settings);
  settingsRef.current = settings;
  const aiModeRef = React.useRef(aiMode);
  aiModeRef.current = aiMode;

  React.useEffect(() => {
    const readerPage = location.pathname.endsWith('/pdf-reader.html');
    setIsPdfReaderPage(readerPage);
    if (!readerPage) {
      const nativePdf =
        document.contentType === 'application/pdf' ||
        Boolean(document.querySelector('embed[type="application/x-google-chrome-pdf"]')) ||
        /\.pdf($|\?|#)/i.test(location.href);
      setIsNativePdf(nativePdf);
    }
  }, []);

  React.useEffect(() => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
        setSettings({ ...DEFAULT_SETTINGS, ...(items as Partial<ExtensionSettings>) });
      });
      const listener = (
        changes: { [key: string]: chrome.storage.StorageChange },
        area: string
      ) => {
        if (area === 'local') {
          setSettings((prev) => {
            const next = { ...prev };
            for (const [k, v] of Object.entries(changes)) {
              (next as any)[k] = v.newValue;
            }
            return next;
          });
        }
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }
  }, []);

  const disconnectAiPort = React.useCallback(() => {
    if (aiPortRef.current) {
      try {
        aiPortRef.current.postMessage({ type: 'ABORT' });
        aiPortRef.current.disconnect();
      } catch {
        // ignore
      }
      aiPortRef.current = null;
    }
  }, []);

  const startAiStream = React.useCallback(
    (
      sel: SelectionDetails,
      targetLang: string,
      mode: AiPromptMode = aiModeRef.current,
      customQuestion: string = '',
      forceRefresh: boolean = false
    ) => {
      disconnectAiPort();
      setAiState({
        started: true,
        loading: true,
        text: '',
        model: settingsRef.current.aiModel || 'OpenAI',
        error: '',
        fromCache: false
      });

      try {
        const port = chrome.runtime.connect({ name: 'ai-translate-stream' });
        aiPortRef.current = port;

        port.onMessage.addListener((msg) => {
          if (msg.type === 'CHUNK') {
            setAiState((prev) => ({
              ...prev,
              loading: true,
              text: String(msg.fullText || '')
            }));
          } else if (msg.type === 'DONE') {
            setAiState((prev) => ({
              ...prev,
              loading: false,
              text: String(msg.fullText || prev.text),
              model: String(msg.model || prev.model),
              fromCache: Boolean(msg.fromCache)
            }));
          } else if (msg.type === 'ERROR') {
            setAiState((prev) => ({
              ...prev,
              loading: false,
              error: String(msg.error || 'Lỗi kết nối AI')
            }));
          }
        });

        port.postMessage({
          type: 'START_AI_STREAM',
          selectedText: sel.selectedText,
          contextText: sel.contextText,
          pageTitle: sel.pageTitle,
          pageUrl: sel.pageUrl,
          targetLang,
          aiMode: mode,
          followUpQuestion: customQuestion,
          forceRefresh
        });
      } catch {
        setAiState((prev) => ({
          ...prev,
          loading: false,
          error: 'Extension vừa cập nhật. Vui lòng nhấn F5 tải lại trang web.'
        }));
      }
    },
    [disconnectAiPort]
  );

  const openPanelForSelection = React.useCallback(
    (sel: SelectionDetails, overrideLang?: string, forceDunno: boolean = false) => {
      setTriggerPos(null);
      setPendingSelection(null);
      setActiveSelection(sel);
      setSavedHighlightToast(false);

      if (!activeSelection) {
        const panelWidth = Math.min(440, window.innerWidth - 24);
        let left = sel.rect.left;
        let top = sel.rect.bottom + 10;
        if (left + panelWidth > window.innerWidth - 12) {
          left = window.innerWidth - panelWidth - 12;
        }
        if (left < 12) left = 12;
        if (top + 390 > window.innerHeight - 12) {
          const above = sel.rect.top - 370;
          top = above > 12 ? above : Math.max(12, window.innerHeight - 470);
        }
        setPanelPos({ x: left, y: top });
      }

      const toLang = overrideLang || settingsRef.current.targetLang || 'vi';
      setGoogleState({ loading: true });
      setDunnoData(null);
      setDunnoIdx(0);
      setAiState({
        started: false,
        loading: false,
        text: '',
        model: settingsRef.current.aiModel || '',
        error: '',
        fromCache: false
      });

      try {
        chrome.runtime.sendMessage(
          {
            type: 'TRANSLATE_BUNDLE',
            text: sel.selectedText,
            to: toLang,
            forceDunno
          },
          (res) => {
            if (chrome.runtime.lastError || !res || !res.ok) {
              setGoogleState({
                loading: false,
                error:
                  chrome.runtime.lastError?.message ||
                  res?.error ||
                  'Không thể dịch (hãy nhấn F5 tải lại trang nếu bạn vừa reload extension).'
              });
              return;
            }

            if (res.google?.ok) {
              setGoogleState({
                loading: false,
                data: res.google.data,
                fromCache: Boolean(res.fromCache)
              });
            } else {
              setGoogleState({
                loading: false,
                error: res.google?.error || 'Lỗi Google Translate'
              });
            }

            if (res.dunno?.ok && res.dunno.data?.found) {
              setDunnoData(res.dunno.data);
              setDunnoIdx(0);
            } else {
              setDunnoData(null);
            }

            if (res.settings?.aiConfigured && res.settings?.aiAutoTrigger) {
              startAiStream(sel, toLang, aiModeRef.current);
            }
          }
        );
      } catch {
        setGoogleState({
          loading: false,
          error: 'Extension vừa cập nhật. Vui lòng nhấn F5 tải lại trang web.'
        });
      }
    },
    [activeSelection, startAiStream]
  );

  // Global document mouse & keyboard listeners
  React.useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (e.target === shadowHost || e.composedPath().includes(shadowHost)) {
        return;
      }
      setTriggerPos(null);
      setPendingSelection(null);
      if (!isPinnedRef.current) {
        disconnectAiPort();
        setActiveSelection(null);
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.target === shadowHost || e.composedPath().includes(shadowHost)) {
        return;
      }
      const clientX = e.clientX;
      const clientY = e.clientY;

      setTimeout(() => {
        const details = extractSelectionDetails();
        if (!details || !details.selectedText) return;

        const mode = settingsRef.current.triggerMode;
        if (mode === 'manual') return;

        if (mode === 'instant') {
          openPanelForSelection(details);
        } else {
          const x = Math.max(8, Math.min(window.innerWidth - 44, clientX + 8));
          const y = Math.max(8, Math.min(window.innerHeight - 44, clientY + 10));
          setPendingSelection(details);
          setTriggerPos({ x, y });
        }
      }, 20);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTriggerPos(null);
        setPendingSelection(null);
        disconnectAiPort();
        setActiveSelection(null);
        setIsPinned(false);
      }
      // Alt+Q: Open floating translation panel
      if (e.altKey && (e.key === 'q' || e.key === 'Q')) {
        const details = extractSelectionDetails();
        if (details && details.selectedText) {
          e.preventDefault();
          openPanelForSelection(details);
        }
      }
      // Alt+W: Inject inline bilingual translation below current paragraph
      if (e.altKey && (e.key === 'w' || e.key === 'W')) {
        const details = extractSelectionDetails();
        if (details && details.blockElement) {
          e.preventDefault();
          injectInlineBilingualBlock(
            details.blockElement,
            details.contextText || details.selectedText,
            settingsRef.current.targetLang || 'vi'
          );
        }
      }
    };

    const onRuntimeMessage = (
      msg: any,
      _sender: chrome.runtime.MessageSender,
      sendResponse: (res: any) => void
    ) => {
      if (msg && msg.type === 'TRIGGER_SELECTION_TRANSLATE') {
        const details = extractSelectionDetails();
        if (details && details.selectedText) {
          openPanelForSelection(details);
          sendResponse({ ok: true });
        } else if (msg.selectionText) {
          openPanelForSelection({
            selectedText: String(msg.selectionText).trim(),
            contextText: String(msg.selectionText).trim(),
            rect: {
              left: window.innerWidth / 2 - 210,
              top: 90,
              right: 300,
              bottom: 100,
              width: 100,
              height: 20
            },
            pageTitle: document.title || '',
            pageUrl: location.hostname || ''
          });
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false });
        }
      }
    };

    const onWindowMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === 'ETS_TRANSLATE_TEXT' && e.data.selectionText) {
        const txt = String(e.data.selectionText).trim();
        if (txt) {
          openPanelForSelection({
            selectedText: txt,
            contextText: txt,
            rect: {
              left: Math.max(20, window.innerWidth / 2 - 220),
              top: 80,
              right: 300,
              bottom: 90,
              width: 100,
              height: 20
            },
            pageTitle: document.title || 'PDF Document',
            pageUrl: location.hostname || 'PDF'
          });
        }
      }
    };

    const onCopy = () => {
      const isPdf =
        document.contentType === 'application/pdf' ||
        Boolean(document.querySelector('embed[type="application/x-google-chrome-pdf"]'));
      if (!isPdf) return;
      setTimeout(async () => {
        try {
          const clipText = (await navigator.clipboard.readText())?.trim();
          if (clipText && clipText.length <= 3000) {
            openPanelForSelection({
              selectedText: clipText,
              contextText: clipText,
              rect: {
                left: Math.max(20, window.innerWidth - 470),
                top: 64,
                right: window.innerWidth - 30,
                bottom: 74,
                width: 100,
                height: 20
              },
              pageTitle: document.title || 'PDF Document',
              pageUrl: location.href
            });
          }
        } catch {
          // Ignore if clipboard permission not granted yet
        }
      }, 60);
    };

    document.addEventListener('mousedown', onMouseDown, true);
    document.addEventListener('mouseup', onMouseUp, true);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('copy', onCopy, true);
    window.addEventListener('message', onWindowMessage);
    chrome.runtime?.onMessage.addListener(onRuntimeMessage);

    return () => {
      document.removeEventListener('mousedown', onMouseDown, true);
      document.removeEventListener('mouseup', onMouseUp, true);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('copy', onCopy, true);
      window.removeEventListener('message', onWindowMessage);
      chrome.runtime?.onMessage.removeListener(onRuntimeMessage);
    };
  }, [shadowHost, disconnectAiPort, openPanelForSelection]);

  const handleHeaderMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, select, input')) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const initX = panelPos.x;
    const initY = panelPos.y;

    const onMove = (mv: MouseEvent) => {
      const nextX = Math.max(6, Math.min(window.innerWidth - 100, initX + (mv.clientX - startX)));
      const nextY = Math.max(6, Math.min(window.innerHeight - 60, initY + (mv.clientY - startY)));
      setPanelPos({ x: nextX, y: nextY });
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('mouseup', onUp, true);
    };

    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('mouseup', onUp, true);
  };

  const handleSavePdfHighlight = (color: HighlightColor) => {
    if (!activeSelection) return;
    window.postMessage(
      {
        type: 'ETS_SAVE_PDF_HIGHLIGHT',
        text: activeSelection.selectedText,
        translation: googleState.data?.text || '',
        page: activeSelection.pdfPageNumber || null,
        color
      },
      '*'
    );
    setSavedHighlightToast(true);
    setTimeout(() => setSavedHighlightToast(false), 1400);
  };

  const primaryDunno = dunnoData?.entries?.[dunnoIdx] || null;
  const detectedIso = googleState.data?.from?.language?.iso || 'en';
  const dunnoCount = dunnoData?.entries?.length || 0;

  const renderHighlightedContext = () => {
    if (!activeSelection) return null;
    const ctx = activeSelection.contextText?.trim() || '';
    const sel = activeSelection.selectedText?.trim() || '';
    if (!ctx || !sel || ctx === sel) return null;

    const idx = ctx.toLowerCase().indexOf(sel.toLowerCase());
    if (idx === -1) {
      return (
        <div className="mb-2.5 rounded-md border border-zinc-200 bg-zinc-50/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-zinc-600">
          <span className="font-semibold text-zinc-700">Ngữ cảnh: </span>
          {ctx}
        </div>
      );
    }

    return (
      <div className="mb-2.5 max-h-20 overflow-y-auto rounded-md border border-zinc-200 bg-zinc-50/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-zinc-600">
        <span className="font-semibold text-zinc-700">Ngữ cảnh: </span>
        {ctx.slice(0, idx)}
        <mark className="rounded bg-amber-100 px-1 py-0.5 font-medium text-zinc-900">
          {ctx.slice(idx, idx + sel.length)}
        </mark>
        {ctx.slice(idx + sel.length)}
      </div>
    );
  };

  return (
    <>
      {/* Floating Native PDF Helper Bar */}
      {isNativePdf && !hidePdfBanner && (
        <div className="fixed top-3 right-16 z-[2147483645] flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-1.5 text-xs text-zinc-100 shadow-xl backdrop-blur-xs">
          <FileText className="h-3.5 w-3.5 text-zinc-300" />
          <span className="text-[11px] text-zinc-300">PDF: Chuột phải để dịch hoặc</span>
          <button
            type="button"
            onClick={() =>
              chrome.runtime.sendMessage({
                type: 'OPEN_PDF_READER',
                url: location.href
              })
            }
            className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-950 transition-colors hover:bg-white cursor-pointer"
          >
            Mở PDF Reader (Bôi từ dịch trực tiếp)
          </button>
          <button
            type="button"
            onClick={() => setHidePdfBanner(true)}
            className="ml-0.5 rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
            title="Ẩn thanh này"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Floating Selection Trigger Button */}
      {triggerPos && pendingSelection && (
        <button
          type="button"
          title="Dịch với Translate ETS (Alt+Q)"
          style={{ left: `${triggerPos.x}px`, top: `${triggerPos.y}px` }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            openPanelForSelection(pendingSelection);
          }}
          className="fixed z-[2147483646] flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-50 shadow-lg transition-transform hover:scale-105 hover:bg-zinc-800 active:scale-95 cursor-pointer"
        >
          <Languages className="h-4 w-4" />
        </button>
      )}

      {/* Main shadcn Floating Popover Card */}
      {activeSelection && (
        <div
          style={{ left: `${panelPos.x}px`, top: `${panelPos.y}px` }}
          className="fixed z-[2147483647] flex w-[450px] max-w-[calc(100vw-24px)] max-h-[min(570px,calc(100vh-24px))] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-950 shadow-2xl"
        >
          {/* Draggable Dark Zinc Header */}
          <div
            onMouseDown={handleHeaderMouseDown}
            className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-50 select-none cursor-move"
          >
            <div className="flex items-center gap-2">
              <div className="flex h-5 w-5 items-center justify-center rounded bg-zinc-800 text-zinc-100">
                <Languages className="h-3.5 w-3.5" />
              </div>
              <span className="text-xs font-semibold tracking-tight">Translate ETS</span>
            </div>

            <div className="flex items-center gap-1">
              {/* Inline Bilingual Paragraph Button (on normal webpages) */}
              {!isPdfReaderPage && activeSelection.blockElement && (
                <button
                  type="button"
                  title="Chèn bản dịch song ngữ ngay dưới đoạn văn này (Alt+W)"
                  onClick={() =>
                    injectInlineBilingualBlock(
                      activeSelection.blockElement,
                      activeSelection.contextText || activeSelection.selectedText,
                      settings.targetLang
                    )
                  }
                  className="mr-0.5 flex h-6 items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-1.5 text-[10px] font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  <Rows2 className="h-3 w-3" />
                  <span>Song ngữ</span>
                </button>
              )}

              <select
                value={settings.targetLang}
                onChange={(e) => {
                  const nextLang = e.target.value;
                  setSettings((s) => ({ ...s, targetLang: nextLang }));
                  chrome.storage?.local?.set({ targetLang: nextLang });
                  openPanelForSelection(activeSelection, nextLang);
                }}
                className="h-6 rounded-md border border-zinc-800 bg-zinc-900 px-2 text-[11px] font-medium text-zinc-100 outline-none hover:bg-zinc-800 cursor-pointer"
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
                <option value="ja">日本語</option>
                <option value="ko">한국어</option>
                <option value="zh-CN">中文</option>
                <option value="fr">Français</option>
                <option value="de">Deutsch</option>
              </select>

              <button
                type="button"
                title="Ghim cửa sổ"
                onClick={() => setIsPinned((p) => !p)}
                className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors cursor-pointer ${
                  isPinned
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                title="Cài đặt"
                onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS_PAGE' })}
                className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                title="Đóng (Esc)"
                onClick={() => {
                  disconnectAiPort();
                  setActiveSelection(null);
                  setIsPinned(false);
                }}
                className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Query & Phonetics Bar */}
          <div className="border-b border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="max-h-14 flex-1 overflow-y-auto text-sm font-semibold text-zinc-900 break-words">
                {activeSelection.selectedText}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => playTtsAudio(activeSelection.selectedText, detectedIso)}
                  title="Nghe phát âm"
                >
                  <Volume2 className="h-3 w-3" />
                  <span>Nghe</span>
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeSelection.selectedText);
                    setCopiedSource(true);
                    setTimeout(() => setCopiedSource(false), 1100);
                  }}
                  title="Sao chép văn bản gốc"
                >
                  {copiedSource ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </Button>
              </div>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
              {/* IPA Phonetics */}
              <div className="flex flex-wrap items-center gap-1.5">
                {primaryDunno?.pronounce?.gb && (
                  <button
                    type="button"
                    onClick={() => playTtsAudio(activeSelection.selectedText, 'en-GB')}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-100 cursor-pointer"
                  >
                    <span className="font-semibold text-zinc-900">UK</span>
                    <span className="text-zinc-500">/{primaryDunno.pronounce.gb}/</span>
                    <Volume2 className="h-2.5 w-2.5 text-zinc-400" />
                  </button>
                )}
                {primaryDunno?.pronounce?.us && (
                  <button
                    type="button"
                    onClick={() => playTtsAudio(activeSelection.selectedText, 'en-US')}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-100 cursor-pointer"
                  >
                    <span className="font-semibold text-zinc-900">US</span>
                    <span className="text-zinc-500">/{primaryDunno.pronounce.us}/</span>
                    <Volume2 className="h-2.5 w-2.5 text-zinc-400" />
                  </button>
                )}
                {!primaryDunno?.pronounce?.gb &&
                  !primaryDunno?.pronounce?.us &&
                  googleState.data?.pronunciation && (
                    <span className="text-[11px] text-zinc-500">
                      /{googleState.data.pronunciation}/
                    </span>
                  )}
              </div>

              {/* PDF Highlight Saver (Active inside PDF Reader) */}
              {isPdfReaderPage && (
                <div className="flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5">
                  <Highlighter className="h-3 w-3 text-zinc-500 mr-0.5" />
                  <span className="text-[10px] font-medium text-zinc-600 mr-1">
                    {savedHighlightToast ? 'Đã lưu Highlight!' : 'Highlight:'}
                  </span>
                  {HIGHLIGHT_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSavePdfHighlight(c.id)}
                      title={`Lưu Highlight màu ${c.label} vào sách`}
                      className={`h-3.5 w-3.5 rounded-full ${c.bg} border border-black/15 transition-transform hover:scale-125 cursor-pointer`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Filter Tabs Bar */}
          <div className="border-b border-zinc-200 bg-white px-3.5 py-1.5">
            <Tabs
              value={activeTab}
              onValueChange={(v) => {
                const nextTab = v as 'all' | 'google' | 'ai' | 'dunno';
                setActiveTab(nextTab);
                if (nextTab === 'ai' && !aiState.started && !aiState.loading) {
                  startAiStream(activeSelection, settings.targetLang, aiMode);
                }
              }}
            >
              <TabsList className="w-full justify-start">
                <TabsTrigger value="all" className="flex-1">
                  Tất cả
                </TabsTrigger>
                <TabsTrigger value="google" className="flex-1">
                  <Globe className="h-3 w-3" />
                  <span>Google</span>
                </TabsTrigger>
                <TabsTrigger value="ai" className="flex-1">
                  <Sparkles className="h-3 w-3" />
                  <span>AI Ngữ cảnh</span>
                </TabsTrigger>
                {dunnoCount > 0 && (
                  <TabsTrigger value="dunno" className="flex-1">
                    <BookOpen className="h-3 w-3" />
                    <span>Dunno</span>
                    <span className="ml-0.5 rounded bg-zinc-200/80 px-1 py-0 text-[10px] font-semibold text-zinc-700">
                      {dunnoCount}
                    </span>
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 space-y-2.5 overflow-y-auto bg-zinc-50/50 p-3">
            {/* 1. Google Translate Section */}
            {(activeTab === 'all' || activeTab === 'google') && (
              <div className="rounded-lg border border-zinc-200 bg-white shadow-2xs">
                <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 uppercase tracking-wider">
                    <Globe className="h-3 w-3 text-zinc-500" />
                    <span>
                      Google Translate ({detectedIso.toUpperCase()} →{' '}
                      {settings.targetLang.toUpperCase()})
                    </span>
                    {googleState.fromCache && (
                      <Badge variant="secondary" className="text-[9px] font-normal px-1.5 py-0">
                        Cache
                      </Badge>
                    )}
                  </div>
                  {googleState.data?.text && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          playTtsAudio(googleState.data?.text || '', settings.targetLang)
                        }
                        title="Nghe bản dịch"
                      >
                        <Volume2 className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => {
                          navigator.clipboard?.writeText(googleState.data?.text || '');
                          setCopiedGoogle(true);
                          setTimeout(() => setCopiedGoogle(false), 1100);
                        }}
                      >
                        {copiedGoogle ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedGoogle ? 'Đã chép' : 'Chép'}</span>
                      </Button>
                    </div>
                  )}
                </div>

                <div className="p-3">
                  {googleState.loading ? (
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-600" />
                      <span>Đang dịch với Google Translate API...</span>
                    </div>
                  ) : googleState.error ? (
                    <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-700">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{googleState.error}</span>
                    </div>
                  ) : (
                    <>
                      <div className="text-sm font-medium leading-relaxed text-zinc-900 whitespace-pre-wrap">
                        {googleState.data?.text}
                      </div>

                      {googleState.data?.alternatives &&
                        googleState.data.alternatives.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {googleState.data.alternatives.map((alt, i) => (
                              <Badge key={i} variant="secondary" className="font-normal">
                                {alt}
                              </Badge>
                            ))}
                          </div>
                        )}

                      {googleState.data?.dict && googleState.data.dict.length > 0 && (
                        <div className="mt-2.5 space-y-1.5 border-t border-zinc-100 pt-2">
                          {googleState.data.dict.map((d, i) => (
                            <div key={i} className="text-xs leading-relaxed text-zinc-700">
                              <Badge variant="outline" className="mr-1.5 text-[10px] font-semibold">
                                {d.pos}
                              </Badge>
                              <span>{d.terms.slice(0, 7).join(', ')}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* 2. AI Contextual Section with 4 Prompt Mode Switcher */}
            {(activeTab === 'all' || activeTab === 'ai') && (
              <div className="rounded-lg border border-zinc-200 bg-white shadow-2xs">
                <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/60 px-3 py-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-700 uppercase tracking-wider">
                    <Sparkles className="h-3 w-3 text-zinc-700" />
                    <span>AI Phân Tích</span>
                    <Badge variant="secondary" className="ml-1 text-[10px] font-normal">
                      {aiState.model || settings.aiModel || 'OpenAI'}
                    </Badge>
                    {aiState.fromCache && (
                      <Badge variant="outline" className="text-[9px] font-normal px-1.5 py-0">
                        Cache
                      </Badge>
                    )}
                  </div>
                  {aiState.started && !aiState.loading && (
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() =>
                        startAiStream(activeSelection, settings.targetLang, aiMode, '', true)
                      }
                      title="Gọi lại AI (Bỏ qua Cache)"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </Button>
                  )}
                </div>

                {/* 4 Specialized AI Prompt Mode Pills */}
                <div className="flex flex-wrap items-center gap-1 border-b border-zinc-100 bg-zinc-50/30 px-3 py-1.5">
                  {AI_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      title={m.desc}
                      onClick={() => {
                        setAiMode(m.id);
                        startAiStream(activeSelection, settings.targetLang, m.id);
                      }}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        aiMode === m.id
                          ? 'bg-zinc-900 text-zinc-50'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="p-3">
                  {renderHighlightedContext()}

                  {!aiState.started && !aiState.loading ? (
                    <Button
                      variant="default"
                      size="sm"
                      className="w-full"
                      onClick={() => startAiStream(activeSelection, settings.targetLang, aiMode)}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        Chạy AI ({AI_MODES.find((m) => m.id === aiMode)?.label || 'Ngữ cảnh'})
                      </span>
                    </Button>
                  ) : aiState.error ? (
                    <div className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{aiState.error}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() =>
                            chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS_PAGE' })
                          }
                        >
                          <Settings className="h-3 w-3" />
                          <span>Cấu hình BaseURL / API Key</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() =>
                            startAiStream(activeSelection, settings.targetLang, aiMode, '', true)
                          }
                        >
                          Thử lại
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {aiState.loading && !aiState.text && (
                        <div className="flex items-center gap-2 py-1 text-xs text-zinc-500">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-700" />
                          <span>Đang phân tích ngữ cảnh đoạn văn...</span>
                        </div>
                      )}

                      {aiState.text && <MarkdownRenderer content={aiState.text} />}

                      {aiState.loading && aiState.text && (
                        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-zinc-400">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>Đang viết...</span>
                        </div>
                      )}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!followUp.trim()) return;
                          startAiStream(
                            activeSelection,
                            settings.targetLang,
                            aiMode,
                            followUp.trim(),
                            true
                          );
                          setFollowUp('');
                        }}
                        className="mt-3 flex items-center gap-1.5 border-t border-zinc-100 pt-2.5"
                      >
                        <Input
                          value={followUp}
                          onChange={(e) => setFollowUp(e.target.value)}
                          placeholder="Hỏi thêm AI về từ hoặc câu này..."
                          className="h-7 text-xs"
                        />
                        <Button type="submit" size="xs" variant="secondary">
                          <Send className="h-3 w-3" />
                          <span>Gửi</span>
                        </Button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* 3. Dunno Dictionary Section */}
            {(activeTab === 'all' || activeTab === 'dunno') &&
              dunnoData &&
              dunnoData.entries.length > 0 &&
              primaryDunno && (
                <div className="rounded-lg border border-zinc-200 bg-white shadow-2xs">
                  <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 uppercase tracking-wider">
                      <BookOpen className="h-3 w-3 text-zinc-500" />
                      <span>Từ điển Dunno — {primaryDunno.word}</span>
                    </div>
                    {primaryDunno.level && (
                      <Badge variant="outline" className="text-[10px]">
                        Level {primaryDunno.level}
                      </Badge>
                    )}
                  </div>

                  <div className="p-3">
                    {dunnoData.entries.length > 1 && (
                      <div className="mb-2.5 flex flex-wrap gap-1 border-b border-zinc-100 pb-2">
                        {dunnoData.entries.map((ent, idx) => (
                          <button
                            key={ent.id || idx}
                            type="button"
                            onClick={() => setDunnoIdx(idx)}
                            className={`rounded-md px-2 py-0.5 text-xs font-medium transition-colors cursor-pointer ${
                              idx === dunnoIdx
                                ? 'bg-zinc-900 text-zinc-50'
                                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                            }`}
                          >
                            {ent.word}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="space-y-3">
                      {primaryDunno.meaningsGroups.map((group, gIdx) => (
                        <div key={gIdx} className="space-y-1.5">
                          {group.kind && (
                            <Badge variant="secondary" className="text-[11px] font-semibold">
                              {group.kind}
                            </Badge>
                          )}
                          <div className="space-y-2 pl-2 border-l-2 border-zinc-200">
                            {group.means.map((m, mIdx) => (
                              <div key={mIdx} className="space-y-1">
                                <div className="text-xs font-semibold text-zinc-900">
                                  • {m.mean}
                                </div>
                                {m.examples.slice(0, 3).map((ex, exIdx) => (
                                  <div key={exIdx} className="pl-2 text-[11px] leading-relaxed">
                                    <div className="italic text-zinc-700">“{ex.en}”</div>
                                    {ex.vi && <div className="text-zinc-500">→ {ex.vi}</div>}
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {(primaryDunno.synonyms.length > 0 ||
                      primaryDunno.antonyms.length > 0 ||
                      primaryDunno.wordFamily.length > 0) && (
                      <div className="mt-3 space-y-1.5 border-t border-zinc-100 pt-2.5 text-[11px]">
                        {primaryDunno.synonyms.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="mr-1 font-semibold text-zinc-500">Đồng nghĩa:</span>
                            {primaryDunno.synonyms.map((w, i) => {
                              const cleanW = w.replace(/\s*\(.*?\)\s*/g, '').trim();
                              return (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() =>
                                    openPanelForSelection(
                                      { ...activeSelection, selectedText: cleanW },
                                      settings.targetLang,
                                      true
                                    )
                                  }
                                  className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
                                >
                                  {w}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {primaryDunno.antonyms.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="mr-1 font-semibold text-zinc-500">Trái nghĩa:</span>
                            {primaryDunno.antonyms.map((w, i) => {
                              const cleanW = w.replace(/\s*\(.*?\)\s*/g, '').trim();
                              return (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() =>
                                    openPanelForSelection(
                                      { ...activeSelection, selectedText: cleanW },
                                      settings.targetLang,
                                      true
                                    )
                                  }
                                  className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
                                >
                                  {w}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {primaryDunno.wordFamily.map((wf, wfIdx) => (
                          <div key={wfIdx} className="flex flex-wrap items-center gap-1">
                            <span className="mr-1 font-semibold text-zinc-500">
                              Họ từ ({wf.label}):
                            </span>
                            {wf.words.map((w, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() =>
                                  openPanelForSelection(
                                    { ...activeSelection, selectedText: w },
                                    settings.targetLang,
                                    true
                                  )
                                }
                                className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
                              >
                                {w}
                              </button>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
          </div>
        </div>
      )}
    </>
  );
};
