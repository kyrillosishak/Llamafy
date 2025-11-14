/**
 * Browser ML Inference Framework
 * 
 * A browser-based machine learning inference framework that enables
 * on-device model execution using CPU resources.
 */

export const VERSION = '0.1.0';

// ============================================================================
// PUBLIC API - Main Entry Point
// ============================================================================

/**
 * Create and initialize an ML Engine instance
 * This is the primary entry point for using the framework
 */
export { createEngine } from './engine/index.js';
export type { MLEngine } from './types.js';

// ============================================================================
// PUBLIC API - Type Definitions
// ============================================================================

export type {
  // Configuration
  EngineConfig,
  EngineStatus,
  
  // Models
  ModelInfo,
  ModelRegistry,
  
  // Chat Interface
  ChatMessage,
  ChatOptions,
  ChatResponse,
  
  // Generate Interface
  GenerateOptions,
  GenerateResponse,
  
  // Events
  EngineEvent,
  EventCallback,
  ProgressEvent,
  TokenEvent,
  
  // Cache
  CacheInfo,
  CachedModelInfo,
  
  // Errors (basic types only, use error classes from './errors/index.js')
  ErrorCode,
  ErrorCategory,
} from './types.js';

// ============================================================================
// ADVANCED API - Internal Components (for advanced usage)
// ============================================================================

// Error Classes
export {
  MLError,
  NetworkError,
  StorageError,
  ModelError,
  InferenceError,
  BrowserError,
  ErrorFactory,
  isMLError,
  wrapError,
} from './errors/index.js';

// Cache Manager
export { CacheManager } from './cache/index.js';

// Registry Manager
export { RegistryManager } from './registry/index.js';

// Model Downloader
export { ModelDownloader } from './downloader/index.js';
export type { ModelDownloadOptions, ModelDownloadResult } from './downloader/index.js';

// WebAssembly Module
export { 
  WasmModuleLoader, 
  createWasmLoader,
  detectCapabilities,
  detectSimdSupport,
  detectSharedArrayBufferSupport,
  detectThreadsSupport,
  getCapabilityReport
} from './wasm/index.js';
export type { 
  BrowserCapabilities,
  LlamaWasmModule,
  WasmBuildVariant,
  WasmBuildInfo
} from './wasm/index.js';

// Inference Engine
export {
  InferenceEngine,
  InferencePipeline,
  ParameterManager,
  getChatTemplate,
  detectChatTemplate,
  formatChatMessages,
  injectSystemPrompt,
  DEFAULT_PARAMETERS,
} from './inference/index.js';
export type {
  InferenceOptions,
  ChatTemplateType,
  ChatTemplate,
} from './inference/index.js';

// Event System
export { EventEmitter } from './events/EventEmitter.js';
export { EventEmitterBase } from './events/EventEmitterMixin.js';
export type {
  ErrorEvent,
  ModelDownloadProgressEvent,
  ModelLoadingProgressEvent,
  ModelCachingProgressEvent,
  InferenceProgressEvent,
  RegistryUpdatedEvent,
  ModelDownloadingEvent,
  ModelCachedEvent,
  ModelLoadingEvent,
  ModelLoadedEvent,
  InferenceStartEvent,
  InferenceEndEvent,
  RetryEvent,
  EventData,
} from './events/types.js';

// Web Worker Integration
export {
  WorkerClient,
  ComlinkWorkerClient,
  WorkerManager,
  WorkerPool,
} from './worker/index.js';
export type {
  TokenCallback,
  InferenceResult,
  WorkerStatus,
  InferenceWorkerAPI,
  InitializationResult,
  WorkerManagerConfig,
  WorkerPoolConfig,
  WorkerMessage,
  WorkerResponse,
  WorkerMessageType,
  WorkerResponseType,
} from './worker/index.js';
