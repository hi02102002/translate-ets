import * as React from 'react';
import { VList, type VListHandle } from 'virtua';
import {
  getDocument,
  GlobalWorkerOptions,
  TextLayer,
  setLayerDimensions,
  VerbosityLevel,
  type PDFDocumentProxy,
  type PDFPageProxy
} from 'pdfjs-dist';
import {
  Languages,
  Upload,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  FileText,
  Settings,
  Loader2,
  AlertCircle,
  ExternalLink,
  Library,
  BookOpen,
  Trash2,
  Bookmark,
  BookmarkCheck,
  Search,
  Clock,
  Pencil,
  Check,
  X,
  Plus,
  ListTree,
  PanelLeftClose,
  PanelLeftOpen,
  Keyboard,
  Sun,
  Moon,
  Sunset,
  Highlighter
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Card, CardContent } from '../components/ui/card';
import {
  listBooks,
  getBookMeta,
  getBookBytes,
  saveBookToLibrary,
  updateBookMeta,
  deleteBookFromLibrary,
  formatFileSize,
  type BookMeta,
  type BookHighlight,
  type HighlightColor
} from '../lib/pdf-library';

GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', window.location.href).toString();
const PDF_WASM_URL = new URL('./wasm/', window.location.href).toString();
const PDF_FONTS_URL = new URL('./standard_fonts/', window.location.href).toString();

function openPdfDocument(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  return getDocument({
    data,
    wasmUrl: PDF_WASM_URL,
    standardFontDataUrl: PDF_FONTS_URL,
    verbosity: VerbosityLevel.ERRORS
  }).promise;
}

export type PdfReadingTheme = 'light' | 'sepia' | 'dark';

export interface TocItem {
  id: string;
  title: string;
  pageNumber: number | null;
  items: TocItem[];
}

export interface FlattenedTocRow {
  item: TocItem;
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
}

export interface PdfSearchMatch {
  id: string;
  page: number;
  snippetBefore: string;
  matchText: string;
  snippetAfter: string;
}

const HIGHLIGHT_BADGE_STYLES: Record<HighlightColor, string> = {
  amber: 'border-amber-300 bg-amber-50 text-amber-950',
  emerald: 'border-emerald-300 bg-emerald-50 text-emerald-950',
  sky: 'border-sky-300 bg-sky-50 text-sky-950',
  rose: 'border-rose-300 bg-rose-50 text-rose-950'
};

const HIGHLIGHT_DOT_STYLES: Record<HighlightColor, string> = {
  amber: 'bg-amber-400',
  emerald: 'bg-emerald-400',
  sky: 'bg-sky-400',
  rose: 'bg-rose-400'
};

async function resolveDestToPageNumber(
  doc: PDFDocumentProxy,
  dest: string | Array<any> | null
): Promise<number | null> {
  if (!dest) return null;
  try {
    let explicitDest: Array<any> | null = null;
    if (typeof dest === 'string') {
      explicitDest = await doc.getDestination(dest);
    } else if (Array.isArray(dest)) {
      explicitDest = dest;
    }
    if (!explicitDest || explicitDest.length === 0) return null;

    const ref = explicitDest[0];
    if (typeof ref === 'number') {
      return ref + 1;
    }
    if (ref && typeof ref === 'object') {
      const pageIndex = await doc.getPageIndex(ref);
      return pageIndex + 1;
    }
    return null;
  } catch {
    return null;
  }
}

async function extractPdfOutlineTree(doc: PDFDocumentProxy): Promise<TocItem[]> {
  try {
    const rawOutline = await doc.getOutline();
    if (!Array.isArray(rawOutline) || rawOutline.length === 0) return [];

    const mapNodes = async (nodes: any[], prefix: string): Promise<TocItem[]> => {
      return Promise.all(
        nodes.map(async (node, idx) => {
          const id = `${prefix}_${idx}`;
          const pageNumber = await resolveDestToPageNumber(doc, node.dest);
          const children =
            Array.isArray(node.items) && node.items.length > 0
              ? await mapNodes(node.items, id)
              : [];
          return {
            id,
            title: String(node.title || 'Mục không tên').trim(),
            pageNumber,
            items: children
          };
        })
      );
    };

    return await mapNodes(rawOutline, 'toc');
  } catch {
    return [];
  }
}

function flattenAllToc(items: TocItem[], out: TocItem[] = []): TocItem[] {
  for (const item of items) {
    out.push(item);
    if (item.items.length > 0) {
      flattenAllToc(item.items, out);
    }
  }
  return out;
}

function findAncestorIds(
  items: TocItem[],
  targetId: string,
  path: string[] = []
): string[] | null {
  for (const item of items) {
    if (item.id === targetId) return path;
    if (item.items.length > 0) {
      const found = findAncestorIds(item.items, targetId, [...path, item.id]);
      if (found) return found;
    }
  }
  return null;
}

function resolveActiveTocId(
  flatList: TocItem[],
  currentPage: number,
  userSelectedTocId: string | null
): string | null {
  if (flatList.length === 0) return null;

  if (userSelectedTocId) {
    const clicked = flatList.find((item) => item.id === userSelectedTocId);
    if (clicked && clicked.pageNumber === currentPage) {
      return clicked.id;
    }
  }

  const exactMatches = flatList.filter((item) => item.pageNumber === currentPage);
  if (exactMatches.length > 0) {
    return exactMatches[0].id;
  }

  let candidate: TocItem | null = null;
  for (const item of flatList) {
    if (item.pageNumber !== null && item.pageNumber <= currentPage) {
      candidate = item;
    }
  }

  return candidate ? candidate.id : flatList[0]?.id || null;
}

function buildVisibleTocRows(
  items: TocItem[],
  expandedIds: Set<string>,
  searchFilter: string,
  depth = 0,
  out: FlattenedTocRow[] = []
): FlattenedTocRow[] {
  const q = searchFilter.toLowerCase();

  const matchesTree = (node: TocItem): boolean => {
    if (!q) return true;
    if (node.title.toLowerCase().includes(q)) return true;
    return node.items.some(matchesTree);
  };

  for (const item of items) {
    if (!matchesTree(item)) continue;
    const hasChildren = item.items.length > 0;
    const isExpanded = Boolean(q) || expandedIds.has(item.id);
    out.push({
      item,
      depth,
      hasChildren,
      isExpanded
    });
    if (hasChildren && isExpanded) {
      buildVisibleTocRows(item.items, expandedIds, searchFilter, depth + 1, out);
    }
  }

  return out;
}

async function generateCoverThumbnail(doc: PDFDocumentProxy): Promise<string> {
  try {
    const page = await doc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = 280;
    const scale = targetWidth / baseViewport.width;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas,
      canvasContext: ctx,
      viewport
    }).promise;

    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    return '';
  }
}

function makeBookId(fileName: string, fileSize: number): string {
  const clean = fileName.toLowerCase().replace(/[^a-z0-9._-]/g, '_');
  return `book_${clean}_${fileSize}`;
}

