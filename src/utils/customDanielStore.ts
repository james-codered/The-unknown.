/**
 * Persistent IndexedDB store for the user's custom Daniel GLB file.
 * Keeps metadata under a separate key so UI checks never pull the 15 MB binary into RAM.
 */

const DB_NAME = 'the-unknown-custom-assets';
const DB_VERSION = 1;
const STORE_NAME = 'models';
const KEY_BINARY = 'daniel-glb';
const KEY_META = 'daniel-meta';

const GLB_MAGIC = 0x46546c67; // "glTF"

export interface CustomDanielMeta {
  fileName: string;
  byteLength: number;
  savedAt: string;
}

export interface CustomDanielRecord extends CustomDanielMeta {
  buffer: ArrayBuffer;
}

function openAssetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open local model storage.'));
  });
}

export function validateGlbBuffer(buffer: ArrayBuffer): void {
  if (!buffer || buffer.byteLength < 20) {
    throw new Error('The selected file is empty or too small to be a valid GLB model.');
  }
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  if (magic !== GLB_MAGIC) {
    throw new Error(
      'Invalid GLB file header. Please select a binary .glb model such as daniel-formal-mobile.glb.',
    );
  }
  if (version !== 2) {
    throw new Error(`Unsupported glTF version (${version}). Please export a glTF 2.0 .glb file.`);
  }
}

export async function saveCustomDanielGlb(
  fileName: string,
  buffer: ArrayBuffer,
): Promise<CustomDanielMeta> {
  validateGlbBuffer(buffer);
  const meta: CustomDanielMeta = {
    fileName,
    byteLength: buffer.byteLength,
    savedAt: new Date().toISOString(),
  };

  // Copy buffer so subsequent Three.js parsing can never detach stored bytes
  const storedCopy = buffer.slice(0);
  const db = await openAssetDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(storedCopy, KEY_BINARY);
      store.put(meta, KEY_META);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save custom model.'));
      tx.onabort = () => reject(tx.error ?? new Error('Saving custom model was aborted.'));
    });
  } finally {
    db.close();
  }
  return meta;
}

export async function loadCustomDanielGlb(): Promise<CustomDanielRecord | null> {
  let db: IDBDatabase;
  try {
    db = await openAssetDb();
  } catch {
    return null;
  }

  try {
    const result = await new Promise<{ buffer: unknown; meta: unknown }>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const binReq = store.get(KEY_BINARY);
      const metaReq = store.get(KEY_META);
      let buffer: unknown;
      let meta: unknown;
      binReq.onsuccess = () => {
        buffer = binReq.result;
      };
      metaReq.onsuccess = () => {
        meta = metaReq.result;
      };
      tx.oncomplete = () => resolve({ buffer, meta });
      tx.onerror = () => reject(tx.error ?? new Error('Failed to read stored model.'));
    });

    if (!(result.buffer instanceof ArrayBuffer) || result.buffer.byteLength < 20) {
      return null;
    }

    const meta = result.meta as Partial<CustomDanielMeta> | undefined;
    return {
      buffer: result.buffer,
      fileName: typeof meta?.fileName === 'string' ? meta.fileName : 'custom-daniel.glb',
      byteLength: result.buffer.byteLength,
      savedAt: typeof meta?.savedAt === 'string' ? meta.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export async function loadCustomDanielMeta(): Promise<CustomDanielMeta | null> {
  let db: IDBDatabase;
  try {
    db = await openAssetDb();
  } catch {
    return null;
  }

  try {
    const meta = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(KEY_META);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (!meta || typeof meta !== 'object') return null;
    const rec = meta as Partial<CustomDanielMeta>;
    if (typeof rec.fileName !== 'string' || typeof rec.byteLength !== 'number') return null;
    return {
      fileName: rec.fileName,
      byteLength: rec.byteLength,
      savedAt: typeof rec.savedAt === 'string' ? rec.savedAt : '',
    };
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export async function clearCustomDanielGlb(): Promise<void> {
  let db: IDBDatabase;
  try {
    db = await openAssetDb();
  } catch {
    return;
  }

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(KEY_BINARY);
      store.delete(KEY_META);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
