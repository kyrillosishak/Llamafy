/**
 * ML Error Classes and Error Handling Utilities
 * Provides comprehensive error handling with error codes, categories, and recovery strategies
 */

import type { ErrorCode, ErrorCategory } from '../types.js';

/**
 * Base ML Error class with enhanced error information
 */
export class MLError extends Error {
  public readonly code: ErrorCode;
  public readonly category: ErrorCategory;
  public readonly recoverable: boolean;
  public readonly retryable: boolean;
  public readonly details?: Record<string, any>;
  public readonly timestamp: number;

  constructor(
    message: string,
    code: ErrorCode,
    category: ErrorCategory,
    options: {
      recoverable?: boolean;
      retryable?: boolean;
      details?: Record<string, any>;
      cause?: Error;
    } = {}
  ) {
    super(message);
    this.name = 'MLError';
    this.code = code;
    this.category = category;
    this.recoverable = options.recoverable ?? false;
    this.retryable = options.retryable ?? false;
    this.details = options.details;
    this.timestamp = Date.now();

    // Maintain proper stack trace
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, MLError);
    }

    // Store the cause if provided (ES2022 feature)
    if (options.cause && 'cause' in Error.prototype) {
      (this as any).cause = options.cause;
    }
  }

  /**
   * Returns a user-friendly error message with recovery suggestions
   */
  getUserMessage(): string {
    const suggestions = this.getRecoverySuggestions();
    if (suggestions.length > 0) {
      return `${this.message}\n\nSuggestions:\n${suggestions.map(s => `- ${s}`).join('\n')}`;
    }
    return this.message;
  }

  /**
   * Returns recovery suggestions based on error type
   */
  getRecoverySuggestions(): string[] {
    const suggestions: string[] = [];

    switch (this.code) {
      case 'NETWORK_ERROR':
        suggestions.push('Check your internet connection');
        if (this.retryable) {
          suggestions.push('The operation will be retried automatically');
        }
        suggestions.push('Verify the model server URL is correct');
        break;

      case 'STORAGE_QUOTA_EXCEEDED':
        suggestions.push('Clear some cached models to free up space');
        suggestions.push('Use getCacheInfo() to see storage usage');
        suggestions.push('Delete unused models with deleteModel()');
        break;

      case 'MODEL_NOT_FOUND':
        suggestions.push('Check the model name is correct');
        suggestions.push('Use listModels() to see available models');
        suggestions.push('Refresh the registry with refreshRegistry()');
        break;

      case 'INVALID_MODEL_FORMAT':
        suggestions.push('Ensure the model is in GGUF format');
        suggestions.push('Verify the model file is not corrupted');
        suggestions.push('Try downloading the model again');
        break;

      case 'CHECKSUM_MISMATCH':
        suggestions.push('The model file may be corrupted');
        suggestions.push('The model will be re-downloaded automatically');
        break;

      case 'OUT_OF_MEMORY':
        suggestions.push('Try using a smaller or more quantized model (Q4, Q5)');
        suggestions.push('Close other browser tabs to free up memory');
        suggestions.push('Unload the current model before loading a new one');
        break;

      case 'BROWSER_UNSUPPORTED':
        suggestions.push('Update your browser to the latest version');
        suggestions.push('Use a modern browser (Chrome 90+, Firefox 88+, Safari 14+)');
        if (this.details?.missingFeatures) {
          suggestions.push(`Missing features: ${this.details.missingFeatures.join(', ')}`);
        }
        break;

      case 'INFERENCE_FAILED':
        if (this.details?.reason === 'context_length_exceeded') {
          suggestions.push('Reduce the input prompt length');
          suggestions.push('Use a model with larger context length');
        } else if (this.details?.reason === 'invalid_parameters') {
          suggestions.push('Check inference parameters are within valid ranges');
          suggestions.push('Temperature should be between 0 and 2');
          suggestions.push('maxTokens should be positive and within context length');
        } else {
          suggestions.push('Check the model is properly loaded');
          suggestions.push('Try reloading the model');
        }
        break;
    }

    return suggestions;
  }

  /**
   * Converts the error to a JSON-serializable object
   */
  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      category: this.category,
      recoverable: this.recoverable,
      retryable: this.retryable,
      details: this.details,
      timestamp: this.timestamp,
      stack: this.stack,
    };
  }
}

