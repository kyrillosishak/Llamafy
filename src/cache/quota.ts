/**
 * Storage quota management and cache statistics
 */

import { openDatabase, STORES, StoredModel } from './db.js';
import { deleteModel } from './operations.js';
import type { CachedModelInfo } from '../types.js';
import { ErrorFactory } from '../errors/index.js';
import { getStorageManager } from '../wasm/polyfills.js';

export interface StorageInfo {
  quotaBytes: number;
  usedBytes: number;
  availableBytes: number;
}

/**
 * Gets storage quota information using StorageManager API with fallback
 */
export async function getStorageQuota(): Promise<StorageInfo> {
  try {
    const storageManager = getStorageManager();
    const estimate = await storageManager.estimate();
    const quota = estimate.quota || 0;
    const usage = estimate.usage || 0;
    
    return {
      quotaBytes: quota,
      usedBytes: usage,
      availableBytes: quota - usage,
    };
  } catch (error) {
    // Fallback if estimation fails
    console.warn('Storage estimation failed, using conservative fallback', error);
    
    return {
      quotaBytes: 1024 * 1024 * 1024, // 1GB fallback
      usedBytes: 0,
      availableBytes: 1024 * 1024 * 1024,
    };
  }
}

/**
 * Lists all cached models with their metadata
 */
export async function listCachedModels(): Promise<CachedModelInfo[]> {
  const db = await openDatabase();
  
  try {
    const transaction = db.transaction([STORES.MODELS], 'readonly');
    const store = transaction.objectStore(STORES.MODELS);
    
    return await new Promise<CachedModelInfo[]>((resolve, reject) => {
      const request = store.getAll();
      
      request.onsuccess = () => {
        const models = request.result as StoredModel[];
        const cachedModels: CachedModelInfo[] = models.map(model => ({
          name: model.name,
          sizeBytes: model.size,
          cachedAt: new Date(model.cachedAt),
          lastUsed: new Date(model.lastUsed),
        }));
        resolve(cachedModels);
      };
      
      request.onerror = () => reject(new Error(`Failed to list models: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Calculates total storage size used by cached models
 */
export async function getTotalCacheSize(): Promise<number> {
  const models = await listCachedModels();
  return models.reduce((total, model) => total + model.sizeBytes, 0);
}

/**
 * Gets the least recently used models
 */
export async function getLRUModels(): Promise<StoredModel[]> {
  const db = await openDatabase();
  
  try {
    const transaction = db.transaction([STORES.MODELS], 'readonly');
    const store = transaction.objectStore(STORES.MODELS);
    const index = store.index('lastUsed');
    
    return await new Promise<StoredModel[]>((resolve, reject) => {
      const request = index.getAll();
      
      request.onsuccess = () => {
        const models = request.result as StoredModel[];
        // Sort by lastUsed ascending (oldest first)
        models.sort((a, b) => a.lastUsed - b.lastUsed);
        resolve(models);
      };
      
      request.onerror = () => reject(new Error(`Failed to get LRU models: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Checks if there's enough storage space for a given size
 */
export async function hasEnoughSpace(requiredBytes: number): Promise<boolean> {
  const storageInfo = await getStorageQuota();
  
  // If quota is 0 (fallback), we can't determine, so return true
  if (storageInfo.quotaBytes === 0) {
    return true;
  }
  
  return storageInfo.availableBytes >= requiredBytes;
}

/**
 * Evicts least recently used models until enough space is available
 */
export async function evictModelsForSpace(requiredBytes: number): Promise<string[]> {
  const evictedModels: string[] = [];
  
  while (!(await hasEnoughSpace(requiredBytes))) {
    const lruModels = await getLRUModels();
    
    if (lruModels.length === 0) {
      // No more models to evict
      break;
    }
    
    // Evict the least recently used model
    const modelToEvict = lruModels[0];
    await deleteModel(modelToEvict.name);
    evictedModels.push(modelToEvict.name);
  }
  
  return evictedModels;
}

/**
 * Checks storage quota and evicts models if necessary before storing a new model
 */
export async function ensureStorageSpace(requiredBytes: number): Promise<void> {
  const hasSpace = await hasEnoughSpace(requiredBytes);
  
  if (!hasSpace) {
    const evictedModels = await evictModelsForSpace(requiredBytes);
    
    if (evictedModels.length > 0) {
      console.log(`Evicted ${evictedModels.length} model(s) to free space:`, evictedModels);
    }
    
    // Check again after eviction
    const hasSpaceAfterEviction = await hasEnoughSpace(requiredBytes);
    if (!hasSpaceAfterEviction) {
      const updatedStorageInfo = await getStorageQuota();
      throw ErrorFactory.storageQuotaExceeded(
        requiredBytes,
        updatedStorageInfo.availableBytes
      );
    }
  }
}

/**
 * Gets comprehensive cache statistics
 */
export async function getCacheStatistics() {
  const [models, storageInfo, totalSize] = await Promise.all([
    listCachedModels(),
    getStorageQuota(),
    getTotalCacheSize(),
  ]);
  
  return {
    models,
    totalSizeBytes: totalSize,
    quotaBytes: storageInfo.quotaBytes,
    usedBytes: storageInfo.usedBytes,
    availableBytes: storageInfo.availableBytes,
    modelCount: models.length,
  };
}
