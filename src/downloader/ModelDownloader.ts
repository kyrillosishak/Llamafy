/**
 * Model Downloader
 * Integrates chunked downloading with cache management and integrity verification
 */

import type { ModelInfo, ProgressEvent } from '../types.js';
import { ChunkedDownloader } from './ChunkedDownloader.js';
import { StreamingChecksumCalculator, verifyChecksum } from './IntegrityVerifier.js';
import { withTimeoutAndRetry } from './RetryHandler.js';
import { storePartialDownload, deletePartialDownload } from './PartialDownloadCache.js';
import type { EventEmitter } from '../events/EventEmitter.js';
import { ErrorFactory } from '../errors/index.js';

const MODEL_DOWNLOAD_TIMEOUT_MS = 300000; // 5 minutes per attempt

export interface ModelDownloadOptions {
  modelInfo: ModelInfo;
  onProgress?: (event: ProgressEvent) => void;
  signal?: AbortSignal;
  eventEmitter?: EventEmitter;
}

export interface ModelDownloadResult {
  data: ArrayBuffer;
  checksum: string;
}

/**
 * ModelDownloader handles the complete download process including
 * chunked downloading, integrity verification, and cache integration
 */
export class ModelDownloader {
  /**
   * Downloads a model with automatic retry, integrity verification, and progressive caching
   */
  async downloadModel(options: ModelDownloadOptions): Promise<ModelDownloadResult> {
    const { modelInfo, onProgress, signal, eventEmitter } = options;
    const { name, checksum: expectedChecksum } = modelInfo;

    try {
      // Attempt to download with retry and timeout logic
      const result = await withTimeoutAndRetry(
        async () => {
          return await this.performDownload(modelInfo, onProgress, signal);
        },
        {
          maxAttempts: 3,
          initialDelayMs: 1000,
          maxDelayMs: 10000,
          backoffMultiplier: 2,
          timeoutMs: MODEL_DOWNLOAD_TIMEOUT_MS,
          eventEmitter,
          operationName: `download model ${name}`,
        }
      );

      // Verify checksum
      if (!verifyChecksum(result.checksum, expectedChecksum)) {
        // Checksum mismatch - delete partial download and throw error
        await deletePartialDownload(name);
        
        const checksumError = ErrorFactory.checksumMismatch(
          name,
          expectedChecksum,
          result.checksum
        );
        
        // Emit error event
        if (eventEmitter) {
          eventEmitter.emit('error', {
            code: checksumError.code,
            category: checksumError.category,
            message: checksumError.message,
            recoverable: checksumError.recoverable,
            retryable: checksumError.retryable,
            retrySuggestion: 'The model will be re-downloaded automatically',
            details: checksumError.details,
            error: checksumError,
          });
        }
        
        throw checksumError;
      }

      // Clean up partial download on success
      await deletePartialDownload(name);

      return result;
    } catch (error) {
      // Clean up partial download on failure
      await deletePartialDownload(name);
      throw error;
    }
  }

  /**
   * Performs the actual download with progress tracking and checksum calculation
   */
  private async performDownload(
    modelInfo: ModelInfo,
    onProgress?: (event: ProgressEvent) => void,
    signal?: AbortSignal
  ): Promise<ModelDownloadResult> {
    const downloader = new ChunkedDownloader();
    const checksumCalculator = new StreamingChecksumCalculator();

    // Download with progress tracking
    const data = await downloader.download({
      url: modelInfo.url,
      onProgress: (downloadProgress) => {
        // Store progress for potential resume
        this.storeProgress(modelInfo.name, downloadProgress.bytesTransferred);

        // Emit progress event
        if (onProgress) {
          onProgress({
            stage: 'downloading',
            progress: downloadProgress.progress,
            bytesTransferred: downloadProgress.bytesTransferred,
            totalBytes: downloadProgress.totalBytes,
            estimatedTimeRemainingMs: downloadProgress.estimatedTimeRemainingMs,
          });
        }
      },
      signal,
    });

    // Calculate checksum
    checksumCalculator.addChunk(data);
    const checksum = await checksumCalculator.finalize();

    return { data, checksum };
  }

  /**
   * Stores download progress for potential resume
   */
  private async storeProgress(modelName: string, bytesTransferred: number): Promise<void> {
    try {
      await storePartialDownload(modelName, bytesTransferred);
    } catch (error) {
      // Non-critical error - just log it
      console.warn(`Failed to store download progress for ${modelName}:`, error);
    }
  }
}
