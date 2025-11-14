# Example Applications

This directory contains example applications demonstrating the Browser ML Inference framework.

## Interactive Demos

### Chat Demo (`chat-demo.html`)
A fully-featured chat interface demonstrating conversational AI capabilities.

**Features:**
- Clean, modern chat UI with message history
- Model selection dropdown
- Real-time streaming responses
- Download and loading progress indicators
- Typing indicators during generation
- Performance metrics (tokens/sec, total time)
- Auto-scrolling message display

**Requirements Covered:**
- 1.1: ES module integration
- 2.2: Model discovery and selection
- 3.3: Automatic model handling
- 5.1: Download progress tracking
- 6.3: Streaming token generation

**Usage:**
1. Open `chat-demo.html` in a modern browser
2. Enter your model server URL
3. Select a model from the dropdown
4. Start chatting!

### Text Completion Demo (`completion-demo.html`)
A text completion interface with advanced parameter controls.

**Features:**
- Large text editor for prompts
- Real-time parameter adjustment (temperature, max tokens, top-p, top-k)
- Streaming text generation
- Detailed performance metrics display
- Model selection
- Progress tracking for downloads and loading

**Requirements Covered:**
- 1.1: ES module integration
- 3.3: Automatic model handling
- 6.3: Streaming generation
- 9.1: Performance metrics
- 9.2: Inference parameters

**Usage:**
1. Open `completion-demo.html` in a modern browser
2. Initialize the engine with your model server URL
3. Select a model
4. Adjust generation parameters
5. Enter a prompt and generate completions

## API Demos

### Public API Demo (`public-api-demo.html`)
Comprehensive demonstration of all public API methods.

**Features:**
- Engine initialization
- Browser capability detection
- Model listing and registry management
- Cache management (info, clear, delete)
- Text generation with parameters
- Chat interface
- Engine status monitoring
- Event system demonstration

### Worker Demo (`worker-demo.html`)
Demonstrates Web Worker integration for background inference.

**Features:**
- Worker manager (single worker)
- Worker pool (multiple workers)
- Error handling and recovery
- Browser compatibility checks

### Compatibility Check (`compatibility-check.html`)
Browser feature detection and compatibility reporting.

**Features:**
- WebAssembly support detection
- SIMD capability check
- SharedArrayBuffer availability
- IndexedDB support
- Detailed compatibility report

## TypeScript Examples

### Public API Example (`public-api-example.ts`)
TypeScript code examples for using the public API.

### Inference Example (`inference-example.ts`)
Demonstrates inference engine usage patterns.

### Event System Example (`event-system-example.ts`)
Shows how to use the event system for progress tracking.

### Worker Example (`worker-example.ts`)
TypeScript examples for Web Worker integration.

### WASM Bridge Example (`wasm-bridge-example.ts`)
Low-level WebAssembly bridge usage examples.

## Running the Examples

### Prerequisites
1. A model server running with a valid `registry.json`
2. GGUF format models available for download
3. Modern browser with WebAssembly support

### Development Server
For local testing, you can use any static file server:

```bash
# Using Python
python -m http.server 8000

# Using Node.js (http-server)
npx http-server -p 8000

# Using PHP
php -S localhost:8000
```

Then open `http://localhost:8000/examples/chat-demo.html` in your browser.

### CORS Headers
For SharedArrayBuffer support (multi-threaded WASM), ensure your server sends:
```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

## Browser Requirements

All examples require:
- WebAssembly support
- ES6 modules support
- IndexedDB support

Recommended browsers:
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## Notes

- The chat and completion demos are production-ready examples
- All demos handle errors gracefully
- Progress tracking works for both download and inference
- Streaming is enabled by default for responsive UX
- Models are automatically cached for reuse
