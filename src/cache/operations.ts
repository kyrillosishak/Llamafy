/**
 * IndexedDB operations for model storage and retrieval
 */

import { openDatabase, STORES, StoredModel, StoredRegistry } from './db.js';
import type { ModelInfo } from '../types.js';
import { StorageError } from '../errors/index.js';

/**
 * Stores a model in IndexedDB with metadata
 */
export async function storeModel(
  name: string,
  data: ArrayBuffer,
  checksum: string,
  metadata: ModelInfo
): Promise<void> {
  const db = await openDatabase();
  
  try {
    const transaction = db.transaction([STORES.MODELS], 'readwrite');
    const store = transaction.objectStore(STORES.MODELS);
    
    const storedModel: StoredModel = {
      name,
      data,
      checksum,
      size: data.byteLength,
      cachedAt: Date.now(),
      lastUsed: Date.now(),
      metadata,
    };
    
    await new Promise<void>((resolve, reject) => {
      const request = store.put(storedModel);
      
      request.onsuccess = () => resolve();
      request.onerror = () => {
        const errorMessage = request.error?.message || 'Unknown error';
        
        // Check if it's a quota exceeded error
        if (
          request.error?.name === 'QuotaExceededError' ||
          errorMessage.toLowerCase().includes('quota')
        ) {
          reject(new StorageError(
            `Storage quota exceeded while storing model ${name}`,
            'STORAGE_QUOTA_EXCEEDED',
            {
              recoverable: true,
              details: {
                modelName: name,
                modelSize: data.byteLength,
                errorName: request.error?.name,
              },
            }
          ));
        } else {
          reject(new StorageError(
            `Failed to store model ${name}: ${errorMessage}`,
            'INFERENCE_FAILED',
            {
              recoverable: false,
              details: {
                modelName: name,
                errorName: request.error?.name,
                errorMessage,
              },
            }
          ));
        }
      };
    });
  } finally {
    db.close();
  }
}

/**
 * Retrieves a model from IndexedDB by name
 */
export async function getModel(name: string): Promise<ArrayBuffer | null> {
  const db = await openDatabase();
  
  try {
    const transaction = db.transaction([STORES.MODELS], 'readwrite');
    const store = transaction.objectStore(STORES.MODELS);
    
    const storedModel = await new Promise<StoredModel | null>((resolve, reject) => {
      const request = store.get(name);
      
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(new Error(`Failed to retrieve model: ${request.error?.message}`));
    });
    
    if (!storedModel) {
      return null;
    }
    
    // Update lastUsed timestamp
    storedModel.lastUsed = Date.now();
    await new Promise<void>((resolve, reject) => {
      const updateRequest = store.put(storedModel);
      updateRequest.onsuccess = () => resolve();
      updateRequest.onerror = () => reject(new Error(`Failed to update lastUsed: ${updateRequest.error?.message}`));
    });
    
    return storedModel.data;
  } finally {
    db.close();
  }
}

/**
 * Checks if a model exists in the cache
 */
export async function hasModel(name: string): Promise<boolean> {
  const db = await openDatabase();
  
  try {
    const transaction = db.transaction([STORES.MODELS], 'readonly');
    const store = transaction.objectStore(STORES.MODELS);
    
    return await new Promise<boolean>((resolve, reject) => {
      const request = store.getKey(name);
      
      request.onsuccess = () => resolve(request.result !== undefined);
      request.onerror = () => reject(new Error(`Failed to check model existence: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Deletes a specific model from the cache
 */
export async function deleteModel(name: string): Promise<void> {
  const db = await openDatabase();
  
  try {
    const transaction = db.transaction([STORES.MODELS], 'readwrite');
    const store = transaction.objectStore(STORES.MODELS);
    
    await new Promise<void>((resolve, reject) => {
      const request = store.delete(name);
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(new Error(`Failed to delete model: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Clears all models from the cache
 */
export async function clearAllModels(): Promise<void> {
  const db = await openDatabase();
  
  try {
    const transaction = db.transaction([STORES.MODELS], 'readwrite');
    const store = transaction.objectStore(STORES.MODELS);
    
    await new Promise<void>((resolve, reject) => {
      const request = store.clear();
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(new Error(`Failed to clear models: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Retrieves stored model metadata (without the data ArrayBuffer)
 */
export async function getModelMetadata(name: string): Promise<StoredModel | null> {
  const db = await openDatabase();
  
  try {
    const transaction = db.transaction([STORES.MODELS], 'readonly');
    const store = transaction.objectStore(STORES.MODELS);
    
    return await new Promise<StoredModel | null>((resolve, reject) => {
      const request = store.get(name);
      
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(new Error(`Failed to retrieve model metadata: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Verifies model integrity by comparing checksums
 */
export async function verifyModelChecksum(name: string, expectedChecksum: string): Promise<boolean> {
  const metadata = await getModelMetadata(name);
  
  if (!metadata) {
    return false;
  }
  
  return metadata.checksum === expectedChecksum;
}

/**
 * Computes SHA-256 checksum of an ArrayBuffer
 */
export async function computeChecksum(data: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return `sha256:${hashHex}`;
}

/**
 * Stores the model registry in IndexedDB
 */
export async function storeRegistry(version: string, models: ModelInfo[]): Promise<void> {
  const db = await openDatabase();
  
  try {
    const transaction = db.transaction([STORES.REGISTRY], 'readwrite');
    const store = transaction.objectStore(STORES.REGISTRY);
    
    const registry: StoredRegistry = {
      version,
      models,
      fetchedAt: Date.now(),
    };
    
    await new Promise<void>((resolve, reject) => {
      const request = store.put(registry, 'current');
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(new Error(`Failed to store registry: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Retrieves the cached registry from IndexedDB
 */
export async function getRegistry(): Promise<StoredRegistry | null> {
  const db = await openDatabase();
  
  try {
    const transaction = db.transaction([STORES.REGISTRY], 'readonly');
    const store = transaction.objectStore(STORES.REGISTRY);
    
    return await new Promise<StoredRegistry | null>((resolve, reject) => {
      const request = store.get('current');
      
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(new Error(`Failed to retrieve registry: ${request.error?.message}`));
    });
  } finally {
    db.close();
  }
}
