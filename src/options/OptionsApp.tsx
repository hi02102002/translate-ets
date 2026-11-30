import * as React from 'react';
import {
  Languages,
  Sparkles,
  BookOpen,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  Save,
  Zap
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Switch } from '../components/ui/switch';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Separator } from '../components/ui/separator';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '../components/ui/card';
import {
  getSettings,
  saveSettings,
  DEFAULT_SETTINGS,
  DEFAULT_SYSTEM_PROMPT,
  type ExtensionSettings,
  type TriggerMode
} from '../lib/storage';

const AI_PRESETS = [
  { label: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  {
    label: 'OpenRouter',
    url: 'https://openrouter.ai/api/v1',
    model: 'google/gemini-2.0-flash-001'
  },
  {
    label: 'Google Gemini',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.0-flash'
  },
  {
    label: 'Groq',
    url: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile'
  },
  {
    label: 'DeepSeek',
    url: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat'
  },
  {
    label: 'Ollama (Local)',
    url: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b'
  }
];

export const OptionsApp: React.FC = () => {
  const [settings, setSettings] = React.useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [showApiKey, setShowApiKey] = React.useState(false);
  const [savedToast, setSavedToast] = React.useState(false);

  const [fetchingModels, setFetchingModels] = React.useState(false);
  const [fetchedModels, setFetchedModels] = React.useState<string[]>([]);

  const [testingAi, setTestingAi] = React.useState(false);
  const [testResult, setTestResult] = React.useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  React.useEffect(() => {
    getSettings().then((s) => setSettings(s));
  }, []);

  const persist = async (next: ExtensionSettings) => {
    setSettings(next);
    await saveSettings(next);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1600);
  };

  const handleFetchModels = () => {
    setFetchingModels(true);
    setTestResult(null);
    chrome.runtime.sendMessage(
      {
        type: 'FETCH_AI_MODELS',
        baseUrl: settings.aiBaseUrl,
        apiKey: settings.aiApiKey
      },
      (res) => {
        setFetchingModels(false);
        if (!res || !res.ok) {
          setTestResult({
            ok: false,
            message: res?.error || 'Không thể tải danh sách model từ endpoint này.'
          });
          return;
        }
        const models: string[] = res.models || [];
        setFetchedModels(models);
        setTestResult({
          ok: true,
          message:
            models.length > 0
              ? `Đã tải ${models.length} models từ endpoint.`
              : 'Endpoint không trả về danh sách model (bạn có thể tự nhập tên model).'
        });
      }
    );
  };

  const handleTestConnection = async () => {
    await persist(settings);
    setTestingAi(true);
    setTestResult(null);
    chrome.runtime.sendMessage(
      {
        type: 'TEST_AI_CONNECTION',
        baseUrl: settings.aiBaseUrl,
        apiKey: settings.aiApiKey,
        model: settings.aiModel
      },
      (res) => {
        setTestingAi(false);
        if (!res || !res.ok) {
          setTestResult({
            ok: false,
            message: `Lỗi kết nối: ${res?.error || 'Không thể kết nối tới endpoint'}`
          });
          return;
        }
        setTestResult({
          ok: true,
          message: `Kết nối thành công (${res.model}): "${res.reply}"`
        });
      }
    );
  };

  return (
    <div className="min-h-screen bg-zinc-50/70 py-8 px-4 text-zinc-950">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-white px-6 py-4 shadow-2xs">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-950 text-zinc-50">
              <Languages className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-zinc-900">
                Translate ETS
              </h1>
              <p className="text-xs text-zinc-500">
                Google Translate API, Từ điển Dunno & AI Dịch theo ngữ cảnh (OpenAI-Compatible)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {savedToast && (
              <Badge variant="emerald" className="px-2.5 py-1 text-xs">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Đã lưu cài đặt</span>
              </Badge>
            )}
            <Button onClick={() => persist(settings)} size="default">
              <Save className="h-3.5 w-3.5" />
              <span>Lưu cài đặt</span>
            </Button>
          </div>
        </header>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 7 Cols: OpenAI-Compatible AI Config */}
          <div className="lg:col-span-7 space-y-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-zinc-100 pb-3.5">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Sparkles className="h-4 w-4 text-zinc-700" />
                    <span>Cấu hình AI Dịch Ngữ Cảnh (OpenAI-Compatible)</span>
                  </CardTitle>
                  <CardDescription>
                    Hỗ trợ mọi dịch vụ chuẩn OpenAI API (<code>/v1/chat/completions</code>)
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor="ai-enabled-switch" className="text-xs text-zinc-600">
                    Bật AI
                  </Label>
                  <Switch
                    id="ai-enabled-switch"
                    checked={settings.aiEnabled}
                    onCheckedChange={(checked) => persist({ ...settings, aiEnabled: checked })}
                  />
                </div>
              </CardHeader>

              <CardContent className="pt-4 space-y-4">
                {/* Quick Presets */}
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-zinc-500">Mẫu cấu hình nhanh</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {AI_PRESETS.map((p) => (
                      <Button
                        key={p.label}
                        variant="outline"
                        size="xs"
                        onClick={() =>
                          persist({
                            ...settings,
                            aiBaseUrl: p.url,
                            aiModel: p.model
                          })
                        }
                      >
                        {p.label}
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Base URL */}
                <div className="space-y-1.5">
                  <Label htmlFor="ai-base-url">Base URL</Label>
                  <Input
                    id="ai-base-url"
                    type="url"
                    value={settings.aiBaseUrl}
                    onChange={(e) => setSettings({ ...settings, aiBaseUrl: e.target.value })}
                    onBlur={() => persist(settings)}
                    placeholder="https://api.openai.com/v1"
                  />
                  <p className="text-[11px] text-zinc-500">
                    Nhập dạng <code>https://api.openai.com/v1</code> hoặc đường dẫn đầy đủ tới{' '}
                    <code>/chat/completions</code>.
                  </p>
                </div>

                {/* API Key */}
                <div className="space-y-1.5">
                  <Label htmlFor="ai-api-key">API Key</Label>
                  <div className="flex gap-2">
                    <Input
                      id="ai-api-key"
                      type={showApiKey ? 'text' : 'password'}
                      value={settings.aiApiKey}
                      onChange={(e) => setSettings({ ...settings, aiApiKey: e.target.value })}
                      onBlur={() => persist(settings)}
                      placeholder="sk-..."
                    />
                    <Button
                      variant="outline"
                      size="default"
                      onClick={() => setShowApiKey((v) => !v)}
                    >
                      {showApiKey ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      <span>{showApiKey ? 'Ẩn' : 'Hiện'}</span>
                    </Button>
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    Lưu cục bộ trong <code>chrome.storage.local</code> trên máy của bạn (không bắt buộc nếu dùng Ollama local).
                  </p>
                </div>

                {/* Model & Temperature */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label htmlFor="ai-model">Model ID</Label>
                    <div className="flex gap-2">
                      <Input
                        id="ai-model"
                        value={settings.aiModel}
                        onChange={(e) => setSettings({ ...settings, aiModel: e.target.value })}
                        onBlur={() => persist(settings)}
                        placeholder="gpt-4o-mini"
                      />
                      <Button
                        variant="outline"
                        size="default"
                        onClick={handleFetchModels}
                        disabled={fetchingModels}
                      >
                        {fetchingModels ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>Tải Models</span>
                      </Button>
                    </div>

                    {fetchedModels.length > 0 && (
                      <select
                        value={settings.aiModel}
                        onChange={(e) => {
                          if (e.target.value) {
                            persist({ ...settings, aiModel: e.target.value });
                          }
                        }}
                        className="mt-1.5 h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs text-zinc-800 outline-none"
                      >
                        <option value="">
                          -- Chọn từ {fetchedModels.length} models tải được --
                        </option>
                        {fetchedModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ai-temp">
                      Temperature: <span className="font-semibold">{settings.aiTemperature}</span>
                    </Label>
                    <input
                      id="ai-temp"
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={settings.aiTemperature}
                      onChange={(e) =>
                        persist({ ...settings, aiTemperature: Number(e.target.value) })
                      }
                      className="mt-2 w-full accent-zinc-900 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Auto-trigger AI Switch */}
                <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/60 p-3">
                  <div className="space-y-0.5 pr-4">
                    <Label className="text-xs font-semibold">
                      Tự động chạy AI dịch ngữ cảnh khi mở bảng dịch
                    </Label>
                    <p className="text-[11px] text-zinc-500">
                      Tắt tùy chọn này nếu bạn chỉ muốn gọi AI khi bấm vào tab/nút "AI Ngữ cảnh".
                    </p>
                  </div>
                  <Switch
                    checked={settings.aiAutoTrigger}
                    onCheckedChange={(checked) =>
                      persist({ ...settings, aiAutoTrigger: checked })
                    }
                  />
                </div>

                {/* System Prompt */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="ai-sys-prompt">System Prompt</Label>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() =>
                        persist({ ...settings, aiSystemPrompt: DEFAULT_SYSTEM_PROMPT })
                      }
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Khôi phục mặc định</span>
                    </Button>
                  </div>
                  <Textarea
                    id="ai-sys-prompt"
                    rows={6}
                    value={settings.aiSystemPrompt}
                    onChange={(e) =>
                      setSettings({ ...settings, aiSystemPrompt: e.target.value })
                    }
                    onBlur={() => persist(settings)}
                  />
                </div>

                {/* Test Connection */}
                <div className="pt-1 space-y-2.5">
                  <Button
                    variant="secondary"
                    onClick={handleTestConnection}
                    disabled={testingAi}
                  >
                    {testingAi ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Zap className="h-3.5 w-3.5" />
                    )}
                    <span>Test kết nối AI</span>
                  </Button>

                  {testResult && (
                    <div
                      className={`flex items-start gap-2 rounded-md border p-2.5 text-xs ${
                        testResult.ok
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {testResult.ok ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{testResult.message}</span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right 5 Cols: General, Selection Trigger & Dunno Dictionary */}
          <div className="lg:col-span-5 space-y-6">
            <Card>
              <CardHeader className="border-b border-zinc-100 pb-3.5">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <BookOpen className="h-4 w-4 text-zinc-700" />
                  <span>Bôi Từ, Google Translate & Từ điển Dunno</span>
                </CardTitle>
                <CardDescription>
                  Tùy chỉnh cách kích hoạt bảng dịch khi đọc web
                </CardDescription>
              </CardHeader>

              <CardContent className="pt-4 space-y-4">
                {/* Target Language */}
                <div className="space-y-1.5">
                  <Label htmlFor="target-lang">Ngôn ngữ đích mặc định</Label>
                  <select
                    id="target-lang"
                    value={settings.targetLang}
                    onChange={(e) => persist({ ...settings, targetLang: e.target.value })}
                    className="flex h-8 w-full rounded-md border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900 shadow-2xs outline-none focus:ring-1 focus:ring-zinc-950"
                  >
                    <option value="vi">Tiếng Việt (vi)</option>
                    <option value="en">English (en)</option>
                    <option value="ja">日本語 - Tiếng Nhật (ja)</option>
                    <option value="ko">한국어 - Tiếng Hàn (ko)</option>
                    <option value="zh-CN">中文 (简体) - Tiếng Trung Giản Thể</option>
                    <option value="zh-TW">中文 (繁體) - Tiếng Trung Phồn Thể</option>
                    <option value="fr">Français - Tiếng Pháp (fr)</option>
                    <option value="de">Deutsch - Tiếng Đức (de)</option>
                  </select>
                </div>

                {/* Trigger Mode */}
                <div className="space-y-1.5">
                  <Label htmlFor="trigger-mode">Hành vi khi bôi đen văn bản trên trang</Label>
                  <select
                    id="trigger-mode"
                    value={settings.triggerMode}
                    onChange={(e) =>
                      persist({ ...settings, triggerMode: e.target.value as TriggerMode })
                    }
                    className="flex h-8 w-full rounded-md border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900 shadow-2xs outline-none focus:ring-1 focus:ring-zinc-950"
                  >
                    <option value="icon">Hiện icon nổi cạnh từ bôi đen (Khuyên dùng)</option>
                    <option value="instant">Mở bảng dịch ngay khi thả chuột</option>
                    <option value="manual">Chỉ mở bằng phím tắt (Alt+Q) / Chuột phải</option>
                  </select>
                </div>

                <Separator />

                {/* Dunno Dictionary */}
                <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/60 p-3">
                  <div className="space-y-0.5 pr-4">
                    <Label className="text-xs font-semibold">
                      Tự động tra Từ điển Dunno cho từ đơn
                    </Label>
                    <p className="text-[11px] text-zinc-500">
                      Lấy IPA Anh-Anh / Anh-Mỹ, từ loại, ví dụ song ngữ và từ đồng nghĩa từ{' '}
                      <code>api.dunno.ai</code>.
                    </p>
                  </div>
                  <Switch
                    checked={settings.enableDunno}
                    onCheckedChange={(checked) =>
                      persist({ ...settings, enableDunno: checked })
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="dunno-max-words">
                    Số từ tối đa để kích hoạt tra từ điển Dunno
                  </Label>
                  <Input
                    id="dunno-max-words"
                    type="number"
                    min={1}
                    max={6}
                    value={settings.dunnoMaxWords}
                    onChange={(e) =>
                      persist({
                        ...settings,
                        dunnoMaxWords: Math.max(1, Math.min(6, Number(e.target.value) || 3))
                      })
                    }
                  />
                  <p className="text-[11px] text-zinc-500">
                    Mặc định: 3 từ. Đoạn văn dài hơn sẽ chỉ gọi Google Translate và AI Ngữ cảnh.
                  </p>
                </div>

                <Separator />

                {/* Shortcuts & Usage Guide */}
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-zinc-800">Hướng dẫn nhanh</div>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-zinc-600 leading-relaxed">
                    <li>
                      Bôi đen từ hoặc câu trên web rồi bấm vào icon nổi hoặc tổ hợp phím{' '}
                      <code className="rounded border border-zinc-200 bg-white px-1 py-0.5 font-mono text-[11px]">
                        Alt + Q
                      </code>
                      .
                    </li>
                    <li>
                      Extension tự động trích xuất đoạn văn xung quanh từ được bôi đen và tiêu đề trang web để AI dịch đúng chuyên ngành/ngữ cảnh.
                    </li>
                    <li>
                      Bấm vào bất kỳ thẻ từ đồng nghĩa / họ từ nào trong mục <strong>Dunno</strong> để tra cứu nối tiếp.
                    </li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};
