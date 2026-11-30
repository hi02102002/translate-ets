/**
 * IndexedDB Persistent PDF Book Library Manager
 * Stores PDF binaries, auto-generated cover thumbnails, reading progress (currentPage, scale),
 * bookmarks, and saved text highlights/notes per book.
 */

export interface BookBookmark {
  page: number;
  label: string;
  createdAt: number;
}

export type HighlightColor = 'amber' | 'emerald' | 'sky' | 'rose';

export interface BookHighlight {
  id: string;
  page: number;
  text: string;
  translation?: string;
  note?: string;
  color: HighlightColor;
  createdAt: number;
}

export interface BookMeta {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  numPages: number;
  currentPage: number;
  scale: number;
  coverDataUrl: string;
  addedAt: number;
  lastReadAt: number;
  bookmarks: BookBookmark[];
  highlights?: BookHighlight[];
}

const DB_NAME = 'translate_ets_pdf_library';
const DB_VERSION = 1;
const STORE_META = 'books_meta';
const STORE_DATA = 'books_data';

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        const metaStore = db.createObjectStore(STORE_META, { keyPath: 'id' });
        metaStore.createIndex('lastReadAt', 'lastReadAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_DATA)) {
        db.createObjectStore(STORE_DATA, { keyPath: 'id' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Không thể mở cơ sở dữ liệu thư viện sách'));
  });
}

export async function listBooks(): Promise<BookMeta[]> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const store = tx.objectStore(STORE_META);
    const req = store.getAll();
    req.onsuccess = () => {
      const list: BookMeta[] = Array.isArray(req.result) ? req.result : [];
      list.sort((a, b) => (b.lastReadAt || b.addedAt) - (a.lastReadAt || a.addedAt));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getBookMeta(id: string): Promise<BookMeta | null> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function getBookBytes(id: string): Promise<ArrayBuffer | null> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DATA, 'readonly');
    const req = tx.objectStore(STORE_DATA).get(id);
    req.onsuccess = async () => {
      const record = req.result;
      if (!record) {
        resolve(null);
        return;
      }
      if (record.blob instanceof Blob) {
        const buf = await record.blob.arrayBuffer();
        resolve(buf);
      } else if (record.data instanceof ArrayBuffer) {
        resolve(record.data);
      } else if (record.data?.buffer instanceof ArrayBuffer) {
        resolve(record.data.buffer);
      } else {
        resolve(null);
      }
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveBookToLibrary(
  meta: BookMeta,
  pdfBytes: ArrayBuffer
): Promise<BookMeta> {
  const db = await openLibraryDb();
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_DATA], 'readwrite');
    tx.objectStore(STORE_META).put(meta);
    tx.objectStore(STORE_DATA).put({ id: meta.id, blob });

    tx.oncomplete = () => resolve(meta);
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateBookMeta(
  id: string,
  patch: Partial<BookMeta>
): Promise<BookMeta | null> {
  const existing = await getBookMeta(id);
  if (!existing) return null;

  const updated: BookMeta = {
    ...existing,
    ...patch,
    id: existing.id
  };

  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put(updated);
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteBookFromLibrary(id: string): Promise<void> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_DATA], 'readwrite');
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_DATA).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
