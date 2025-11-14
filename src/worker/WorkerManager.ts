/**
 * Worker Manager
 * Manages worker lifecycle including initialization, termination, error handling, and recovery
 */

import { ComlinkWorkerClient } from './comlink-worker.js';
import type { InferenceParams, ModelConfig } from '../wasm/bridge.js';
import type { InferenceResult, TokenCallback, WorkerStatus } from './comlink-worker.js';

/**
 * Worker state
 */
type WorkerState = 'idle' | 'initializing' | 'ready' | 'busy' | 'error' | 'terminated';

/**
 * Worker instance with metadata
 */
interface ManagedWorker {
  id: string;
  client: ComlinkWorkerClient;
  state: WorkerState;
  currentModel: string | null;
  errorCount: number;
  lastError: Error | null;
  createdAt: number;
  lastUsedAt: number;
}

/**
 * Worker Manager Configuration
 */
export interface WorkerManagerConfig {
  maxWorkers?: number;
  maxRetries?: number;
  workerUrl?: string;
  autoRecover?: boolean;
}

/**
 * Worker Manager
 * Manages a pool of inference workers with lifecycle management
 */
export class WorkerManager {
  private workers: Map<string, ManagedWorker> = new Map();
  private config: Required<WorkerManagerConfig>;
  private workerIdCounter = 0;

  constructor(config: WorkerManagerConfig = {}) {
    this.config = {
      maxWorkers: config.maxWorkers ?? 1,
      maxRetries: config.maxRetries ?? 3,
      workerUrl: config.workerUrl ?? '',
      autoRecover: config.autoRecover ?? true,
    };
  }

