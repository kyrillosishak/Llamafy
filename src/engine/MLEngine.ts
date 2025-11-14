/**
 * ML Engine - Main public API for the browser ML inference framework
 * Orchestrates all components and provides the primary interface for developers
 */

import type {
  MLEngine as IMLEngine,
  EngineConfig,
  EngineStatus,
  EngineEvent,
  EventCallback,
  ModelInfo,
  ChatOptions,
  ChatResponse,
  GenerateOptions,
  GenerateResponse,
  CacheInfo,
} from '../types.js';
import { CacheManager } from '../cache/CacheManager.js';
import { RegistryManager } from '../registry/RegistryManager.js';
import { ModelDownloader } from '../downloader/ModelDownloader.js';
import { InferenceEngine } from '../inference/InferenceEngine.js';
import { InferencePipeline } from '../inference/pipeline.js';
import { EventEmitter } from '../events/EventEmitter.js';
import { 
  detectCapabilities, 
  generateCompatibilityReport,
  formatCompatibilityReport,
  type CompatibilityReport 
} from '../wasm/capabilities.js';
import { applyPolyfills } from '../wasm/polyfills.js';

/**
 * Browser compatibility error
 */
class BrowserCompatibilityError extends Error {
  constructor(
    message: string,
    public report: CompatibilityReport
  ) {
    super(message);
    this.name = 'BrowserCompatibilityError';
  }
}

/**
 * ML Engine implementation
 * Main entry point for the browser ML inference framework
 */
export class MLEngine implements IMLEngine {
  private eventEmitter: EventEmitter;
  private cacheManager: CacheManager;
  private registryManager: RegistryManager;
  private inferenceEngine: InferenceEngine;
  private pipeline: InferencePipeline;
  private activeInferences: number = 0;

  constructor(
    eventEmitter: EventEmitter,
    cacheManager: CacheManager,
    registryManager: RegistryManager,
    inferenceEngine: InferenceEngine,
    pipeline: InferencePipeline
  ) {
    this.eventEmitter = eventEmitter;
    this.cacheManager = cacheManager;
    this.registryManager = registryManager;
    this.inferenceEngine = inferenceEngine;
    this.pipeline = pipeline;
  }

  /**
   * Lists all available models from the registry
   */
  async listModels(): Promise<ModelInfo[]> {
    return this.registryManager.listModels();
  }

  /**
   * Refreshes the model registry from the server
   */
  async refreshRegistry(): Promise<void> {
    await this.registryManager.updateRegistry();
  }

  /**
   * Executes a chat inference request
   */
  async chat(options: ChatOptions): Promise<ChatResponse> {
    this.activeInferences++;
    try {
      return await this.pipeline.chat(options);
    } finally {
      this.activeInferences--;
    }
  }

  /**
   * Executes a text generation request
   */
  async generate(options: GenerateOptions): Promise<GenerateResponse> {
    this.activeInferences++;
    try {
      return await this.pipeline.generate(options);
    } finally {
      this.activeInferences--;
    }
  }

  /**
   * Gets cache information and statistics
   */
  async getCacheInfo(): Promise<CacheInfo> {
    return this.cacheManager.getCacheInfo();
  }

  /**
   * Deletes a specific model from the cache
   */
  async deleteModel(modelName: string): Promise<void> {
    await this.cacheManager.deleteModel(modelName);
  }

  /**
   * Clears all cached models
   */
  async clearCache(): Promise<void> {
    await this.cacheManager.clearCache();
  }

  /**
   * Registers an event listener
   */
  on(event: EngineEvent, callback: EventCallback): void {
    this.eventEmitter.on(event, callback);
  }

  /**
   * Unregisters an event listener
   */
  off(event: EngineEvent, callback: EventCallback): void {
    this.eventEmitter.off(event, callback);
  }

  /**
   * Gets the current engine status
   */
  getStatus(): EngineStatus {
    return {
      ready: this.inferenceEngine.getModelState() === 'loaded',
      loadedModel: this.inferenceEngine.getCurrentModel() || undefined,
      activeInferences: this.activeInferences,
    };
  }

  /**
   * Cleanup and free all resources
   */
  async destroy(): Promise<void> {
    await this.inferenceEngine.destroy();
    this.eventEmitter.removeAllListeners();
  }
}

/**
 * Creates and initializes an ML Engine instance
 * 
 * @param config - Engine configuration
 * @returns Initialized ML Engine instance
 * @throws BrowserCompatibilityError if required browser features are missing
 */
export async function createEngine(config: EngineConfig): Promise<MLEngine> {
  // Validate configuration
  if (!config.modelServerUrl) {
    throw new Error('modelServerUrl is required in engine configuration');
  }

  // Detect browser capabilities and generate compatibility report
  const capabilities = await detectCapabilities();
  const compatibilityReport = generateCompatibilityReport(capabilities);

  // Log compatibility report
  console.log(formatCompatibilityReport(compatibilityReport));

  // Throw error if browser is not compatible
  if (!compatibilityReport.compatible) {
    const requiredFeatures = compatibilityReport.missingFeatures
      .filter(f => f.required)
      .map(f => f.name);

    const error = new BrowserCompatibilityError(
      `Browser is missing required features: ${requiredFeatures.join(', ')}. ` +
      `Please use a modern browser (Chrome 90+, Firefox 88+, Safari 14+, Edge 90+).\n\n` +
      formatCompatibilityReport(compatibilityReport),
      compatibilityReport
    );

    throw error;
  }

  // Warn about missing optional features
  for (const warning of compatibilityReport.warnings) {
    console.warn(`⚠️  ${warning}`);
  }

  // Apply polyfills and get runtime configuration
  const runtimeConfig = applyPolyfills(capabilities);

  // Merge configuration with defaults, using runtime config for threads
  const fullConfig: Required<EngineConfig> = {
    modelServerUrl: config.modelServerUrl,
    maxConcurrentDownloads: config.maxConcurrentDownloads ?? 1,
    cacheQuotaMB: config.cacheQuotaMB ?? 2048, // 2GB default
    workerThreads: config.workerThreads ?? runtimeConfig.threads.threadCount,
  };

  // Create shared event emitter
  const eventEmitter = new EventEmitter();

  // Initialize cache manager
  const cacheManager = new CacheManager(eventEmitter);

  // Initialize registry manager
  const registryManager = new RegistryManager(
    fullConfig.modelServerUrl,
    eventEmitter
  );

  // Initialize model downloader
  const downloader = new ModelDownloader();

  // Initialize inference engine
  const inferenceEngine = new InferenceEngine(
    cacheManager,
    registryManager,
    downloader,
    eventEmitter
  );

  // Initialize inference pipeline
  const pipeline = new InferencePipeline(inferenceEngine);

  // Create engine instance
  const engine = new MLEngine(
    eventEmitter,
    cacheManager,
    registryManager,
    inferenceEngine,
    pipeline
  );

  // Load cached registry in the background (don't block initialization)
  registryManager.loadCachedRegistry().catch(error => {
    console.warn('Failed to load cached registry:', error);
  });

  return engine;
}
