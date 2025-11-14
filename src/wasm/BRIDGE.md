# WebAssembly Bridge Interface

The WebAssembly Bridge provides a high-level JavaScript interface to llama.cpp compiled to WebAssembly, enabling efficient CPU-based inference in the browser.

## Overview

The bridge consists of three main components:

1. **WasmBridge** - Main interface for model loading and inference
2. **MemoryManager** - Tracks and manages WASM heap allocations
3. **StreamingController/Generator** - Handles streaming token generation

## Architecture

```
┌─────────────────────────────────────────┐
│         JavaScript Application          │
└──────────────────┬──────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────┐
│           WasmBridge                    │
│  - loadModel()                          │
│  - inference()                          │
│  - inferenceStream()                    │
│  - generate()                           │
│  - unloadModel()                        │
└──────────┬──────────────────────────────┘
           │
    ┌──────┴──────┐
    ▼             ▼
┌─────────┐  ┌─────────────┐
│ Memory  │  │  Streaming  │
│ Manager │  │ Controller  │
└────┬────┘  └──────┬──────┘
     │              │
     └──────┬───────┘
            ▼
┌─────────────────────────────────────────┐
│      llama.cpp WASM Module              │
│  - Model loading                        │
│  - Tokenization                         │
│  - Inference                            │
│  - Sampling                             │
└─────────────────────────────────────────┘
```

## Usage

### Basic Setup

```typescript
import { createWasmLoader, WasmBridge } from './wasm/index.js';

// Load WASM module
const loader = await createWasmLoader();
const wasmModule = await loader.loadModule();

// Create bridge
const bridge = new WasmBridge(wasmModule);
```

### Loading a Model

```typescript
// Load model from ArrayBuffer (e.g., from cache or download)
const modelData: ArrayBuffer = await fetchModelData();

await bridge.loadModel(modelData, {
  contextLength: 2048,  // Context window size
  threads: 4,           // Number of threads (if multi-threaded build)
  batchSize: 512        // Batch size for processing
});
```

### Inference with Callbacks

```typescript
const params = {
  temperature: 0.7,
  topP: 0.9,
  topK: 40,
  repeatPenalty: 1.1,
  maxTokens: 100
};

const result = await bridge.inference(
  "Hello, how are you?",
  params,
  (token, position, isComplete) => {
    if (!isComplete) {
      // Stream token to UI
      console.log(`Token ${position}: ${token}`);
    } else {
      console.log('Generation complete!');
    }
  }
);

console.log('Full text:', result);
```

### Inference with Async Generator

```typescript
for await (const event of bridge.inferenceStream(prompt, params)) {
  console.log(`Token ${event.position}: ${event.token}`);
  
  if (event.isComplete) {
    console.log('Generation complete!');
    break;
  }
}
```

### Simple Generation (Non-Streaming)

```typescript
const result = await bridge.generate(prompt, params);
console.log(`Generated: ${result.text}`);
console.log(`Token count: ${result.tokenCount}`);
```

### Memory Management

```typescript
// Get memory statistics
const stats = bridge.getMemoryStats();
console.log('Memory usage:', {
  totalAllocated: stats.totalAllocated,
  activeAllocations: stats.activeAllocations,
  peakUsage: stats.peakUsage,
  modelMemory: stats.modelMemory,
  heapSize: stats.heapSize
});

// Get memory usage in MB
const usageMB = bridge.getMemoryUsageMB();
console.log(`Memory usage: ${usageMB.toFixed(2)} MB`);

// Get detailed allocation report
console.log(bridge.getMemoryReport());
```

### Cleanup

```typescript
// Unload model and free resources
await bridge.unloadModel();

// Destroy bridge and cleanup
bridge.destroy();

// Unload WASM module
loader.unload();
```

## API Reference

### WasmBridge

#### Constructor

```typescript
constructor(module: LlamaWasmModule)
```

Creates a new bridge instance with the given WASM module.

#### Methods

##### loadModel()

```typescript
async loadModel(
  modelData: ArrayBuffer, 
  config?: ModelConfig
): Promise<ModelHandle>
```

Loads a model from an ArrayBuffer into WASM memory.

**Parameters:**
- `modelData` - The GGUF model file as ArrayBuffer
- `config` - Optional configuration:
  - `contextLength` - Context window size (default: model default)
  - `threads` - Number of threads (default: 1)
  - `batchSize` - Batch size (default: 512)

**Returns:** Model handle (number)

**Throws:** Error if model loading fails

##### inference()

```typescript
async inference(
  prompt: string,
  params: InferenceParams,
  onToken?: TokenCallback
): Promise<string>
```

Runs inference with optional token callback.

**Parameters:**
- `prompt` - Input text
- `params` - Inference parameters:
  - `temperature` - Sampling temperature (0.0-2.0)
  - `topP` - Nucleus sampling threshold (0.0-1.0)
  - `topK` - Top-K sampling (1-100)
  - `repeatPenalty` - Repetition penalty (1.0-2.0)
  - `maxTokens` - Maximum tokens to generate
- `onToken` - Optional callback: `(token: string, position: number, isComplete: boolean) => void`

**Returns:** Generated text

##### inferenceStream()

```typescript
async *inferenceStream(
  prompt: string,
  params: InferenceParams
): AsyncGenerator<TokenGenerationEvent, void, unknown>
```

Runs inference with async generator for streaming.

