/**
 * Partial Download Cache
 * Stores partial download progress in IndexedDB for potential resume
 */

import { openDatabase, STORES } from '../cache/db.js';

interface PartialDownload {
  modelName: string;
  bytesTransferred: number;
  timestamp: number;
}

/**
 * Stores partial download progress
 */
export async function storePartialDownload(
  modelName: string,
  bytesTransferred: number
): Promise<void> {
  const db = await openDatabase();

  try {
    const transaction = db.transaction([STORES.CONFIG], 'readwrite');
    const store = transaction.objectStore(STORES.CONFIG);

    const partial: PartialDownload = {
      modelName,
      bytesTransferred,
      timestamp: Date.now(),
    };

    await new Promise<void>((resolve, reject) => {
      const request = store.put(partial, `partial_download_${modelName}`);

      request.onsuccess = () => resolve();
      request.onerror = () =>
        reject(new Error(`Failed to store partial download: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Retrieves partial download progress
 */
export async function getPartialDownload(modelName: string): Promise<PartialDownload | null> {
  const db = await openDatabase();

  try {
    const transaction = db.transaction([STORES.CONFIG], 'readonly');
    const store = transaction.objectStore(STORES.CONFIG);

    return await new Promise<PartialDownload | null>((resolve, reject) => {
      const request = store.get(`partial_download_${modelName}`);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () =>
        reject(new Error(`Failed to retrieve partial download: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Deletes partial download progress
 */
export async function deletePartialDownload(modelName: string): Promise<void> {
  const db = await openDatabase();

  try {
    const transaction = db.transaction([STORES.CONFIG], 'readwrite');
    const store = transaction.objectStore(STORES.CONFIG);

    await new Promise<void>((resolve, reject) => {
      const request = store.delete(`partial_download_${modelName}`);

      request.onsuccess = () => resolve();
      request.onerror = () =>
        reject(new Error(`Failed to delete partial download: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Clears all partial download records
 */
export async function clearAllPartialDownloads(): Promise<void> {
  const db = await openDatabase();

  try {
    const transaction = db.transaction([STORES.CONFIG], 'readwrite');
    const store = transaction.objectStore(STORES.CONFIG);

    // Get all keys
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const request = store.getAllKeys();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error(`Failed to get keys: ${request.error?.message}`));
    });

    // Delete all partial download keys
    for (const key of keys) {
      if (typeof key === 'string' && key.startsWith('partial_download_')) {
        await new Promise<void>((resolve, reject) => {
          const request = store.delete(key);
          request.onsuccess = () => resolve();
          request.onerror = () =>
            reject(new Error(`Failed to delete key ${key}: ${request.error?.message}`));
        });
      }
    }
  } finally {
    db.close();
  }
}
