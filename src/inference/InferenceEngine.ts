/**
 * Inference Engine Core
 * Orchestrates the complete inference pipeline including model lifecycle management
 */

import type { ModelInfo, ProgressEvent } from '../types.js';
import { CacheManager } from '../cache/CacheManager.js';
import { RegistryManager } from '../registry/RegistryManager.js';
import { ModelDownloader } from '../downloader/ModelDownloader.js';
import { WasmBridge, type ModelConfig } from '../wasm/bridge.js';
import { WasmModuleLoader } from '../wasm/loader.js';
import { EventEmitter } from '../events/EventEmitter.js';
import type {
  ModelDownloadingEvent,
  ModelCachedEvent,
  ModelLoadingEvent,
  ModelLoadedEvent,
} from '../events/types.js';
import { 
  ErrorFactory, 
  isMLError,
  wrapError 
} from '../errors/index.js';

/**
 * Model lifecycle state
 */
type ModelState = 'unloaded' | 'downloading' | 'loading' | 'loaded' | 'error';

/**
 * Event emitter for progress tracking
 */
type ProgressCallback = (event: ProgressEvent) => void;

/**
 * Inference Engine Core
 * Manages model lifecycle and inference execution
 */
export class InferenceEngine {
  private cacheManager: CacheManager;
  private registryManager: RegistryManager;
  private downloader: ModelDownloader;
  private wasmBridge: WasmBridge | null = null;
  private wasmLoader: WasmModuleLoader | null = null;
  private eventEmitter: EventEmitter;
  
  private currentModel: string | null = null;
  private modelState: ModelState = 'unloaded';
  private progressCallbacks: Set<ProgressCallback> = new Set();

  constructor(
    cacheManager: CacheManager,
    registryManager: RegistryManager,
    downloader: ModelDownloader,
    eventEmitter?: EventEmitter
  ) {
    this.cacheManager = cacheManager;
    this.registryManager = registryManager;
    this.downloader = downloader;
    this.eventEmitter = eventEmitter || new EventEmitter();
    
    // Note: CacheManager and RegistryManager should be initialized with the same event emitter
    // This is handled by the factory/initialization code
  }

  /**
   * Ensures a model is loaded and ready for inference
   * Automatically handles download and loading if needed
   */
  async ensureModelLoaded(modelName: string, onProgress?: ProgressCallback): Promise<void> {
    // If the requested model is already loaded, we're done
    if (this.currentModel === modelName && this.modelState === 'loaded') {
      return;
    }

    // If a different model is loaded, unload it first
    if (this.currentModel && this.currentModel !== modelName) {
      await this.unloadModel();
    }

    // Get model info from registry
    const modelInfo = this.registryManager.getModelInfo(modelName);
    if (!modelInfo) {
      // Try to refresh registry and check again
      await this.registryManager.updateRegistry();
      const refreshedModelInfo = this.registryManager.getModelInfo(modelName);
      if (!refreshedModelInfo) {
        throw ErrorFactory.modelNotFound(modelName);
      }
      return this.ensureModelLoaded(modelName, onProgress);
    }

    // Check if model is in cache
    const isCached = await this.cacheManager.hasModel(modelName);

    if (!isCached) {
      // Verify model integrity if cached
      const isValid = await this.cacheManager.verifyIntegrity(modelName, modelInfo.checksum);
      if (!isValid && isCached) {
        // Model is corrupted, re-download
        console.warn(`Model ${modelName} is corrupted, re-downloading...`);
        await this.cacheManager.deleteModel(modelName);
        await this.downloadModel(modelInfo, onProgress);
      } else {
        // Model not cached - download it
        await this.downloadModel(modelInfo, onProgress);
      }
    } else {
      // Verify cached model integrity
      const isValid = await this.cacheManager.verifyIntegrity(modelName, modelInfo.checksum);
      if (!isValid) {
        // Model is corrupted, re-download
        console.warn(`Model ${modelName} is corrupted, re-downloading...`);
        
        // Emit error event
        this.eventEmitter.emit('error', {
          code: 'CHECKSUM_MISMATCH',
          category: 'model',
          message: `Cached model ${modelName} is corrupted, re-downloading`,
          recoverable: true,
          retryable: true,
          retrySuggestion: 'The model will be re-downloaded automatically',
        });
        
        await this.cacheManager.deleteModel(modelName);
        await this.downloadModel(modelInfo, onProgress);
      }
    }

    // Load model from cache into WASM
    await this.loadModelFromCache(modelName, onProgress);
  }

