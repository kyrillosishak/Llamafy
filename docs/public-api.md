# Public API Documentation

## Overview

The Browser ML Inference Framework provides a simple, high-level API for running machine learning models entirely in the browser. The framework automatically handles model discovery, downloading, caching, and inference execution.

## Architecture

The public API is built on top of several internal components:

```
┌─────────────────────────────────────────────────────────────┐
│                     MLEngine (Public API)                    │
│  - createEngine()                                            │
│  - listModels() / refreshRegistry()                          │
│  - chat() / generate()                                       │
│  - getCacheInfo() / deleteModel() / clearCache()             │
│  - on() / off() / getStatus()                                │
└────────────────────────┬────────────────────────────────────┘
                         │
         ┌───────────────┼───────────────┐
         ▼               ▼               ▼
┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│  Registry   │  │  Inference  │  │   Cache     │
│  Manager    │  │   Pipeline  │  │  Manager    │
└─────────────┘  └─────────────┘  └─────────────┘
```

## Core Concepts

### 1. Engine Initialization

The `createEngine()` function is the entry point for using the framework. It:
- Detects browser capabilities (WebAssembly, SIMD, SharedArrayBuffer, IndexedDB)
- Validates that required features are available
- Initializes all internal components
- Returns a configured `MLEngine` instance

```typescript
const engine = await createEngine({
  modelServerUrl: 'https://models.example.com',
  maxConcurrentDownloads: 1,
  cacheQuotaMB: 2048,
  workerThreads: 4,
});
```

### 2. Model Discovery

The framework fetches a model registry from the server that lists all available models:

```typescript
// List available models
const models = await engine.listModels();

// Refresh registry from server
await engine.refreshRegistry();
```

Models are cached locally in IndexedDB for offline access.

### 3. Inference

The framework provides two inference methods:

#### Text Generation
For simple prompt-completion tasks:

```typescript
const response = await engine.generate({
  model: 'llama-2-7b-chat-q4',
  prompt: 'What is the capital of France?',
  temperature: 0.7,
  maxTokens: 100,
});
```

#### Chat
For conversational interactions with message history:

```typescript
const response = await engine.chat({
  model: 'llama-2-7b-chat-q4',
  messages: [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'Tell me a joke.' },
  ],
  temperature: 0.8,
  maxTokens: 150,
});
```

### 4. Streaming

Both inference methods support streaming for real-time token generation:

```typescript
await engine.generate({
  model: 'llama-2-7b-chat-q4',
  prompt: 'Write a story...',
  stream: true,
  onToken: (event) => {
    if (!event.isComplete) {
      process.stdout.write(event.token);
    }
  },
});
```

### 5. Cache Management

The framework automatically caches downloaded models in IndexedDB:

```typescript
// Get cache statistics
const cacheInfo = await engine.getCacheInfo();
console.log(`Cached models: ${cacheInfo.models.length}`);
console.log(`Total size: ${cacheInfo.totalSizeBytes / 1024 / 1024 / 1024} GB`);

// Delete a specific model
await engine.deleteModel('llama-2-7b-chat-q4');

// Clear all cached models
await engine.clearCache();
```

### 6. Event System

The framework emits events for all major operations:

```typescript
engine.on('model-downloading', (event) => {
  console.log(`Downloading ${event.modelName}...`);
});

engine.on('model-download-progress', (event) => {
  console.log(`Progress: ${event.progress}%`);
});

engine.on('model-loaded', (event) => {
  console.log(`Model loaded in ${event.loadTimeMs}ms`);
});

engine.on('inference-end', (event) => {
  console.log(`Generated ${event.tokensGenerated} tokens at ${event.tokensPerSecond} tokens/sec`);
});

engine.on('error', (event) => {
  console.error(`Error [${event.code}]: ${event.message}`);
});
```

## Automatic Model Lifecycle

The framework automatically manages the complete model lifecycle:

1. **Discovery**: When you call `listModels()`, the framework fetches the registry
2. **Download**: When you request inference with a model, it's automatically downloaded if not cached
3. **Caching**: Downloaded models are stored in IndexedDB for instant reuse
4. **Loading**: Models are loaded into WebAssembly memory on demand
5. **Inference**: The loaded model processes your requests
6. **Cleanup**: Resources are freed when the engine is destroyed

You don't need to manually manage any of these steps - just call `chat()` or `generate()` and the framework handles everything.

## Browser Compatibility

The framework automatically detects browser capabilities and provides clear error messages:

### Required Features
- **WebAssembly**: Core requirement for inference
- **IndexedDB**: Required for model caching

