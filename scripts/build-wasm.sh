#!/bin/bash

# Adaptive Build Script for llama.cpp WebAssembly
# This script dynamically discovers source files, detects version-specific configurations,
# validates dependencies, and builds optimized WASM modules for browser-based ML inference.

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
LLAMA_CPP_DIR="${LLAMA_CPP_DIR:-./llama.cpp}"
OUTPUT_DIR="./public/wasm"
TEMP_DIR="./build/wasm-temp"
BUILD_LOG="./build/wasm-build.log"

# Minimum Emscripten version required
MIN_EMCC_VERSION="3.1.0"

# ============================================================================
# Utility Functions
# ============================================================================

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Compare version numbers
version_compare() {
    if [[ $1 == $2 ]]; then
        return 0
    fi
    local IFS=.
    local i ver1=($1) ver2=($2)
    for ((i=${#ver1[@]}; i<${#ver2[@]}; i++)); do
        ver1[i]=0
    done
    for ((i=0; i<${#ver1[@]}; i++)); do
        if [[ -z ${ver2[i]} ]]; then
            ver2[i]=0
        fi
        if ((10#${ver1[i]} > 10#${ver2[i]})); then
            return 1
        fi
        if ((10#${ver1[i]} < 10#${ver2[i]})); then
            return 2
        fi
    done
    return 0
}

# ============================================================================
# Environment Validation
# ============================================================================

validate_environment() {
    log_info "Validating build environment..."
    
    # Check if Emscripten is available
    if ! command -v emcc &> /dev/null; then
        log_error "Emscripten (emcc) not found. Please install Emscripten SDK."
        echo ""
        echo "Installation instructions:"
        echo "  1. Clone the Emscripten SDK:"
        echo "     git clone https://github.com/emscripten-core/emsdk.git"
        echo "  2. Install and activate:"
        echo "     cd emsdk"
        echo "     ./emsdk install latest"
        echo "     ./emsdk activate latest"
        echo "     source ./emsdk_env.sh"
        echo ""
        echo "Visit: https://emscripten.org/docs/getting_started/downloads.html"
        exit 1
    fi
    
    # Check Emscripten version (using sed for macOS compatibility)
    EMCC_VERSION=$(emcc --version | head -n1 | sed -E 's/.*([0-9]+\.[0-9]+\.[0-9]+).*/\1/')
    
    if [ -z "$EMCC_VERSION" ]; then
        log_warning "Could not detect Emscripten version"
        log_info "Proceeding with build..."
    else
        log_info "Detected Emscripten version: $EMCC_VERSION"
        
        # Temporarily disable exit on error for version comparison
        set +e
        version_compare $EMCC_VERSION $MIN_EMCC_VERSION
        local result=$?
        set -e
        
        if [[ $result -eq 2 ]]; then
            log_warning "Emscripten version $EMCC_VERSION is older than recommended $MIN_EMCC_VERSION"
            log_warning "Build may fail or produce suboptimal results. Consider upgrading."
        else
            log_success "Emscripten version is compatible"
        fi
    fi
    
    # Create output directories
    mkdir -p "$OUTPUT_DIR"
    mkdir -p "$TEMP_DIR"
    mkdir -p "$(dirname "$BUILD_LOG")"
    
    log_success "Environment validation complete"
}

# ============================================================================
# Source Repository Management
# ============================================================================

setup_llama_cpp() {
    log_info "Setting up llama.cpp source..."
    
    if [ ! -d "$LLAMA_CPP_DIR" ]; then
        log_warning "llama.cpp directory not found at $LLAMA_CPP_DIR"
        log_info "Cloning llama.cpp repository..."
        git clone https://github.com/ggerganov/llama.cpp.git "$LLAMA_CPP_DIR"
        log_success "llama.cpp cloned successfully"
    else
        log_success "llama.cpp directory found"
    fi
    
    # Detect llama.cpp version/commit
    if [ -d "$LLAMA_CPP_DIR/.git" ]; then
        cd "$LLAMA_CPP_DIR"
        LLAMA_COMMIT=$(git rev-parse --short HEAD 2>/dev/null || echo "unknown")
        LLAMA_BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "unknown")
        cd - > /dev/null
        log_info "llama.cpp version: branch=$LLAMA_BRANCH, commit=$LLAMA_COMMIT"
    else
        LLAMA_COMMIT="unknown"
        LLAMA_BRANCH="unknown"
        log_warning "llama.cpp is not a git repository, version detection skipped"
    fi
}

# ============================================================================
# Dynamic Source File Discovery
# ============================================================================

discover_source_files() {
    log_info "Discovering source files..."
    
    cd "$LLAMA_CPP_DIR"
    
    # Discover llama.cpp source files
    LLAMA_SOURCES=""
    if [ -d "src" ]; then
        # Find all .cpp files in src directory (excluding tests)
        while IFS= read -r file; do
            # Skip test files
            if [[ "$file" == *"-test.cpp" ]]; then
                continue
            fi
            LLAMA_SOURCES="$LLAMA_SOURCES $file"
        done < <(find src -maxdepth 1 -name "*.cpp" -type f)
        
        # Include model-specific files if models directory exists
        if [ -d "src/models" ]; then
            while IFS= read -r file; do
                LLAMA_SOURCES="$LLAMA_SOURCES $file"
            done < <(find src/models -name "*.cpp" -type f)
            log_info "Found $(echo $LLAMA_SOURCES | wc -w) llama.cpp source files (including models)"
        else
            log_info "Found $(echo $LLAMA_SOURCES | wc -w) llama.cpp source files"
        fi
    else
        log_error "src directory not found in $LLAMA_CPP_DIR"
        exit 1
    fi
    
    # Discover GGML source files
    GGML_SOURCES=""
    GGML_C_SOURCES=""
    
    if [ -d "ggml/src" ]; then
        # Core GGML files
        local core_files=(
            "ggml/src/ggml.c"
            "ggml/src/ggml-alloc.c"
            "ggml/src/ggml-backend.cpp"
            "ggml/src/ggml-backend-reg.cpp"
            "ggml/src/ggml-quants.c"
            "ggml/src/gguf.cpp"
        )
        
        # Optional GGML files (may not exist in all versions)
        local optional_files=(
            "ggml/src/ggml-threading.cpp"
            "ggml/src/ggml-opt.cpp"
        )
        
        # Add core files (must exist)
        for file in "${core_files[@]}"; do
            if [ -f "$file" ]; then
                if [[ "$file" == *.c ]]; then
                    GGML_C_SOURCES="$GGML_C_SOURCES $file"
                else
                    GGML_SOURCES="$GGML_SOURCES $file"
                fi
            else
                log_error "Required GGML file not found: $file"
                log_error "This may indicate an incompatible llama.cpp version."
                log_error "Try updating llama.cpp: cd $LLAMA_CPP_DIR && git pull"
                exit 1
            fi
        done
        
        # Add optional files (if they exist)
        for file in "${optional_files[@]}"; do
            if [ -f "$file" ]; then
                if [[ "$file" == *.c ]]; then
                    GGML_C_SOURCES="$GGML_C_SOURCES $file"
                else
                    GGML_SOURCES="$GGML_SOURCES $file"
                fi
                log_info "Including optional file: $file"
            fi
        done
        
        # GGML CPU backend files
        if [ -d "ggml/src/ggml-cpu" ]; then
            local cpu_files=(
                "ggml/src/ggml-cpu/ggml-cpu.c"
                "ggml/src/ggml-cpu/ggml-cpu.cpp"
            )
            
            # Optional CPU backend files
            local optional_cpu_files=(
                "ggml/src/ggml-cpu/binary-ops.cpp"
                "ggml/src/ggml-cpu/unary-ops.cpp"
                "ggml/src/ggml-cpu/ops.cpp"
                "ggml/src/ggml-cpu/quants.c"
                "ggml/src/ggml-cpu/traits.cpp"
                "ggml/src/ggml-cpu/vec.cpp"
                "ggml/src/ggml-cpu/repack.cpp"
            )
            
            for file in "${cpu_files[@]}"; do
                if [ -f "$file" ]; then
                    if [[ "$file" == *.c ]]; then
                        GGML_C_SOURCES="$GGML_C_SOURCES $file"
                    else
                        GGML_SOURCES="$GGML_SOURCES $file"
                    fi
                else
                    log_error "Required GGML CPU file not found: $file"
                    exit 1
                fi
            done
            
            for file in "${optional_cpu_files[@]}"; do
                if [ -f "$file" ]; then
                    if [[ "$file" == *.c ]]; then
                        GGML_C_SOURCES="$GGML_C_SOURCES $file"
                    else
                        GGML_SOURCES="$GGML_SOURCES $file"
                    fi
                    log_info "Including optional CPU file: $file"
                fi
            done
        fi
        
        log_info "Found $(echo $GGML_SOURCES | wc -w) GGML C++ source files"
        log_info "Found $(echo $GGML_C_SOURCES | wc -w) GGML C source files"
    else
        log_error "ggml/src directory not found in $LLAMA_CPP_DIR"
        exit 1
    fi
    
    cd - > /dev/null
    
    log_success "Source file discovery complete"
}

# ============================================================================
# Build Configuration Detection
# ============================================================================

detect_build_configuration() {
    log_info "Detecting build configuration..."
    
    cd "$LLAMA_CPP_DIR"
    
    # Detect include paths
    INCLUDE_FLAGS="-Iinclude -Iggml/include -Iggml/src -Isrc"
    
    # Add CPU backend includes if they exist
    if [ -d "ggml/src/ggml-cpu" ]; then
        INCLUDE_FLAGS="$INCLUDE_FLAGS -Iggml/src/ggml-cpu"
    fi
    
    # Detect version-specific defines
    VERSION_DEFINES=""
    
    # Check if build-info.cmake exists for version detection
    if [ -f "cmake/build-info.cmake" ]; then
        log_info "Found build-info.cmake, extracting version information..."
    fi
    
    # Set version defines
    VERSION_DEFINES="-DGGML_VERSION=\"1.0.0\" -DGGML_COMMIT=\"$LLAMA_COMMIT\" -DGGML_BUILD_NUMBER=0"
    
    # Platform-specific defines for WebAssembly
    PLATFORM_DEFINES="-DGGML_USE_CPU -DGGML_BUILD=\"wasm\""
    
    # Disable unsupported backends (both old and new define names)
    PLATFORM_DEFINES="$PLATFORM_DEFINES -DGGML_USE_CUDA=0 -DGGML_CUDA=0"
    PLATFORM_DEFINES="$PLATFORM_DEFINES -DGGML_USE_METAL=0 -DGGML_METAL=0"
    PLATFORM_DEFINES="$PLATFORM_DEFINES -DGGML_USE_VULKAN=0 -DGGML_VULKAN=0"
    PLATFORM_DEFINES="$PLATFORM_DEFINES -DGGML_USE_SYCL=0 -DGGML_SYCL=0"
    PLATFORM_DEFINES="$PLATFORM_DEFINES -DGGML_USE_OPENCL=0"
    PLATFORM_DEFINES="$PLATFORM_DEFINES -DGGML_USE_BLAS=0"
    PLATFORM_DEFINES="$PLATFORM_DEFINES -DGGML_USE_CANN=0"
    PLATFORM_DEFINES="$PLATFORM_DEFINES -DGGML_USE_MUSA=0"
    PLATFORM_DEFINES="$PLATFORM_DEFINES -DGGML_USE_RPC=0"
    
    cd - > /dev/null
    
    log_success "Build configuration detected"
}

# ============================================================================
# Source File Validation
# ============================================================================

validate_source_files() {
    log_info "Validating source files..."
    
    cd "$LLAMA_CPP_DIR"
    
    local missing_files=0
    local all_sources="$LLAMA_SOURCES $GGML_SOURCES $GGML_C_SOURCES"
    
    for file in $all_sources; do
        if [ ! -f "$file" ]; then
            log_error "Source file not found: $file"
            missing_files=$((missing_files + 1))
        fi
    done
    
    if [ $missing_files -gt 0 ]; then
        log_error "Found $missing_files missing source files"
        log_error "This indicates an incompatible llama.cpp version or corrupted source tree"
        log_error ""
        log_error "Troubleshooting steps:"
        log_error "  1. Update llama.cpp: cd $LLAMA_CPP_DIR && git pull"
        log_error "  2. Clean and re-clone: rm -rf $LLAMA_CPP_DIR && git clone https://github.com/ggerganov/llama.cpp.git"
        log_error "  3. Check out a specific stable tag: cd $LLAMA_CPP_DIR && git checkout <tag>"
        exit 1
    fi
    
    cd - > /dev/null
    
    log_success "All source files validated"
}

# ============================================================================
# Emscripten Build Configuration
# ============================================================================

configure_emscripten_flags() {
    log_info "Configuring Emscripten build flags..."
    
    # Common Emscripten flags for all builds
    COMMON_FLAGS=(
        -O3
        -s WASM=1
        -s ALLOW_MEMORY_GROWTH=1
        -s MAXIMUM_MEMORY=4GB
        -s INITIAL_MEMORY=256MB
        -s STACK_SIZE=5MB
        -s EXPORTED_RUNTIME_METHODS='["ccall","cwrap","FS","HEAPU8"]'
        -s MODULARIZE=1
        -s EXPORT_ES6=1
        -s ENVIRONMENT='web,worker'
        -s FILESYSTEM=0
        -s FETCH=1
        -s NO_EXIT_RUNTIME=1
        --no-entry
    )
    
    # Exported functions from llama.cpp C API
    EXPORTED_FUNCTIONS='["_malloc","_free","_llama_backend_init","_llama_backend_free","_llama_model_default_params","_llama_context_default_params","_llama_model_load_from_file","_llama_new_context_with_model","_llama_free","_llama_free_model","_llama_tokenize","_llama_token_to_piece","_llama_decode","_llama_get_logits","_llama_token_bos","_llama_token_eos","_llama_n_vocab","_llama_n_ctx","_llama_batch_init","_llama_batch_free","_llama_sampler_chain_init","_llama_sampler_chain_add","_llama_sampler_sample"]'
    
    log_success "Emscripten flags configured"
}

# ============================================================================
# Build Variants
# ============================================================================

build_single_thread_simd() {
    log_info "Building single-threaded WASM with SIMD..."
    
    cd "$LLAMA_CPP_DIR"
    
    emcc \
        "${COMMON_FLAGS[@]}" \
        -msimd128 \
        -s EXPORT_NAME='createLlamaSingleThread' \
        -s EXPORTED_FUNCTIONS="$EXPORTED_FUNCTIONS" \
        $INCLUDE_FLAGS \
        $VERSION_DEFINES \
        $PLATFORM_DEFINES \
        $LLAMA_SOURCES \
        $GGML_SOURCES \
        $GGML_C_SOURCES \
        -o "../$OUTPUT_DIR/llama-single.js" \
        2>&1 | tee -a "../$BUILD_LOG"
    
    if [ ${PIPESTATUS[0]} -eq 0 ]; then
        log_success "Single-threaded SIMD build complete"
    else
        log_error "Single-threaded SIMD build failed. Check $BUILD_LOG for details."
        cd - > /dev/null
        exit 1
    fi
    
    cd - > /dev/null
}

build_single_thread_no_simd() {
    log_info "Building single-threaded WASM without SIMD (fallback)..."
    
    cd "$LLAMA_CPP_DIR"
    
    emcc \
        "${COMMON_FLAGS[@]}" \
        -s EXPORT_NAME='createLlamaNoSimd' \
        -s EXPORTED_FUNCTIONS="$EXPORTED_FUNCTIONS" \
        $INCLUDE_FLAGS \
        $VERSION_DEFINES \
        $PLATFORM_DEFINES \
        $LLAMA_SOURCES \
        $GGML_SOURCES \
        $GGML_C_SOURCES \
        -o "../$OUTPUT_DIR/llama-no-simd.js" \
        2>&1 | tee -a "../$BUILD_LOG"
    
    if [ ${PIPESTATUS[0]} -eq 0 ]; then
        log_success "Single-threaded no-SIMD build complete"
    else
        log_error "Single-threaded no-SIMD build failed. Check $BUILD_LOG for details."
        cd - > /dev/null
        exit 1
    fi
    
    cd - > /dev/null
}

build_multi_thread_simd() {
    log_info "Building multi-threaded WASM with SIMD and pthreads..."
    
    cd "$LLAMA_CPP_DIR"
    
    emcc \
        "${COMMON_FLAGS[@]}" \
        -msimd128 \
        -pthread \
        -s USE_PTHREADS=1 \
        -s PTHREAD_POOL_SIZE=4 \
        -s EXPORT_NAME='createLlamaMultiThread' \
        -s EXPORTED_FUNCTIONS="$EXPORTED_FUNCTIONS" \
        $INCLUDE_FLAGS \
        $VERSION_DEFINES \
        $PLATFORM_DEFINES \
        $LLAMA_SOURCES \
        $GGML_SOURCES \
        $GGML_C_SOURCES \
        -o "../$OUTPUT_DIR/llama-multi.js" \
        2>&1 | tee -a "../$BUILD_LOG"
    
    if [ ${PIPESTATUS[0]} -eq 0 ]; then
        log_success "Multi-threaded SIMD build complete"
    else
        log_error "Multi-threaded SIMD build failed. Check $BUILD_LOG for details."
        cd - > /dev/null
        exit 1
    fi
    
    cd - > /dev/null
}

# ============================================================================
# Build Validation
# ============================================================================

validate_build_outputs() {
    log_info "Validating build outputs..."
    
    local required_files=(
        "$OUTPUT_DIR/llama-single.js"
        "$OUTPUT_DIR/llama-single.wasm"
        "$OUTPUT_DIR/llama-no-simd.js"
        "$OUTPUT_DIR/llama-no-simd.wasm"
        "$OUTPUT_DIR/llama-multi.js"
        "$OUTPUT_DIR/llama-multi.wasm"
        "$OUTPUT_DIR/llama-multi.worker.js"
    )
    
    local missing_outputs=0
    for file in "${required_files[@]}"; do
        if [ ! -f "$file" ]; then
            log_error "Expected output file not found: $file"
            missing_outputs=$((missing_outputs + 1))
        else
            local size=$(du -h "$file" | cut -f1)
            log_info "Generated: $file ($size)"
        fi
    done
    
    if [ $missing_outputs -gt 0 ]; then
        log_error "Build validation failed: $missing_outputs files missing"
        log_error "Check $BUILD_LOG for build errors"
        exit 1
    fi
    
    log_success "All build outputs validated"
}

# ============================================================================
# Main Build Process
# ============================================================================

main() {
    echo ""
    log_info "=========================================="
    log_info "llama.cpp WebAssembly Adaptive Build"
    log_info "=========================================="
    echo ""
    
    # Clear previous build log
    > "$BUILD_LOG"
    
    # Execute build pipeline
    validate_environment
    setup_llama_cpp
    discover_source_files
    detect_build_configuration
    validate_source_files
    configure_emscripten_flags
    
    echo ""
    log_info "Starting compilation..."
    echo ""
    
    build_single_thread_simd
    build_single_thread_no_simd
    build_multi_thread_simd
    
    echo ""
    validate_build_outputs
    
    echo ""
    log_success "=========================================="
    log_success "Build completed successfully!"
    log_success "=========================================="
    echo ""
    log_info "Output files:"
    log_info "  Single-threaded (SIMD):"
    log_info "    - $OUTPUT_DIR/llama-single.js"
    log_info "    - $OUTPUT_DIR/llama-single.wasm"
    log_info "  Single-threaded (no SIMD - fallback):"
    log_info "    - $OUTPUT_DIR/llama-no-simd.js"
    log_info "    - $OUTPUT_DIR/llama-no-simd.wasm"
    log_info "  Multi-threaded (SIMD + pthreads):"
    log_info "    - $OUTPUT_DIR/llama-multi.js"
    log_info "    - $OUTPUT_DIR/llama-multi.wasm"
    log_info "    - $OUTPUT_DIR/llama-multi.worker.js"
    echo ""
    log_info "Build log saved to: $BUILD_LOG"
    echo ""
}

# Run main build process
main
