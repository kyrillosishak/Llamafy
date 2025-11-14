/**
 * Model Registry Manager
 * Handles fetching, caching, and managing the model registry
 */

import { ModelInfo, ModelRegistry } from '../types.js';
import { openDatabase, STORES, StoredRegistry } from '../cache/db.js';
import { EventEmitter } from '../events/EventEmitter.js';
import type { RegistryUpdatedEvent } from '../events/types.js';
import { 
  NetworkError, 
  ModelError, 
  ErrorFactory,
  isMLError 
} from '../errors/index.js';
import { withTimeoutAndRetry } from '../downloader/RetryHandler.js';

const REGISTRY_KEY = 'current';
const REGISTRY_FETCH_TIMEOUT_MS = 30000; // 30 seconds

/**
 * Validates the registry format
 */
function validateRegistry(data: any): data is ModelRegistry {
  if (!data || typeof data !== 'object') {
    return false;
  }

  if (typeof data.version !== 'string') {
    return false;
  }

  if (!Array.isArray(data.models)) {
    return false;
  }

  // Validate each model in the registry
  for (const model of data.models) {
    if (
      typeof model.name !== 'string' ||
      typeof model.displayName !== 'string' ||
      typeof model.description !== 'string' ||
      typeof model.size !== 'number' ||
      model.format !== 'gguf' ||
      typeof model.contextLength !== 'number' ||
      typeof model.url !== 'string' ||
      typeof model.checksum !== 'string'
    ) {
      return false;
    }

    // Validate quantization type - support all modern GGUF quantization formats
    const validQuantizations = [
      'Q4_0', 'Q4_1', 'Q5_0', 'Q5_1', 'Q8_0', 'F16', 'F32',
      'Q2_K', 'Q3_K_S', 'Q3_K_M', 'Q3_K_L',
      'Q4_K_S', 'Q4_K_M', 'Q5_K_S', 'Q5_K_M', 'Q6_K',
      'IQ1_S', 'IQ2_XXS', 'IQ2_XS', 'IQ3_XXS', 'IQ3_S', 'IQ4_NL', 'IQ4_XS'
    ];
    if (!validQuantizations.includes(model.quantization)) {
      return false;
    }
  }

  return true;
}

/**
 * Model Registry Manager
 * Manages the model registry including fetching, caching, and lookups
 */
export class RegistryManager {
  private modelServerUrl: string;
  private cachedRegistry: ModelInfo[] | null = null;
  private eventEmitter: EventEmitter;

  constructor(modelServerUrl: string, eventEmitter?: EventEmitter) {
    this.modelServerUrl = modelServerUrl.endsWith('/') 
      ? modelServerUrl.slice(0, -1) 
      : modelServerUrl;
    this.eventEmitter = eventEmitter || new EventEmitter();
  }

  /**
   * Fetches the registry from the model server
   * Falls back to cached registry on network failure
   */
  async fetchRegistry(): Promise<ModelInfo[]> {
    try {
      const registryUrl = `${this.modelServerUrl}/registry.json`;
      
      // Fetch with timeout and retry logic
      const data = await withTimeoutAndRetry(
        async () => {
          const response = await fetch(registryUrl, {
            method: 'GET',
            headers: {
              'Accept': 'application/json',
            },
          });

          if (!response.ok) {
            throw ErrorFactory.fromHttpError(
              response.status,
              response.statusText,
              registryUrl
            );
          }

          return response.json();
        },
        {
          maxAttempts: 3,
          initialDelayMs: 1000,
          timeoutMs: REGISTRY_FETCH_TIMEOUT_MS,
          eventEmitter: this.eventEmitter,
          operationName: 'registry fetch',
        }
      );

      // Validate the registry format
      if (!validateRegistry(data)) {
        throw new ModelError(
          'Invalid registry format received from server',
          'INVALID_MODEL_FORMAT',
          {
            recoverable: false,
            details: { reason: 'Invalid registry structure' },
          }
        );
      }

      // Cache the registry
      await this.cacheRegistry(data);

      // Update in-memory cache
      this.cachedRegistry = data.models;

      // Emit registry updated event
      this.eventEmitter.emit('registry-updated', {
        modelCount: data.models.length,
        version: data.version,
        timestamp: Date.now(),
      } as RegistryUpdatedEvent);

      return data.models;
    } catch (error) {
      // Try to fall back to cached registry for network errors
      if (isMLError(error) && error.category === 'network') {
        const cached = await this.loadCachedRegistry();
        if (cached) {
          console.warn('Using cached registry due to network error:', error.message);
          
          // Emit error event but continue with cached data
          this.eventEmitter.emit('error', {
            code: error.code,
            category: error.category,
            message: `${error.message} - Using cached registry`,
            recoverable: true,
            retryable: error.retryable,
            details: error.details,
            error: error,
          });
          
          return cached;
        }
      }

      // Handle JSON parsing errors
      if (error instanceof SyntaxError) {
        throw new ModelError(
          'Failed to parse registry JSON',
          'INVALID_MODEL_FORMAT',
          {
            recoverable: false,
            cause: error,
            details: { reason: 'JSON parsing failed' },
          }
        );
      }

      // If it's already an MLError, rethrow it
      if (isMLError(error)) {
        throw error;
      }

      // Wrap unknown errors
      throw new NetworkError(
        `Unexpected error fetching registry: ${error}`,
        {
          retryable: false,
          cause: error instanceof Error ? error : undefined,
          details: { originalError: String(error) },
        }
      );
    }
  }

