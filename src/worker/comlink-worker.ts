/**
 * Comlink-based Worker Wrapper
 * Provides a clean, type-safe API using Comlink for worker communication
 */

import { wrap, type Remote } from 'comlink';
import type { InferenceParams, ModelConfig } from '../wasm/bridge.js';
import type { BrowserCapabilities } from '../wasm/capabilities.js';
import type { MemoryStats } from '../wasm/memory.js';

/**
 * Token callback for streaming inference
 */
export type TokenCallback = (token: string, position: number) => void;

/**
 * Inference result
 */
export interface InferenceResult {
  text: string;
  tokenCount: number;
  performance: {
    tokensPerSecond: number;
    totalTimeMs: number;
  };
}

/**
 * Worker status
 */
export interface WorkerStatus {
  isInitialized: boolean;
  currentModel: string | null;
  isModelLoaded: boolean;
}

/**
 * Initialization result
 */
export interface InitializationResult {
  capabilities: BrowserCapabilities;
  buildInfo: {
    variant: string;
    simdSupported: boolean;
    threadsSupported: boolean;
    path: string;
  };
}

/**
 * Worker API exposed via Comlink
 * This interface defines the methods available on the worker
 */
export interface InferenceWorkerAPI {
  initialize(): Promise<InitializationResult>;
  loadModel(
    modelName: string,
    modelData: ArrayBuffer,
    config?: ModelConfig
  ): Promise<{ modelName: string; memoryUsage: number }>;
  inference(prompt: string, params: InferenceParams): Promise<InferenceResult>;
  inferenceStream(
    prompt: string,
    params: InferenceParams,
    onToken: TokenCallback
  ): Promise<InferenceResult>;
  unloadModel(): Promise<void>;
  getStatus(): Promise<WorkerStatus>;
  getMemoryStats(): Promise<{ stats: MemoryStats; usageMB: number }>;
  destroy(): Promise<void>;
}

/**
 * Comlink Worker Client
 * Wraps the worker with Comlink for clean async communication
 */
export class ComlinkWorkerClient {
  private worker: Worker | null = null;
  private api: Remote<InferenceWorkerAPI> | null = null;

  /**
   * Initialize the worker with Comlink
   */
  async initialize(workerUrl?: string): Promise<InitializationResult> {
    if (this.worker) {
      throw new Error('Worker already initialized');
    }

    // Create worker
    const url = workerUrl || new URL('./comlink-worker-impl.js', import.meta.url);
    this.worker = new Worker(url, { type: 'module' });

    // Wrap worker with Comlink
    this.api = wrap<InferenceWorkerAPI>(this.worker);

    // Initialize WASM in worker
    return await this.api.initialize();
  }

  /**
   * Load a model into the worker
   */
  async loadModel(
    modelName: string,
    modelData: ArrayBuffer,
    config?: ModelConfig
  ): Promise<{ modelName: string; memoryUsage: number }> {
    this.ensureReady();
    return await this.api!.loadModel(modelName, modelData, config);
  }

  /**
   * Run inference (non-streaming)
   */
  async inference(prompt: string, params: InferenceParams): Promise<InferenceResult> {
    this.ensureReady();
    return await this.api!.inference(prompt, params);
  }

  /**
   * Run streaming inference
   */
  async inferenceStream(
    prompt: string,
    params: InferenceParams,
    onToken: TokenCallback
  ): Promise<InferenceResult> {
    this.ensureReady();
    return await this.api!.inferenceStream(prompt, params, onToken);
  }

  /**
   * Unload the current model
   */
  async unloadModel(): Promise<void> {
    this.ensureReady();
    await this.api!.unloadModel();
  }

  /**
   * Get worker status
   */
  async getStatus(): Promise<WorkerStatus> {
    this.ensureReady();
    return await this.api!.getStatus();
  }

  /**
   * Get memory statistics
   */
  async getMemoryStats(): Promise<{ stats: MemoryStats; usageMB: number }> {
    this.ensureReady();
    return await this.api!.getMemoryStats();
  }

  /**
   * Destroy the worker and cleanup resources
   */
  async destroy(): Promise<void> {
    if (!this.worker || !this.api) {
      return;
    }

    try {
      await this.api.destroy();
    } catch (error) {
      console.warn('Error destroying worker:', error);
    }

    this.worker.terminate();
    this.worker = null;
    this.api = null;
  }

  /**
   * Check if worker is ready
   */
  private ensureReady(): void {
    if (!this.api || !this.worker) {
      throw new Error('Worker not initialized. Call initialize() first.');
    }
  }
}
