export type OfflineQuestion = {
  id: string;
  prompt: string;
  options: string[];
  difficulty: string;
  source_label: string;
  grade_level?: number;
  curriculum_version?: string;
  language?: string;
  source_type?: string;
  source_year?: number | null;
  chapter_name?: string;
};
export type OfflinePack = {
  subjectId: string;
  subjectName: string;
  downloadedAt: string;
  questions: OfflineQuestion[];
};
export type PendingAttempt = {
  id?: number;
  userId: string;
  clientAttemptId: string;
  questionId: string;
  selectedOption: number;
  durationSeconds: number;
  createdAt: string;
};

const DB_NAME = 'ethioprep-offline-v1';
const DB_VERSION = 1;
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('packs')) db.createObjectStore('packs', { keyPath: 'subjectId' });
      if (!db.objectStoreNames.contains('pendingAttempts')) db.createObjectStore('pendingAttempts', { keyPath: 'id', autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Offline storage could not be opened.'));
  });
}
async function withStore<T>(storeName: string, mode: IDBTransactionMode, action: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason: unknown) => void) => void): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    action(tx.objectStore(storeName), resolve, reject);
    tx.oncomplete = () => db.close();
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
export async function saveOfflinePack(pack: OfflinePack): Promise<void> {
  await withStore<void>('packs', 'readwrite', (store, resolve, reject) => {
    const request = store.put(pack);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
export async function listOfflinePacks(): Promise<OfflinePack[]> {
  return withStore<OfflinePack[]>('packs', 'readonly', (store, resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result as OfflinePack[]);
    request.onerror = () => reject(request.error);
  });
}
export async function queueOfflineAttempt(attempt: PendingAttempt): Promise<void> {
  await withStore<void>('pendingAttempts', 'readwrite', (store, resolve, reject) => {
    const request = store.add(attempt);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
export async function listPendingAttempts(): Promise<PendingAttempt[]> {
  return withStore<PendingAttempt[]>('pendingAttempts', 'readonly', (store, resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result as PendingAttempt[]);
    request.onerror = () => reject(request.error);
  });
}
export async function removePendingAttempt(id: number): Promise<void> {
  await withStore<void>('pendingAttempts', 'readwrite', (store, resolve, reject) => {
    const request = store.delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
