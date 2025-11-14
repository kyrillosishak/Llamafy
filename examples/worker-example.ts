/**
 * Web Worker Integration Example
 * Demonstrates how to use the worker-based inference for non-blocking execution
 */

import { WorkerManager, WorkerPool } from '../src/worker/index.js';
import type { InferenceParams } from '../src/wasm/bridge.js';

/**
 * Example 1: Using WorkerManager for single worker
 */
async function workerManagerExample() {
  console.log('=== Worker Manager Example ===\n');

  // Create worker manager
  const manager = new WorkerManager({
    maxWorkers: 1,
    maxRetries: 3,
    autoRecover: true,
  });

  try {
    // Initialize a worker
    console.log('Initializing worker...');
    const workerId = await manager.initializeWorker();
    console.log(`Worker ${workerId} initialized\n`);

    // Get worker status
    const status = await manager.getWorkerStatus(workerId);
    console.log('Worker status:', status);

    // Note: In a real scenario, you would load a model here
    // const modelData = await fetch('/models/model.gguf').then(r => r.arrayBuffer());
    // await manager.loadModel(workerId, 'my-model', modelData);

    // Simulate inference (would fail without actual model)
    // const params: InferenceParams = {
    //   temperature: 0.7,
    //   topP: 0.9,
    //   topK: 40,
    //   repeatPenalty: 1.1,
    //   maxTokens: 100,
    // };
    // const result = await manager.inference(workerId, 'Hello, world!', params);
    // console.log('Inference result:', result);

    // Terminate worker
    console.log('\nTerminating worker...');
    await manager.terminateWorker(workerId);
    console.log('Worker terminated');
  } catch (error) {
    console.error('Error:', error);
  }
}

/**
 * Example 2: Using WorkerPool for concurrent inference
 */
async function workerPoolExample() {
  console.log('\n=== Worker Pool Example ===\n');

  // Create worker pool with multiple workers
  const pool = new WorkerPool({
    maxWorkers: 2,
    queueSize: 100,
    enablePriority: true,
    autoRecover: true,
  });

  try {
    // Initialize the pool
    console.log('Initializing worker pool with 2 workers...');
    await pool.initialize(2);
    console.log('Worker pool initialized\n');

    // Get pool statistics
    const stats = pool.getStats();
    console.log('Pool stats:', {
      workerCount: stats.workerCount,
      queueSize: stats.queueSize,
      workers: stats.workers.map(w => ({
        id: w.id,
        state: w.state,
      })),
    });

    // Note: In a real scenario, you would:
    // 1. Load a model into the pool
    // const modelData = await fetch('/models/model.gguf').then(r => r.arrayBuffer());
    // await pool.loadModel('my-model', modelData);

    // 2. Run concurrent inference requests
    // const params: InferenceParams = {
    //   temperature: 0.7,
    //   topP: 0.9,
    //   topK: 40,
    //   repeatPenalty: 1.1,
    //   maxTokens: 50,
    // };
    //
    // const promises = [
    //   pool.inference('Tell me a joke', params),
    //   pool.inference('What is AI?', params),
    //   pool.inference('Explain quantum computing', params),
    // ];
    //
    // const results = await Promise.all(promises);
    // results.forEach((result, i) => {
    //   console.log(`\nResult ${i + 1}:`, result.text);
    // });

    // Shutdown the pool
    console.log('\nShutting down worker pool...');
    await pool.shutdown();
    console.log('Worker pool shut down');
  } catch (error) {
    console.error('Error:', error);
  }
}

/**
 * Example 3: Streaming inference with worker
 */
async function streamingWorkerExample() {
  console.log('\n=== Streaming Worker Example ===\n');

  const manager = new WorkerManager({
    maxWorkers: 1,
  });

  try {
    console.log('Initializing worker...');
    const workerId = await manager.initializeWorker();
    console.log('Worker initialized\n');

    // Note: In a real scenario with a loaded model:
    // const params: InferenceParams = {
    //   temperature: 0.7,
    //   topP: 0.9,
    //   topK: 40,
    //   repeatPenalty: 1.1,
    //   maxTokens: 100,
    // };
    //
    // console.log('Starting streaming inference...\n');
    // const result = await manager.inferenceStream(
    //   workerId,
    //   'Write a short story about a robot',
    //   params,
    //   (token, position) => {
    //     // This callback is called for each generated token
    //     process.stdout.write(token);
    //   }
    // );
    //
    // console.log('\n\nInference complete!');
    // console.log('Performance:', result.performance);

    await manager.terminateWorker(workerId);
  } catch (error) {
    console.error('Error:', error);
  }
}

/**
 * Example 4: Error handling and recovery
 */
async function errorHandlingExample() {
  console.log('\n=== Error Handling Example ===\n');

  const manager = new WorkerManager({
    maxWorkers: 1,
    maxRetries: 3,
    autoRecover: true,
  });

  try {
    console.log('Initializing worker...');
    const workerId = await manager.initializeWorker();
    console.log('Worker initialized\n');

    // Get all workers status
    const allStatus = manager.getAllWorkersStatus();
    console.log('All workers status:', allStatus);

    // Simulate an error by trying to run inference without a model
    try {
      const params: InferenceParams = {
        temperature: 0.7,
        topP: 0.9,
        topK: 40,
        repeatPenalty: 1.1,
        maxTokens: 10,
      };

      await manager.inference(workerId, 'Test prompt', params);
    } catch (error) {
      console.log('\nExpected error caught:', (error as Error).message);
      console.log('Worker will attempt auto-recovery if configured\n');
    }

    // Check status after error
    const statusAfterError = manager.getAllWorkersStatus();
    console.log('Workers status after error:', statusAfterError);

    await manager.terminateAll();
  } catch (error) {
    console.error('Error:', error);
  }
}

/**
 * Run all examples
 */
async function main() {
  console.log('Web Worker Integration Examples\n');
  console.log('================================\n');

  await workerManagerExample();
  await workerPoolExample();
  await streamingWorkerExample();
  await errorHandlingExample();

  console.log('\n================================');
  console.log('Examples completed!');
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}

export {
  workerManagerExample,
  workerPoolExample,
  streamingWorkerExample,
  errorHandlingExample,
};
