/**
 * Browser capability detection for WebAssembly features
 */

export interface BrowserCapabilities {
  webAssembly: boolean;
  simd: boolean;
  threads: boolean;
  sharedArrayBuffer: boolean;
  indexedDB: boolean;
  storageManager: boolean;
}

/**
 * Detect WebAssembly SIMD support
 */
export async function detectSimdSupport(): Promise<boolean> {
  try {
    // WebAssembly SIMD feature detection using a minimal SIMD module
    // This is a simple v128.const instruction
    const simdTest = new Uint8Array([
      0x00, 0x61, 0x73, 0x6d, // WASM magic number
      0x01, 0x00, 0x00, 0x00, // Version 1
      0x01, 0x05, 0x01, 0x60, // Type section
      0x00, 0x01, 0x7b,       // Function type: () -> v128
      0x03, 0x02, 0x01, 0x00, // Function section
      0x0a, 0x0a, 0x01, 0x08, // Code section
      0x00, 0xfd, 0x0c,       // v128.const
      0x00, 0x00, 0x00, 0x00, // 16 bytes of zeros
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x0b                    // end
    ]);

    const module = await WebAssembly.compile(simdTest);
    return module !== null;
  } catch (e) {
    return false;
  }
}

/**
 * Detect SharedArrayBuffer support (required for multi-threading)
 */
export function detectSharedArrayBufferSupport(): boolean {
  try {
    // Check if SharedArrayBuffer is available
    if (typeof SharedArrayBuffer === 'undefined') {
      return false;
    }

    // Try to create a small SharedArrayBuffer
    const sab = new SharedArrayBuffer(1);
    return sab.byteLength === 1;
  } catch (e) {
    return false;
  }
}

/**
 * Detect WebAssembly threads support
 */
export async function detectThreadsSupport(): Promise<boolean> {
  // Threads require SharedArrayBuffer
  if (!detectSharedArrayBufferSupport()) {
    return false;
  }

  try {
    // Check if Atomics is available (required for threads)
    if (typeof Atomics === 'undefined') {
      return false;
    }

    // Additional check: verify COOP/COEP headers are set correctly
    // by attempting to use SharedArrayBuffer in a meaningful way
    const sab = new SharedArrayBuffer(4);
    const view = new Int32Array(sab);
    Atomics.store(view, 0, 1);
    const value = Atomics.load(view, 0);
    
    return value === 1;
  } catch (e) {
    return false;
  }
}

/**
 * Detect IndexedDB support
 */