  /**
   * Initialize a worker
   */
  async initializeWorker(): Promise<string> {
    if (this.workers.size >= this.config.maxWorkers) {
      throw new Error(
        `Maximum number of workers (${this.config.maxWorkers}) already initialized`
      );
    }

    const workerId = this.generateWorkerId();
    const client = new ComlinkWorkerClient();

    const worker: ManagedWorker = {
      id: workerId,
      client,
      state: 'initializing',
      currentModel: null,
      errorCount: 0,
      lastError: null,
      createdAt: Date.now(),
      lastUsedAt: Date.now(),
    };

    this.workers.set(workerId, worker);

    try {
      await client.initialize(this.config.workerUrl || undefined);
      worker.state = 'ready';
      console.log(`Worker ${workerId} initialized successfully`);
      return workerId;
    } catch (error) {
      worker.state = 'error';
      worker.lastError = error instanceof Error ? error : new Error(String(error));
      worker.errorCount++;

      console.error(`Failed to initialize worker ${workerId}:`, error);

      // Remove failed worker
      this.workers.delete(workerId);

      throw new Error(
        `Failed to initialize worker: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Get or create a ready worker
   */
  async getReadyWorker(): Promise<string> {
    // Find an idle or ready worker
    for (const [id, worker] of this.workers.entries()) {
      if (worker.state === 'ready' || worker.state === 'idle') {
        return id;
      }
    }

    // No ready workers, try to create one
    if (this.workers.size < this.config.maxWorkers) {
      return await this.initializeWorker();
    }

    // Wait for a worker to become available
    return await this.waitForAvailableWorker();
  }

  /**
   * Wait for a worker to become available
   */
  private async waitForAvailableWorker(timeoutMs: number = 30000): Promise<string> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      for (const [id, worker] of this.workers.entries()) {
        if (worker.state === 'ready' || worker.state === 'idle') {
          return id;
        }
      }

      // Wait a bit before checking again
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    throw new Error('Timeout waiting for available worker');
  }

  /**
   * Load a model into a worker
   */
  async loadModel(
    workerId: string,
    modelName: string,
    modelData: ArrayBuffer,
    config?: ModelConfig
  ): Promise<void> {
    const worker = this.getWorker(workerId);

    try {
      worker.state = 'busy';
      await worker.client.loadModel(modelName, modelData, config);
      worker.currentModel = modelName;
      worker.state = 'ready';
      worker.lastUsedAt = Date.now();
    } catch (error) {
      await this.handleWorkerError(workerId, error);
      throw error;
    }
  }

  /**
   * Run inference on a worker
   */
  async inference(
    workerId: string,
    prompt: string,
    params: InferenceParams
  ): Promise<InferenceResult> {
    const worker = this.getWorker(workerId);

    try {
      worker.state = 'busy';
      const result = await worker.client.inference(prompt, params);
      worker.state = 'ready';
      worker.lastUsedAt = Date.now();
      return result;
    } catch (error) {
      await this.handleWorkerError(workerId, error);
      throw error;
    }
  }

  /**
   * Run streaming inference on a worker
   */
  async inferenceStream(
    workerId: string,
    prompt: string,
    params: InferenceParams,
    onToken: TokenCallback
  ): Promise<InferenceResult> {
    const worker = this.getWorker(workerId);

    try {
      worker.state = 'busy';
      const result = await worker.client.inferenceStream(prompt, params, onToken);
      worker.state = 'ready';
      worker.lastUsedAt = Date.now();
      return result;
    } catch (error) {
      await this.handleWorkerError(workerId, error);
      throw error;
    }
  }

  /**
   * Unload model from a worker
   */
  async unloadModel(workerId: string): Promise<void> {
    const worker = this.getWorker(workerId);

    try {
      await worker.client.unloadModel();
      worker.currentModel = null;
      worker.state = 'ready';
    } catch (error) {
      await this.handleWorkerError(workerId, error);
      throw error;
    }
  }

  /**
   * Get worker status
   */
  async getWorkerStatus(workerId: string): Promise<WorkerStatus> {
    const worker = this.getWorker(workerId);
    return await worker.client.getStatus();
  }

  /**
   * Get all workers status
   */
  getAllWorkersStatus(): Array<{
    id: string;
    state: WorkerState;
    currentModel: string | null;
    errorCount: number;
    lastError: string | null;
  }> {
    return Array.from(this.workers.values()).map((worker) => ({
      id: worker.id,
      state: worker.state,
      currentModel: worker.currentModel,
      errorCount: worker.errorCount,
      lastError: worker.lastError?.message || null,
    }));
  }

  /**
   * Terminate a specific worker
   */
  async terminateWorker(workerId: string): Promise<void> {
    const worker = this.workers.get(workerId);
    if (!worker) {
      console.warn(`Worker ${workerId} not found`);
      return;
    }

    try {
      await worker.client.destroy();
    } catch (error) {
      console.warn(`Error destroying worker ${workerId}:`, error);
    }

    worker.state = 'terminated';
    this.workers.delete(workerId);
    console.log(`Worker ${workerId} terminated`);
  }

  /**
   * Terminate all workers
   */
  async terminateAll(): Promise<void> {
    const terminatePromises = Array.from(this.workers.keys()).map((id) =>
      this.terminateWorker(id)
    );

    await Promise.allSettled(terminatePromises);
    this.workers.clear();
  }

  /**
   * Handle worker errors with recovery
   */
  private async handleWorkerError(workerId: string, error: unknown): Promise<void> {
    const worker = this.workers.get(workerId);
    if (!worker) {
      return;
    }

    worker.state = 'error';
    worker.lastError = error instanceof Error ? error : new Error(String(error));
    worker.errorCount++;

    console.error(`Worker ${workerId} error (count: ${worker.errorCount}):`, error);

    // Check if we should attempt recovery
    if (this.config.autoRecover && worker.errorCount <= this.config.maxRetries) {
      console.log(`Attempting to recover worker ${workerId}...`);
      await this.recoverWorker(workerId);
    } else {
      console.error(
        `Worker ${workerId} exceeded max retries (${this.config.maxRetries}), terminating`
      );
      await this.terminateWorker(workerId);
    }
  }

  /**
   * Attempt to recover a worker
   */
  private async recoverWorker(workerId: string): Promise<void> {
    const worker = this.workers.get(workerId);
    if (!worker) {
      return;
    }

    try {
      // Terminate the failed worker
      await worker.client.destroy();

      // Create a new client
      const newClient = new ComlinkWorkerClient();
      await newClient.initialize(this.config.workerUrl || undefined);

      // Update worker
      worker.client = newClient;
      worker.state = 'ready';
      worker.currentModel = null; // Model needs to be reloaded

      console.log(`Worker ${workerId} recovered successfully`);
    } catch (error) {
      console.error(`Failed to recover worker ${workerId}:`, error);
      worker.state = 'error';
      worker.lastError = error instanceof Error ? error : new Error(String(error));
      worker.errorCount++;

      // If recovery fails, terminate the worker
      await this.terminateWorker(workerId);
    }
  }

  /**
   * Get a worker by ID
   */
  private getWorker(workerId: string): ManagedWorker {
    const worker = this.workers.get(workerId);
    if (!worker) {
      throw new Error(`Worker ${workerId} not found`);
    }
    if (worker.state === 'terminated') {
      throw new Error(`Worker ${workerId} has been terminated`);
    }
    return worker;
  }

  /**
   * Generate a unique worker ID
   */
  private generateWorkerId(): string {
    return `worker_${++this.workerIdCounter}_${Date.now()}`;
  }

  /**
   * Get the number of active workers
   */
  getWorkerCount(): number {
    return this.workers.size;
  }

  /**
   * Check if manager has any ready workers
   */
  hasReadyWorker(): boolean {
    for (const worker of this.workers.values()) {
      if (worker.state === 'ready' || worker.state === 'idle') {
        return true;
      }
    }
    return false;
  }
}