**Parameters:**
- `prompt` - Input text
- `params` - Inference parameters (same as `inference()`)

**Yields:** `TokenGenerationEvent` objects:
- `token` - Generated token text
- `position` - Token position in sequence
- `isComplete` - Whether generation is complete
- `timestamp` - Generation timestamp

##### generate()

```typescript
async generate(
  prompt: string,
  params: InferenceParams
): Promise<{ text: string; tokenCount: number }>
```

Runs inference and collects all tokens.

**Returns:** Object with:
- `text` - Full generated text
- `tokenCount` - Number of tokens generated

##### unloadModel()

```typescript
async unloadModel(): Promise<void>
```

Unloads the current model and frees all resources.

##### isLoaded()

```typescript
isLoaded(): boolean
```

Checks if a model is currently loaded.

##### getMemoryStats()

```typescript
getMemoryStats(): MemoryStats
```

Returns current memory usage statistics.

##### getMemoryUsageMB()

```typescript
getMemoryUsageMB(): number
```

Returns total memory usage in megabytes.

##### getMemoryReport()

```typescript
getMemoryReport(): string
```

Returns a detailed memory allocation report.

##### destroy()

```typescript
destroy(): void
```

Cleans up and frees all resources.

### MemoryManager

Manages WASM heap allocations and tracks memory usage.

#### Methods

##### allocate()

```typescript
allocate(size: number, purpose?: string): number
```

Allocates memory on WASM heap.

##### free()

```typescript
free(ptr: number): void
```

Frees previously allocated memory.

##### allocateString()

```typescript
allocateString(str: string, purpose?: string): number
```

Allocates and writes a null-terminated string.

##### allocateBuffer()

```typescript
allocateBuffer(buffer: ArrayBuffer, purpose?: string): number
```

Allocates and writes an ArrayBuffer.

##### writeModelToFS()

```typescript
writeModelToFS(modelData: ArrayBuffer, filename?: string): string
```

Writes model data to WASM filesystem.

##### getStats()

```typescript
getStats(): MemoryStats
```

Returns memory usage statistics.

### StreamingController

Manages token callbacks for streaming generation.

#### Methods

##### onToken()

```typescript
onToken(callback: TokenCallback): void
```

Registers a token callback.

##### offToken()

```typescript
offToken(callback: TokenCallback): void
```

Unregisters a token callback.

##### emitToken()

```typescript
emitToken(token: string, isComplete?: boolean): void
```

Emits a token to all registered callbacks.

### StreamingGenerator

Provides async generator interface for streaming.

#### Methods

##### stream()

```typescript
async *stream(): AsyncGenerator<TokenGenerationEvent, void, unknown>
```

Returns an async generator yielding token events.

## Types

### InferenceParams

```typescript
interface InferenceParams {
  temperature: number;      // 0.0-2.0
  topP: number;            // 0.0-1.0
  topK: number;            // 1-100
  repeatPenalty: number;   // 1.0-2.0
  maxTokens: number;       // Max tokens to generate
}
```

### ModelConfig

```typescript
interface ModelConfig {
  contextLength?: number;  // Context window size
  threads?: number;        // Number of threads
  batchSize?: number;      // Batch size
}
```

### TokenCallback

```typescript
type TokenCallback = (
  token: string, 
  position: number, 
  isComplete: boolean
) => void;
```

### TokenGenerationEvent

```typescript
interface TokenGenerationEvent {
  token: string;
  position: number;
  isComplete: boolean;
  timestamp: number;
}
```

### MemoryStats

```typescript
interface MemoryStats {
  totalAllocated: number;    // Total bytes allocated
  activeAllocations: number; // Number of active allocations
  peakUsage: number;         // Peak memory usage
  modelMemory: number;       // Memory used by model
  heapSize: number;          // Total WASM heap size
}
```

## Error Handling

All methods throw descriptive errors on failure:

```typescript
try {
  await bridge.loadModel(modelData);
} catch (error) {
  if (error.message.includes('already loaded')) {
    // Model already loaded
    await bridge.unloadModel();
    await bridge.loadModel(modelData);
  } else if (error.message.includes('Failed to load')) {
    // Model loading failed
    console.error('Model load error:', error);
  }
}
```

## Performance Considerations

1. **Memory Management**: The bridge tracks all allocations. Use `getMemoryStats()` to monitor usage.

2. **Streaming**: Use `inferenceStream()` or callbacks for real-time token display.

3. **Cleanup**: Always call `unloadModel()` and `destroy()` to free resources.

4. **Thread Count**: Multi-threaded builds require SharedArrayBuffer and proper COOP/COEP headers.

## Browser Compatibility

- **WebAssembly**: Required (Chrome 90+, Firefox 88+, Safari 14+, Edge 90+)
- **SIMD**: Optional (improves performance)
- **Threads**: Optional (requires SharedArrayBuffer and COOP/COEP headers)

Check capabilities before loading:

```typescript
const loader = await createWasmLoader();
const capabilities = loader.getCapabilities();

if (!capabilities.webAssembly) {
  throw new Error('WebAssembly not supported');
}

if (!capabilities.simd) {
  console.warn('SIMD not available - performance will be reduced');
}

if (!capabilities.threads) {
  console.warn('Multi-threading not available - using single-threaded mode');
}
```

## Examples

See `examples/wasm-bridge-example.ts` for a complete working example.
