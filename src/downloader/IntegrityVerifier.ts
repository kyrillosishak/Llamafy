/**
 * Integrity Verification
 * Handles streaming checksum calculation and verification
 */

/**
 * Computes SHA-256 checksum of an ArrayBuffer in a streaming fashion
 */
export async function computeStreamingChecksum(data: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return `sha256:${hashHex}`;
}

/**
 * Computes SHA-256 checksum incrementally from chunks
 */
export class StreamingChecksumCalculator {
  private chunks: ArrayBuffer[] = [];

  /**
   * Adds a chunk to the checksum calculation
   */
  addChunk(chunk: ArrayBuffer): void {
    this.chunks.push(chunk);
  }

  /**
   * Finalizes and returns the checksum
   */
  async finalize(): Promise<string> {
    // Combine all chunks
    const totalSize = this.chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
    const combined = new Uint8Array(totalSize);
    let offset = 0;

    for (const chunk of this.chunks) {
      combined.set(new Uint8Array(chunk), offset);
      offset += chunk.byteLength;
    }

    // Compute checksum
    return computeStreamingChecksum(combined.buffer);
  }

  /**
   * Resets the calculator
   */
  reset(): void {
    this.chunks = [];
  }
}

/**
 * Verifies that a checksum matches the expected value
 */
export function verifyChecksum(actual: string, expected: string): boolean {
  return actual === expected;
}
