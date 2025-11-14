# WebAssembly Module

This module handles loading and initializing llama.cpp compiled to WebAssembly.

## Features

- **Automatic capability detection**: Detects WebAssembly, SIMD, and threading support
- **Smart build selection**: Automatically selects the best WASM build for the browser
- **Graceful fallbacks**: Falls back to simpler builds when advanced features aren't available
- **Multi-threading support**: Uses SharedArrayBuffer and Web Workers when available

## Usage

### Basic Usage

```typescript
import { createWasmLoader } from './wasm/index.js';

// Create and initialize the loader
const loader = await createWasmLoader();

// Check capabilities
const capabilities = loader.getCapabilities();
console.log('SIMD supported:', capabilities.simd);
console.log('Threads supported:', capabilities.threads);

// Get a human-readable report
console.log(loader.getCapabilityReport());

// Load the appropriate WASM module
const wasmModule = await loader.loadModule();

// Initialize the backend
wasmModule._llama_backend_init();

// Get build information
const buildInfo = loader.getBuildInfo();
console.log('Using build variant:', buildInfo.variant);
```

### Capability Detection Only

```typescript
import { detectCapabilities, getCapabilityReport } from './wasm/index.js';

const capabilities = await detectCapabilities();
console.log(getCapabilityReport(capabilities));
```

### Manual Build Selection

```typescript
const loader = await createWasmLoader();

// Load the module
const wasmModule = await loader.loadModule();

// Check which build was selected
const buildInfo = loader.getBuildInfo();
// buildInfo.variant will be 'multi', 'single', or 'no-simd'
```

## Build Variants

### Multi-threaded (llama-multi.js)
- **Requirements**: WebAssembly SIMD + SharedArrayBuffer + proper COOP/COEP headers
- **Performance**: Best (4-8x faster than single-threaded)
- **Use case**: Production deployments with proper server configuration

### Single-threaded with SIMD (llama-single.js)
- **Requirements**: WebAssembly SIMD
- **Performance**: Good (2-3x faster than no-SIMD)
- **Use case**: Modern browsers without multi-threading support

### Single-threaded without SIMD (llama-no-simd.js)
- **Requirements**: Basic WebAssembly support
- **Performance**: Baseline
- **Use case**: Fallback for older browsers

## Browser Capabilities

### WebAssembly
All modern browsers support WebAssembly:
- Chrome 57+
- Firefox 52+
- Safari 11+
- Edge 16+

### SIMD
WebAssembly SIMD is supported in:
- Chrome 91+
- Firefox 89+
- Safari 16.4+
- Edge 91+

### Threads (SharedArrayBuffer)
Multi-threading requires:
- Chrome 92+ (with COOP/COEP headers)
- Firefox 89+ (with COOP/COEP headers)
- Safari 15.2+ (with COOP/COEP headers)
- Edge 92+ (with COOP/COEP headers)

**Important**: For multi-threading to work, your server must send these headers:
```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

## API Reference

### `createWasmLoader()`
Creates and initializes a WASM module loader.

**Returns**: `Promise<WasmModuleLoader>`

### `WasmModuleLoader`

#### `initialize(): Promise<void>`
Detects browser capabilities. Called automatically by `createWasmLoader()`.

#### `getCapabilities(): BrowserCapabilities`
Returns detected browser capabilities.

#### `getCapabilityReport(): string`
Returns a human-readable capability report.

#### `loadModule(): Promise<LlamaWasmModule>`
Loads the appropriate WASM module based on detected capabilities.

#### `getModule(): LlamaWasmModule`
Returns the loaded WASM module. Throws if not loaded.

#### `getBuildInfo(): WasmBuildInfo`
Returns information about the loaded build variant.

#### `isLoaded(): boolean`
Returns true if a module is loaded.

#### `unload(): void`
Unloads the module and frees resources.

### Standalone Functions

#### `detectCapabilities(): Promise<BrowserCapabilities>`
Detects all browser capabilities without creating a loader.

#### `detectSimdSupport(): Promise<boolean>`
Detects WebAssembly SIMD support.

#### `detectSharedArrayBufferSupport(): boolean`
Detects SharedArrayBuffer support.

#### `detectThreadsSupport(): Promise<boolean>`
Detects WebAssembly threads support.

#### `getCapabilityReport(capabilities): string`
Generates a human-readable report from capabilities.

## Types

### `BrowserCapabilities`
```typescript
interface BrowserCapabilities {
  webAssembly: boolean;
  simd: boolean;
  threads: boolean;
  sharedArrayBuffer: boolean;
}
```

### `WasmBuildInfo`
```typescript
interface WasmBuildInfo {
  variant: 'single' | 'multi' | 'no-simd';
  simdSupported: boolean;
  threadsSupported: boolean;
  path: string;
}
```

### `LlamaWasmModule`
See `types.ts` for the complete interface with all exported llama.cpp functions.

## Error Handling

```typescript
try {
  const loader = await createWasmLoader();
  const module = await loader.loadModule();
} catch (error) {
  if (error.message.includes('WebAssembly is not supported')) {
    // Browser doesn't support WebAssembly
    console.error('Please use a modern browser');
  } else if (error.message.includes('Failed to load WASM module')) {
    // WASM files not found or failed to load
    console.error('WASM files missing or corrupted');
  } else {
    // Other error
    console.error('Unexpected error:', error);
  }
}
```

## Testing

See `examples/wasm-loader-test.html` for a complete test page that demonstrates:
- Capability detection
- Module loading
- Build variant selection
- Error handling

To test:
```bash
npm run dev
# Open http://localhost:5173/examples/wasm-loader-test.html
```

## Development

### Building WASM Modules

```bash
npm run build:wasm
```

This will:
1. Clone llama.cpp if not present
2. Compile three WASM builds (multi, single, no-simd)
3. Output to `public/wasm/`

### Adding New Exported Functions

1. Add the function to `EXPORTED_FUNCTIONS` in `scripts/build-wasm.sh`
2. Add the TypeScript declaration to `LlamaWasmModule` in `src/wasm/types.ts`
3. Rebuild: `npm run build:wasm`

## Troubleshooting

### "WebAssembly is not supported"
- Use a modern browser (Chrome 90+, Firefox 88+, Safari 14+, Edge 90+)

### "Failed to load WASM module"
- Ensure WASM files exist in `public/wasm/`
- Run `npm run build:wasm` to build them
- Check browser console for network errors

### Multi-threading not working
- Verify COOP/COEP headers are set correctly
- Check `loader.getCapabilityReport()` for details
- The loader will automatically fall back to single-threaded mode

### Performance is slow
- Check which build variant is being used: `loader.getBuildInfo().variant`
- Ensure SIMD is supported and being used
- Consider enabling multi-threading with proper headers
