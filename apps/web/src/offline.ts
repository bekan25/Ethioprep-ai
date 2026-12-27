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
export type OfflineProfile = {
  id: 'current';
  user: { id: string; name: string; email: string; role: 'student' };
  expiresAt: string;
  salt: string;
  verifier: string;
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
const DB_VERSION = 2;
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('packs')) db.createObjectStore('packs', { keyPath: 'subjectId' });
      if (!db.objectStoreNames.contains('pendingAttempts')) db.createObjectStore('pendingAttempts', { keyPath: 'id', autoIncrement: true });
      if (!db.objectStoreNames.contains('offlineProfile')) db.createObjectStore('offlineProfile', { keyPath: 'id' });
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

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

async function deriveOfflineVerifier(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']
  );
  const saltBuffer = new ArrayBuffer(salt.byteLength);
  new Uint8Array(saltBuffer).set(salt);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBuffer, iterations: 310000, hash: 'SHA-256' },
    material,
    256
  );
  return new Uint8Array(bits);
}

export async function saveOfflineProfile(user: OfflineProfile['user'], password: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const verifier = await deriveOfflineVerifier(password, salt);
  const profile: OfflineProfile = {
    id: 'current',
    user,
    expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    salt: bytesToBase64(salt),
    verifier: bytesToBase64(verifier)
  };
  await withStore<void>('offlineProfile', 'readwrite', (store, resolve, reject) => {
    const request = store.put(profile);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function getOfflineProfile(): Promise<OfflineProfile['user'] | null> {
  return withStore<OfflineProfile['user'] | null>('offlineProfile', 'readwrite', (store, resolve, reject) => {
    const request = store.get('current');
    request.onsuccess = () => {
      const profile = request.result as OfflineProfile | undefined;
      if (!profile || new Date(profile.expiresAt).getTime() <= Date.now() || profile.user.role !== 'student') {
        if (profile) store.delete('current');
        resolve(null);
        return;
      }
      resolve(profile.user);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function verifyOfflineProfile(email: string, password: string): Promise<OfflineProfile['user'] | null> {
  const profile = await withStore<OfflineProfile | null>('offlineProfile', 'readonly', (store, resolve, reject) => {
    const request = store.get('current');
    request.onsuccess = () => resolve((request.result as OfflineProfile | undefined) || null);
    request.onerror = () => reject(request.error);
  });
  if (!profile || profile.user.role !== 'student' ||
      new Date(profile.expiresAt).getTime() <= Date.now() ||
      profile.user.email.toLowerCase() !== email.trim().toLowerCase()) return null;

  try {
    const actual = await deriveOfflineVerifier(password, base64ToBytes(profile.salt));
    const expected = base64ToBytes(profile.verifier);
    if (actual.length !== expected.length) return null;
    let difference = 0;
    for (let i = 0; i < actual.length; i++) difference |= actual[i] ^ expected[i];
    return difference === 0 ? profile.user : null;
  } catch {
    return null;
  }
}

export async function clearOfflineProfile(): Promise<void> {
  await withStore<void>('offlineProfile', 'readwrite', (store, resolve, reject) => {
    const request = store.delete('current');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
