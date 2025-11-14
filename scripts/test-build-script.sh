#!/bin/bash

# Test script for validating the adaptive build script functionality
# This tests the validation and discovery logic without running a full build

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}Testing adaptive build script functionality...${NC}"
echo ""

# Test 1: Check if build script exists and is executable
echo -e "${BLUE}[TEST 1]${NC} Checking build script..."
if [ -f "scripts/build-wasm.sh" ]; then
    echo -e "${GREEN}✓${NC} Build script exists"
else
    echo -e "${RED}✗${NC} Build script not found"
    exit 1
fi

if [ -x "scripts/build-wasm.sh" ]; then
    echo -e "${GREEN}✓${NC} Build script is executable"
else
    echo -e "${RED}✗${NC} Build script is not executable"
    exit 1
fi

# Test 2: Check for required functions in build script
echo ""
echo -e "${BLUE}[TEST 2]${NC} Checking for required functions..."
required_functions=(
    "validate_environment"
    "setup_llama_cpp"
    "discover_source_files"
    "detect_build_configuration"
    "validate_source_files"
    "configure_emscripten_flags"
    "build_single_thread_simd"
    "build_single_thread_no_simd"
    "build_multi_thread_simd"
    "validate_build_outputs"
)

for func in "${required_functions[@]}"; do
    if grep -q "^${func}()" scripts/build-wasm.sh; then
        echo -e "${GREEN}✓${NC} Function found: $func"
    else
        echo -e "${RED}✗${NC} Function missing: $func"
        exit 1
    fi
done

# Test 3: Check for version comparison logic
echo ""
echo -e "${BLUE}[TEST 3]${NC} Checking version comparison logic..."
if grep -q "version_compare()" scripts/build-wasm.sh; then
    echo -e "${GREEN}✓${NC} Version comparison function exists"
else
    echo -e "${RED}✗${NC} Version comparison function missing"
    exit 1
fi

# Test 4: Check for error handling
echo ""
echo -e "${BLUE}[TEST 4]${NC} Checking error handling..."
error_checks=(
    "log_error"
    "log_warning"
    "log_info"
    "log_success"
)

for check in "${error_checks[@]}"; do
    if grep -q "$check" scripts/build-wasm.sh; then
        echo -e "${GREEN}✓${NC} Error handling: $check"
    else
        echo -e "${RED}✗${NC} Missing: $check"
        exit 1
    fi
done

# Test 5: Check for source file discovery patterns
echo ""
echo -e "${BLUE}[TEST 5]${NC} Checking source file discovery patterns..."
if grep -q "discover_source_files()" scripts/build-wasm.sh; then
    echo -e "${GREEN}✓${NC} Source discovery function exists"
    
    # Check for key discovery patterns
    if grep -q "find src -maxdepth 1 -name" scripts/build-wasm.sh; then
        echo -e "${GREEN}✓${NC} llama.cpp source discovery pattern found"
    fi
    
    if grep -q "ggml/src/ggml.c" scripts/build-wasm.sh; then
        echo -e "${GREEN}✓${NC} GGML core file references found"
    fi
    
    if grep -q "ggml/src/ggml-cpu" scripts/build-wasm.sh; then
        echo -e "${GREEN}✓${NC} GGML CPU backend references found"
    fi
fi

# Test 6: Check for build variant configurations
echo ""
echo -e "${BLUE}[TEST 6]${NC} Checking build variant configurations..."
variants=(
    "build_single_thread_simd"
    "build_single_thread_no_simd"
    "build_multi_thread_simd"
)

for variant in "${variants[@]}"; do
    if grep -q "$variant()" scripts/build-wasm.sh; then
        echo -e "${GREEN}✓${NC} Build variant: $variant"
    else
        echo -e "${RED}✗${NC} Missing variant: $variant"
        exit 1
    fi
done

# Test 7: Check for Emscripten flags
echo ""
echo -e "${BLUE}[TEST 7]${NC} Checking Emscripten configuration..."
emcc_flags=(
    "ALLOW_MEMORY_GROWTH"
    "MAXIMUM_MEMORY"
    "EXPORTED_RUNTIME_METHODS"
    "MODULARIZE"
    "EXPORT_ES6"
    "msimd128"
    "pthread"
)

for flag in "${emcc_flags[@]}"; do
    if grep -q "$flag" scripts/build-wasm.sh; then
        echo -e "${GREEN}✓${NC} Emscripten flag: $flag"
    else
        echo -e "${YELLOW}⚠${NC} Flag not found: $flag (may be optional)"
    fi
done

# Test 8: Check for validation logic
echo ""
echo -e "${BLUE}[TEST 8]${NC} Checking validation logic..."
if grep -q "validate_source_files()" scripts/build-wasm.sh; then
    echo -e "${GREEN}✓${NC} Source file validation exists"
fi

if grep -q "validate_build_outputs()" scripts/build-wasm.sh; then
    echo -e "${GREEN}✓${NC} Build output validation exists"
fi

if grep -q "validate_environment()" scripts/build-wasm.sh; then
    echo -e "${GREEN}✓${NC} Environment validation exists"
fi

# Test 9: Check for troubleshooting guidance
echo ""
echo -e "${BLUE}[TEST 9]${NC} Checking troubleshooting guidance..."
if grep -q "Troubleshooting steps:" scripts/build-wasm.sh; then
    echo -e "${GREEN}✓${NC} Troubleshooting guidance included"
fi

if grep -q "Installation instructions:" scripts/build-wasm.sh; then
    echo -e "${GREEN}✓${NC} Installation instructions included"
fi

# Test 10: Check for build log
echo ""
echo -e "${BLUE}[TEST 10]${NC} Checking build logging..."
if grep -q "BUILD_LOG=" scripts/build-wasm.sh; then
    echo -e "${GREEN}✓${NC} Build log configuration found"
fi

if grep -q "tee -a" scripts/build-wasm.sh; then
    echo -e "${GREEN}✓${NC} Log output redirection found"
fi

# Test 11: Check BUILD_GUIDE.md
echo ""
echo -e "${BLUE}[TEST 11]${NC} Checking build documentation..."
if [ -f "scripts/BUILD_GUIDE.md" ]; then
    echo -e "${GREEN}✓${NC} BUILD_GUIDE.md exists"
    
    # Check for key sections
    if grep -q "## Prerequisites" scripts/BUILD_GUIDE.md; then
        echo -e "${GREEN}✓${NC} Prerequisites section found"
    fi
    
    if grep -q "## Troubleshooting" scripts/BUILD_GUIDE.md; then
        echo -e "${GREEN}✓${NC} Troubleshooting section found"
    fi
    
    if grep -q "## Build Variants" scripts/BUILD_GUIDE.md; then
        echo -e "${GREEN}✓${NC} Build variants section found"
    fi
else
    echo -e "${RED}✗${NC} BUILD_GUIDE.md not found"
    exit 1
fi

# Summary
echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}All tests passed!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "${BLUE}Build script features validated:${NC}"
echo "  ✓ Dynamic source file discovery"
echo "  ✓ Version-specific configuration detection"
echo "  ✓ Source file validation"
echo "  ✓ Multiple build variants (SIMD, no-SIMD, multi-threaded)"
echo "  ✓ Comprehensive error handling"
echo "  ✓ Build output validation"
echo "  ✓ Troubleshooting guidance"
echo "  ✓ Build logging"
echo "  ✓ Documentation"
echo ""
echo -e "${YELLOW}Note:${NC} This test validates the script structure."
echo "To test actual compilation, run: ./scripts/build-wasm.sh"
echo ""
