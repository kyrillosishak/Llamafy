/**
 * IndexedDB wrapper for model caching
 * Handles database initialization and schema setup
 */

const DB_NAME = 'ml-inference-cache';
const DB_VERSION = 1;

// Object store names
export const STORES = {
  MODELS: 'models',
  REGISTRY: 'registry',
  CONFIG: 'config',
} as const;

export interface StoredModel {
  name: string;
  data: ArrayBuffer;
  checksum: string;
  size: number;
  cachedAt: number;
  lastUsed: number;
  metadata: any;
}

export interface StoredRegistry {
  version: string;
  models: any[];
  fetchedAt: number;
}

/**
 * Opens and initializes the IndexedDB database
 */
export async function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // Check if IndexedDB is available
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not available in this browser'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(new Error(`Failed to open IndexedDB: ${request.error?.message}`));
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // Create models object store
      if (!db.objectStoreNames.contains(STORES.MODELS)) {
        const modelsStore = db.createObjectStore(STORES.MODELS, { keyPath: 'name' });
        modelsStore.createIndex('lastUsed', 'lastUsed', { unique: false });
        modelsStore.createIndex('cachedAt', 'cachedAt', { unique: false });
      }

      // Create registry object store
      if (!db.objectStoreNames.contains(STORES.REGISTRY)) {
        db.createObjectStore(STORES.REGISTRY);
      }

      // Create config object store
      if (!db.objectStoreNames.contains(STORES.CONFIG)) {
        db.createObjectStore(STORES.CONFIG);
      }
    };
  });
}

/**
 * Closes the database connection
 */
export function closeDatabase(db: IDBDatabase): void {
  db.close();
}

/**
 * Deletes the entire database (for testing or cleanup)
 */
export async function deleteDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    
    request.onerror = () => {
      reject(new Error(`Failed to delete database: ${request.error?.message}`));
    };
    
    request.onsuccess = () => {
      resolve();
    };
  });
}