/**
 * Network-related errors
 */
export class NetworkError extends MLError {
  constructor(
    message: string,
    options: {
      retryable?: boolean;
      details?: Record<string, any>;
      cause?: Error;
    } = {}
  ) {
    super(message, 'NETWORK_ERROR', 'network', {
      recoverable: true,
      retryable: options.retryable ?? true,
      details: options.details,
      cause: options.cause,
    });
    this.name = 'NetworkError';
  }
}

/**
 * Storage-related errors
 */
export class StorageError extends MLError {
  constructor(
    message: string,
    code: 'STORAGE_QUOTA_EXCEEDED' | 'INFERENCE_FAILED' = 'INFERENCE_FAILED',
    options: {
      recoverable?: boolean;
      details?: Record<string, any>;
      cause?: Error;
    } = {}
  ) {
    super(message, code, 'storage', {
      recoverable: options.recoverable ?? (code === 'STORAGE_QUOTA_EXCEEDED'),
      retryable: false,
      details: options.details,
      cause: options.cause,
    });
    this.name = 'StorageError';
  }
}

/**
 * Model-related errors
 */
export class ModelError extends MLError {
  constructor(
    message: string,
    code: 'MODEL_NOT_FOUND' | 'INVALID_MODEL_FORMAT' | 'CHECKSUM_MISMATCH',
    options: {
      recoverable?: boolean;
      retryable?: boolean;
      details?: Record<string, any>;
      cause?: Error;
    } = {}
  ) {
    super(message, code, 'model', {
      recoverable: options.recoverable ?? (code === 'CHECKSUM_MISMATCH'),
      retryable: options.retryable ?? (code === 'CHECKSUM_MISMATCH'),
      details: options.details,
      cause: options.cause,
    });
    this.name = 'ModelError';
  }
}

/**
 * Inference-related errors
 */
export class InferenceError extends MLError {
  constructor(
    message: string,
    code: 'INFERENCE_FAILED' | 'OUT_OF_MEMORY' = 'INFERENCE_FAILED',
    options: {
      recoverable?: boolean;
      details?: Record<string, any>;
      cause?: Error;
    } = {}
  ) {
    super(message, code, 'inference', {
      recoverable: options.recoverable ?? false,
      retryable: false,
      details: options.details,
      cause: options.cause,
    });
    this.name = 'InferenceError';
  }
}

/**
 * Browser compatibility errors
 */
export class BrowserError extends MLError {
  constructor(
    message: string,
    options: {
      details?: Record<string, any>;
      cause?: Error;
    } = {}
  ) {
    super(message, 'BROWSER_UNSUPPORTED', 'browser', {
      recoverable: false,
      retryable: false,
      details: options.details,
      cause: options.cause,
    });
    this.name = 'BrowserError';
  }
}

/**
 * Error factory functions for common error scenarios
 */
