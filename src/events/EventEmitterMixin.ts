/**
 * EventEmitter Mixin
 * Provides event emission capabilities to components
 */

import { EventEmitter } from './EventEmitter.js';
import type { 
  ProgressEvent,
} from '../types.js';
import type {
  ErrorEvent,
  ModelDownloadProgressEvent,
  RegistryUpdatedEvent,
  ModelDownloadingEvent,
  ModelCachedEvent,
  ModelLoadingEvent,
  ModelLoadedEvent,
  InferenceStartEvent,
  InferenceEndEvent,
  RetryEvent,
} from './types.js';

/**
 * Base class that provides event emission capabilities
 */
export class EventEmitterBase extends EventEmitter {
  /**
   * Emit a registry updated event
   */
  protected emitRegistryUpdated(data: RegistryUpdatedEvent): void {
    this.emit('registry-updated', data);
  }

  /**
   * Emit a model downloading event
   */
  protected emitModelDownloading(data: ModelDownloadingEvent): void {
    this.emit('model-downloading', data);
  }

  /**
   * Emit a model download progress event
   */
  protected emitModelDownloadProgress(data: ModelDownloadProgressEvent): void {
    this.emit('model-download-progress', data);
  }

  /**
   * Emit a model cached event
   */
  protected emitModelCached(data: ModelCachedEvent): void {
    this.emit('model-cached', data);
  }

  /**
   * Emit a model loading event
   */
  protected emitModelLoading(data: ModelLoadingEvent): void {
    this.emit('model-loading', data);
  }

  /**
   * Emit a model loaded event
   */
  protected emitModelLoaded(data: ModelLoadedEvent): void {
    this.emit('model-loaded', data);
  }

  /**
   * Emit an inference start event
   */
  protected emitInferenceStart(data: InferenceStartEvent): void {
    this.emit('inference-start', data);
  }

  /**
   * Emit an inference end event
   */
  protected emitInferenceEnd(data: InferenceEndEvent): void {
    this.emit('inference-end', data);
  }

  /**
   * Emit an error event
   */
  protected emitError(data: ErrorEvent): void {
    this.emit('error', data);
  }

  /**
   * Emit a retry event
   */
  protected emitRetry(data: RetryEvent): void {
    // Retry events are emitted as part of error handling
    // but we can also emit them separately for tracking
    this.emit('error', {
      code: 'NETWORK_ERROR',
      category: 'network',
      message: `Retrying ${data.operation} (attempt ${data.attempt}/${data.maxAttempts})`,
      recoverable: true,
      retryable: true,
      retrySuggestion: `Automatic retry in ${data.delayMs}ms`,
      details: data,
    });
  }

  /**
   * Helper to emit progress events with proper typing
   */
  protected emitProgress(
    event: ProgressEvent,
    modelName?: string
  ): void {
    switch (event.stage) {
      case 'downloading':
        if (modelName) {
          this.emitModelDownloadProgress({
            ...event,
            modelName,
            stage: 'downloading',
          });
        }
        break;
      case 'loading':
        if (modelName) {
          this.emit('model-download-progress', {
            ...event,
            modelName,
            stage: 'loading',
          });
        }
        break;
      case 'caching':
        if (modelName) {
          this.emit('model-download-progress', {
            ...event,
            modelName,
            stage: 'caching',
          });
        }
        break;
      case 'inferring':
        if (modelName) {
          this.emit('model-download-progress', {
            ...event,
            modelName,
            stage: 'inferring',
          });
        }
        break;
    }
  }
}
