/**
 * Polyfills and fallbacks for missing browser features
 */

import type { BrowserCapabilities } from './capabilities.js';

/**
 * Storage estimate fallback when StorageManager API is not available
 */
export interface StorageEstimate {
  quota?: number;
  usage?: number;
}

/**
 * Fallback storage manager implementation
 */
class FallbackStorageManager {
  /**
   * Estimate storage quota using fallback heuristics
   * Returns conservative estimates based on browser type and available information
   */
  async estimate(): Promise<StorageEstimate> {
    // Try to get some information from IndexedDB if available
    let estimatedUsage = 0;
    
    try {
      // Attempt to estimate usage from IndexedDB
      if (typeof indexedDB !== 'undefined') {
        // We can't accurately measure without StorageManager API
        // Return a conservative estimate
        estimatedUsage = 0;
      }
    } catch (e) {
      // Ignore errors
    }

    // Return conservative fallback values
    // Most browsers provide at least 50MB for IndexedDB
    // We'll use conservative estimates to avoid issues
    return {
      quota: 1024 * 1024 * 1024, // 1GB conservative estimate
      usage: estimatedUsage,
    };
  }

  /**
   * Request persistent storage (no-op in fallback)
   */
  async persist(): Promise<boolean> {
    console.warn('StorageManager.persist() not available, using fallback');
    return false;
  }

  /**
   * Check if storage is persisted (always false in fallback)
   */
  async persisted(): Promise<boolean> {
    return false;
  }
}

/**
 * Get storage manager with fallback support
 */
export function getStorageManager(): StorageManager | FallbackStorageManager {
  if (typeof navigator !== 'undefined' && navigator.storage) {
    return navigator.storage;
  }
  
  return new FallbackStorageManager();
}

/**
 * Configuration for thread fallback
 */
export interface ThreadConfig {
  useThreads: boolean;
  threadCount: number;
  reason?: string;
}

/**
 * Determine thread configuration based on capabilities
 */
export function getThreadConfig(capabilities: BrowserCapabilities): ThreadConfig {
  // Check if threads are supported
  if (!capabilities.threads || !capabilities.sharedArrayBuffer) {
    return {
      useThreads: false,
      threadCount: 1,
      reason: capabilities.sharedArrayBuffer 
        ? 'WebAssembly threads not supported'
        : 'SharedArrayBuffer not available (missing COOP/COEP headers)',
    };
  }

  // Threads are supported, use available cores
  const threadCount = typeof navigator !== 'undefined' && navigator.hardwareConcurrency
    ? Math.min(navigator.hardwareConcurrency, 8) // Cap at 8 threads
    : 4; // Default to 4 threads

  return {
    useThreads: true,
    threadCount,
  };
}

/**
 * SIMD configuration
 */
export interface SimdConfig {
  useSimd: boolean;
  reason?: string;
}

/**
 * Determine SIMD configuration based on capabilities
 */
export function getSimdConfig(capabilities: BrowserCapabilities): SimdConfig {
  if (!capabilities.simd) {
    return {
      useSimd: false,
      reason: 'WebAssembly SIMD not supported',
    };
  }

  return {
    useSimd: true,
  };
}

/**
 * Runtime configuration based on browser capabilities
 */
export interface RuntimeConfig {
  threads: ThreadConfig;
  simd: SimdConfig;
  storageManager: StorageManager | FallbackStorageManager;
}

/**
 * Generate runtime configuration with appropriate fallbacks
 */
export function generateRuntimeConfig(capabilities: BrowserCapabilities): RuntimeConfig {
  const threads = getThreadConfig(capabilities);
  const simd = getSimdConfig(capabilities);
  const storageManager = getStorageManager();

  // Log fallback information
  if (!threads.useThreads) {
    console.info(`Using single-threaded mode: ${threads.reason}`);
  }

  if (!simd.useSimd) {
    console.info(`SIMD disabled: ${simd.reason}`);
  }

  if (storageManager instanceof FallbackStorageManager) {
    console.info('Using fallback storage estimation (StorageManager API not available)');
  }

  return {
    threads,
    simd,
    storageManager,
  };
}

/**
 * Apply polyfills and configure runtime based on capabilities
 */
export function applyPolyfills(capabilities: BrowserCapabilities): RuntimeConfig {
  const config = generateRuntimeConfig(capabilities);

  // Log configuration summary
  console.info('Runtime Configuration:', {
    threads: config.threads.useThreads ? `${config.threads.threadCount} threads` : 'single-threaded',
    simd: config.simd.useSimd ? 'enabled' : 'disabled',
    storage: config.storageManager instanceof FallbackStorageManager ? 'fallback' : 'native',
  });

  return config;
}
