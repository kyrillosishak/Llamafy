/**
 * Worker Pool
 * Manages a pool of workers for concurrent inference operations
 */

import { WorkerManager, type WorkerManagerConfig } from './WorkerManager.js';
import type { InferenceParams, ModelConfig } from '../wasm/bridge.js';
import type { InferenceResult, TokenCallback } from './comlink-worker.js';

/**
 * Task in the queue
 */
interface QueuedTask<T> {
  id: string;
  execute: (workerId: string) => Promise<T>;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
  priority: number;
}

/**
 * Worker Pool Configuration
 */
export interface WorkerPoolConfig extends WorkerManagerConfig {
  queueSize?: number;
  enablePriority?: boolean;
}

/**
 * Worker Pool
 * Provides concurrent inference execution across multiple workers
 */
export class WorkerPool {
  private manager: WorkerManager;
  private taskQueue: QueuedTask<any>[] = [];
  private taskIdCounter = 0;
  private config: Required<WorkerPoolConfig>;
  private isProcessing = false;

  constructor(config: WorkerPoolConfig = {}) {
    this.config = {
      maxWorkers: config.maxWorkers ?? 1,
      maxRetries: config.maxRetries ?? 3,
      workerUrl: config.workerUrl ?? '',
      autoRecover: config.autoRecover ?? true,
      queueSize: config.queueSize ?? 100,
      enablePriority: config.enablePriority ?? false,
    };

    this.manager = new WorkerManager({
      maxWorkers: this.config.maxWorkers,
      maxRetries: this.config.maxRetries,
      workerUrl: this.config.workerUrl,
      autoRecover: this.config.autoRecover,
    });
  }

  /**
   * Initialize the worker pool
   */
  async initialize(workerCount?: number): Promise<void> {
    const count = workerCount ?? this.config.maxWorkers;

    const initPromises: Promise<string>[] = [];
    for (let i = 0; i < count; i++) {
      initPromises.push(this.manager.initializeWorker());
    }

    await Promise.all(initPromises);
    console.log(`Worker pool initialized with ${count} workers`);

    // Start processing queue
    this.startProcessing();
  }

  /**
   * Load a model into a worker
   */
  async loadModel(
    modelName: string,
    modelData: ArrayBuffer,
    config?: ModelConfig
  ): Promise<void> {
    return this.enqueueTask(
      async (workerId) => {
        await this.manager.loadModel(workerId, modelName, modelData, config);
      },
      1 // High priority for model loading
    );
  }

  /**
   * Run inference
   */
  async inference(prompt: string, params: InferenceParams): Promise<InferenceResult> {
    return this.enqueueTask(
      async (workerId) => {
        return await this.manager.inference(workerId, prompt, params);
      },
      0 // Normal priority
    );
  }

  /**
   * Run streaming inference
   */
  async inferenceStream(
    prompt: string,
    params: InferenceParams,
    onToken: TokenCallback
  ): Promise<InferenceResult> {
    return this.enqueueTask(
      async (workerId) => {
        return await this.manager.inferenceStream(workerId, prompt, params, onToken);
      },
      0 // Normal priority
    );
  }

  /**
   * Unload model from a worker
   */
  async unloadModel(): Promise<void> {
    return this.enqueueTask(
      async (workerId) => {
        await this.manager.unloadModel(workerId);
      },
      1 // High priority for cleanup
    );
  }

  /**
   * Enqueue a task for execution
   */
  private enqueueTask<T>(
    execute: (workerId: string) => Promise<T>,
    priority: number = 0
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      if (this.taskQueue.length >= this.config.queueSize) {
        reject(new Error('Task queue is full'));
        return;
      }

      const task: QueuedTask<T> = {
        id: this.generateTaskId(),
        execute,
        resolve,
        reject,
        priority,
      };

      this.taskQueue.push(task);

      // Sort by priority if enabled
      if (this.config.enablePriority) {
        this.taskQueue.sort((a, b) => b.priority - a.priority);
      }

      // Trigger processing
      this.processQueue();
    });
  }

  /**
   * Start processing the task queue
   */
  private startProcessing(): void {
    if (!this.isProcessing) {
      this.isProcessing = true;
      this.processQueue();
    }
  }

  /**
   * Process tasks from the queue
   */
  private async processQueue(): Promise<void> {
    while (this.taskQueue.length > 0 && this.manager.hasReadyWorker()) {
      const task = this.taskQueue.shift();
      if (!task) {
        break;
      }

      // Execute task on an available worker
      this.executeTask(task);
    }
  }

  /**
   * Execute a task on an available worker
   */
  private async executeTask<T>(task: QueuedTask<T>): Promise<void> {
    try {
      const workerId = await this.manager.getReadyWorker();
      const result = await task.execute(workerId);
      task.resolve(result);
    } catch (error) {
      task.reject(error instanceof Error ? error : new Error(String(error)));
    } finally {
      // Continue processing queue
      this.processQueue();
    }
  }

  /**
   * Get pool statistics
   */
  getStats(): {
    workerCount: number;
    queueSize: number;
    workers: Array<{
      id: string;
      state: string;
      currentModel: string | null;
      errorCount: number;
    }>;
  } {
    return {
      workerCount: this.manager.getWorkerCount(),
      queueSize: this.taskQueue.length,
      workers: this.manager.getAllWorkersStatus(),
    };
  }

  /**
   * Shutdown the worker pool
   */
  async shutdown(): Promise<void> {
    // Clear the queue
    this.taskQueue.forEach((task) => {
      task.reject(new Error('Worker pool is shutting down'));
    });
    this.taskQueue = [];

    // Terminate all workers
    await this.manager.terminateAll();

    this.isProcessing = false;
    console.log('Worker pool shut down');
  }

  /**
   * Generate a unique task ID
   */
  private generateTaskId(): string {
    return `task_${++this.taskIdCounter}_${Date.now()}`;
  }
}
