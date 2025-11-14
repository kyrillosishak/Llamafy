# WebAssembly Build Scripts

This directory contains scripts for building llama.cpp to WebAssembly.

## Overview

The **adaptive build script** (`build-wasm.sh`) automatically:

- ✅ **Discovers source files** dynamically from llama.cpp
- ✅ **Detects version-specific** configurations and compiler defines
- ✅ **Validates dependencies** before building
- ✅ **Generates multiple optimized variants** for different browser capabilities
- ✅ **Provides clear error messages** with troubleshooting steps
- ✅ **Logs build output** for debugging

## Prerequisites

1. **Emscripten SDK** (version 3.1.0 or later)
   ```bash
   # Clone the Emscripten SDK
   git clone https://github.com/emscripten-core/emsdk.git
   cd emsdk
   
   # Install and activate the latest version
   ./emsdk install latest
   ./emsdk activate latest
   
   # Add to PATH (add this to your shell profile)
   source ./emsdk_env.sh
   ```

2. **llama.cpp**: The build script will automatically clone llama.cpp if not present
   - Alternatively, set `LLAMA_CPP_DIR` environment variable to point to your llama.cpp directory

## Building

### Quick Start

```bash
# Run the adaptive build script
./scripts/build-wasm.sh
```

The script will:
1. Validate your environment (Emscripten version, etc.)
2. Set up llama.cpp source (clone if needed)
3. Dynamically discover all required source files
4. Detect version-specific build configurations
5. Validate all source files exist
6. Build three optimized WASM variants
7. Validate all outputs were generated successfully

### Custom llama.cpp Location

```bash
# Use a specific llama.cpp directory
LLAMA_CPP_DIR=/path/to/llama.cpp ./scripts/build-wasm.sh
```

### Testing the Build Script

Before running a full build, you can test the script structure:

```bash
./scripts/test-build-script.sh
```

This validates that all required functions and configurations are present.

## Build Outputs

The script generates three WASM builds in `public/wasm/`:

### 1. Single-threaded with SIMD (`llama-single.js/wasm`)
- **Use case**: Modern browsers with SIMD support
- **Features**: WebAssembly SIMD for faster inference
- **Requirements**: Browser with WASM SIMD support
- **Performance**: ~2-3x faster than no-SIMD build

### 2. Single-threaded without SIMD (`llama-no-simd.js/wasm`)
- **Use case**: Fallback for older browsers
- **Features**: Basic WebAssembly without SIMD
- **Requirements**: Any browser with WebAssembly support
- **Performance**: Baseline performance

### 3. Multi-threaded with SIMD (`llama-multi.js/wasm`)
- **Use case**: Maximum performance on supported browsers
- **Features**: SIMD + multi-threading via SharedArrayBuffer
- **Requirements**: 
  - Browser with SIMD and SharedArrayBuffer support
  - Server must send these headers:
    ```
    Cross-Origin-Opener-Policy: same-origin
    Cross-Origin-Embedder-Policy: require-corp
    ```
- **Performance**: ~4-8x faster than single-threaded (depending on CPU cores)

## Exported Functions

The WASM modules export the following llama.cpp functions:

- **Backend**: `llama_backend_init`, `llama_backend_free`
- **Model**: `llama_model_load_from_file`, `llama_free_model`
- **Context**: `llama_new_context_with_model`, `llama_free`
- **Tokenization**: `llama_tokenize`, `llama_token_to_piece`
- **Inference**: `llama_decode`, `llama_get_logits`
- **Sampling**: `llama_sample_token`, `llama_sample_token_greedy`
- **Batch**: `llama_batch_init`, `llama_batch_free`

## Build Configuration

### Memory Settings
- **Initial Memory**: 256MB
- **Maximum Memory**: 4GB
- **Stack Size**: 5MB
- **Memory Growth**: Enabled (dynamic allocation)

### Optimization
- **Optimization Level**: O3 (maximum optimization)
- **SIMD**: Enabled for single/multi builds
- **Threading**: Enabled for multi build (4 thread pool)

## Build Process

The adaptive build script follows this pipeline:

1. **Environment Validation** - Checks Emscripten installation and version
2. **Source Setup** - Clones or validates llama.cpp repository
3. **Dynamic Discovery** - Scans for all required source files
4. **Configuration Detection** - Determines version-specific settings
5. **Source Validation** - Verifies all files exist
6. **Compilation** - Builds three optimized variants
7. **Output Validation** - Confirms all files were generated

Build logs are saved to `build/wasm-build.log` for debugging.

## Troubleshooting

### "emcc: command not found"
**Cause:** Emscripten SDK is not installed or not in PATH

**Solution:**
```bash
source /path/to/emsdk/emsdk_env.sh
```

### "Emscripten version too old"
**Cause:** Emscripten version is older than 3.1.0

**Solution:**
```bash
cd /path/to/emsdk
./emsdk install latest
./emsdk activate latest
source ./emsdk_env.sh
```

### "Required source file not found"
**Cause:** Incompatible llama.cpp version or corrupted source

**Solution:**
```bash
# Option 1: Update llama.cpp
cd llama.cpp && git pull

# Option 2: Clean and re-clone
rm -rf llama.cpp
git clone https://github.com/ggerganov/llama.cpp.git

# Option 3: Use a specific stable version
cd llama.cpp
git checkout <stable-tag>
```

### Build fails with compilation errors
**Cause:** Source incompatibility or missing dependencies

**Solution:**
1. Check the build log: `cat build/wasm-build.log`
2. Ensure llama.cpp is up to date
3. Try a known stable llama.cpp commit
4. Report the issue with log details

### Missing output files after build
**Cause:** Compilation failed or insufficient permissions

**Solution:**
1. Check `build/wasm-build.log` for errors
2. Verify write permissions to `public/wasm/`
3. Ensure sufficient disk space

For detailed troubleshooting, see [BUILD_GUIDE.md](./BUILD_GUIDE.md).

## Development

To modify the build:

1. Edit `scripts/build-wasm.sh`
2. Adjust `COMMON_FLAGS` for different Emscripten settings
3. Modify `EXPORTED_FUNCTIONS` to expose additional llama.cpp functions
4. Update `src/wasm/types.ts` with new TypeScript declarations

## References

- [Emscripten Documentation](https://emscripten.org/docs/)
- [llama.cpp Repository](https://github.com/ggerganov/llama.cpp)
- [WebAssembly SIMD](https://github.com/WebAssembly/simd)
- [SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer)
