/**
 * Retry Handler
 * Implements automatic retry logic with exponential backoff
 */

import type { EventEmitter } from '../events/EventEmitter.js';
import type { RetryEvent } from '../events/types.js';
import { NetworkError, isMLError } from '../errors/index.js';

export interface RetryOptions {
  maxAttempts?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
  timeoutMs?: number;
  eventEmitter?: EventEmitter;
  operationName?: string;
}

const DEFAULT_RETRY_OPTIONS = {
  maxAttempts: 3,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  backoffMultiplier: 2,
  timeoutMs: 30000,
  eventEmitter: undefined,
  operationName: undefined,
};

/**
 * Executes a function with automatic retry logic and exponential backoff
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_RETRY_OPTIONS, ...options };
  let lastError: Error | null = null;
  let delayMs = opts.initialDelayMs;

  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // Check if error is retryable
      const shouldRetry = isRetryableError(lastError);

      // Don't retry on the last attempt or if error is not retryable
      if (attempt === opts.maxAttempts || !shouldRetry) {
        if (attempt < opts.maxAttempts && !shouldRetry) {
          // Non-retryable error, fail immediately
          break;
        }
        break;
      }

      // Emit retry event if event emitter is provided
      if (opts.eventEmitter) {
        const retryEvent: RetryEvent = {
          operation: opts.operationName || 'unknown operation',
          attempt,
          maxAttempts: opts.maxAttempts,
          delayMs,
          reason: lastError.message,
        };

        opts.eventEmitter.emit('error', {
          code: 'NETWORK_ERROR',
          category: 'network',
          message: `Retrying ${retryEvent.operation} (attempt ${attempt}/${opts.maxAttempts})`,
          recoverable: true,
          retryable: true,
          retrySuggestion: `Automatic retry in ${delayMs}ms`,
          details: retryEvent,
          error: lastError,
        });
      }

      // Wait before retrying with exponential backoff
      await sleep(delayMs);
      delayMs = Math.min(delayMs * opts.backoffMultiplier, opts.maxDelayMs);
    }
  }

  // Emit final error if event emitter is provided
  if (opts.eventEmitter && lastError) {
    opts.eventEmitter.emit('error', {
      code: 'NETWORK_ERROR',
      category: 'network',
      message: `Failed after ${opts.maxAttempts} attempts: ${lastError.message}`,
      recoverable: false,
      retryable: false,
      error: lastError,
    });
  }

  // Throw the original error if it's an MLError, otherwise wrap it
  if (isMLError(lastError)) {
    throw lastError;
  }

  throw new NetworkError(
    `Failed after ${opts.maxAttempts} attempts: ${lastError?.message || 'Unknown error'}`,
    {
      retryable: false,
      cause: lastError || undefined,
      details: {
        attempts: opts.maxAttempts,
        operationName: opts.operationName,
      },
    }
  );
}

/**
 * Sleep utility for delays
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Wraps a promise with a timeout
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  operationName: string = 'operation'
): Promise<T> {
  let timeoutId: NodeJS.Timeout | number | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new NetworkError(
        `${operationName} timed out after ${timeoutMs}ms`,
        {
          retryable: true,
          details: { timeoutMs, operationName },
        }
      ));
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([promise, timeoutPromise]);
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId as any);
    }
    return result;
  } catch (error) {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId as any);
    }
    throw error;
  }
}

/**
 * Executes a function with timeout and retry logic
 */
export async function withTimeoutAndRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_RETRY_OPTIONS, ...options };

  return withRetry(
    async () => {
      if (opts.timeoutMs && opts.timeoutMs > 0) {
        return withTimeout(fn(), opts.timeoutMs, opts.operationName || 'operation');
      }
      return fn();
    },
    opts
  );
}

/**
 * Determines if an error is retryable
 */
export function isRetryableError(error: Error): boolean {
  // Check if it's an MLError with retryable flag
  if (isMLError(error)) {
    return error.retryable;
  }

  const message = error.message.toLowerCase();
  
  // Network errors are typically retryable
  if (
    message.includes('network') ||
    message.includes('timeout') ||
    message.includes('timed out') ||
    message.includes('fetch') ||
    message.includes('connection') ||
    message.includes('econnrefused') ||
    message.includes('enotfound')
  ) {
    return true;
  }

  // HTTP 5xx errors are retryable
  if (message.match(/5\d{2}/)) {
    return true;
  }

  // HTTP 429 (Too Many Requests) is retryable
  if (message.includes('429')) {
    return true;
  }

  // Specific error names that are retryable
  if (
    error.name === 'NetworkError' ||
    error.name === 'TimeoutError' ||
    error.name === 'AbortError'
  ) {
    return true;
  }

  return false;
}