export function detectIndexedDBSupport(): boolean {
  try {
    // Check if indexedDB is available
    if (typeof indexedDB === 'undefined') {
      return false;
    }

    // Additional check: verify it's not null (some browsers set it to null in private mode)
    if (indexedDB === null) {
      return false;
    }

    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Detect StorageManager API support
 */
export async function detectStorageManagerSupport(): Promise<boolean> {
  try {
    // Check if navigator.storage is available
    if (typeof navigator === 'undefined' || !navigator.storage) {
      return false;
    }

    // Try to call estimate() to verify it's functional
    const estimate = await navigator.storage.estimate();
    return estimate !== null && typeof estimate === 'object';
  } catch (e) {
    return false;
  }
}

/**
 * Detect all browser capabilities
 */
export async function detectCapabilities(): Promise<BrowserCapabilities> {
  const webAssembly = typeof WebAssembly !== 'undefined';
  const indexedDB = detectIndexedDBSupport();
  
  if (!webAssembly) {
    return {
      webAssembly: false,
      simd: false,
      threads: false,
      sharedArrayBuffer: false,
      indexedDB,
      storageManager: false,
    };
  }

  const [simd, threads, storageManager] = await Promise.all([
    detectSimdSupport(),
    detectThreadsSupport(),
    detectStorageManagerSupport(),
  ]);

  const sharedArrayBuffer = detectSharedArrayBufferSupport();

  return {
    webAssembly,
    simd,
    threads,
    sharedArrayBuffer,
    indexedDB,
    storageManager,
  };
}

/**
 * Compatibility report with detailed feature information
 */
export interface CompatibilityReport {
  compatible: boolean;
  capabilities: BrowserCapabilities;
  missingFeatures: MissingFeature[];
  warnings: string[];
  recommendations: string[];
}

/**
 * Information about a missing feature
 */
export interface MissingFeature {
  name: string;
  required: boolean;
  impact: string;
  suggestion: string;
}

/**
 * Generate a detailed compatibility report
 */
export function generateCompatibilityReport(capabilities: BrowserCapabilities): CompatibilityReport {
  const missingFeatures: MissingFeature[] = [];
  const warnings: string[] = [];
  const recommendations: string[] = [];

  // Check critical features
  if (!capabilities.webAssembly) {
    missingFeatures.push({
      name: 'WebAssembly',
      required: true,
      impact: 'Cannot run ML models without WebAssembly support',
      suggestion: 'Please use a modern browser (Chrome 90+, Firefox 88+, Safari 14+, Edge 90+)',
    });
  }

  if (!capabilities.indexedDB) {
    missingFeatures.push({
      name: 'IndexedDB',
      required: true,
      impact: 'Cannot cache models locally, will need to re-download on every use',
      suggestion: 'Enable IndexedDB in your browser settings or disable private browsing mode',
    });
  }

  // Check optional but important features
  if (!capabilities.simd) {
    missingFeatures.push({
      name: 'WebAssembly SIMD',
      required: false,
      impact: 'Inference performance will be significantly reduced (2-4x slower)',
      suggestion: 'Update to a browser version with SIMD support for better performance',
    });
    warnings.push('WebAssembly SIMD is not supported - expect reduced performance');
  }

  if (!capabilities.sharedArrayBuffer) {
    missingFeatures.push({
      name: 'SharedArrayBuffer',
      required: false,
      impact: 'Multi-threaded inference is disabled, performance will be reduced',
      suggestion: 'Serve your application with COOP and COEP headers to enable SharedArrayBuffer:\n' +
                 '  Cross-Origin-Opener-Policy: same-origin\n' +
                 '  Cross-Origin-Embedder-Policy: require-corp',
    });
    warnings.push('SharedArrayBuffer is not available - multi-threading disabled');
  }

  if (!capabilities.threads && capabilities.sharedArrayBuffer) {
    missingFeatures.push({
      name: 'WebAssembly Threads',
      required: false,
      impact: 'Cannot utilize multiple CPU cores for inference',
      suggestion: 'Ensure Atomics support is available in your browser',
    });
  }

  if (!capabilities.storageManager) {
    missingFeatures.push({
      name: 'StorageManager API',
      required: false,
      impact: 'Cannot accurately track storage quota, may encounter unexpected storage errors',
      suggestion: 'Update to a browser version with StorageManager API support',
    });
    warnings.push('StorageManager API not available - using fallback for quota estimation');
  }

  // Generate recommendations
  const compatible = !missingFeatures.some(f => f.required);

  if (compatible) {
    if (capabilities.simd && capabilities.threads) {
      recommendations.push('Your browser has full support for optimal performance');
    } else if (!capabilities.simd || !capabilities.threads) {
      recommendations.push('Consider updating your browser or server configuration for better performance');
    }
  } else {
    recommendations.push('Please upgrade to a modern browser to use this framework');
    recommendations.push('Recommended browsers: Chrome 90+, Firefox 88+, Safari 14+, Edge 90+');
  }

  return {
    compatible,
    capabilities,
    missingFeatures,
    warnings,
    recommendations,
  };
}

/**
 * Get a human-readable capability report
 */
export function getCapabilityReport(capabilities: BrowserCapabilities): string {
  const lines: string[] = [
    'Browser Capabilities:',
    `  WebAssembly: ${capabilities.webAssembly ? '✓' : '✗'}`,
    `  SIMD: ${capabilities.simd ? '✓' : '✗'}`,
    `  Threads: ${capabilities.threads ? '✓' : '✗'}`,
    `  SharedArrayBuffer: ${capabilities.sharedArrayBuffer ? '✓' : '✗'}`,
    `  IndexedDB: ${capabilities.indexedDB ? '✓' : '✗'}`,
    `  StorageManager: ${capabilities.storageManager ? '✓' : '✗'}`,
  ];

  if (!capabilities.webAssembly) {
    lines.push('');
    lines.push('⚠️  WebAssembly is not supported in this browser.');
    lines.push('   Please use a modern browser (Chrome 90+, Firefox 88+, Safari 14+, Edge 90+)');
  } else if (!capabilities.simd) {
    lines.push('');
    lines.push('⚠️  WebAssembly SIMD is not supported.');
    lines.push('   Performance will be reduced. Consider updating your browser.');
  }

  if (!capabilities.indexedDB) {
    lines.push('');
    lines.push('⚠️  IndexedDB is not supported.');
    lines.push('   Model caching will not work. Models will need to be re-downloaded on every use.');
  }

  if (capabilities.webAssembly && !capabilities.threads) {
    lines.push('');
    if (!capabilities.sharedArrayBuffer) {
      lines.push('ℹ️  Multi-threading is not available (SharedArrayBuffer not supported).');
      lines.push('   This may be due to missing COOP/COEP headers.');
      lines.push('   Server must send:');
      lines.push('     Cross-Origin-Opener-Policy: same-origin');
      lines.push('     Cross-Origin-Embedder-Policy: require-corp');
    } else {
      lines.push('ℹ️  Multi-threading is not available.');
    }
    lines.push('   Inference will use single-threaded mode.');
  }

  if (!capabilities.storageManager) {
    lines.push('');
    lines.push('ℹ️  StorageManager API is not available.');
    lines.push('   Storage quota tracking will use fallback estimation.');
  }

  return lines.join('\n');
}

/**
 * Format compatibility report as human-readable text
 */
export function formatCompatibilityReport(report: CompatibilityReport): string {
  const lines: string[] = [];

  // Header
  lines.push('=== Browser Compatibility Report ===');
  lines.push('');
  lines.push(`Status: ${report.compatible ? '✓ Compatible' : '✗ Incompatible'}`);
  lines.push('');

  // Capabilities
  lines.push('Features:');
  lines.push(`  WebAssembly: ${report.capabilities.webAssembly ? '✓' : '✗'}`);
  lines.push(`  SIMD: ${report.capabilities.simd ? '✓' : '✗'}`);
  lines.push(`  Threads: ${report.capabilities.threads ? '✓' : '✗'}`);
  lines.push(`  SharedArrayBuffer: ${report.capabilities.sharedArrayBuffer ? '✓' : '✗'}`);
  lines.push(`  IndexedDB: ${report.capabilities.indexedDB ? '✓' : '✗'}`);
  lines.push(`  StorageManager: ${report.capabilities.storageManager ? '✓' : '✗'}`);
  lines.push('');

  // Missing features
  if (report.missingFeatures.length > 0) {
    lines.push('Missing Features:');
    for (const feature of report.missingFeatures) {
      lines.push(`  ${feature.required ? '✗' : 'ℹ️'} ${feature.name} ${feature.required ? '(REQUIRED)' : '(optional)'}`);
      lines.push(`     Impact: ${feature.impact}`);
      lines.push(`     Suggestion: ${feature.suggestion}`);
      lines.push('');
    }
  }

  // Warnings
  if (report.warnings.length > 0) {
    lines.push('Warnings:');
    for (const warning of report.warnings) {
      lines.push(`  ⚠️  ${warning}`);
    }
    lines.push('');
  }

  // Recommendations
  if (report.recommendations.length > 0) {
    lines.push('Recommendations:');
    for (const rec of report.recommendations) {
      lines.push(`  • ${rec}`);
    }
  }

  return lines.join('\n');
}
