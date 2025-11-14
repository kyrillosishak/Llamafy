/**
 * Worker Module
 * Exports worker client implementations for inference in Web Workers
 */

export { WorkerClient } from './WorkerClient.js';
export { ComlinkWorkerClient } from './comlink-worker.js';
export { WorkerManager } from './WorkerManager.js';
export { WorkerPool } from './WorkerPool.js';

export type {
  TokenCallback,
  InferenceResult,
  WorkerStatus,
  InferenceWorkerAPI,
  InitializationResult,
} from './comlink-worker.js';

export type { WorkerManagerConfig } from './WorkerManager.js';
export type { WorkerPoolConfig } from './WorkerPool.js';

// Re-export worker message types for advanced usage
export type {
  WorkerMessage,
  WorkerResponse,
  WorkerMessageType,
  WorkerResponseType,
} from './inference-worker.js';
