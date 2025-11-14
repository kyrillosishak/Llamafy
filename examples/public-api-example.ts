/**
 * Public API Usage Example
 * Demonstrates how to use the browser ML inference framework
 */

import { createEngine } from '../src/index.js';
import type { EngineEvent } from '../src/index.js';

async function main() {
  console.log('=== Browser ML Inference Framework - Public API Example ===\n');

  try {
    // Step 1: Create and initialize the engine
    console.log('1. Initializing engine...');
    const engine = await createEngine({
      modelServerUrl: 'http://localhost:8080',
      maxConcurrentDownloads: 1,
      cacheQuotaMB: 2048,
      workerThreads: 4,
    });
    console.log('✓ Engine initialized successfully\n');

    // Step 2: Set up event listeners
    console.log('2. Setting up event listeners...');
    
    engine.on('registry-updated', (event) => {
      console.log(`  Registry updated: ${event.modelCount} models available`);
    });

    engine.on('model-downloading', (event) => {
      console.log(`  Downloading model: ${event.modelName}`);
    });

    engine.on('model-download-progress', (event) => {
      console.log(`  Download progress: ${event.progress.toFixed(1)}%`);
    });

    engine.on('model-cached', (event) => {
      console.log(`  Model cached: ${event.modelName}`);
    });

    engine.on('model-loading', (event) => {
      console.log(`  Loading model: ${event.modelName}`);
    });

    engine.on('model-loaded', (event) => {
      console.log(`  Model loaded: ${event.modelName} (${(event.memoryUsage / 1024 / 1024).toFixed(1)} MB)`);
    });

    engine.on('inference-start', (event) => {
      console.log(`  Inference started: ${event.modelName}`);
    });

    engine.on('inference-end', (event) => {
      console.log(`  Inference completed: ${event.tokensGenerated} tokens in ${event.totalTimeMs.toFixed(0)}ms (${event.tokensPerSecond.toFixed(2)} tokens/sec)`);
    });

    engine.on('error', (event) => {
      console.error(`  Error [${event.code}]: ${event.message}`);
    });

    console.log('✓ Event listeners configured\n');

    // Step 3: List available models
    console.log('3. Fetching available models...');
    const models = await engine.listModels();
    console.log(`✓ Found ${models.length} models:`);
    models.forEach(model => {
      console.log(`  - ${model.displayName} (${(model.size / 1024 / 1024 / 1024).toFixed(2)} GB)`);
    });
    console.log();

    // Step 4: Check cache info
    console.log('4. Checking cache...');
    const cacheInfo = await engine.getCacheInfo();
    console.log(`✓ Cache info:`);
    console.log(`  - Cached models: ${cacheInfo.models.length}`);
    console.log(`  - Total size: ${(cacheInfo.totalSizeBytes / 1024 / 1024 / 1024).toFixed(2)} GB`);
    console.log(`  - Quota: ${(cacheInfo.quotaBytes / 1024 / 1024 / 1024).toFixed(2)} GB`);
    console.log(`  - Used: ${(cacheInfo.usedBytes / 1024 / 1024 / 1024).toFixed(2)} GB`);
    console.log();

    // Step 5: Check engine status
    console.log('5. Checking engine status...');
    const status = engine.getStatus();
    console.log(`✓ Engine status:`);
    console.log(`  - Ready: ${status.ready}`);
    console.log(`  - Loaded model: ${status.loadedModel || 'none'}`);
    console.log(`  - Active inferences: ${status.activeInferences}`);
    console.log();

    // Step 6: Text generation example
    console.log('6. Running text generation...');
    const generateResponse = await engine.generate({
      model: 'llama-2-7b-chat-q4',
      prompt: 'What is the capital of France?',
      temperature: 0.7,
      maxTokens: 100,
      stream: true,
      onToken: (event) => {
        if (!event.isComplete) {
          process.stdout.write(event.token);
        }
      },
    });
    console.log('\n');
    console.log(`✓ Generation complete:`);
    console.log(`  - Tokens: ${generateResponse.usage.totalTokens}`);
    console.log(`  - Time: ${generateResponse.performance.totalTimeMs.toFixed(0)}ms`);
    console.log(`  - Speed: ${generateResponse.performance.tokensPerSecond.toFixed(2)} tokens/sec`);
    console.log();

    // Step 7: Chat example
    console.log('7. Running chat inference...');
    const chatResponse = await engine.chat({
      model: 'llama-2-7b-chat-q4',
      messages: [
        { role: 'system', content: 'You are a helpful assistant.' },
        { role: 'user', content: 'Tell me a short joke about programming.' },
      ],
      temperature: 0.8,
      maxTokens: 150,
      stream: true,
      onToken: (event) => {
        if (!event.isComplete) {
          process.stdout.write(event.token);
        }
      },
    });
    console.log('\n');
    console.log(`✓ Chat complete:`);
    console.log(`  - Tokens: ${chatResponse.usage.totalTokens}`);
    console.log(`  - Time: ${chatResponse.performance.totalTimeMs.toFixed(0)}ms`);
    console.log(`  - Speed: ${chatResponse.performance.tokensPerSecond.toFixed(2)} tokens/sec`);
    console.log();

    // Step 8: Cache management
    console.log('8. Cache management example...');
    const updatedCacheInfo = await engine.getCacheInfo();
    console.log(`✓ Current cache has ${updatedCacheInfo.models.length} models`);
    
    // Example: Delete a specific model (commented out to avoid actually deleting)
    // await engine.deleteModel('llama-2-7b-chat-q4');
    // console.log('✓ Model deleted from cache');
    
    // Example: Clear all cache (commented out to avoid actually clearing)
    // await engine.clearCache();
    // console.log('✓ Cache cleared');
    console.log();

    console.log('=== Example completed successfully! ===');

  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

// Run the example
main();
