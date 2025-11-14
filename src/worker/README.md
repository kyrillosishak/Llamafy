# Web Worker Integration

This module provides Web Worker integration for running ML inference in a separate thread, preventing UI blocking and enabling better performance.

## Overview

The worker module includes several components:

- **WorkerClient**: Low-level message-passing client for worker communication
- **ComlinkWorkerClient**: High-level client using Comlink for clean async API
- **WorkerManager**: Manages worker lifecycle, error handling, and recovery
- **WorkerPool**: Manages multiple workers for concurrent inference operations

## Why Use Workers?

Running inference in a Web Worker provides several benefits:

1. **Non-blocking UI**: Inference runs in a separate thread, keeping the main thread responsive
2. **Better Performance**: Dedicated thread for compute-intensive operations
3. **Isolation**: Worker crashes don't affect the main application
4. **Concurrency**: Multiple workers can handle concurrent requests

## Quick Start

### Using WorkerManager (Single Worker)

```typescript
import { WorkerManager } from './worker/index.js';

// Create manager
const manager = new WorkerManager({
  maxWorkers: 1,
  maxRetries: 3,
  autoRecover: true,
});

// Initialize worker
const workerId = await manager.initializeWorker();

// Load model
const modelData = await fetch('/models/model.gguf').then(r => r.arrayBuffer());
await manager.loadModel(workerId, 'my-model', modelData);

// Run inference
const params = {
  temperature: 0.7,
  topP: 0.9,
  topK: 40,
  repeatPenalty: 1.1,
  maxTokens: 100,
};

const result = await manager.inference(workerId, 'Hello, world!', params);
console.log(result.text);

// Cleanup
await manager.terminateWorker(workerId);
```

### Using WorkerPool (Multiple Workers)

```typescript
import { WorkerPool } from './worker/index.js';

// Create pool with 4 workers
const pool = new WorkerPool({
  maxWorkers: 4,
  queueSize: 100,
  enablePriority: true,
});

// Initialize pool
await pool.initialize(4);

// Load model (shared across workers)
const modelData = await fetch('/models/model.gguf').then(r => r.arrayBuffer());
await pool.loadModel('my-model', modelData);

// Run concurrent inference
const params = { temperature: 0.7, topP: 0.9, topK: 40, repeatPenalty: 1.1, maxTokens: 50 };

const promises = [
  pool.inference('Tell me a joke', params),
  pool.inference('What is AI?', params),
  pool.inference('Explain quantum computing', params),
];

const results = await Promise.all(promises);

// Cleanup
await pool.shutdown();
```

### Streaming Inference

```typescript
// Stream tokens as they're generated
const result = await manager.inferenceStream(
  workerId,
  'Write a short story',
  params,
  (token, position) => {
    // Called for each token
    process.stdout.write(token);
  }
);

console.log('\nComplete!');
console.log('Performance:', result.performance);
```

## Architecture

### Message Passing Protocol

The worker uses a simple message-passing protocol:

```typescript
// Message from main thread to worker
interface WorkerMessage {
  id: string;
  type: 'initialize' | 'loadModel' | 'inference' | 'inferenceStream' | ...;
  payload?: any;
}

// Response from worker to main thread
interface WorkerResponse {
  id: string;
  type: 'initialized' | 'modelLoaded' | 'inferenceResult' | 'token' | ...;
  payload?: any;
  error?: string;
}
```

### Comlink Integration

Comlink provides a cleaner API by wrapping the message-passing protocol:

```typescript
// Worker exposes this API
interface InferenceWorkerAPI {
  initialize(): Promise<InitializationResult>;
  loadModel(name: string, data: ArrayBuffer, config?: ModelConfig): Promise<...>;
  inference(prompt: string, params: InferenceParams): Promise<InferenceResult>;
  inferenceStream(prompt: string, params: InferenceParams, onToken: TokenCallback): Promise<...>;
  unloadModel(): Promise<void>;
  getStatus(): Promise<WorkerStatus>;
  getMemoryStats(): Promise<...>;
  destroy(): Promise<void>;
}
```

## Configuration

### WorkerManagerConfig

```typescript
interface WorkerManagerConfig {
  maxWorkers?: number;        // Maximum number of workers (default: 1)
  maxRetries?: number;         // Max retry attempts on error (default: 3)
  workerUrl?: string;          // Custom worker script URL
  autoRecover?: boolean;       // Auto-recover from errors (default: true)
}
```

