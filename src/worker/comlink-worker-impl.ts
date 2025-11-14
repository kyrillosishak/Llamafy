/**
 * Comlink Worker Implementation
 * Worker-side implementation that exposes the API via Comlink
 */

import { expose } from 'comlink';
import { WasmModuleLoader } from '../wasm/loader.js';
import { WasmBridge, type InferenceParams, type ModelConfig } from '../wasm/bridge.js';
import type { InferenceWorkerAPI, TokenCallback } from './comlink-worker.js';

/**
 * Worker state
 */
class InferenceWorker implements InferenceWorkerAPI {
  private loader: WasmModuleLoader | null = null;
  private bridge: WasmBridge | null = null;
  private currentModel: string | null = null;
  private isInitialized = false;

  /**
   * Initialize the worker and WASM module
   */
  async initialize() {
    if (this.isInitialized) {
      return {
        capabilities: this.loader!.getCapabilities(),
        buildInfo: this.loader!.getBuildInfo(),
      };
    }

    // Initialize WASM loader
    this.loader = new WasmModuleLoader();
    await this.loader.initialize();

    const capabilities = this.loader.getCapabilities();
    const module = await this.loader.loadModule();

    // Create WASM bridge
    this.bridge = new WasmBridge(module);
    this.isInitialized = true;

    return {
      capabilities,
      buildInfo: this.loader.getBuildInfo(),
    };
  }

  /**
   * Load a model into WASM
   */
  async loadModel(modelName: string, modelData: ArrayBuffer, config?: ModelConfig) {
    if (!this.bridge) {
      throw new Error('Worker not initialized. Call initialize() first.');
    }

    // Unload existing model if any
    if (this.currentModel) {
      await this.bridge.unloadModel();
    }

    // Load the new model
    await this.bridge.loadModel(modelData, config || {});
    this.currentModel = modelName;

    return {
      modelName,
      memoryUsage: this.bridge.getMemoryUsageMB(),
    };
  }

  /**
   * Run inference (non-streaming)
   */
  async inference(prompt: string, params: InferenceParams) {
    if (!this.bridge || !this.currentModel) {
      throw new Error('No model loaded. Call loadModel() first.');
    }

    const startTime = performance.now();

    const result = await this.bridge.generate(prompt, params);

    const endTime = performance.now();
    const totalTimeMs = endTime - startTime;
    const tokensPerSecond = (result.tokenCount / totalTimeMs) * 1000;

    return {
      text: result.text,
      tokenCount: result.tokenCount,
      performance: {
        tokensPerSecond,
        totalTimeMs,
      },
    };
  }

  /**
   * Run streaming inference
   */
  async inferenceStream(prompt: string, params: InferenceParams, onToken: TokenCallback) {
    if (!this.bridge || !this.currentModel) {
      throw new Error('No model loaded. Call loadModel() first.');
    }

    const startTime = performance.now();
    let tokenCount = 0;
    let fullText = '';

    // Use callback-based inference for streaming
    await this.bridge.inference(
      prompt,
      params,
      (token: string, position: number, isComplete: boolean) => {
        if (!isComplete) {
          tokenCount++;
          fullText += token;
          onToken(token, position);
        }
      }
    );

    const endTime = performance.now();
    const totalTimeMs = endTime - startTime;
    const tokensPerSecond = tokenCount > 0 ? (tokenCount / totalTimeMs) * 1000 : 0;

    return {
      text: fullText,
      tokenCount,
      performance: {
        tokensPerSecond,
        totalTimeMs,
      },
    };
  }

  /**
   * Unload the current model
   */
  async unloadModel() {
    if (!this.bridge) {
      throw new Error('Worker not initialized');
    }

    await this.bridge.unloadModel();
    this.currentModel = null;
  }

  /**
   * Get worker status
   */
  async getStatus() {
    return {
      isInitialized: this.isInitialized,
      currentModel: this.currentModel,
      isModelLoaded: this.bridge?.isLoaded() || false,
    };
  }

  /**
   * Get memory statistics
   */
  async getMemoryStats() {
    if (!this.bridge) {
      throw new Error('Worker not initialized');
    }

    const stats = this.bridge.getMemoryStats();
    const usageMB = this.bridge.getMemoryUsageMB();

    return {
      stats,
      usageMB,
    };
  }

  /**
   * Destroy worker and cleanup resources
   */
  async destroy() {
    if (this.bridge) {
      this.bridge.destroy();
      this.bridge = null;
    }

    if (this.loader) {
      this.loader.unload();
      this.loader = null;
    }

    this.currentModel = null;
    this.isInitialized = false;
  }
}

// Create worker instance and expose via Comlink
const worker = new InferenceWorker();
expose(worker);