  /**
   * Downloads a model from the server
   */
  private async downloadModel(
    modelInfo: ModelInfo,
    onProgress?: ProgressCallback
  ): Promise<void> {
    this.modelState = 'downloading';
    
    // Emit model downloading event
    this.eventEmitter.emit('model-downloading', {
      modelName: modelInfo.name,
      size: modelInfo.size,
      url: modelInfo.url,
    } as ModelDownloadingEvent);

    this.emitProgress({
      stage: 'downloading',
      progress: 0,
    });

    try {
      const result = await this.downloader.downloadModel({
        modelInfo,
        onProgress: (event) => {
          // Emit download progress event
          this.eventEmitter.emit('model-download-progress', {
            ...event,
            modelName: modelInfo.name,
          });
          
          this.emitProgress(event);
          if (onProgress) {
            onProgress(event);
          }
        },
        eventEmitter: this.eventEmitter,
      });

      // Store in cache
      this.emitProgress({
        stage: 'caching',
        progress: 0,
      });

      await this.cacheManager.storeModel(
        modelInfo.name,
        result.data,
        modelInfo
      );

      this.emitProgress({
        stage: 'caching',
        progress: 100,
      });

      // Emit model cached event
      this.eventEmitter.emit('model-cached', {
        modelName: modelInfo.name,
        size: modelInfo.size,
        checksum: result.checksum,
        timestamp: Date.now(),
      } as ModelCachedEvent);
    } catch (error) {
      this.modelState = 'error';
      
      // Wrap error if it's not already an MLError
      const mlError = isMLError(error) ? error : wrapError(error, `Failed to download model ${modelInfo.name}`);
      
      // Emit error event
      this.eventEmitter.emit('error', {
        code: mlError.code,
        category: mlError.category,
        message: mlError.message,
        recoverable: mlError.recoverable,
        retryable: mlError.retryable,
        error: mlError,
        details: mlError.details,
      });
      
      throw mlError;
    }
  }

  /**
   * Loads a model from cache into WASM
   */
  private async loadModelFromCache(
    modelName: string,
    onProgress?: ProgressCallback
  ): Promise<void> {
    this.modelState = 'loading';
    const loadStartTime = performance.now();
    
    // Get model data from cache first to get size
    const modelData = await this.cacheManager.getModel(modelName);
    if (!modelData) {
      throw ErrorFactory.modelNotFound(modelName);
    }
    
    // Validate model format (basic check for GGUF magic number)
    const isValidFormat = this.validateModelFormat(modelData);
    if (!isValidFormat) {
      throw ErrorFactory.invalidModelFormat(
        modelName,
        'Invalid GGUF format or corrupted model file'
      );
    }

    // Emit model loading event
    this.eventEmitter.emit('model-loading', {
      modelName,
      size: modelData.byteLength,
    } as ModelLoadingEvent);

    this.emitProgress({
      stage: 'loading',
      progress: 0,
    });

    try {
      this.emitProgress({
        stage: 'loading',
        progress: 30,
      });

      // Initialize WASM if not already done
      if (!this.wasmBridge) {
        await this.initializeWasm();
      }

      this.emitProgress({
        stage: 'loading',
        progress: 50,
      });

      // Load model into WASM
      if (!this.wasmBridge) {
        throw new Error('WASM bridge not initialized');
      }

      const config: ModelConfig = {
        // Use defaults for now
      };

      await this.wasmBridge.loadModel(modelData, config);

      this.emitProgress({
        stage: 'loading',
        progress: 100,
      });

      this.currentModel = modelName;
      this.modelState = 'loaded';

      const loadTimeMs = performance.now() - loadStartTime;

      // Emit model loaded event
      this.eventEmitter.emit('model-loaded', {
        modelName,
        memoryUsage: modelData.byteLength,
        loadTimeMs,
      } as ModelLoadedEvent);

      if (onProgress) {
        onProgress({
          stage: 'loading',
          progress: 100,
        });
      }
    } catch (error) {
      this.modelState = 'error';
      
      // Wrap error if it's not already an MLError
      const mlError = isMLError(error) ? error : wrapError(error, `Failed to load model ${modelName}`);
      
      // Emit error event
      this.eventEmitter.emit('error', {
        code: mlError.code,
        category: mlError.category,
        message: mlError.message,
        recoverable: mlError.recoverable,
        retryable: mlError.retryable,
        error: mlError,
        details: mlError.details,
      });
      
      throw mlError;
    }
  }