### WorkerPoolConfig

```typescript
interface WorkerPoolConfig extends WorkerManagerConfig {
  queueSize?: number;          // Max queued tasks (default: 100)
  enablePriority?: boolean;    // Enable priority queue (default: false)
}
```

## Error Handling

The worker system includes robust error handling:

### Automatic Recovery

When `autoRecover` is enabled, the manager will automatically:

1. Detect worker errors
2. Terminate the failed worker
3. Create a new worker instance
4. Retry the operation (up to `maxRetries` times)

```typescript
const manager = new WorkerManager({
  maxRetries: 3,
  autoRecover: true,
});

// If inference fails, it will automatically retry
try {
  const result = await manager.inference(workerId, prompt, params);
} catch (error) {
  // Only thrown after all retries exhausted
  console.error('Inference failed after retries:', error);
}
```

### Manual Error Handling

```typescript
try {
  await manager.loadModel(workerId, modelName, modelData);
} catch (error) {
  console.error('Failed to load model:', error);
  
  // Check worker status
  const status = await manager.getWorkerStatus(workerId);
  console.log('Worker state:', status);
  
  // Manually recover if needed
  await manager.terminateWorker(workerId);
  const newWorkerId = await manager.initializeWorker();
}
```

## Performance Considerations

### Worker Count

- **Single Worker**: Best for sequential inference, simpler management
- **Multiple Workers**: Better for concurrent requests, higher throughput
- **Optimal Count**: Usually 1-2 workers per CPU core

### Memory Usage

Each worker loads its own WASM module and model:

```typescript
// Get memory stats for a worker
const stats = await manager.getMemoryStats(workerId);
console.log('Memory usage:', stats.usageMB, 'MB');
```

### Queue Management

The WorkerPool queues tasks when all workers are busy:

```typescript
const pool = new WorkerPool({
  maxWorkers: 2,
  queueSize: 100,        // Max 100 queued tasks
  enablePriority: true,  // Higher priority tasks execute first
});

// Check queue status
const stats = pool.getStats();
console.log('Queue size:', stats.queueSize);
```

## Browser Compatibility

Web Workers are supported in all modern browsers:

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

### SharedArrayBuffer

For multi-threaded WASM (better performance), you need:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Without these headers, the system falls back to single-threaded mode.

## Examples

See `examples/worker-example.ts` for complete examples including:

- Basic worker usage
- Worker pool with concurrency
- Streaming inference
- Error handling and recovery

## API Reference

### WorkerManager

#### Methods

- `initializeWorker()`: Create and initialize a new worker
- `getReadyWorker()`: Get an available worker ID
- `loadModel(workerId, modelName, modelData, config?)`: Load model into worker
- `inference(workerId, prompt, params)`: Run inference
- `inferenceStream(workerId, prompt, params, onToken)`: Run streaming inference
- `unloadModel(workerId)`: Unload model from worker
- `getWorkerStatus(workerId)`: Get worker status
- `getAllWorkersStatus()`: Get all workers status
- `terminateWorker(workerId)`: Terminate a specific worker
- `terminateAll()`: Terminate all workers

### WorkerPool

#### Methods

- `initialize(workerCount?)`: Initialize worker pool
- `loadModel(modelName, modelData, config?)`: Load model (uses any available worker)
- `inference(prompt, params)`: Run inference (queued if all workers busy)
- `inferenceStream(prompt, params, onToken)`: Run streaming inference
- `unloadModel()`: Unload model
- `getStats()`: Get pool statistics
- `shutdown()`: Shutdown the pool

## Troubleshooting

### Worker fails to initialize

Check browser console for errors. Common issues:

- WASM files not found (check paths)
- CORS issues (serve from same origin)
- Browser doesn't support WebAssembly

### Performance is slow

- Check if SIMD is supported (faster inference)
- Verify SharedArrayBuffer is available (multi-threading)
- Monitor memory usage (may need to reduce model size)

### Worker crashes frequently

- Enable auto-recovery: `autoRecover: true`
- Increase retry limit: `maxRetries: 5`
- Check memory constraints (model may be too large)
- Review browser console for specific errors
