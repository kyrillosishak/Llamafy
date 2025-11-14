/**
 * Event type definitions for the ML inference framework
 */

import type { 
  ProgressEvent, 
  TokenEvent, 
  ErrorCode, 
  ErrorCategory 
} from '../types.js';

/**
 * Error event data structure
 */
export interface ErrorEvent {
  code: ErrorCode;
  category: ErrorCategory;
  message: string;
  recoverable: boolean;
  retryable?: boolean;
  details?: Record<string, any>;
  error?: Error;
  originalEvent?: string;
  retrySuggestion?: string;
}

/**
 * Model download progress event
 */
export interface ModelDownloadProgressEvent extends ProgressEvent {
  modelName: string;
  stage: 'downloading';
}

/**
 * Model loading progress event
 */
export interface ModelLoadingProgressEvent extends ProgressEvent {
  modelName: string;
  stage: 'loading';
}

/**
 * Model caching progress event
 */
export interface ModelCachingProgressEvent extends ProgressEvent {
  modelName: string;
  stage: 'caching';
}

/**
 * Inference progress event
 */
export interface InferenceProgressEvent extends ProgressEvent {
  modelName: string;
  stage: 'inferring';
}

/**
 * Registry updated event
 */
export interface RegistryUpdatedEvent {
  modelCount: number;
  version: string;
  timestamp: number;
}

/**
 * Model downloading event
 */
export interface ModelDownloadingEvent {
  modelName: string;
  size: number;
  url: string;
}

/**
 * Model cached event
 */
export interface ModelCachedEvent {
  modelName: string;
  size: number;
  checksum: string;
  timestamp: number;
}

/**
 * Model loading event
 */
export interface ModelLoadingEvent {
  modelName: string;
  size: number;
}

/**
 * Model loaded event
 */
export interface ModelLoadedEvent {
  modelName: string;
  memoryUsage: number;
  loadTimeMs: number;
}

/**
 * Inference start event
 */
export interface InferenceStartEvent {
  modelName: string;
  promptLength: number;
  timestamp: number;
}

/**
 * Inference end event
 */
export interface InferenceEndEvent {
  modelName: string;
  tokensGenerated: number;
  tokensPerSecond: number;
  totalTimeMs: number;
  timestamp: number;
}

/**
 * Retry event for automatic retry attempts
 */
export interface RetryEvent {
  operation: string;
  attempt: number;
  maxAttempts: number;
  delayMs: number;
  reason: string;
}

/**
 * Union type of all possible event data types
 */
export type EventData = 
  | ErrorEvent
  | ModelDownloadProgressEvent
  | ModelLoadingProgressEvent
  | ModelCachingProgressEvent
  | InferenceProgressEvent
  | RegistryUpdatedEvent
  | ModelDownloadingEvent
  | ModelCachedEvent
  | ModelLoadingEvent
  | ModelLoadedEvent
  | InferenceStartEvent
  | InferenceEndEvent
  | RetryEvent
  | TokenEvent;