function formatRelativeTime(ts: number): string {
  if (!ts) return '';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay} ngày trước`;
  return new Date(ts).toLocaleDateString('vi-VN');
}

interface PdfPageProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  width: number;
  height: number;
  highlightCount: number;
}

const PdfPageView: React.FC<PdfPageProps> = React.memo(
  ({ pdfDoc, pageNumber, scale, width, height, highlightCount }) => {
    const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
    const textLayerRef = React.useRef<HTMLDivElement | null>(null);

    React.useEffect(() => {
      let cancelled = false;
      let renderTask: any = null;
      let textLayerInstance: TextLayer | null = null;
      let textLayerTimer: number | null = null;

      const canvasTimer = window.setTimeout(async () => {
        try {
          const page: PDFPageProxy = await pdfDoc.getPage(pageNumber);
          if (cancelled) return;

          const viewport = page.getViewport({ scale });
          const canvas = canvasRef.current;
          const textLayerDiv = textLayerRef.current;
          if (!canvas || !textLayerDiv) return;

          textLayerDiv.innerHTML = '';

          const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;

          const ctx = canvas.getContext('2d', { alpha: false });
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            renderTask = page.render({
              canvas,
              canvasContext: ctx,
              viewport,
              transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined
            });
            await renderTask.promise;
          }
          if (cancelled) return;

          textLayerTimer = window.setTimeout(async () => {
            if (cancelled || !textLayerRef.current) return;
            try {
              const container = textLayerRef.current;
              container.innerHTML = '';
              container.style.setProperty('--total-scale-factor', String(viewport.scale));
              setLayerDimensions(container, viewport);

              const textContent = await page.getTextContent();
              if (cancelled) return;

              textLayerInstance = new TextLayer({
                textContentSource: textContent,
                container,
                viewport
              });
              await textLayerInstance.render();
            } catch {
              // ignore cancelled textLayer
            }
          }, 60);
        } catch {
          // Ignore cancelled render
        }
      }, 45);

      return () => {
        cancelled = true;
        window.clearTimeout(canvasTimer);
        if (textLayerTimer !== null) window.clearTimeout(textLayerTimer);
        try {
          renderTask?.cancel();
          textLayerInstance?.cancel();
        } catch {
          // ignore
        }
      };
    }, [pdfDoc, pageNumber, scale]);

    return (
      <div className="py-2.5 flex justify-center">
        <div
          id={`pdf-page-${pageNumber}`}
          data-page-number={pageNumber}
          style={{ width: `${width}px`, height: `${height}px` }}
          className="pdf-page-container !mb-0"
        >
          <canvas ref={canvasRef} />
          <article ref={textLayerRef} className="textLayer" />
          <div className="pointer-events-none absolute right-2.5 bottom-2 flex items-center gap-1.5">
            {highlightCount > 0 && (
              <span className="rounded bg-amber-400/90 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-950 shadow-2xs">
                {highlightCount} Highlight
              </span>
            )}
            <span className="rounded bg-zinc-900/65 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
              Trang {pageNumber}
            </span>
          </div>
        </div>
      </div>
    );
  }
);
PdfPageView.displayName = 'PdfPageView';

interface TocRowItemProps {
  row: FlattenedTocRow;
  isActive: boolean;
  isAncestor: boolean;
  onToggleExpand: (id: string) => void;
  onSelectToc: (item: TocItem) => void;
}

const TocRowItem: React.FC<TocRowItemProps> = React.memo(
  ({ row, isActive, isAncestor, onToggleExpand, onSelectToc }) => {
    const { item, depth, hasChildren, isExpanded } = row;
    return (
      <div
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        className={`group mb-0.5 flex h-7 items-center justify-between gap-1.5 rounded-md pr-2 text-xs transition-colors duration-75 ${
          isActive
            ? 'bg-zinc-900 font-semibold text-zinc-50'
            : isAncestor
              ? 'bg-zinc-100 font-semibold text-zinc-900'
              : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(item.id);
              }}
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded cursor-pointer ${
                isActive
                  ? 'text-zinc-300 hover:text-white'
                  : 'text-zinc-400 hover:text-zinc-800'
              }`}
            >
              {isExpanded ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}

          <button
            type="button"
            onClick={() => {
              if (item.pageNumber !== null) {
                onSelectToc(item);
              } else if (hasChildren) {
                onToggleExpand(item.id);
              }
            }}
            className="flex-1 truncate text-left cursor-pointer"
            title={item.title}
          >
            {item.title}
          </button>
        </div>

        {item.pageNumber !== null && (
          <button
            type="button"
            onClick={() => onSelectToc(item)}
            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium cursor-pointer ${
              isActive
                ? 'bg-zinc-800 text-zinc-200'
                : 'text-zinc-400 group-hover:bg-zinc-200/70 group-hover:text-zinc-700'
            }`}
          >
            {item.pageNumber}
          </button>
        )}
      </div>
    );
  }
);
TocRowItem.displayName = 'TocRowItem';