  /**
   * Gets the cached registry from memory or IndexedDB
   */
  getCachedRegistry(): ModelInfo[] | null {
    // Return in-memory cache if available
    if (this.cachedRegistry) {
      return this.cachedRegistry;
    }

    // Try to load from IndexedDB synchronously is not possible
    // This method returns null if not in memory
    // Use loadCachedRegistry() for async loading
    return null;
  }

  /**
   * Loads the cached registry from IndexedDB
   */
  async loadCachedRegistry(): Promise<ModelInfo[] | null> {
    try {
      const db = await openDatabase();
      
      try {
        const transaction = db.transaction([STORES.REGISTRY], 'readonly');
        const store = transaction.objectStore(STORES.REGISTRY);
        const request = store.get(REGISTRY_KEY);

        const storedRegistry = await new Promise<StoredRegistry | undefined>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });

        if (storedRegistry) {
          this.cachedRegistry = storedRegistry.models;
          return storedRegistry.models;
        }

        return null;
      } finally {
        db.close();
      }
    } catch (error) {
      console.error('Failed to load cached registry:', error);
      return null;
    }
  }

  /**
   * Caches the registry in IndexedDB
   */
  private async cacheRegistry(registry: ModelRegistry): Promise<void> {
    try {
      const db = await openDatabase();
      
      try {
        const transaction = db.transaction([STORES.REGISTRY], 'readwrite');
        const store = transaction.objectStore(STORES.REGISTRY);

        const storedRegistry: StoredRegistry = {
          version: registry.version,
          models: registry.models,
          fetchedAt: Date.now(),
        };

        const request = store.put(storedRegistry, REGISTRY_KEY);

        await new Promise<void>((resolve, reject) => {
          request.onsuccess = () => resolve();
          request.onerror = () => reject(request.error);
        });
      } finally {
        db.close();
      }
    } catch (error) {
      // Log but don't throw - caching failure shouldn't break the flow
      console.error('Failed to cache registry:', error);
    }
  }

  /**
   * Gets model information by name
   */
  getModelInfo(name: string): ModelInfo | null {
    if (!this.cachedRegistry) {
      return null;
    }

    const model = this.cachedRegistry.find(m => m.name === name);
    return model || null;
  }

  /**
   * Updates the registry by fetching from the server
   */
  async updateRegistry(): Promise<void> {
    const models = await this.fetchRegistry();
    
    // Emit registry updated event
    this.eventEmitter.emit('registry-updated', {
      modelCount: models.length,
      version: '1.0.0', // TODO: Get from registry
      timestamp: Date.now(),
    } as RegistryUpdatedEvent);
  }

  /**
   * Gets the event emitter instance
   */
  getEventEmitter(): EventEmitter {
    return this.eventEmitter;
  }

  /**
   * Lists all available models
   * Loads from cache if not already in memory, then optionally refreshes
   */
  async listModels(): Promise<ModelInfo[]> {
    // If we have cached registry in memory, return it
    if (this.cachedRegistry) {
      return this.cachedRegistry;
    }

    // Try to load from IndexedDB cache
    const cached = await this.loadCachedRegistry();
    if (cached) {
      return cached;
    }

    // If no cache, fetch from server
    return await this.fetchRegistry();
  }
}
