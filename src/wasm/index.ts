/**
 * WebAssembly module exports
 */

export { WasmModuleLoader, createWasmLoader } from './loader.js';
export { 
  detectCapabilities, 
  detectSimdSupport, 
  detectSharedArrayBufferSupport,
  detectThreadsSupport,
  detectIndexedDBSupport,
  detectStorageManagerSupport,
  getCapabilityReport,
  generateCompatibilityReport,
  formatCompatibilityReport,
  type BrowserCapabilities,
  type CompatibilityReport,
  type MissingFeature
} from './capabilities.js';
export {
  getStorageManager,
  getThreadConfig,
  getSimdConfig,
  generateRuntimeConfig,
  applyPolyfills,
  type StorageEstimate,
  type ThreadConfig,
  type SimdConfig,
  type RuntimeConfig
} from './polyfills.js';
export { 
  WasmBridge,
  type ModelHandle,
  type ContextHandle,
  type InferenceParams,
  type ModelConfig,
  type TokenCallback
} from './bridge.js';
export { 
  MemoryManager,
  createMemoryManager,
  type MemoryStats
} from './memory.js';
export {
  StreamingController,
  StreamingGenerator,
  createStreamingGenerator,
  collectStream,
  createCallbackStream,
  type TokenGenerationEvent,
  type TokenCallback as StreamingTokenCallback
} from './streaming.js';
export type * from './types.js';