export const PdfReaderApp: React.FC = () => {
  const [viewMode, setViewMode] = React.useState<'library' | 'reader'>('library');
  const [books, setBooks] = React.useState<BookMeta[]>([]);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [editingBookId, setEditingBookId] = React.useState<string | null>(null);
  const [editingTitle, setEditingTitle] = React.useState('');

  const [activeBook, setActiveBook] = React.useState<BookMeta | null>(null);
  const [pdfDoc, setPdfDoc] = React.useState<PDFDocumentProxy | null>(null);
  const [basePageSize, setBasePageSize] = React.useState<{ width: number; height: number }>({
    width: 612,
    height: 792
  });
  const [numPages, setNumPages] = React.useState(0);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageInput, setPageInput] = React.useState('1');
  const [scale, setScale] = React.useState(1.25);

  // Reading theme: 'light' | 'sepia' | 'dark'
  const [readingTheme, setReadingTheme] = React.useState<PdfReadingTheme>(() => {
    return (localStorage.getItem('ets_pdf_theme') as PdfReadingTheme) || 'light';
  });

  const [tocItems, setTocItems] = React.useState<TocItem[]>([]);
  const [expandedTocIds, setExpandedTocIds] = React.useState<Set<string>>(new Set());
  const [userSelectedTocId, setUserSelectedTocId] = React.useState<string | null>(null);
  const [showSidebar, setShowSidebar] = React.useState(true);
  const [sidebarTab, setSidebarTab] = React.useState<'toc' | 'bookmarks' | 'search'>('toc');
  const [tocSearch, setTocSearch] = React.useState('');
  const [customBookmarkLabel, setCustomBookmarkLabel] = React.useState('');
  const [showShortcutsPopover, setShowShortcutsPopover] = React.useState(false);

  // Full-Text PDF Search State
  const [pdfSearchQuery, setPdfSearchQuery] = React.useState('');
  const [pdfSearchMatches, setPdfSearchMatches] = React.useState<PdfSearchMatch[]>([]);
  const [isSearchingPdf, setIsSearchingPdf] = React.useState(false);
  const [searchScannedPages, setSearchScannedPages] = React.useState(0);
  const pdfTextCacheRef = React.useRef<Map<number, string>>(new Map());
  const searchAbortRef = React.useRef(0);
  const pdfSearchInputRef = React.useRef<HTMLInputElement | null>(null);

  const [urlInput, setUrlInput] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [loadingMsg, setLoadingMsg] = React.useState('Đang xử lý sách PDF...');
  const [error, setError] = React.useState('');
  const [isDraggingOver, setIsDraggingOver] = React.useState(false);

  const pdfListRef = React.useRef<VListHandle | null>(null);
  const tocListRef = React.useRef<VListHandle | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const pageInputElRef = React.useRef<HTMLInputElement | null>(null);
  const isPageInputFocusedRef = React.useRef(false);
  const isProgrammaticScrollRef = React.useRef(false);
  const programmaticScrollTimerRef = React.useRef<number | null>(null);
  const saveProgressTimerRef = React.useRef<number | null>(null);

  const activeBookIdRef = React.useRef<string | null>(null);
  activeBookIdRef.current = activeBook?.id || null;
  const currentPageRef = React.useRef(currentPage);
  currentPageRef.current = currentPage;
  const numPagesRef = React.useRef(numPages);
  numPagesRef.current = numPages;
  const scaleRef = React.useRef(scale);
  scaleRef.current = scale;

  const pageWidth = Math.floor(basePageSize.width * scale);
  const pageHeight = Math.floor(basePageSize.height * scale);

  const pageNumbers = React.useMemo(
    () => Array.from({ length: numPages }, (_, i) => i + 1),
    [numPages]
  );

  // Count highlights per page for quick badge display
  const highlightCountsByPage = React.useMemo(() => {
    const map = new Map<number, number>();
    for (const h of activeBook?.highlights || []) {
      map.set(h.page, (map.get(h.page) || 0) + 1);
    }
    return map;
  }, [activeBook?.highlights]);

  const flatTocList = React.useMemo(() => flattenAllToc(tocItems), [tocItems]);

  const activeTocId = React.useMemo(
    () => resolveActiveTocId(flatTocList, currentPage, userSelectedTocId),
    [flatTocList, currentPage, userSelectedTocId]
  );

  const activeAncestorSet = React.useMemo(() => {
    if (!activeTocId) return new Set<string>();
    const ancestors = findAncestorIds(tocItems, activeTocId) || [];
    return new Set(ancestors);
  }, [tocItems, activeTocId]);

  const visibleTocRows = React.useMemo(
    () => buildVisibleTocRows(tocItems, expandedTocIds, tocSearch.trim()),
    [tocItems, expandedTocIds, tocSearch]
  );

  const cycleReadingTheme = React.useCallback(() => {
    setReadingTheme((prev) => {
      const next: PdfReadingTheme =
        prev === 'light' ? 'sepia' : prev === 'sepia' ? 'dark' : 'light';
      localStorage.setItem('ets_pdf_theme', next);
      return next;
    });
  }, []);

  const refreshLibrary = React.useCallback(async () => {
    try {
      const list = await listBooks();
      setBooks(list);
    } catch {
      // ignore
    }
  }, []);

  React.useEffect(() => {
    refreshLibrary();
  }, [refreshLibrary]);

  // Listen for ETS_SAVE_PDF_HIGHLIGHT message from ContentApp floating translation card
  React.useEffect(() => {
    const onMessage = async (e: MessageEvent) => {
      if (e.data && e.data.type === 'ETS_SAVE_PDF_HIGHLIGHT' && activeBookIdRef.current) {
        const bookId = activeBookIdRef.current;
        const existing = await getBookMeta(bookId);
        if (!existing) return;

        const page = Number(e.data.page) || currentPageRef.current || 1;
        const text = String(e.data.text || '').trim();
        if (!text) return;

        const newHighlight: BookHighlight = {
          id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          page,
          text,
          translation: String(e.data.translation || '').trim(),
          color: (e.data.color as HighlightColor) || 'amber',
          createdAt: Date.now()
        };

        const nextHighlights = [newHighlight, ...(existing.highlights || [])];
        const updated = await updateBookMeta(bookId, { highlights: nextHighlights });
        if (updated) {
          setActiveBook(updated);
          refreshLibrary();
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [refreshLibrary]);

  const handleRemoveHighlight = async (highlightId: string) => {
    if (!activeBook) return;
    const nextHighlights = (activeBook.highlights || []).filter((h) => h.id !== highlightId);
    const updated = await updateBookMeta(activeBook.id, { highlights: nextHighlights });
    if (updated) {
      setActiveBook(updated);
      refreshLibrary();
    }
  };

  /**
   * Full-Text Search across all pages of the current PDF book
   */
  const runPdfFullTextSearch = React.useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q || !pdfDoc) {
        setPdfSearchMatches([]);
        setIsSearchingPdf(false);
        return;
      }

      const searchToken = ++searchAbortRef.current;
      setIsSearchingPdf(true);
      setPdfSearchMatches([]);
      setSearchScannedPages(0);

      const qLower = q.toLowerCase();
      const total = pdfDoc.numPages;
      const found: PdfSearchMatch[] = [];

      for (let p = 1; p <= total; p++) {
        if (searchAbortRef.current !== searchToken) return;

        let pageText = pdfTextCacheRef.current.get(p);
        if (pageText === undefined) {
          try {
            const page = await pdfDoc.getPage(p);
            const tc = await page.getTextContent();
            pageText = (tc.items as any[])
              .map((it) => String(it?.str || ''))
              .join(' ')
              .replace(/\s+/g, ' ')
              .trim();
            pdfTextCacheRef.current.set(p, pageText);
          } catch {
            pageText = '';
          }
        }

        if (searchAbortRef.current !== searchToken) return;

        const lower = pageText.toLowerCase();
        let searchFrom = 0;
        let pageHitCount = 0;

        while (pageHitCount < 3) {
          const idx = lower.indexOf(qLower, searchFrom);
          if (idx === -1) break;

          const start = Math.max(0, idx - 50);
          const end = Math.min(pageText.length, idx + q.length + 60);
          found.push({
            id: `m_${p}_${idx}`,
            page: p,
            snippetBefore: (start > 0 ? '...' : '') + pageText.slice(start, idx),
            matchText: pageText.slice(idx, idx + q.length),
            snippetAfter: pageText.slice(idx + q.length, end) + (end < pageText.length ? '...' : '')
          });

          pageHitCount++;
          searchFrom = idx + q.length;
        }

        if (p % 15 === 0 || p === total) {
          setSearchScannedPages(p);
          setPdfSearchMatches([...found]);
          // Yield briefly to keep UI responsive during 600-page scan
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (searchAbortRef.current === searchToken) {
        setIsSearchingPdf(false);
      }
    },
    [pdfDoc]
  );

  const measureFirstPageBaseSize = async (doc: PDFDocumentProxy) => {
    try {
      const p1 = await doc.getPage(1);
      const vp = p1.getViewport({ scale: 1 });
      setBasePageSize({
        width: Math.floor(vp.width) || 612,
        height: Math.floor(vp.height) || 792
      });
    } catch {
      setBasePageSize({ width: 612, height: 792 });
    }
  };

  const persistReadingProgress = React.useCallback((pageNum: number, nextScale: number) => {
    const bookId = activeBookIdRef.current;
    if (!bookId) return;
    if (saveProgressTimerRef.current) {
      window.clearTimeout(saveProgressTimerRef.current);
    }
    saveProgressTimerRef.current = window.setTimeout(() => {
      updateBookMeta(bookId, {
        currentPage: pageNum,
        scale: nextScale,
        lastReadAt: Date.now()
      }).catch(() => {});
    }, 600);
  }, []);

  const scrollToPage = React.useCallback(
    (rawPageNum: number, clickedTocId: string | null = null) => {
      const total = numPagesRef.current || 1;
      const clamped = Math.max(1, Math.min(total, Math.round(rawPageNum)));

      isProgrammaticScrollRef.current = true;
      if (programmaticScrollTimerRef.current) {
        window.clearTimeout(programmaticScrollTimerRef.current);
      }

      setUserSelectedTocId(clickedTocId);
      currentPageRef.current = clamped;
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      persistReadingProgress(clamped, scaleRef.current);

      requestAnimationFrame(() => {
        pdfListRef.current?.scrollToIndex(clamped - 1, { align: 'start' });
        programmaticScrollTimerRef.current = window.setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 280);
      });
    },
    [persistReadingProgress]
  );

  const handlePdfVirtualScroll = React.useCallback(
    (offset: number) => {
      if (isProgrammaticScrollRef.current || !pdfListRef.current) return;
      const vh = pdfListRef.current.viewportSize || 600;
      const idx = pdfListRef.current.findItemIndex(offset + vh * 0.35);
      const visiblePage = Math.max(1, Math.min(numPagesRef.current || 1, idx + 1));

      if (visiblePage !== currentPageRef.current) {
        currentPageRef.current = visiblePage;
        setCurrentPage(visiblePage);
        setUserSelectedTocId(null);
        if (!isPageInputFocusedRef.current) {
          setPageInput(String(visiblePage));
        }
        persistReadingProgress(visiblePage, scaleRef.current);
      }
    },
    [persistReadingProgress]
  );

  const changeZoom = React.useCallback(
    (nextScaleRaw: number) => {
      const clamped = Math.max(0.5, Math.min(3.0, Number(nextScaleRaw.toFixed(2))));
      const pageToKeep = currentPageRef.current;

      isProgrammaticScrollRef.current = true;
      if (programmaticScrollTimerRef.current) {
        window.clearTimeout(programmaticScrollTimerRef.current);
      }

      setScale(clamped);
      persistReadingProgress(pageToKeep, clamped);

      requestAnimationFrame(() => {
        pdfListRef.current?.scrollToIndex(pageToKeep - 1, { align: 'start' });
        programmaticScrollTimerRef.current = window.setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 280);
      });
    },
    [persistReadingProgress]
  );

  const initDefaultExpandedToc = (tree: TocItem[]) => {
    const allIds = new Set<string>();
    const walk = (nodes: TocItem[]) => {
      for (const n of nodes) {
        if (n.items.length > 0) {
          allIds.add(n.id);
          walk(n.items);
        }
      }
    };
    walk(tree);
    setExpandedTocIds(allIds);
  };

  const openSavedBook = React.useCallback(
    async (bookId: string, startFromBeginning = false) => {
      setLoading(true);
      setLoadingMsg('Đang mở sách và trích xuất mục lục...');
      setError('');
      pdfTextCacheRef.current.clear();
      setPdfSearchMatches([]);
      setPdfSearchQuery('');
      try {
        const [meta, bytes] = await Promise.all([getBookMeta(bookId), getBookBytes(bookId)]);
        if (!meta || !bytes) {
          throw new Error('Không tìm thấy dữ liệu sách trong thư viện.');
        }

        const doc = await openPdfDocument(bytes.slice(0));
        await measureFirstPageBaseSize(doc);
        const outlineTree = await extractPdfOutlineTree(doc);
        setTocItems(outlineTree);
        initDefaultExpandedToc(outlineTree);
        setUserSelectedTocId(null);
        setSidebarTab(outlineTree.length > 0 ? 'toc' : 'bookmarks');

        const targetPage = startFromBeginning
          ? 1
          : Math.max(1, Math.min(doc.numPages, meta.currentPage || 1));
        const targetScale = meta.scale || 1.25;

        setPdfDoc(doc);
        setNumPages(doc.numPages);
        numPagesRef.current = doc.numPages;
        currentPageRef.current = targetPage;
        setCurrentPage(targetPage);
        setPageInput(String(targetPage));
        setScale(targetScale);

        const updated = await updateBookMeta(bookId, {
          lastReadAt: Date.now(),
          currentPage: targetPage
        });
        setActiveBook(updated || meta);
        setViewMode('reader');
        document.title = `${meta.title} — Translate ETS`;

        setTimeout(() => {
          scrollToPage(targetPage);
        }, 60);

        refreshLibrary();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Lỗi khi mở sách từ thư viện.');
      } finally {
        setLoading(false);
      }
    },
    [refreshLibrary, scrollToPage]
  );

  const importAndSavePdf = React.useCallback(
    async (rawBuffer: ArrayBuffer, fileName: string, openImmediately = true) => {
      setLoading(true);
      setLoadingMsg(`Đang lưu "${fileName}" vào thư viện sách...`);
      setError('');
      pdfTextCacheRef.current.clear();
      setPdfSearchMatches([]);
      setPdfSearchQuery('');

      try {
        const id = makeBookId(fileName, rawBuffer.byteLength);
        const existing = await getBookMeta(id);

        const workerCopy = rawBuffer.slice(0);
        const storageCopy = rawBuffer.slice(0);

        const doc = await openPdfDocument(workerCopy);
        await measureFirstPageBaseSize(doc);
        const [coverDataUrl, outlineTree] = await Promise.all([
          existing?.coverDataUrl
            ? Promise.resolve(existing.coverDataUrl)
            : generateCoverThumbnail(doc),
          extractPdfOutlineTree(doc)
        ]);

        const cleanTitle =
          existing?.title || fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();

        const now = Date.now();
        const meta: BookMeta = {
          id,
          title: cleanTitle || fileName,
          fileName,
          fileSize: storageCopy.byteLength,
          numPages: doc.numPages,
          currentPage: existing?.currentPage || 1,
          scale: existing?.scale || 1.25,
          coverDataUrl,
          addedAt: existing?.addedAt || now,
          lastReadAt: now,
          bookmarks: existing?.bookmarks || [],
          highlights: existing?.highlights || []
        };

        await saveBookToLibrary(meta, storageCopy);
        await refreshLibrary();

        if (openImmediately) {
          setTocItems(outlineTree);
          initDefaultExpandedToc(outlineTree);
          setUserSelectedTocId(null);
          setSidebarTab(outlineTree.length > 0 ? 'toc' : 'bookmarks');
          setPdfDoc(doc);
          setNumPages(doc.numPages);
          numPagesRef.current = doc.numPages;
          currentPageRef.current = meta.currentPage;
          setCurrentPage(meta.currentPage);
          setPageInput(String(meta.currentPage));
          setScale(meta.scale);
          setActiveBook(meta);
          setViewMode('reader');
          document.title = `${meta.title} — Translate ETS`;

          setTimeout(() => {
            scrollToPage(meta.currentPage);
          }, 60);
        }
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : 'Không thể đọc hoặc lưu file PDF này.'
        );
      } finally {
        setLoading(false);
      }
    },
    [refreshLibrary, scrollToPage]
  );

  const loadPdfFromUrl = React.useCallback(
    async (targetUrl: string) => {
      const cleanUrl = targetUrl.trim();
      if (!cleanUrl) return;
      setLoading(true);
      setLoadingMsg('Đang tải file PDF từ URL vào thư viện...');
      setError('');
      setUrlInput(cleanUrl);

      try {
        const res = await fetch(cleanUrl);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} khi tải file PDF`);
        }
        const buf = await res.arrayBuffer();
        const nameGuess =
          decodeURIComponent(cleanUrl.split('/').pop()?.split('?')[0] || 'Sach-PDF.pdf') ||
          'Sach-PDF.pdf';
        await importAndSavePdf(buf, nameGuess, true);
      } catch (err: unknown) {
        if (cleanUrl.startsWith('file://')) {
          setError(
            'Để lưu sách từ máy vào Thư viện, bạn hãy bấm nút "Thêm sách PDF" (hoặc kéo thả file PDF vào đây). Sau khi thêm 1 lần, sách sẽ được lưu vĩnh viễn trong Thư viện của bạn!'
          );
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Không thể tải PDF từ URL này. Bạn có thể tải file về máy rồi thêm vào thư viện.'
          );
        }
        setLoading(false);
      }
    },
    [importAndSavePdf]
  );

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pdfUrl = params.get('url');
    const bookId = params.get('bookId');
    const initialQuery = params.get('q');

    if (bookId) {
      openSavedBook(bookId);
    } else if (pdfUrl) {
      loadPdfFromUrl(pdfUrl);
    }

    if (initialQuery) {
      setTimeout(() => {
        window.postMessage(
          {
            type: 'ETS_TRANSLATE_TEXT',
            selectionText: initialQuery
          },
          '*'
        );
      }, 350);
    }
  }, [loadPdfFromUrl, openSavedBook]);

  const handleFilesSelected = async (fileList?: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (files.length === 0) return;

    if (files.length === 1) {
      const buf = await files[0].arrayBuffer();
      await importAndSavePdf(buf, files[0].name, true);
    } else {
      for (let i = 0; i < files.length; i++) {
        const buf = await files[i].arrayBuffer();
        await importAndSavePdf(buf, files[i].name, i === files.length - 1);
      }
    }
  };

  const commitPageInputJump = () => {
    const parsed = parseInt(pageInput.trim(), 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      scrollToPage(parsed);
    } else {
      setPageInput(String(currentPageRef.current));
    }
    pageInputElRef.current?.blur();
  };

  const handleToggleBookmark = React.useCallback(
    async (customLabel?: string) => {
      if (!activeBook) return;
      const page = currentPageRef.current;
      const exists = activeBook.bookmarks.some((b) => b.page === page);
      let nextBookmarks = activeBook.bookmarks;

      if (exists && !customLabel) {
        nextBookmarks = activeBook.bookmarks.filter((b) => b.page !== page);
      } else {
        const cleanLabel = (customLabel || '').trim() || `Trang ${page}`;
        const withoutCurrent = activeBook.bookmarks.filter((b) => b.page !== page);
        nextBookmarks = [
          ...withoutCurrent,
          {
            page,
            label: cleanLabel,
            createdAt: Date.now()
          }
        ].sort((a, b) => a.page - b.page);
      }

      const updated = await updateBookMeta(activeBook.id, { bookmarks: nextBookmarks });
      if (updated) {
        setActiveBook(updated);
        refreshLibrary();
      }
    },
    [activeBook, refreshLibrary]
  );

  // ==================== KEYBOARD SHORTCUTS & CTRL+WHEEL ZOOM ====================
  React.useEffect(() => {
    if (viewMode !== 'reader' || !pdfDoc) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Ctrl+F / Cmd+F: Open PDF Full-Text Search tab in sidebar
      if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        setShowSidebar(true);
        setSidebarTab('search');
        setTimeout(() => {
          pdfSearchInputRef.current?.focus();
          pdfSearchInputRef.current?.select();
        }, 40);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 'g' || e.key === 'G')) {
        e.preventDefault();
        pageInputElRef.current?.focus();
        pageInputElRef.current?.select();
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          changeZoom(scaleRef.current + 0.15);
          return;
        }
        if (e.key === '-') {
          e.preventDefault();
          changeZoom(scaleRef.current - 0.15);
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          changeZoom(1.25);
          return;
        }
      }

      if (isTyping) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;

      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
        case 'j':
        case 'J':
        case 'n':
        case 'N':
          e.preventDefault();
          scrollToPage(currentPageRef.current + 1);
          break;

        case 'ArrowLeft':
        case 'PageUp':
        case 'k':
        case 'K':
        case 'p':
        case 'P':
          e.preventDefault();
          scrollToPage(currentPageRef.current - 1);
          break;

        case 'Home':
          e.preventDefault();
          scrollToPage(1);
          break;

        case 'End':
          e.preventDefault();
          scrollToPage(numPagesRef.current);
          break;

        case '+':
        case '=':
          e.preventDefault();
          changeZoom(scaleRef.current + 0.15);
          break;

        case '-':
        case '_':
          e.preventDefault();
          changeZoom(scaleRef.current - 0.15);
          break;

        case '0':
          e.preventDefault();
          changeZoom(1.25);
          break;

        case 'g':
        case 'G':
          e.preventDefault();
          pageInputElRef.current?.focus();
          pageInputElRef.current?.select();
          break;

        case 'b':
        case 'B':
          e.preventDefault();
          setShowSidebar((v) => !v);
          break;

        case 'd':
        case 'D':
        case 'm':
        case 'M':
          e.preventDefault();
          handleToggleBookmark();
          break;

        case 't':
        case 'T':
          e.preventDefault();
          cycleReadingTheme();
          break;

        case '?':
          e.preventDefault();
          setShowShortcutsPopover((v) => !v);
          break;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.1 : -0.1;
        changeZoom(scaleRef.current + delta);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('wheel', onWheel);
    };
  }, [viewMode, pdfDoc, scrollToPage, changeZoom, handleToggleBookmark, cycleReadingTheme]);

  const handleRemoveBookmarkPage = async (page: number) => {
    if (!activeBook) return;
    const nextBookmarks = activeBook.bookmarks.filter((b) => b.page !== page);
    const updated = await updateBookMeta(activeBook.id, { bookmarks: nextBookmarks });
    if (updated) {
      setActiveBook(updated);
      refreshLibrary();
    }
  };

  const toggleTocExpand = React.useCallback((id: string) => {
    setExpandedTocIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleSelectTocItem = React.useCallback(
    (item: TocItem) => {
      if (item.pageNumber !== null) {
        scrollToPage(item.pageNumber, item.id);
      }
    },
    [scrollToPage]
  );

  const isCurrentPageBookmarked = Boolean(
    activeBook?.bookmarks?.some((b) => b.page === currentPage)
  );

  const totalTocCount = flatTocList.length;
  const totalNotesAndBookmarks =
    (activeBook?.bookmarks?.length || 0) + (activeBook?.highlights?.length || 0);

  const filteredBooks = books.filter((b) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return b.title.toLowerCase().includes(q) || b.fileName.toLowerCase().includes(q);
  });

  const mostRecentBook = books.length > 0 ? books[0] : null;

  const readerViewportBg =
    readingTheme === 'dark'
      ? 'bg-zinc-950 pdf-theme-dark'
      : readingTheme === 'sepia'
        ? 'bg-[#efe7d6] pdf-theme-sepia'
        : 'bg-zinc-100';

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (e.dataTransfer?.files?.length) {
          handleFilesSelected(e.dataTransfer.files);
        }
      }}
      className="flex h-screen flex-col overflow-hidden bg-zinc-100 text-zinc-950"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        onChange={(e) => handleFilesSelected(e.target.files)}
        className="hidden"
      />

      {/* Top Navbar */}
      <header className="z-40 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950 px-4 py-2 text-zinc-50 shadow-md">
        <div className="flex items-center gap-2">
          {viewMode === 'reader' ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  refreshLibrary();
                  setViewMode('library');
                  document.title = 'Thư viện Sách PDF — Translate ETS';
                }}
                className="bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
              >
                <Library className="h-3.5 w-3.5" />
                <span>Thư viện ({books.length})</span>
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowSidebar((v) => !v)}
                className={
                  showSidebar
                    ? 'bg-zinc-100 text-zinc-950 hover:bg-white'
                    : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                }
                title="Đóng/Mở thanh Mục lục & Tìm kiếm (Phím tắt: B)"
              >
                {showSidebar ? (
                  <PanelLeftClose className="h-3.5 w-3.5" />
                ) : (
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                )}
                <span>Mục lục</span>
                {totalTocCount > 0 && (
                  <span className="ml-0.5 rounded bg-zinc-500/20 px-1 text-[10px]">
                    {totalTocCount}
                  </span>
                )}
              </Button>
            </>
          ) : (
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-800 text-zinc-100">
              <Languages className="h-4 w-4" />
            </div>
          )}

          <div className="ml-1">
            <div className="flex items-center gap-2">
              <span className="max-w-[220px] truncate text-xs font-semibold">
                {viewMode === 'reader' && activeBook
                  ? activeBook.title
                  : 'Translate ETS — Thư viện & Đọc Sách PDF'}
              </span>
              {viewMode === 'reader' && activeBook && (
                <Badge variant="secondary" className="bg-zinc-800 text-zinc-300 text-[10px]">
                  Trang {currentPage}/{numPages}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Center Reader Controls when reading a book */}
        {viewMode === 'reader' && pdfDoc && (
          <div className="flex items-center gap-2">
            {/* Page Navigation */}
            <div className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => scrollToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="flex h-6 w-6 items-center justify-center rounded text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                title="Trang trước (← / PageUp / K)"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitPageInputJump();
                }}
                className="flex items-center gap-1 text-xs"
              >
                <input
                  ref={pageInputElRef}
                  type="text"
                  inputMode="numeric"
                  value={pageInput}
                  onFocus={(e) => {
                    isPageInputFocusedRef.current = true;
                    e.currentTarget.select();
                  }}
                  onBlur={() => {
                    isPageInputFocusedRef.current = false;
                    const parsed = parseInt(pageInput.trim(), 10);
                    if (!Number.isNaN(parsed) && parsed >= 1 && parsed !== currentPage) {
                      scrollToPage(parsed);
                    } else {
                      setPageInput(String(currentPage));
                    }
                  }}
                  onChange={(e) => {
                    const onlyDigits = e.target.value.replace(/[^0-9]/g, '');
                    setPageInput(onlyDigits);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitPageInputJump();
                    } else if (e.key === 'Escape') {
                      setPageInput(String(currentPage));
                      e.currentTarget.blur();
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      scrollToPage(currentPage - 1);
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      scrollToPage(currentPage + 1);
                    }
                  }}
                  title="Nhập số trang rồi nhấn Enter để nhảy tới (Phím tắt: G)"
                  className="h-6 w-14 rounded border border-zinc-700 bg-zinc-950 text-center text-xs font-medium text-zinc-100 outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400"
                />
                <span className="text-zinc-400 select-none">/ {numPages}</span>
              </form>
              <button
                type="button"
                onClick={() => scrollToPage(currentPage + 1)}
                disabled={currentPage >= numPages}
                className="flex h-6 w-6 items-center justify-center rounded text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                title="Trang sau (→ / PageDown / J)"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => changeZoom(scale - 0.15)}
                className="flex h-6 w-6 items-center justify-center rounded text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                title="Thu nhỏ (Phím tắt: -)"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => changeZoom(1.25)}
                title="Bấm để reset Zoom về 125% (Phím tắt: 0)"
                className="min-w-[46px] rounded px-1 py-0.5 text-center text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                onClick={() => changeZoom(scale + 0.15)}
                className="flex h-6 w-6 items-center justify-center rounded text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                title="Phóng to (Phím tắt: +)"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Reading Theme Switcher: Light / Sepia / Dark */}
            <button
              type="button"
              onClick={cycleReadingTheme}
              className="flex h-7 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              title="Đổi chế độ màu trang sách: Sáng / Vàng ấm (Sepia) / Ban đêm (Phím tắt: T)"
            >
              {readingTheme === 'light' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-300" />
                  <span className="text-[11px]">Sáng</span>
                </>
              ) : readingTheme === 'sepia' ? (
                <>
                  <Sunset className="h-3.5 w-3.5 text-amber-400" />
                  <span className="text-[11px]">Vàng ấm</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-sky-300" />
                  <span className="text-[11px]">Ban đêm</span>
                </>
              )}
            </button>

            {/* Quick Search in PDF Button */}
            <button
              type="button"
              onClick={() => {
                setShowSidebar(true);
                setSidebarTab('search');
                setTimeout(() => pdfSearchInputRef.current?.focus(), 40);
              }}
              className={`flex h-7 items-center gap-1 rounded-md border border-zinc-800 px-2 text-xs transition-colors cursor-pointer ${
                showSidebar && sidebarTab === 'search'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
              title="Tìm kiếm toàn văn trong sách PDF (Ctrl+F)"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="text-[11px]">Tìm</span>
            </button>

            {/* Bookmark Current Page */}
            <button
              type="button"
              onClick={() => handleToggleBookmark()}
              className={`flex h-7 items-center gap-1 rounded-md border border-zinc-800 px-2 text-xs transition-colors cursor-pointer ${
                isCurrentPageBookmarked
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
              title="Đánh dấu trang hiện tại (Phím tắt: D)"
            >
              {isCurrentPageBookmarked ? (
                <BookmarkCheck className="h-3.5 w-3.5" />
              ) : (
                <Bookmark className="h-3.5 w-3.5" />
              )}
            </button>

            {/* Keyboard Shortcuts Guide Popover Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowShortcutsPopover((v) => !v)}
                className={`flex h-7 w-7 items-center justify-center rounded-md border border-zinc-800 transition-colors cursor-pointer ${
                  showShortcutsPopover
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
                title="Xem danh sách phím tắt (Phím ?)"
              >
                <Keyboard className="h-3.5 w-3.5" />
              </button>

              {showShortcutsPopover && (
                <div className="absolute top-9 right-0 z-50 w-76 rounded-xl border border-zinc-200 bg-white p-3.5 text-zinc-900 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between border-b border-zinc-100 pb-1.5">
                    <span className="text-xs font-semibold">Phím tắt Đọc PDF</span>
                    <button
                      type="button"
                      onClick={() => setShowShortcutsPopover(false)}
                      className="text-zinc-400 hover:text-zinc-800 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5 text-[11px] text-zinc-600">
                    <div className="flex justify-between">
                      <span>Trang sau / Trang trước</span>
                      <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-800">
                        → / ← / J / K
                      </kbd>
                    </div>
                    <div className="flex justify-between">
                      <span>Nhảy tới số trang</span>
                      <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-800">
                        G / Ctrl + G
                      </kbd>
                    </div>
                    <div className="flex justify-between">
                      <span>Tìm từ khóa trong sách</span>
                      <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-800">
                        Ctrl + F
                      </kbd>
                    </div>
                    <div className="flex justify-between">
                      <span>Đổi màu giấy (Sáng/Ấm/Tối)</span>
                      <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-800">
                        T
                      </kbd>
                    </div>
                    <div className="flex justify-between">
                      <span>Phóng to / Thu nhỏ</span>
                      <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-800">
                        + / - / Ctrl + Lăn chuột
                      </kbd>
                    </div>
                    <div className="flex justify-between">
                      <span>Reset mức Zoom</span>
                      <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-800">
                        0 / Ctrl + 0
                      </kbd>
                    </div>
                    <div className="flex justify-between">
                      <span>Ẩn / Hiện Mục lục</span>
                      <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-800">
                        B
                      </kbd>
                    </div>
                    <div className="flex justify-between">
                      <span>Đánh dấu trang</span>
                      <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-800">
                        D
                      </kbd>
                    </div>
                    <div className="flex justify-between">
                      <span>Dịch từ đang bôi đen</span>
                      <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-800">
                        Alt + Q
                      </kbd>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {viewMode === 'library' && activeBook && pdfDoc && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setViewMode('reader')}
              className="bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Quay lại đọc: {activeBook.title.slice(0, 20)}</span>
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="bg-zinc-100 text-zinc-950 hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Thêm sách PDF</span>
          </Button>
          <Button
            variant="secondary"
            size="icon"
            onClick={() => chrome.runtime.openOptionsPage()}
            className="bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
            title="Cài đặt AI & Từ điển"
          >
            <Settings className="h-3.5 w-3.5" />
          </Button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* ==================== LEFT SIDEBAR: TOC, BOOKMARKS/HIGHLIGHTS & FULL-TEXT SEARCH ==================== */}
        {!loading && viewMode === 'reader' && pdfDoc && showSidebar && (
          <aside className="flex h-full w-76 shrink-0 flex-col border-r border-zinc-200 bg-white">
            {/* 3-Tab Sidebar Switcher */}
            <div className="flex shrink-0 items-center border-b border-zinc-200 bg-zinc-50/70 p-1.5 gap-1">
              <button
                type="button"
                onClick={() => setSidebarTab('toc')}
                className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  sidebarTab === 'toc'
                    ? 'bg-white text-zinc-950 shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <ListTree className="h-3.5 w-3.5" />
                <span>Mục lục</span>
                {totalTocCount > 0 && (
                  <span className="rounded bg-zinc-100 px-1 py-0 text-[10px] text-zinc-600">
                    {totalTocCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSidebarTab('bookmarks')}
                className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  sidebarTab === 'bookmarks'
                    ? 'bg-white text-zinc-950 shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <Highlighter className="h-3.5 w-3.5" />
                <span>Ghi chú</span>
                {totalNotesAndBookmarks > 0 && (
                  <span className="rounded bg-zinc-100 px-1 py-0 text-[10px] text-zinc-600">
                    {totalNotesAndBookmarks}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSidebarTab('search');
                  setTimeout(() => pdfSearchInputRef.current?.focus(), 40);
                }}
                className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  sidebarTab === 'search'
                    ? 'bg-white text-zinc-950 shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <Search className="h-3.5 w-3.5" />
                <span>Tìm</span>
                {pdfSearchMatches.length > 0 && (
                  <span className="rounded bg-zinc-100 px-1 py-0 text-[10px] text-zinc-600">
                    {pdfSearchMatches.length}
                  </span>
                )}
              </button>
            </div>

            {/* TAB 1: TABLE OF CONTENTS */}
            {sidebarTab === 'toc' && (
              <div className="flex flex-1 flex-col overflow-hidden">
                {tocItems.length > 0 && (
                  <div className="shrink-0 border-b border-zinc-100 p-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-zinc-400" />
                      <Input
                        value={tocSearch}
                        onChange={(e) => setTocSearch(e.target.value)}
                        placeholder="Lọc nhanh tên chương / mục..."
                        className="h-7 pl-8 text-xs"
                      />
                    </div>
                  </div>
                )}

                {visibleTocRows.length > 0 ? (
                  <VList
                    ref={tocListRef}
                    data={visibleTocRows}
                    itemSize={30}
                    className="flex-1 p-2"
                  >
                    {(row) => (
                      <TocRowItem
                        key={row.item.id}
                        row={row}
                        isActive={row.item.id === activeTocId}
                        isAncestor={activeAncestorSet.has(row.item.id)}
                        onToggleExpand={toggleTocExpand}
                        onSelectToc={handleSelectTocItem}
                      />
                    )}
                  </VList>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center space-y-2">
                    <ListTree className="h-7 w-7 text-zinc-300" />
                    <div className="text-xs font-medium text-zinc-700">
                      {tocItems.length > 0
                        ? 'Không tìm thấy mục lục phù hợp'
                        : 'File PDF này không có Mục lục nhúng sẵn'}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: BOOKMARKS & SAVED HIGHLIGHTS */}
            {sidebarTab === 'bookmarks' && (
              <div className="flex flex-1 flex-col overflow-hidden">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleToggleBookmark(
                      customBookmarkLabel.trim() || `Trang ${currentPage}`
                    );
                    setCustomBookmarkLabel('');
                  }}
                  className="shrink-0 border-b border-zinc-100 p-2.5 space-y-1.5"
                >
                  <div className="text-[11px] font-medium text-zinc-600">
                    Đánh dấu nhanh Trang {currentPage}
                  </div>
                  <div className="flex gap-1.5">
                    <Input
                      value={customBookmarkLabel}
                      onChange={(e) => setCustomBookmarkLabel(e.target.value)}
                      placeholder={`Tên mục (VD: Chương 1 - Tr.${currentPage})`}
                      className="h-7 text-xs"
                    />
                    <Button type="submit" size="xs">
                      Lưu
                    </Button>
                  </div>
                </form>

                <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
                  {/* Saved Bookmarks */}
                  {activeBook && activeBook.bookmarks.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        Trang đánh dấu ({activeBook.bookmarks.length})
                      </div>
                      {activeBook.bookmarks.map((bm) => (
                        <div
                          key={bm.page}
                          className={`group flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                            bm.page === currentPage
                              ? 'bg-zinc-900 text-zinc-50 font-medium'
                              : 'text-zinc-700 hover:bg-zinc-100'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => scrollToPage(bm.page)}
                            className="flex-1 truncate text-left cursor-pointer"
                          >
                            {bm.label}
                          </button>
                          <div className="flex items-center gap-1">
                            <span
                              onClick={() => scrollToPage(bm.page)}
                              className={`rounded px-1.5 py-0.5 text-[10px] cursor-pointer ${
                                bm.page === currentPage
                                  ? 'bg-zinc-800 text-zinc-200'
                                  : 'text-zinc-400'
                              }`}
                            >
                              Tr.{bm.page}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveBookmarkPage(bm.page)}
                              className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-zinc-400 hover:text-red-500 cursor-pointer"
                              title="Xóa đánh dấu"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Saved Highlights & Translations */}
                  {activeBook && activeBook.highlights && activeBook.highlights.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        Đoạn văn đã Highlight ({activeBook.highlights.length})
                      </div>
                      {activeBook.highlights.map((hl) => (
                        <div
                          key={hl.id}
                          onClick={() => scrollToPage(hl.page)}
                          className={`group relative rounded-lg border p-2.5 text-xs transition-shadow hover:shadow-xs cursor-pointer ${
                            HIGHLIGHT_BADGE_STYLES[hl.color || 'amber']
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`h-2.5 w-2.5 rounded-full ${
                                  HIGHLIGHT_DOT_STYLES[hl.color || 'amber']
                                }`}
                              />
                              <span className="text-[10px] font-semibold opacity-75">
                                Trang {hl.page}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveHighlight(hl.id);
                              }}
                              className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-zinc-500 hover:text-red-600 cursor-pointer"
                              title="Xóa Highlight này"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                          <div className="line-clamp-3 font-medium leading-relaxed">
                            “{hl.text}”
                          </div>
                          {hl.translation && (
                            <div className="mt-1 border-t border-black/10 pt-1 text-[11px] opacity-85 line-clamp-2">
                              → {hl.translation}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {(!activeBook?.bookmarks?.length && !activeBook?.highlights?.length) && (
                    <div className="px-3 py-8 text-center text-xs text-zinc-400 leading-relaxed">
                      Chưa có đánh dấu hay đoạn Highlight nào. Khi bôi đen từ/câu trong sách, bạn có thể bấm vào các chấm màu <strong>Highlight</strong> trên bảng dịch để lưu lại đây.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: FULL-TEXT SEARCH IN PDF */}
            {sidebarTab === 'search' && (
              <div className="flex flex-1 flex-col overflow-hidden">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runPdfFullTextSearch(pdfSearchQuery);
                  }}
                  className="shrink-0 border-b border-zinc-100 p-2.5 space-y-1.5"
                >
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-zinc-400" />
                      <Input
                        ref={pdfSearchInputRef}
                        value={pdfSearchQuery}
                        onChange={(e) => setPdfSearchQuery(e.target.value)}
                        placeholder="Nhập từ khóa tìm trong sách..."
                        className="h-7 pl-8 text-xs"
                      />
                    </div>
                    <Button type="submit" size="xs" disabled={isSearchingPdf}>
                      {isSearchingPdf ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        'Tìm'
                      )}
                    </Button>
                  </div>
                  {isSearchingPdf && (
                    <div className="text-[10px] text-zinc-500">
                      Đang quét trang {searchScannedPages} / {numPages}... (Tìm thấy{' '}
                      {pdfSearchMatches.length})
                    </div>
                  )}
                  {!isSearchingPdf && pdfSearchMatches.length > 0 && (
                    <div className="text-[10px] font-medium text-zinc-600">
                      Tìm thấy {pdfSearchMatches.length} kết quả trong sách
                    </div>
                  )}
                </form>

                {pdfSearchMatches.length > 0 ? (
                  <VList
                    data={pdfSearchMatches}
                    itemSize={64}
                    className="flex-1 p-2"
                  >
                    {(match) => (
                      <div
                        key={match.id}
                        onClick={() => scrollToPage(match.page)}
                        className={`mb-1.5 rounded-lg border p-2 text-xs transition-colors cursor-pointer ${
                          match.page === currentPage
                            ? 'border-zinc-900 bg-zinc-50'
                            : 'border-zinc-200 bg-white hover:bg-zinc-50'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            Trang {match.page}
                          </Badge>
                        </div>
                        <div className="text-[11px] leading-relaxed text-zinc-600 break-words">
                          {match.snippetBefore}
                          <mark className="rounded bg-amber-200 px-0.5 font-semibold text-zinc-950">
                            {match.matchText}
                          </mark>
                          {match.snippetAfter}
                        </div>
                      </div>
                    )}
                  </VList>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center text-xs text-zinc-400">
                    {isSearchingPdf
                      ? 'Đang tìm kiếm trong sách...'
                      : 'Nhập từ khóa và nhấn Enter để tìm kiếm toàn văn trong cuốn sách PDF này.'}
                  </div>
                )}
              </div>
            )}
          </aside>
        )}

        {/* ==================== RIGHT / MAIN CONTENT ==================== */}
        <main className={`flex flex-1 flex-col overflow-hidden ${viewMode === 'reader' ? readerViewportBg : ''}`}>
          {loading && (
            <div className="mx-auto my-12 flex max-w-md flex-col items-center justify-center gap-3 rounded-xl border border-zinc-200 bg-white p-8 text-center shadow-2xs">
              <Loader2 className="h-6 w-6 animate-spin text-zinc-800" />
              <div className="text-sm font-medium text-zinc-800">{loadingMsg}</div>
              <p className="text-xs text-zinc-500">
                Sách được lưu trực tiếp vào IndexedDB của trình duyệt để bạn mở lại bất cứ lúc nào.
              </p>
            </div>
          )}

          {error && (
            <div className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 shadow-2xs">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="space-y-2 flex-1">
                  <div className="font-semibold">Thông báo</div>
                  <p className="leading-relaxed">{error}</p>
                  <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                    <Upload className="h-3.5 w-3.5" />
                    <span>Chọn file PDF từ máy tính để lưu vào Thư viện</span>
                  </Button>
                </div>
                <button
                  type="button"
                  onClick={() => setError('')}
                  className="text-amber-700 hover:text-amber-950 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* ==================== VIEW 1: BOOK LIBRARY DASHBOARD ==================== */}
          {!loading && viewMode === 'library' && (
            <div className="flex-1 overflow-y-auto p-6">
              <div className="mx-auto max-w-6xl space-y-6">
                {mostRecentBook && (
                  <Card className="overflow-hidden border-zinc-200 bg-white">
                    <div className="flex flex-col sm:flex-row items-stretch">
                      <div
                        onClick={() => openSavedBook(mostRecentBook.id)}
                        className="relative flex w-full sm:w-44 shrink-0 items-center justify-center bg-zinc-900 p-4 cursor-pointer overflow-hidden"
                      >
                        {mostRecentBook.coverDataUrl ? (
                          <img
                            src={mostRecentBook.coverDataUrl}
                            alt={mostRecentBook.title}
                            className="max-h-44 w-auto rounded shadow-md transition-transform hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-36 w-28 items-center justify-center rounded bg-zinc-800 text-zinc-400">
                            <FileText className="h-10 w-10" />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-5">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="default" className="text-[10px]">
                              Đang đọc gần nhất
                            </Badge>
                            <span className="text-[11px] text-zinc-500 flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatRelativeTime(mostRecentBook.lastReadAt)}
                            </span>
                          </div>
                          <h2 className="text-base font-semibold text-zinc-900">
                            {mostRecentBook.title}
                          </h2>
                          <p className="text-xs text-zinc-500">
                            {mostRecentBook.fileName} • {formatFileSize(mostRecentBook.fileSize)} •{' '}
                            {mostRecentBook.numPages} trang
                          </p>
                        </div>

                        <div className="mt-4 space-y-3">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-zinc-700">
                                Tiến độ: Trang {mostRecentBook.currentPage} /{' '}
                                {mostRecentBook.numPages}
                              </span>
                              <span className="font-semibold text-zinc-900">
                                {Math.round(
                                  (mostRecentBook.currentPage /
                                    Math.max(1, mostRecentBook.numPages)) *
                                    100
                                )}
                                %
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                              <div
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(
                                      2,
                                      Math.round(
                                        (mostRecentBook.currentPage /
                                          Math.max(1, mostRecentBook.numPages)) *
                                          100
                                      )
                                    )
                                  )}%`
                                }}
                                className="h-full rounded-full bg-zinc-900 transition-all"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="default"
                              onClick={() => openSavedBook(mostRecentBook.id, false)}
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              <span>Đọc tiếp Trang {mostRecentBook.currentPage}</span>
                            </Button>
                            {mostRecentBook.currentPage > 1 && (
                              <Button
                                variant="outline"
                                size="default"
                                onClick={() => openSavedBook(mostRecentBook.id, true)}
                              >
                                Đọc lại từ Trang 1
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Card>
                )}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-zinc-900">
                      Tủ sách của bạn ({books.length})
                    </h3>
                    {books.length > 0 && (
                      <div className="relative w-64">
                        <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-zinc-400" />
                        <Input
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Tìm kiếm tên sách..."
                          className="pl-8"
                        />
                      </div>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      loadPdfFromUrl(urlInput);
                    }}
                    className="flex items-center gap-2"
                  >
                    <Input
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="Dán link PDF (https://.../book.pdf) để lưu..."
                      className="w-64 sm:w-72"
                    />
                    <Button type="submit" variant="outline" size="default">
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Lưu từ URL</span>
                    </Button>
                  </form>
                </div>

                {books.length === 0 ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-white p-12 text-center transition-colors ${
                      isDraggingOver
                        ? 'border-zinc-900 bg-zinc-50'
                        : 'border-zinc-300 hover:border-zinc-400'
                    }`}
                  >
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-800">
                      <Library className="h-6 w-6" />
                    </div>
                    <h2 className="text-sm font-semibold text-zinc-900">
                      Thư viện sách của bạn đang trống
                    </h2>
                    <p className="mt-1 max-w-md text-xs leading-relaxed text-zinc-500">
                      Bấm vào đây hoặc kéo & thả các file sách <code>.pdf</code> từ máy tính vào để lưu vào thư viện. Sách sẽ được lưu lại cùng với mục lục và tiến độ trang đang đọc, cho phép bạn bôi đen bất kỳ từ/câu nào để dịch với Google Translate, Dunno và AI Ngữ cảnh.
                    </p>
                    <Button size="default" className="mt-4">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Chọn sách PDF từ máy tính</span>
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {filteredBooks.map((book) => {
                      const pct = Math.round(
                        (book.currentPage / Math.max(1, book.numPages)) * 100
                      );
                      const isEditing = editingBookId === book.id;

                      return (
                        <Card
                          key={book.id}
                          className="group flex flex-col overflow-hidden transition-shadow hover:shadow-md"
                        >
                          <div
                            onClick={() => openSavedBook(book.id)}
                            className="relative flex h-48 items-center justify-center bg-zinc-900/95 p-3 cursor-pointer overflow-hidden"
                          >
                            {book.coverDataUrl ? (
                              <img
                                src={book.coverDataUrl}
                                alt={book.title}
                                className="max-h-full w-auto rounded shadow transition-transform duration-200 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-36 w-28 items-center justify-center rounded bg-zinc-800 text-zinc-400">
                                <FileText className="h-8 w-8" />
                              </div>
                            )}
                            <div className="absolute top-2 right-2 rounded bg-zinc-950/75 px-1.5 py-0.5 text-[10px] font-medium text-zinc-100 backdrop-blur-xs">
                              {book.numPages} trang
                            </div>
                            <div className="absolute bottom-2 left-2 rounded bg-zinc-950/75 px-1.5 py-0.5 text-[10px] text-zinc-200 backdrop-blur-xs">
                              {formatFileSize(book.fileSize)}
                            </div>
                          </div>

                          <CardContent className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                            <div className="space-y-1">
                              {isEditing ? (
                                <div className="flex items-center gap-1">
                                  <Input
                                    value={editingTitle}
                                    onChange={(e) => setEditingTitle(e.target.value)}
                                    className="h-7 text-xs"
                                    autoFocus
                                  />
                                  <Button
                                    size="xs"
                                    variant="secondary"
                                    onClick={async () => {
                                      if (editingTitle.trim()) {
                                        await updateBookMeta(book.id, {
                                          title: editingTitle.trim()
                                        });
                                        await refreshLibrary();
                                      }
                                      setEditingBookId(null);
                                    }}
                                  >
                                    <Check className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="ghost"
                                    onClick={() => setEditingBookId(null)}
                                  >
                                    <X className="h-3 w-3" />
                                  </Button>
                                </div>
                              ) : (
                                <div className="flex items-start justify-between gap-1">
                                  <h4
                                    onClick={() => openSavedBook(book.id)}
                                    className="line-clamp-2 text-xs font-semibold text-zinc-900 hover:underline cursor-pointer"
                                    title={book.title}
                                  >
                                    {book.title}
                                  </h4>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingBookId(book.id);
                                      setEditingTitle(book.title);
                                    }}
                                    className="shrink-0 rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
                                    title="Đổi tên sách"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                </div>
                              )}

                              <div className="text-[11px] text-zinc-500">
                                Đọc lần cuối: {formatRelativeTime(book.lastReadAt)}
                              </div>
                            </div>

                            <div className="space-y-2.5">
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-zinc-600">
                                    Trang {book.currentPage} / {book.numPages}
                                  </span>
                                  <span className="font-semibold text-zinc-800">{pct}%</span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                                  <div
                                    style={{ width: `${Math.min(100, Math.max(3, pct))}%` }}
                                    className="h-full rounded-full bg-zinc-900"
                                  />
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  className="flex-1"
                                  onClick={() => openSavedBook(book.id)}
                                >
                                  <BookOpen className="h-3 w-3" />
                                  <span>
                                    {book.currentPage > 1
                                      ? `Đọc tiếp (Tr.${book.currentPage})`
                                      : 'Đọc sách'}
                                  </span>
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  onClick={async () => {
                                    await deleteBookFromLibrary(book.id);
                                    if (activeBook?.id === book.id) {
                                      setActiveBook(null);
                                      setPdfDoc(null);
                                    }
                                    refreshLibrary();
                                  }}
                                  className="text-zinc-500 hover:text-red-600"
                                  title="Xóa sách khỏi thư viện"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}

                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="flex min-h-[280px] cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-zinc-200 bg-white/60 p-6 text-center transition-colors hover:border-zinc-400 hover:bg-white"
                    >
                      <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700">
                        <Plus className="h-5 w-5" />
                      </div>
                      <div className="text-xs font-semibold text-zinc-800">Thêm sách PDF mới</div>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Chọn 1 hoặc nhiều file PDF từ máy tính (hoặc kéo thả vào đây)
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== VIEW 2: VIRTUA <VList> VIRTUALIZED PDF READER ==================== */}
          {!loading && viewMode === 'reader' && pdfDoc && (
            <VList
              ref={pdfListRef}
              data={pageNumbers}
              itemSize={pageHeight + 20}
              bufferSize={200}
              onScroll={handlePdfVirtualScroll}
              className="flex-1 h-full px-4"
            >
              {(pageNum) => (
                <PdfPageView
                  key={pageNum}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  scale={scale}
                  width={pageWidth}
                  height={pageHeight}
                  highlightCount={highlightCountsByPage.get(pageNum) || 0}
                />
              )}
            </VList>
          )}
        </main>
      </div>
    </div>
  );
};
