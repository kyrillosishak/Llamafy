/**
 * Worker Client
 * Provides a clean async API for communicating with the inference worker
 */

import type { InferenceParams, ModelConfig } from '../wasm/bridge.js';
import type { MemoryStats } from '../wasm/memory.js';
import type {
  WorkerMessage,
  WorkerResponse,
  WorkerMessageType,
} from './inference-worker.js';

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
 * Pending request tracking
 */
interface PendingRequest {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  onToken?: TokenCallback;
}

/**
 * Worker Client
 * Manages communication with the inference worker thread
 */
export class WorkerClient {
  private worker: Worker | null = null;
  private pendingRequests: Map<string, PendingRequest> = new Map();
  private messageIdCounter = 0;
  private isReady = false;
  private readyPromise: Promise<void>;
  private readyResolve!: () => void;

  constructor() {
    this.readyPromise = new Promise((resolve) => {
      this.readyResolve = resolve;
    });
  }

  /**
   * Initialize the worker
   */
  async initialize(workerUrl?: string): Promise<void> {
    if (this.worker) {
      throw new Error('Worker already initialized');
    }

    // Create worker
    const url = workerUrl || new URL('./inference-worker.js', import.meta.url);
    this.worker = new Worker(url, { type: 'module' });

    // Set up message handler
    this.worker.addEventListener('message', this.handleMessage.bind(this));

    // Set up error handler
    this.worker.addEventListener('error', (event) => {
      console.error('Worker error:', event);
      this.rejectAllPending(new Error(`Worker error: ${event.message}`));
    });

    // Wait for worker to be ready
    await this.readyPromise;

    // Initialize WASM in worker
    await this.sendMessage('initialize');
    this.isReady = true;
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

    return await this.sendMessage('loadModel', {
      modelName,
      modelData,
      config,
    });
  }

  /**
   * Run inference (non-streaming)
   */
  async inference(prompt: string, params: InferenceParams): Promise<InferenceResult> {
    this.ensureReady();

    return await this.sendMessage('inference', {
      prompt,
      params,
    });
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

    return new Promise((resolve, reject) => {
      const id = this.generateMessageId();
      const message: WorkerMessage = {
        id,
        type: 'inferenceStream',
        payload: { prompt, params },
      };

      // Track request with token callback
      this.pendingRequests.set(id, {
        resolve,
        reject,
        onToken,
      });

      // Send message
      this.worker!.postMessage(message);
    });
  }

  /**
   * Unload the current model
   */
  async unloadModel(): Promise<void> {
    this.ensureReady();
    await this.sendMessage('unloadModel');
  }

  /**
   * Get worker status
   */
  async getStatus(): Promise<WorkerStatus> {
    this.ensureReady();
    return await this.sendMessage('getStatus');
  }

  /**
   * Get memory statistics
   */
  async getMemoryStats(): Promise<{ stats: MemoryStats; usageMB: number }> {
    this.ensureReady();
    return await this.sendMessage('getMemoryStats');
  }

  /**
   * Destroy the worker and cleanup resources
   */
  async destroy(): Promise<void> {
    if (!this.worker) {
      return;
    }

    try {
      await this.sendMessage('destroy');
    } catch (error) {
      console.warn('Error destroying worker:', error);
    }

    this.worker.terminate();
    this.worker = null;
    this.isReady = false;
    this.rejectAllPending(new Error('Worker terminated'));
  }

  /**
   * Check if worker is ready
   */
  private ensureReady(): void {
    if (!this.isReady || !this.worker) {
      throw new Error('Worker not initialized. Call initialize() first.');
    }
  }

  /**
   * Send a message to the worker and wait for response
   */
  private sendMessage(type: WorkerMessageType, payload?: any): Promise<any> {
    return new Promise((resolve, reject) => {
      const id = this.generateMessageId();
      const message: WorkerMessage = {
        id,
        type,
        payload,
      };

      // Track pending request
      this.pendingRequests.set(id, { resolve, reject });

      // Send message
      this.worker!.postMessage(message);
    });
  }

  /**
   * Handle messages from the worker
   */
  private handleMessage(event: MessageEvent<WorkerResponse | { type: 'ready' }>): void {
    const data = event.data;

    // Handle ready signal
    if ('type' in data && data.type === 'ready' && !('id' in data)) {
      this.readyResolve();
      return;
    }

    const response = data as WorkerResponse;
    const { id, type, payload, error } = response;

    const pending = this.pendingRequests.get(id);
    if (!pending) {
      console.warn('Received response for unknown request:', id);
      return;
    }

    // Handle error responses
    if (type === 'error' || error) {
      pending.reject(new Error(error || 'Unknown worker error'));
      this.pendingRequests.delete(id);
      return;
    }

    // Handle token streaming
    if (type === 'token' && pending.onToken) {
      pending.onToken(payload.token, payload.position);
      return; // Don't resolve yet, wait for completion
    }

    // Handle inference completion (for streaming)
    if (type === 'inferenceComplete') {
      pending.resolve({
        text: '', // Text was already streamed via tokens
        tokenCount: payload.tokenCount,
        performance: payload.performance,
      });
      this.pendingRequests.delete(id);
      return;
    }

    // Handle regular responses
    pending.resolve(payload);
    this.pendingRequests.delete(id);
  }

  /**
   * Generate a unique message ID
   */
  private generateMessageId(): string {
    return `msg_${++this.messageIdCounter}_${Date.now()}`;
  }

  /**
   * Reject all pending requests
   */
  private rejectAllPending(error: Error): void {
    for (const pending of this.pendingRequests.values()) {
      pending.reject(error);
    }
    this.pendingRequests.clear();
  }
}
