/**
 * Chunked Download Manager
 * Handles downloading large model files in chunks with progress tracking and pause/resume
 */

const CHUNK_SIZE = 10 * 1024 * 1024; // 10MB chunks

export interface DownloadProgress {
  bytesTransferred: number;
  totalBytes: number;
  progress: number; // 0-100
  estimatedTimeRemainingMs?: number;
}

export interface DownloadOptions {
  url: string;
  onProgress?: (progress: DownloadProgress) => void;
  signal?: AbortSignal;
}

/**
 * ChunkedDownloader handles downloading large files in chunks
 * with progress tracking and pause/resume capability
 */
export class ChunkedDownloader {
  private abortController: AbortController | null = null;
  private isPaused = false;
  private downloadedChunks: ArrayBuffer[] = [];
  private bytesTransferred = 0;
  private totalBytes = 0;
  private startTime = 0;

  /**
   * Downloads a file in chunks with progress tracking
   */
  async download(options: DownloadOptions): Promise<ArrayBuffer> {
    const { url, onProgress, signal } = options;

    // Create abort controller for pause/resume
    this.abortController = new AbortController();
    this.downloadedChunks = [];
    this.bytesTransferred = 0;
    this.startTime = Date.now();

    // Handle external abort signal
    if (signal) {
      signal.addEventListener('abort', () => {
        this.abortController?.abort();
      });
    }

    try {
      // First, get the total file size with a HEAD request
      this.totalBytes = await this.getFileSize(url);

      // Download in chunks
      let offset = 0;
      while (offset < this.totalBytes) {
        // Check if paused
        while (this.isPaused && !this.abortController.signal.aborted) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }

        // Check if aborted
        if (this.abortController.signal.aborted) {
          throw new Error('Download aborted');
        }

        const end = Math.min(offset + CHUNK_SIZE - 1, this.totalBytes - 1);
        const chunk = await this.downloadChunk(url, offset, end);
        
        this.downloadedChunks.push(chunk);
        this.bytesTransferred += chunk.byteLength;
        offset += chunk.byteLength;

        // Emit progress
        if (onProgress) {
          const progress = this.calculateProgress();
          onProgress(progress);
        }
      }

      // Combine all chunks into a single ArrayBuffer
      return this.combineChunks();
    } finally {
      this.abortController = null;
    }
  }

  /**
   * Pauses the download
   */
  pause(): void {
    this.isPaused = true;
  }

  /**
   * Resumes the download
   */
  resume(): void {
    this.isPaused = false;
  }

  /**
   * Cancels the download
   */
  cancel(): void {
    this.abortController?.abort();
  }

  /**
   * Gets the total file size using a HEAD request
   */
  private async getFileSize(url: string): Promise<number> {
    const response = await fetch(url, {
      method: 'HEAD',
    });

    if (!response.ok) {
      throw new Error(`Failed to get file size: ${response.status} ${response.statusText}`);
    }

    const contentLength = response.headers.get('Content-Length');
    if (!contentLength) {
      throw new Error('Server does not provide Content-Length header');
    }

    return parseInt(contentLength, 10);
  }

  /**
   * Downloads a single chunk using Range headers
   */
  private async downloadChunk(url: string, start: number, end: number): Promise<ArrayBuffer> {
    const response = await fetch(url, {
      headers: {
        Range: `bytes=${start}-${end}`,
      },
      signal: this.abortController?.signal,
    });

    if (!response.ok && response.status !== 206) {
      throw new Error(`Failed to download chunk: ${response.status} ${response.statusText}`);
    }

    return await response.arrayBuffer();
  }

  /**
   * Calculates current download progress with estimated time remaining
   */
  private calculateProgress(): DownloadProgress {
    const progress = (this.bytesTransferred / this.totalBytes) * 100;
    const elapsedMs = Date.now() - this.startTime;
    
    let estimatedTimeRemainingMs: number | undefined;
    if (this.bytesTransferred > 0) {
      const bytesPerMs = this.bytesTransferred / elapsedMs;
      const remainingBytes = this.totalBytes - this.bytesTransferred;
      estimatedTimeRemainingMs = Math.round(remainingBytes / bytesPerMs);
    }

    return {
      bytesTransferred: this.bytesTransferred,
      totalBytes: this.totalBytes,
      progress: Math.min(progress, 100),
      estimatedTimeRemainingMs,
    };
  }

  /**
   * Combines all downloaded chunks into a single ArrayBuffer
   */
  private combineChunks(): ArrayBuffer {
    const combined = new Uint8Array(this.totalBytes);
    let offset = 0;

    for (const chunk of this.downloadedChunks) {
      combined.set(new Uint8Array(chunk), offset);
      offset += chunk.byteLength;
    }

    return combined.buffer;
  }
}