### Optional Features
- **WebAssembly SIMD**: Improves inference performance (2-4x speedup)
- **SharedArrayBuffer**: Enables multi-threaded inference
- **Threads**: Allows parallel processing

If optional features are missing, the framework falls back gracefully with a warning.

## Error Handling

The framework provides structured error handling:

```typescript
try {
  const response = await engine.generate({
    model: 'invalid-model',
    prompt: 'Hello',
  });
} catch (error) {
  if (error.code === 'MODEL_NOT_FOUND') {
    console.error('Model not found in registry');
  } else if (error.code === 'NETWORK_ERROR') {
    console.error('Failed to download model');
  } else if (error.code === 'OUT_OF_MEMORY') {
    console.error('Not enough memory to load model');
  }
}
```

Error codes include:
- `NETWORK_ERROR`: Network failures during download or registry fetch
- `STORAGE_QUOTA_EXCEEDED`: Not enough storage space
- `MODEL_NOT_FOUND`: Model not in registry
- `INVALID_MODEL_FORMAT`: Unsupported model format
- `CHECKSUM_MISMATCH`: Model file corrupted
- `OUT_OF_MEMORY`: Insufficient memory
- `BROWSER_UNSUPPORTED`: Missing required browser features
- `INFERENCE_FAILED`: Inference execution error

## Performance Metrics

Both `chat()` and `generate()` return performance metrics:

```typescript
const response = await engine.generate({
  model: 'llama-2-7b-chat-q4',
  prompt: 'Hello',
});

console.log('Performance:');
console.log(`  Tokens/sec: ${response.performance.tokensPerSecond}`);
console.log(`  Total time: ${response.performance.totalTimeMs}ms`);

console.log('Usage:');
console.log(`  Prompt tokens: ${response.usage.promptTokens}`);
console.log(`  Completion tokens: ${response.usage.completionTokens}`);
console.log(`  Total tokens: ${response.usage.totalTokens}`);
```

## Best Practices

### 1. Initialize Once
Create the engine once and reuse it:

```typescript
// Good
const engine = await createEngine({ modelServerUrl: '...' });
await engine.generate({ model: 'model-1', prompt: 'Hello' });
await engine.generate({ model: 'model-2', prompt: 'World' });

// Bad - creates multiple engines
const engine1 = await createEngine({ modelServerUrl: '...' });
await engine1.generate({ model: 'model-1', prompt: 'Hello' });
const engine2 = await createEngine({ modelServerUrl: '...' });
await engine2.generate({ model: 'model-2', prompt: 'World' });
```

### 2. Use Streaming for Long Generations
Enable streaming for better UX:

```typescript
await engine.generate({
  model: 'llama-2-7b-chat-q4',
  prompt: 'Write a long story...',
  stream: true,
  onToken: (event) => {
    // Update UI in real-time
    updateUI(event.token);
  },
});
```

### 3. Handle Progress Events
Show download progress to users:

```typescript
engine.on('model-download-progress', (event) => {
  updateProgressBar(event.progress);
  if (event.estimatedTimeRemainingMs) {
    showETA(event.estimatedTimeRemainingMs);
  }
});
```

### 4. Manage Cache Proactively
Monitor and manage cache to avoid quota issues:

```typescript
const cacheInfo = await engine.getCacheInfo();
if (cacheInfo.usedBytes > cacheInfo.quotaBytes * 0.9) {
  // Cache is 90% full - consider cleanup
  const oldestModel = cacheInfo.models.sort((a, b) => 
    a.lastUsed.getTime() - b.lastUsed.getTime()
  )[0];
  await engine.deleteModel(oldestModel.name);
}
```

### 5. Set Appropriate Parameters
Tune inference parameters for your use case:

```typescript
// Creative writing - higher temperature
await engine.generate({
  model: 'llama-2-7b-chat-q4',
  prompt: 'Write a creative story...',
  temperature: 0.9,
  topP: 0.95,
});

// Factual answers - lower temperature
await engine.generate({
  model: 'llama-2-7b-chat-q4',
  prompt: 'What is the capital of France?',
  temperature: 0.3,
  topP: 0.9,
});
```

## TypeScript Support

The framework is written in TypeScript and provides full type definitions:

```typescript
import type {
  MLEngine,
  EngineConfig,
  ModelInfo,
  ChatOptions,
  ChatResponse,
  GenerateOptions,
  GenerateResponse,
  CacheInfo,
  EngineStatus,
} from 'browser-ml-inference';
```

## Examples

See the `examples/` directory for complete working examples:
- `public-api-example.ts` - Node.js CLI example
- `public-api-demo.html` - Interactive browser demo
- `inference-example.ts` - Advanced inference patterns
- `event-system-example.ts` - Event handling patterns