export const ErrorFactory = {
  /**
   * Creates a network error from a fetch failure
   */
  fromFetchError(error: Error, url: string): NetworkError {
    return new NetworkError(
      `Network request failed: ${error.message}`,
      {
        retryable: true,
        details: { url, originalError: error.message },
        cause: error,
      }
    );
  },

  /**
   * Creates a network error from an HTTP response
   */
  fromHttpError(status: number, statusText: string, url: string): NetworkError {
    const retryable = status >= 500 || status === 429;
    return new NetworkError(
      `HTTP ${status} ${statusText}`,
      {
        retryable,
        details: { status, statusText, url },
      }
    );
  },

  /**
   * Creates a storage quota exceeded error
   */
  storageQuotaExceeded(required: number, available: number): StorageError {
    return new StorageError(
      `Storage quota exceeded: need ${formatBytes(required)}, have ${formatBytes(available)}`,
      'STORAGE_QUOTA_EXCEEDED',
      {
        recoverable: true,
        details: { requiredBytes: required, availableBytes: available },
      }
    );
  },

  /**
   * Creates a model not found error
   */
  modelNotFound(modelName: string): ModelError {
    return new ModelError(
      `Model not found: ${modelName}`,
      'MODEL_NOT_FOUND',
      {
        recoverable: false,
        details: { modelName },
      }
    );
  },

  /**
   * Creates an invalid model format error
   */
  invalidModelFormat(modelName: string, reason?: string): ModelError {
    return new ModelError(
      `Invalid model format for ${modelName}${reason ? `: ${reason}` : ''}`,
      'INVALID_MODEL_FORMAT',
      {
        recoverable: false,
        details: { modelName, reason },
      }
    );
  },

  /**
   * Creates a checksum mismatch error
   */
  checksumMismatch(modelName: string, expected: string, actual: string): ModelError {
    return new ModelError(
      `Checksum mismatch for ${modelName}: expected ${expected}, got ${actual}`,
      'CHECKSUM_MISMATCH',
      {
        recoverable: true,
        retryable: true,
        details: { modelName, expectedChecksum: expected, actualChecksum: actual },
      }
    );
  },

  /**
   * Creates an out of memory error
   */
  outOfMemory(modelName: string, requiredMB: number): InferenceError {
    return new InferenceError(
      `Out of memory loading ${modelName}: requires ${requiredMB}MB`,
      'OUT_OF_MEMORY',
      {
        recoverable: false,
        details: { modelName, requiredMemoryMB: requiredMB },
      }
    );
  },

  /**
   * Creates a context length exceeded error
   */
  contextLengthExceeded(promptTokens: number, maxTokens: number): InferenceError {
    return new InferenceError(
      `Context length exceeded: prompt has ${promptTokens} tokens, max is ${maxTokens}`,
      'INFERENCE_FAILED',
      {
        recoverable: false,
        details: { 
          reason: 'context_length_exceeded',
          promptTokens, 
          maxTokens 
        },
      }
    );
  },

  /**
   * Creates an invalid parameters error
   */
  invalidParameters(message: string, params: Record<string, any>): InferenceError {
    return new InferenceError(
      `Invalid inference parameters: ${message}`,
      'INFERENCE_FAILED',
      {
        recoverable: false,
        details: { 
          reason: 'invalid_parameters',
          parameters: params 
        },
      }
    );
  },

  /**
   * Creates a browser unsupported error
   */
  browserUnsupported(missingFeatures: string[]): BrowserError {
    return new BrowserError(
      `Browser does not support required features: ${missingFeatures.join(', ')}`,
      {
        details: { missingFeatures },
      }
    );
  },
};

/**
 * Utility function to format bytes as human-readable string
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Type guard to check if an error is an MLError
 */
export function isMLError(error: unknown): error is MLError {
  return error instanceof MLError;
}

/**
 * Wraps an unknown error into an MLError
 */
export function wrapError(error: unknown, defaultMessage: string = 'An unexpected error occurred'): MLError {
  if (isMLError(error)) {
    return error;
  }

  if (error instanceof Error) {
    return new MLError(
      error.message || defaultMessage,
      'INFERENCE_FAILED',
      'inference',
      {
        recoverable: false,
        retryable: false,
        cause: error,
      }
    );
  }

  return new MLError(
    defaultMessage,
    'INFERENCE_FAILED',
    'inference',
    {
      recoverable: false,
      retryable: false,
      details: { originalError: String(error) },
    }
  );
}