  /**
   * Initializes the WASM module
   */
  private async initializeWasm(): Promise<void> {
    if (!this.wasmLoader) {
      this.wasmLoader = new WasmModuleLoader();
    }

    const module = await this.wasmLoader.loadModule();
    this.wasmBridge = new WasmBridge(module);
  }

  /**
   * Unloads the current model and frees resources
   */
  async unloadModel(): Promise<void> {
    if (this.wasmBridge && this.modelState === 'loaded') {
      await this.wasmBridge.unloadModel();
    }

    this.currentModel = null;
    this.modelState = 'unloaded';
  }

  /**
   * Gets the currently loaded model name
   */
  getCurrentModel(): string | null {
    return this.currentModel;
  }

  /**
   * Gets the current model state
   */
  getModelState(): ModelState {
    return this.modelState;
  }

  /**
   * Checks if a model is currently loaded
   */
  isModelLoaded(): boolean {
    return this.modelState === 'loaded' && this.wasmBridge !== null;
  }

  /**
   * Gets the WASM bridge instance (for inference execution)
   */
  getWasmBridge(): WasmBridge | null {
    return this.wasmBridge;
  }

  /**
   * Registers a progress callback
   */
  onProgress(callback: ProgressCallback): void {
    this.progressCallbacks.add(callback);
  }

  /**
   * Unregisters a progress callback
   */
  offProgress(callback: ProgressCallback): void {
    this.progressCallbacks.delete(callback);
  }

  /**
   * Emits progress events to all registered callbacks
   */
  private emitProgress(event: ProgressEvent): void {
    this.progressCallbacks.forEach((callback) => {
      try {
        callback(event);
      } catch (error) {
        console.error('Error in progress callback:', error);
      }
    });
  }

  /**
   * Gets the event emitter instance
   */
  getEventEmitter(): EventEmitter {
    return this.eventEmitter;
  }

  /**
   * Cleanup and free all resources
   */
  async destroy(): Promise<void> {
    await this.unloadModel();
    
    if (this.wasmBridge) {
      this.wasmBridge.destroy();
      this.wasmBridge = null;
    }

    this.progressCallbacks.clear();
    this.eventEmitter.removeAllListeners();
  }

  /**
   * Validates model format by checking for GGUF magic number
   */
  private validateModelFormat(data: ArrayBuffer): boolean {
    // GGUF files start with magic number "GGUF" (0x47475546)
    if (data.byteLength < 4) {
      return false;
    }

    const view = new DataView(data);
    const magic = view.getUint32(0, true); // little-endian
    
    // GGUF magic number: 0x46554747 (little-endian) or "GGUF" in ASCII
    const GGUF_MAGIC = 0x46554747;
    
    return magic === GGUF_MAGIC;
  }

  /**
   * Gets model metadata from cache
   */
  async getModelMetadata(modelName: string) {
    return this.cacheManager.getModelMetadata(modelName);
  }
}
