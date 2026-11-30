import * as React from 'react';
import {
  Languages,
  Settings,
  KeyRound,
  Sparkles,
  Globe,
  BookOpen,
  Volume2,
  Copy,
  Check,
  Loader2,
  ChevronDown,
  ChevronUp,
  FileText
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Label } from '../components/ui/label';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import {
  getSettings,
  saveSettings,
  isAiConfigured,
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  type TriggerMode
} from '../lib/storage';
import type { GoogleTranslateResult } from '../lib/google-translate';
import type { DunnoSearchResult } from '../lib/dunno-api';

function playTts(text: string, lang: string = 'en') {
  chrome.runtime.sendMessage({ type: 'FETCH_TTS_AUDIO', text, lang }, (res) => {
    if (res?.ok && res.dataUrl) {
      new Audio(res.dataUrl).play().catch(() => {});
    }
  });
}

export const PopupApp: React.FC = () => {
  const [settings, setSettings] = React.useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [showAiDrawer, setShowAiDrawer] = React.useState(false);
  const [showContextInput, setShowContextInput] = React.useState(false);
  const [savedNotice, setSavedNotice] = React.useState(false);

  const [query, setQuery] = React.useState('');
  const [context, setContext] = React.useState('');

  const [googleRes, setGoogleRes] = React.useState<{
    loading: boolean;
    data?: GoogleTranslateResult;
    error?: string;
  } | null>(null);
  const [dunnoRes, setDunnoRes] = React.useState<DunnoSearchResult | null>(null);
  const [aiRes, setAiRes] = React.useState<{
    loading: boolean;
    text: string;
    error: string;
  } | null>(null);
  const [copied, setCopied] = React.useState(false);

  const aiPortRef = React.useRef<chrome.runtime.Port | null>(null);

  React.useEffect(() => {
    getSettings().then((s) => setSettings(s));
    return () => {
      aiPortRef.current?.disconnect();
    };
  }, []);

  const handleSaveAiQuick = async () => {
    const patch = {
      aiEnabled: true,
      aiBaseUrl: settings.aiBaseUrl.trim() || 'https://api.openai.com/v1',
      aiModel: settings.aiModel.trim() || 'gpt-4o-mini',
      aiApiKey: settings.aiApiKey.trim()
    };
    await saveSettings(patch);
    setSettings((prev) => ({ ...prev, ...patch }));
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      setShowAiDrawer(false);
    }, 800);
  };

  const runAiStream = (selectedText: string) => {
    if (aiPortRef.current) {
      try {
        aiPortRef.current.postMessage({ type: 'ABORT' });
        aiPortRef.current.disconnect();
      } catch {
        // ignore
      }
    }

    setAiRes({ loading: true, text: '', error: '' });
    const port = chrome.runtime.connect({ name: 'ai-translate-stream' });
    aiPortRef.current = port;

    port.onMessage.addListener((msg) => {
      if (msg.type === 'CHUNK' || msg.type === 'DONE') {
        setAiRes({
          loading: msg.type === 'CHUNK',
          text: String(msg.fullText || ''),
          error: ''
        });
      } else if (msg.type === 'ERROR') {
        setAiRes({
          loading: false,
          text: '',
          error: String(msg.error || 'Lỗi kết nối AI')
        });
        if (msg.code === 'AI_NOT_CONFIGURED') {
          setShowAiDrawer(true);
        }
      }
    });

    port.postMessage({
      type: 'START_AI_STREAM',
      selectedText,
      contextText: context.trim() || selectedText,
      pageTitle: 'Popup Tra Nhanh',
      pageUrl: '',
      targetLang: settings.targetLang
    });
  };

  const handleTranslate = (withAi: boolean) => {
    const clean = query.trim();
    if (!clean) return;

    setGoogleRes({ loading: true });
    setDunnoRes(null);
    if (!withAi) setAiRes(null);

    chrome.runtime.sendMessage(
      {
        type: 'TRANSLATE_BUNDLE',
        text: clean,
        to: settings.targetLang
      },
      (res) => {
        if (!res || !res.ok) {
          setGoogleRes({
            loading: false,
            error: res?.error || 'Không thể dịch văn bản'
          });
          return;
        }

        if (res.google?.ok) {
          setGoogleRes({ loading: false, data: res.google.data });
        } else {
          setGoogleRes({
            loading: false,
            error: res.google?.error || 'Lỗi Google Translate'
          });
        }

        if (res.dunno?.ok && res.dunno.data?.found) {
          setDunnoRes(res.dunno.data);
        }

        if (withAi) {
          runAiStream(clean);
        }
      }
    );
  };

  const aiReady = isAiConfigured(settings);
  const primaryDunno = dunnoRes?.entries?.[0] || null;

  return (
    <div className="flex w-[420px] min-h-[450px] max-h-[600px] flex-col bg-zinc-50 text-zinc-950">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-zinc-50">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-800 text-zinc-100">
            <Languages className="h-4 w-4" />
          </div>
          <div>
            <div className="text-xs font-semibold leading-tight">Translate ETS</div>
            <div className="text-[10px] text-zinc-400">
              {aiReady ? `AI: ${settings.aiModel}` : 'Google + Dunno Dictionary'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="xs"
            onClick={() => {
              chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
                const tabUrl = tabs?.[0]?.url || '';
                chrome.runtime.sendMessage({
                  type: 'OPEN_PDF_READER',
                  url: tabUrl
                });
              });
            }}
            className="bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
            title="Mở Thư viện Sách & Trình đọc bôi dịch PDF"
          >
            <FileText className="h-3 w-3" />
            <span>Thư viện PDF</span>
          </Button>
          <Button
            variant="secondary"
            size="xs"
            onClick={() => setShowAiDrawer((v) => !v)}
            className="bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
          >
            <KeyRound className="h-3 w-3" />
            <span>AI Key</span>
          </Button>
          <Button
            variant="secondary"
            size="xs"
            onClick={() => chrome.runtime.openOptionsPage()}
            className="bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
            title="Mở toàn bộ Cài đặt"
          >
            <Settings className="h-3.5 w-3.5" />
          </Button>
        </div>
      </header>

      {/* Collapsible Quick AI Config Drawer */}
      {showAiDrawer && (
        <div className="border-b border-zinc-200 bg-white p-3 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-800">
              Cấu hình nhanh OpenAI-Compatible
            </span>
            {savedNotice && (
              <Badge variant="emerald" className="text-[10px]">
                Đã lưu
              </Badge>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Base URL</Label>
            <Input
              value={settings.aiBaseUrl}
              onChange={(e) => setSettings({ ...settings, aiBaseUrl: e.target.value })}
              placeholder="https://api.openai.com/v1"
              className="h-7"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-[11px]">Model</Label>
              <Input
                value={settings.aiModel}
                onChange={(e) => setSettings({ ...settings, aiModel: e.target.value })}
                placeholder="gpt-4o-mini"
                className="h-7"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">API Key</Label>
              <Input
                type="password"
                value={settings.aiApiKey}
                onChange={(e) => setSettings({ ...settings, aiApiKey: e.target.value })}
                placeholder="sk-..."
                className="h-7"
              />
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <Button size="xs" onClick={handleSaveAiQuick}>
              Lưu cấu hình AI
            </Button>
          </div>
        </div>
      )}

      {/* Quick Mode & Target Language Bar */}
      <div className="flex items-center justify-between border-b border-zinc-200 bg-white px-3.5 py-2 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-zinc-500">Khi bôi từ:</span>
          <select
            value={settings.triggerMode}
            onChange={(e) => {
              const mode = e.target.value as TriggerMode;
              setSettings({ ...settings, triggerMode: mode });
              saveSettings({ triggerMode: mode });
            }}
            className="h-6 rounded border border-zinc-200 bg-zinc-50 px-1.5 text-xs font-medium text-zinc-800 outline-none"
          >
            <option value="icon">Hiện icon nổi</option>
            <option value="instant">Dịch ngay</option>
            <option value="manual">Phím tắt Alt+Q</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-zinc-500">Đích:</span>
          <select
            value={settings.targetLang}
            onChange={(e) => {
              const lang = e.target.value;
              setSettings({ ...settings, targetLang: lang });
              saveSettings({ targetLang: lang });
            }}
            className="h-6 rounded border border-zinc-200 bg-zinc-50 px-1.5 text-xs font-medium text-zinc-800 outline-none"
          >
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
            <option value="ja">日本語</option>
            <option value="ko">한국어</option>
            <option value="zh-CN">中文</option>
            <option value="fr">Français</option>
          </select>
        </div>
      </div>

      {/* Input Area */}
      <div className="border-b border-zinc-200 bg-white p-3.5 space-y-2">
        <Textarea
          rows={2}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleTranslate(aiReady && settings.aiAutoTrigger);
            }
          }}
          placeholder="Nhập từ đơn (tra Dunno) hoặc câu cần dịch (Enter)..."
          autoFocus
        />

        <div>
          <button
            type="button"
            onClick={() => setShowContextInput((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-800 cursor-pointer"
          >
            {showContextInput ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
            <span>Thêm câu ngữ cảnh cho AI (tùy chọn)</span>
          </button>
          {showContextInput && (
            <Textarea
              rows={2}
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="Dán đoạn văn chứa từ trên để AI dịch theo ngữ cảnh..."
              className="mt-1.5"
            />
          )}
        </div>

        <div className="flex gap-2 pt-0.5">
          <Button
            variant="default"
            size="sm"
            className="flex-1"
            onClick={() => handleTranslate(false)}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Dịch (Google + Dunno)</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={() => handleTranslate(true)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Dịch AI Ngữ cảnh</span>
          </Button>
        </div>
      </div>

      {/* Results Area */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {!googleRes && !aiRes && !dunnoRes && (
          <div className="rounded-lg border border-dashed border-zinc-200 bg-white p-3.5 text-xs leading-relaxed text-zinc-500">
            Bôi đen bất kỳ từ hoặc đoạn văn nào trên trang web để mở bảng dịch nổi kèm ngữ cảnh tự động, hoặc nhập từ vào ô trên để tra cứu nhanh.
          </div>
        )}

        {/* Google Translate Card */}
        {googleRes && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-zinc-100 py-2 px-3">
              <CardTitle className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
                <Globe className="h-3 w-3" />
                <span>Google Translate</span>
              </CardTitle>
              {googleRes.data?.text && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => playTts(query, googleRes.data?.from?.language?.iso || 'en')}
                  >
                    <Volume2 className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      navigator.clipboard?.writeText(googleRes.data?.text || '');
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1000);
                    }}
                  >
                    {copied ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="p-3">
              {googleRes.loading ? (
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Đang dịch...</span>
                </div>
              ) : googleRes.error ? (
                <div className="text-xs text-red-600">{googleRes.error}</div>
              ) : (
                <>
                  <div className="text-sm font-semibold text-zinc-900">
                    {googleRes.data?.text}
                  </div>
                  {googleRes.data?.dict && googleRes.data.dict.length > 0 && (
                    <div className="mt-2 space-y-1 border-t border-zinc-100 pt-2 text-xs text-zinc-600">
                      {googleRes.data.dict.map((d, i) => (
                        <div key={i}>
                          <Badge variant="outline" className="mr-1.5 text-[10px]">
                            {d.pos}
                          </Badge>
                          <span>{d.terms.slice(0, 6).join(', ')}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* AI Context Card */}
        {aiRes && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-zinc-100 bg-zinc-50/60 py-2 px-3">
              <CardTitle className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-700">
                <Sparkles className="h-3 w-3" />
                <span>AI Ngữ Cảnh ({settings.aiModel})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3">
              {aiRes.loading && !aiRes.text ? (
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Đang phân tích ngữ cảnh...</span>
                </div>
              ) : aiRes.error ? (
                <div className="text-xs text-red-600">{aiRes.error}</div>
              ) : (
                <MarkdownRenderer content={aiRes.text} />
              )}
            </CardContent>
          </Card>
        )}

        {/* Dunno Dictionary Card */}
        {primaryDunno && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-zinc-100 py-2 px-3">
              <CardTitle className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
                <BookOpen className="h-3 w-3" />
                <span>Từ điển Dunno — {primaryDunno.word}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 space-y-2.5">
              {(primaryDunno.pronounce?.gb || primaryDunno.pronounce?.us) && (
                <div className="flex flex-wrap gap-1.5">
                  {primaryDunno.pronounce.gb && (
                    <Badge
                      variant="outline"
                      className="cursor-pointer"
                      onClick={() => playTts(primaryDunno.word, 'en-GB')}
                    >
                      <strong>UK</strong> /{primaryDunno.pronounce.gb}/
                      <Volume2 className="ml-1 h-2.5 w-2.5" />
                    </Badge>
                  )}
                  {primaryDunno.pronounce.us && (
                    <Badge
                      variant="outline"
                      className="cursor-pointer"
                      onClick={() => playTts(primaryDunno.word, 'en-US')}
                    >
                      <strong>US</strong> /{primaryDunno.pronounce.us}/
                      <Volume2 className="ml-1 h-2.5 w-2.5" />
                    </Badge>
                  )}
                </div>
              )}

              {primaryDunno.meaningsGroups.map((g, i) => (
                <div key={i} className="space-y-1">
                  {g.kind && (
                    <Badge variant="secondary" className="text-[10px]">
                      {g.kind}
                    </Badge>
                  )}
                  <div className="space-y-1.5 pl-2 border-l-2 border-zinc-200">
                    {g.means.map((m, j) => (
                      <div key={j} className="text-xs">
                        <div className="font-semibold text-zinc-900">• {m.mean}</div>
                        {m.examples.slice(0, 2).map((ex, k) => (
                          <div key={k} className="pl-2 text-[11px] text-zinc-500">
                            <div className="italic text-zinc-700">“{ex.en}”</div>
                            {ex.vi && <div>→ {ex.vi}</div>}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};
