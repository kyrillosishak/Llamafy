# Browser ML Inference Framework

A browser-based machine learning inference framework that enables on-device model execution using CPU resources.

## Features

- 🚀 Zero-configuration model loading
- 💾 Automatic model caching with IndexedDB
- 🔄 Streaming token generation
- 🧠 CPU-optimized inference via WebAssembly
- 📦 ES Module and UMD bundle support
- 🔒 Privacy-first: all inference runs locally

## Installation

```bash
npm install browser-ml-inference
```

## Quick Start

```typescript
import { createEngine } from 'browser-ml-inference';

// Initialize the engine
const engine = await createEngine({
  modelServerUrl: 'https://your-model-server.com'
});

// List available models
const models = await engine.listModels();

// Run inference
const response = await engine.chat({
  model: 'llama-2-7b-chat-q4',
  messages: [
    { role: 'user', content: 'Hello!' }
  ]
});

console.log(response.message.content);
```

## API Reference

### Creating an Engine

```typescript
import { createEngine } from 'browser-ml-inference';

const engine = await createEngine({
  modelServerUrl: string;           // Required: URL to your model server
  maxConcurrentDownloads?: number;  // Optional: Max concurrent downloads (default: 1)
  cacheQuotaMB?: number;            // Optional: Cache quota in MB (default: 2048)
  workerThreads?: number;           // Optional: Number of worker threads (default: auto)
});
```

### Model Discovery

```typescript
// List all available models
const models = await engine.listModels();
// Returns: ModelInfo[]

// Refresh the model registry from server
await engine.refreshRegistry();
```

### Text Generation

```typescript
const response = await engine.generate({
  model: string;              // Required: Model name
  prompt: string;             // Required: Input prompt
  temperature?: number;       // Optional: 0.0-2.0 (default: 0.7)
  topP?: number;             // Optional: 0.0-1.0 (default: 0.9)
  topK?: number;             // Optional: 1-100 (default: 40)
  maxTokens?: number;        // Optional: Max tokens to generate (default: 512)
  stream?: boolean;          // Optional: Enable streaming (default: false)
  onProgress?: (event) => void;  // Optional: Progress callback
  onToken?: (event) => void;     // Optional: Token callback for streaming
});

// Response structure
{
  text: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  performance: {
    tokensPerSecond: number;
    totalTimeMs: number;
  };
}
```

### Chat Interface

```typescript
const response = await engine.chat({
  model: string;              // Required: Model name
  messages: ChatMessage[];    // Required: Array of chat messages
  temperature?: number;       // Optional: 0.0-2.0 (default: 0.7)
  topP?: number;             // Optional: 0.0-1.0 (default: 0.9)
  topK?: number;             // Optional: 1-100 (default: 40)
  maxTokens?: number;        // Optional: Max tokens to generate (default: 512)
  stream?: boolean;          // Optional: Enable streaming (default: false)
  onProgress?: (event) => void;  // Optional: Progress callback
  onToken?: (event) => void;     // Optional: Token callback for streaming
});

// ChatMessage structure
{
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// Response structure
{
  message: ChatMessage;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  performance: {
    tokensPerSecond: number;
    totalTimeMs: number;
  };
}
```

### Cache Management

```typescript
// Get cache information
const cacheInfo = await engine.getCacheInfo();
// Returns: { models: CachedModelInfo[], totalSizeBytes, quotaBytes, usedBytes }

// Delete a specific model from cache
await engine.deleteModel('model-name');

// Clear all cached models
await engine.clearCache();
```

### Event Handling

```typescript
// Listen to events
engine.on('registry-updated', (event) => {
  console.log(`Registry updated: ${event.modelCount} models`);
});

engine.on('model-downloading', (event) => {
  console.log(`Downloading: ${event.modelName}`);
});

engine.on('model-download-progress', (event) => {
  console.log(`Progress: ${event.progress}%`);
});

engine.on('model-cached', (event) => {
  console.log(`Cached: ${event.modelName}`);
});

engine.on('model-loading', (event) => {
  console.log(`Loading: ${event.modelName}`);
});

engine.on('model-loaded', (event) => {
  console.log(`Loaded: ${event.modelName}`);
});

engine.on('inference-start', (event) => {
  console.log(`Inference started`);
});

engine.on('inference-end', (event) => {
  console.log(`Inference completed: ${event.tokensPerSecond} tokens/sec`);
});

engine.on('error', (event) => {
  console.error(`Error: ${event.message}`);
});

// Remove event listener
engine.off('error', errorHandler);
```

### Engine Status

```typescript
const status = engine.getStatus();
// Returns: { ready: boolean, loadedModel?: string, activeInferences: number }
```

## Examples

See the `examples/` directory for complete examples:
- `examples/public-api-example.ts` - Node.js example
- `examples/public-api-demo.html` - Interactive browser demo
- `examples/inference-example.ts` - Advanced inference example
- `examples/event-system-example.ts` - Event handling example

## Development

### Prerequisites

- Node.js 18+
- npm or yarn
- Emscripten SDK (for building WebAssembly modules)

### Setup

```bash
# Install dependencies
npm install

# Build WebAssembly modules (first time only)
npm run build:wasm

# Start development server
npm run dev

# Build for production
npm run build

# Type check
npm run type-check
```

### WebAssembly Setup

The framework uses llama.cpp compiled to WebAssembly for inference. See [WASM_QUICKSTART.md](./WASM_QUICKSTART.md) for detailed setup instructions.

**Quick setup:**
```bash
# Install Emscripten SDK
git clone https://github.com/emscripten-core/emsdk.git
cd emsdk
./emsdk install latest
./emsdk activate latest
source ./emsdk_env.sh

# Build WASM modules
cd /path/to/browser-ml-inference
npm run build:wasm
```

### Development Server

The development server runs on `http://localhost:5173` with the required CORS headers for SharedArrayBuffer support:
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: require-corp`

## Project Structure

```
browser-ml-inference/
├── src/
│   ├── cache/            # IndexedDB cache manager
│   ├── downloader/       # Model downloader with chunking
│   ├── registry/         # Model registry manager
│   ├── wasm/             # WebAssembly module loader
│   ├── index.ts          # Main entry point
│   └── types.ts          # TypeScript type definitions
├── scripts/
│   └── build-wasm.sh     # WebAssembly build script
├── public/
│   └── wasm/             # Built WebAssembly modules
├── dist/                 # Build output
├── examples/             # Example applications
├── docs/                 # Documentation
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

## Build Output

The build produces:
- **ES Module**: `dist/browser-ml-inference.es.js`
- **UMD Bundle**: `dist/browser-ml-inference.umd.js`
- **Type Definitions**: `dist/index.d.ts`

## Browser Support

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## License

MIT
