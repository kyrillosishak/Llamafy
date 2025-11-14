/**
 * Type definitions for the Browser ML Inference Framework
 */

// Engine Configuration
export interface EngineConfig {
  modelServerUrl: string;
  maxConcurrentDownloads?: number;
  cacheQuotaMB?: number;
  workerThreads?: number;
}

// Model Information
export interface ModelInfo {
  name: string;
  displayName: string;
  description: string;
  size: number; // bytes
  format: 'gguf';
  quantization: 'Q4_0' | 'Q4_1' | 'Q5_0' | 'Q5_1' | 'Q8_0' | 'F16' | 'F32' | 
                 'Q2_K' | 'Q3_K_S' | 'Q3_K_M' | 'Q3_K_L' | 
                 'Q4_K_S' | 'Q4_K_M' | 'Q5_K_S' | 'Q5_K_M' | 'Q6_K' | 
                 'IQ1_S' | 'IQ2_XXS' | 'IQ2_XS' | 'IQ3_XXS' | 'IQ3_S' | 'IQ4_NL' | 'IQ4_XS';
  contextLength: number;
  url: string;
  checksum: string;
}

// Chat Interface
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  topP?: number;
  topK?: number;
  maxTokens?: number;
  stream?: boolean;
  onProgress?: (event: ProgressEvent) => void;
  onToken?: (event: TokenEvent) => void;
}

export interface ChatResponse {
  message: ChatMessage;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  performance: {
    tokensPerSecond: number;
    totalTimeMs: number;
  };
}

// Generate Interface
export interface GenerateOptions {
  model: string;
  prompt: string;
  temperature?: number;
  topP?: number;
  topK?: number;
  maxTokens?: number;
  stream?: boolean;
  onProgress?: (event: ProgressEvent) => void;
  onToken?: (event: TokenEvent) => void;
}

export interface GenerateResponse {
  text: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  performance: {
    tokensPerSecond: number;
    totalTimeMs: number;
  };
}

// Events
export type EngineEvent = 
  | 'registry-updated'
  | 'model-downloading'
  | 'model-download-progress'
  | 'model-cached'
  | 'model-loading'
  | 'model-loaded'
  | 'inference-start'
  | 'inference-end'
  | 'error';

export interface ProgressEvent {
  stage: 'downloading' | 'caching' | 'loading' | 'inferring';
  progress: number; // 0-100
  bytesTransferred?: number;
  totalBytes?: number;
  estimatedTimeRemainingMs?: number;
}

export interface TokenEvent {
  token: string;
  position: number;
  isComplete: boolean;
}

export type EventCallback = (event: any) => void;

// Cache Information
export interface CacheInfo {
  models: CachedModelInfo[];
  totalSizeBytes: number;
  quotaBytes: number;
  usedBytes: number;
}

export interface CachedModelInfo {
  name: string;
  sizeBytes: number;
  cachedAt: Date;
  lastUsed: Date;
}

// Engine Status
export interface EngineStatus {
  ready: boolean;
  loadedModel?: string;
  activeInferences: number;
}

// Main Engine Interface
export interface MLEngine {
  // Model discovery
  listModels(): Promise<ModelInfo[]>;
  refreshRegistry(): Promise<void>;
  
  // Inference
  chat(options: ChatOptions): Promise<ChatResponse>;
  generate(options: GenerateOptions): Promise<GenerateResponse>;
  
  // Cache management
  getCacheInfo(): Promise<CacheInfo>;
  deleteModel(modelName: string): Promise<void>;
  clearCache(): Promise<void>;
  
  // Status and events
  on(event: EngineEvent, callback: EventCallback): void;
  off(event: EngineEvent, callback: EventCallback): void;
  getStatus(): EngineStatus;
}

// Registry Format
export interface ModelRegistry {
  version: string;
  models: ModelInfo[];
}

// Error Types
export type ErrorCode =
  | 'NETWORK_ERROR'
  | 'STORAGE_QUOTA_EXCEEDED'
  | 'MODEL_NOT_FOUND'
  | 'INVALID_MODEL_FORMAT'
  | 'CHECKSUM_MISMATCH'
  | 'OUT_OF_MEMORY'
  | 'BROWSER_UNSUPPORTED'
  | 'INFERENCE_FAILED'
  | 'INVALID_REGISTRY_FORMAT';

export type ErrorCategory = 
  | 'network'
  | 'storage'
  | 'model'
  | 'inference'
  | 'browser';

export interface MLError extends Error {
  code: ErrorCode;
  category: ErrorCategory;
  recoverable: boolean;
  details?: Record<string, any>;
  retryable?: boolean;
}

// Internal Registry Manager Interface
export interface ModelRegistryManager {
  fetchRegistry(): Promise<ModelInfo[]>;
  getCachedRegistry(): ModelInfo[] | null;
  getModelInfo(name: string): ModelInfo | null;
  updateRegistry(): Promise<void>;
  listModels(): Promise<ModelInfo[]>;
}
