/**
 * Cache Manager - Main interface for model caching operations
 */

import type { ModelInfo, CacheInfo, CachedModelInfo } from '../types.js';
import {
  storeModel,
  getModel,
  hasModel,
  deleteModel as deleteModelOp,
  clearAllModels,
  verifyModelChecksum,
  computeChecksum,
  getModelMetadata,
} from './operations.js';
import {
  getStorageQuota,
  listCachedModels,
  ensureStorageSpace,
  getCacheStatistics,
} from './quota.js';
import type { EventEmitter } from '../events/EventEmitter.js';

/**
 * CacheManager handles all model caching operations
 */
export class CacheManager {
  private eventEmitter?: EventEmitter;

  constructor(eventEmitter?: EventEmitter) {
    this.eventEmitter = eventEmitter;
  }
  /**
   * Checks if a model exists in the cache
   */
  async hasModel(name: string): Promise<boolean> {
    return hasModel(name);
  }

  /**
   * Retrieves a model from the cache
   */
  async getModel(name: string): Promise<ArrayBuffer | null> {
    return getModel(name);
  }

  /**
   * Stores a model in the cache with integrity verification
   */
  async storeModel(
    name: string,
    data: ArrayBuffer,
    metadata: ModelInfo
  ): Promise<void> {
    try {
      // Ensure we have enough storage space
      await ensureStorageSpace(data.byteLength);

      // Compute checksum for integrity
      const checksum = await computeChecksum(data);

      // Store the model
      await storeModel(name, data, checksum, metadata);
    } catch (error) {
      // Get storage statistics for better error messages
      const stats = await getCacheStatistics().catch(() => null);
      
      // Emit storage error event
      if (this.eventEmitter) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const isQuotaError = errorMessage.toLowerCase().includes('storage') || 
                            errorMessage.toLowerCase().includes('quota');

        const details: Record<string, any> = {
          modelName: name,
          modelSize: data.byteLength,
        };

        // Add storage statistics if available
        if (stats) {
          details.totalCachedModels = stats.modelCount;
          details.totalCacheSize = stats.totalSizeBytes;
          details.availableSpace = stats.availableBytes;
          details.quotaBytes = stats.quotaBytes;
        }

        this.eventEmitter.emit('error', {
          code: isQuotaError ? 'STORAGE_QUOTA_EXCEEDED' : 'INFERENCE_FAILED',
          category: 'storage',
          message: `Failed to store model ${name}: ${errorMessage}`,
          recoverable: isQuotaError,
          retryable: false,
          retrySuggestion: isQuotaError ? 'Clear some cached models to free up space' : undefined,
          error: error instanceof Error ? error : new Error(String(error)),
          details,
        });
      }
      throw error;
    }
  }

  /**
   * Deletes a specific model from the cache
   */
  async deleteModel(name: string): Promise<void> {
    return deleteModelOp(name);
  }

  /**
   * Clears all cached models
   */
  async clearCache(): Promise<void> {
    return clearAllModels();
  }

  /**
   * Verifies the integrity of a cached model
   */
  async verifyIntegrity(name: string, expectedChecksum: string): Promise<boolean> {
    return verifyModelChecksum(name, expectedChecksum);
  }

  /**
   * Lists all cached models
   */
  async listModels(): Promise<CachedModelInfo[]> {
    return listCachedModels();
  }

  /**
   * Gets comprehensive cache information
   */
  async getCacheInfo(): Promise<CacheInfo> {
    const stats = await getCacheStatistics();
    
    return {
      models: stats.models,
      totalSizeBytes: stats.totalSizeBytes,
      quotaBytes: stats.quotaBytes,
      usedBytes: stats.usedBytes,
    };
  }

  /**
   * Gets storage quota information
   */
  async getStorageInfo() {
    return getStorageQuota();
  }

  /**
   * Gets model metadata without loading the full model data
   */
  async getModelMetadata(name: string) {
    return getModelMetadata(name);
  }
}
