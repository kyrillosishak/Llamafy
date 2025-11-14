# llama.cpp WebAssembly Build Guide

This guide explains how to use the adaptive build script to compile llama.cpp to WebAssembly for browser-based ML inference.

## Overview

The `build-wasm.sh` script is an adaptive build system that:

- **Dynamically discovers** source files from the llama.cpp repository
- **Detects version-specific** compiler defines and configurations
- **Validates** all dependencies and source files before building
- **Generates multiple build variants** optimized for different browser capabilities
- **Provides clear error messages** with troubleshooting steps

## Prerequisites

### 1. Emscripten SDK

The build requires Emscripten 3.1.0 or later.

**Installation:**

```bash
# Clone the Emscripten SDK
git clone https://github.com/emscripten-core/emsdk.git
cd emsdk

# Install and activate the latest version
./emsdk install latest
./emsdk activate latest

# Set up environment variables (add to your shell profile for persistence)
source ./emsdk_env.sh
```

**Verify installation:**

```bash
emcc --version
```

### 2. llama.cpp Source

The script will automatically clone llama.cpp if not present, or you can clone it manually:

```bash
git clone https://github.com/ggerganov/llama.cpp.git
```

## Usage

### Basic Build

Run the build script from the project root:

```bash
./scripts/build-wasm.sh
```

### Custom llama.cpp Location

If llama.cpp is in a different location:

```bash
LLAMA_CPP_DIR=/path/to/llama.cpp ./scripts/build-wasm.sh
```

## Build Variants

The script generates three optimized build variants:

### 1. Single-threaded with SIMD (`llama-single.js`)

- **Use case:** Modern browsers with SIMD support
- **Features:** WebAssembly SIMD for vectorized operations
- **Performance:** ~2-3x faster than no-SIMD
- **Browser support:** Chrome 91+, Firefox 89+, Safari 16.4+

### 2. Single-threaded without SIMD (`llama-no-simd.js`)

- **Use case:** Fallback for older browsers
- **Features:** Basic WebAssembly without SIMD
- **Performance:** Baseline performance
- **Browser support:** All browsers with WebAssembly

### 3. Multi-threaded with SIMD (`llama-multi.js`)

- **Use case:** Maximum performance on supported browsers
- **Features:** WebAssembly SIMD + pthreads for parallel processing
- **Performance:** ~4-8x faster than single-threaded (model dependent)
- **Browser support:** Requires SharedArrayBuffer and COOP/COEP headers
- **Requirements:**
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Cross-Origin-Embedder-Policy: require-corp`

## Build Process

The script follows this pipeline:

1. **Environment Validation**
   - Checks for Emscripten installation
   - Validates Emscripten version compatibility
   - Creates output directories

2. **Source Repository Setup**
   - Clones llama.cpp if not present
   - Detects version and commit information

3. **Dynamic Source Discovery**
   - Scans `src/` for llama.cpp source files
   - Discovers GGML core and CPU backend files
   - Identifies optional components based on version

4. **Build Configuration Detection**
   - Determines include paths
   - Detects version-specific defines
   - Configures platform-specific settings

5. **Source Validation**
   - Verifies all required files exist
   - Reports missing files with troubleshooting steps

6. **Compilation**
   - Builds each variant with optimized flags
   - Logs output to `build/wasm-build.log`

7. **Output Validation**
   - Verifies all expected files were generated
   - Reports file sizes

## Output Files

All build outputs are placed in `public/wasm/`:

```
public/wasm/
├── llama-single.js          # Single-threaded SIMD loader
├── llama-single.wasm        # Single-threaded SIMD binary
├── llama-no-simd.js         # No-SIMD fallback loader
├── llama-no-simd.wasm       # No-SIMD fallback binary
├── llama-multi.js           # Multi-threaded loader
├── llama-multi.wasm         # Multi-threaded binary
└── llama-multi.worker.js    # Web Worker for multi-threading
```

## Troubleshooting

### Error: Emscripten not found

**Solution:**
1. Install Emscripten SDK (see Prerequisites)
2. Activate the environment: `source /path/to/emsdk/emsdk_env.sh`
3. Add to your shell profile for persistence

### Error: Emscripten version too old

**Solution:**
```bash
cd /path/to/emsdk
./emsdk install latest
./emsdk activate latest
source ./emsdk_env.sh
```

### Error: Required source file not found

This indicates an incompatible llama.cpp version.

**Solution:**
```bash
# Option 1: Update llama.cpp
cd llama.cpp
git pull

# Option 2: Clean and re-clone
rm -rf llama.cpp
git clone https://github.com/ggerganov/llama.cpp.git

# Option 3: Use a specific stable version
cd llama.cpp
git fetch --tags
git checkout <stable-tag>
```

### Build fails with compilation errors

**Solution:**
1. Check the build log: `cat build/wasm-build.log`
2. Ensure llama.cpp is up to date
3. Try a known stable llama.cpp commit
4. Report the issue with log details

### Missing output files after build

**Solution:**
1. Check `build/wasm-build.log` for compilation errors
2. Ensure sufficient disk space
3. Verify write permissions to `public/wasm/`

## Advanced Configuration

### Emscripten Flags

The script uses these key Emscripten flags:

- `-O3`: Maximum optimization
- `-s ALLOW_MEMORY_GROWTH=1`: Dynamic memory allocation
- `-s MAXIMUM_MEMORY=4GB`: Support large models
- `-msimd128`: Enable WebAssembly SIMD
- `-pthread`: Enable multi-threading
- `-s MODULARIZE=1`: ES6 module output

### Customizing the Build

To modify build flags, edit the `configure_emscripten_flags()` function in `build-wasm.sh`.

### Version-Specific Defines

The script automatically detects and applies:

- `GGML_VERSION`: GGML library version
- `GGML_COMMIT`: Git commit hash
- `GGML_USE_CPU`: Enable CPU backend
- Platform-specific backend disables (CUDA, Metal, etc.)

## Performance Tips

1. **Use multi-threaded build** when possible for best performance
2. **Serve with proper headers** for SharedArrayBuffer support:
   ```
   Cross-Origin-Opener-Policy: same-origin
   Cross-Origin-Embedder-Policy: require-corp
   ```
3. **Test SIMD support** in target browsers before deployment
4. **Provide fallback** to no-SIMD build for older browsers

## Continuous Integration

For CI/CD pipelines:

```bash
# Install Emscripten in CI
git clone https://github.com/emscripten-core/emsdk.git
cd emsdk
./emsdk install latest
./emsdk activate latest
source ./emsdk_env.sh
cd ..

# Run build
./scripts/build-wasm.sh

# Verify outputs
ls -lh public/wasm/
```

## Version Compatibility

The adaptive build script is designed to work with:

- **llama.cpp:** Latest main branch and recent stable tags
- **Emscripten:** 3.1.0 or later (3.1.50+ recommended)
- **GGML:** Automatically adapts to version in llama.cpp

## Support

If you encounter issues:

1. Check this guide's troubleshooting section
2. Review `build/wasm-build.log` for detailed errors
3. Verify Emscripten and llama.cpp versions
4. Report issues with:
   - Emscripten version (`emcc --version`)
   - llama.cpp commit (`cd llama.cpp && git rev-parse HEAD`)
   - Build log contents
   - Error messages

## References

- [Emscripten Documentation](https://emscripten.org/docs/)
- [llama.cpp Repository](https://github.com/ggerganov/llama.cpp)
- [WebAssembly SIMD](https://github.com/WebAssembly/simd)
- [SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer)
