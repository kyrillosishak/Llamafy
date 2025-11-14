# WebAssembly Quick Start Guide

This guide helps you get started with the WebAssembly module for browser-based ML inference.

## Prerequisites

### 1. Install Emscripten SDK

```bash
# Clone Emscripten SDK
git clone https://github.com/emscripten-core/emsdk.git
cd emsdk

# Install and activate latest version
./emsdk install latest
./emsdk activate latest

# Add to your shell profile (~/.bashrc, ~/.zshrc, etc.)
source ./emsdk_env.sh
```

### 2. Verify Installation

```bash
emcc --version
# Should output Emscripten version info
```

## Building WASM Modules

### Quick Build

```bash
# From project root
npm run build:wasm
```

This will:
1. Clone llama.cpp (if not present)
2. Compile three WASM variants
3. Output to `public/wasm/`

### Custom llama.cpp Location

```bash
LLAMA_CPP_DIR=/path/to/llama.cpp npm run build:wasm
```

## Using the WASM Loader

### Basic Example

```typescript
import { createWasmLoader } from 'browser-ml-inference';

async function initializeWasm() {
  // Create and initialize loader
  const loader = await createWasmLoader();
  
  // Check what's supported
  console.log(loader.getCapabilityReport());
  
  // Load the best WASM build for this browser
  const wasmModule = await loader.loadModule();
  
  // Initialize llama.cpp backend
  wasmModule._llama_backend_init();
  
  // Check which build was loaded
  const buildInfo = loader.getBuildInfo();
  console.log(`Using: ${buildInfo.variant}`);
  
  return { loader, wasmModule };
}

// Use it
const { loader, wasmModule } = await initializeWasm();
```

### Capability Detection Only

```typescript
import { detectCapabilities } from 'browser-ml-inference';

const caps = await detectCapabilities();
console.log('SIMD:', caps.simd);
console.log('Threads:', caps.threads);
```

## Build Variants

The loader automatically selects the best variant:

| Variant | Requirements | Performance | Use Case |
|---------|-------------|-------------|----------|
| `multi` | SIMD + SharedArrayBuffer + COOP/COEP | Best (4-8x) | Production with proper headers |
| `single` | SIMD | Good (2-3x) | Modern browsers |
| `no-simd` | WebAssembly only | Baseline (1x) | Older browsers |

## Server Configuration

### For Multi-threading Support

Your server must send these headers:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

#### Vite (vite.config.ts)

```typescript
export default {
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
};
```

#### Express

```javascript
app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  next();
});
```

#### Nginx

```nginx
add_header Cross-Origin-Opener-Policy same-origin;
add_header Cross-Origin-Embedder-Policy require-corp;
```

## Testing

### Interactive Test Page

```bash
npm run dev
# Open: http://localhost:5173/examples/wasm-loader-test.html
```

### Manual Test

```typescript
import { createWasmLoader } from './src/wasm/index.js';

const loader = await createWasmLoader();
console.log(loader.getCapabilityReport());

const module = await loader.loadModule();
module._llama_backend_init();

console.log('Success!');
```

## Troubleshooting

### "emcc: command not found"

**Solution**: Emscripten not in PATH
```bash
source /path/to/emsdk/emsdk_env.sh
```

### "WebAssembly is not supported"

**Solution**: Use a modern browser
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

### "Failed to load WASM module"

**Solution**: Build the WASM files
```bash
npm run build:wasm
```

### Multi-threading not working

**Solution**: Check COOP/COEP headers
```typescript
const loader = await createWasmLoader();
console.log(loader.getCapabilityReport());
// Will show if SharedArrayBuffer is available
```

### Build fails

**Solution**: Clean and rebuild
```bash
rm -rf build/wasm-temp public/wasm llama.cpp
npm run build:wasm
```

## File Structure

```
project/
├── scripts/
│   ├── build-wasm.sh          # Build script
│   └── README.md              # Build documentation
├── src/
│   └── wasm/
│       ├── capabilities.ts    # Capability detection
│       ├── loader.ts          # Module loader
│       ├── types.ts           # TypeScript types
│       ├── index.ts           # Exports
│       └── README.md          # Usage docs
├── public/
│   └── wasm/                  # Built WASM files (generated)
│       ├── llama-multi.js
│       ├── llama-multi.wasm
│       ├── llama-single.js
│       ├── llama-single.wasm
│       ├── llama-no-simd.js
│       └── llama-no-simd.wasm
└── examples/
    └── wasm-loader-test.html  # Test page
```

## Next Steps

1. **Build WASM modules**: `npm run build:wasm`
2. **Test in browser**: Open `examples/wasm-loader-test.html`
3. **Integrate**: Use `createWasmLoader()` in your app
4. **Configure server**: Add COOP/COEP headers for multi-threading

## Resources

- [Emscripten Documentation](https://emscripten.org/docs/)
- [llama.cpp Repository](https://github.com/ggerganov/llama.cpp)
- [WebAssembly SIMD](https://github.com/WebAssembly/simd)
- [SharedArrayBuffer Guide](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer)

## Support

For issues or questions:
1. Check `src/wasm/README.md` for detailed API docs
2. Review `scripts/README.md` for build issues
3. Test with `examples/wasm-loader-test.html`
4. Check browser console for error messages
