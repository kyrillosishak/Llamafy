/**
 * WebAssembly Memory Management
 * Handles memory allocation, tracking, and cleanup for WASM operations
 */

import type { LlamaWasmModule } from './types.js';

/**
 * Memory allocation record
 */
interface MemoryAllocation {
  ptr: number;
  size: number;
  purpose: string;
  timestamp: number;
}

/**
 * Memory usage statistics
 */
export interface MemoryStats {
  totalAllocated: number;
  activeAllocations: number;
  peakUsage: number;
  modelMemory: number;
  heapSize: number;
}

/**
 * Memory Manager
 * Tracks and manages WASM heap allocations
 */
export class MemoryManager {
  private module: LlamaWasmModule;
  private allocations: Map<number, MemoryAllocation> = new Map();
  private totalAllocated: number = 0;
  private peakUsage: number = 0;
  private modelMemorySize: number = 0;

  constructor(module: LlamaWasmModule) {
    this.module = module;
  }

  /**
   * Allocate memory on the WASM heap
   * @param size - Number of bytes to allocate
   * @param purpose - Description of what this memory is for (for tracking)
   * @returns Pointer to allocated memory
   */
  allocate(size: number, purpose: string = 'general'): number {
    if (size <= 0) {
      throw new Error('Allocation size must be positive');
    }

    try {
      const ptr = this.module._malloc(size);
      
      if (ptr === 0) {
        throw new Error('Memory allocation failed (returned null pointer)');
      }

      // Track the allocation
      this.allocations.set(ptr, {
        ptr,
        size,
        purpose,
        timestamp: Date.now(),
      });

      this.totalAllocated += size;
      
      if (this.totalAllocated > this.peakUsage) {
        this.peakUsage = this.totalAllocated;
      }

      return ptr;
    } catch (error) {
      throw new Error(
        `Failed to allocate ${size} bytes for ${purpose}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Free previously allocated memory
   * @param ptr - Pointer to memory to free
   */
  free(ptr: number): void {
    if (ptr === 0) {
      return; // Null pointer, nothing to free
    }

    const allocation = this.allocations.get(ptr);
    
    if (!allocation) {
      console.warn(`Attempted to free untracked pointer: ${ptr}`);
      // Still try to free it
      try {
        this.module._free(ptr);
      } catch (error) {
        console.error('Error freeing untracked pointer:', error);
      }
      return;
    }

    try {
      this.module._free(ptr);
      this.totalAllocated -= allocation.size;
      this.allocations.delete(ptr);
    } catch (error) {
      throw new Error(
        `Failed to free memory at ${ptr} (${allocation.purpose}): ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Allocate and write a string to WASM memory
   * @param str - String to write
   * @param purpose - Description for tracking
   * @returns Pointer to null-terminated string
   */
  allocateString(str: string, purpose: string = 'string'): number {
    const encoder = new TextEncoder();
    const bytes = encoder.encode(str + '\0'); // Null-terminated
    const ptr = this.allocate(bytes.length, purpose);
    
    this.module.HEAPU8.set(bytes, ptr);
    
    return ptr;
  }

  /**
   * Allocate and write an ArrayBuffer to WASM memory
   * @param buffer - ArrayBuffer to write
   * @param purpose - Description for tracking
   * @returns Pointer to buffer data
   */
  allocateBuffer(buffer: ArrayBuffer, purpose: string = 'buffer'): number {
    const bytes = new Uint8Array(buffer);
    const ptr = this.allocate(bytes.length, purpose);
    
    this.module.HEAPU8.set(bytes, ptr);
    
    return ptr;
  }

  /**
   * Read a string from WASM memory
   * @param ptr - Pointer to null-terminated string
   * @param maxLength - Maximum length to read (optional)
   * @returns Decoded string
   */
  readString(ptr: number, maxLength?: number): string {
    if (ptr === 0) {
      return '';
    }

    const heap = this.module.HEAPU8;
    let length = 0;
    
    // Find null terminator
    const max = maxLength ?? 1024 * 1024; // 1MB default max
    while (length < max && heap[ptr + length] !== 0) {
      length++;
    }

    const bytes = new Uint8Array(heap.buffer, ptr, length);
    return new TextDecoder().decode(bytes);
  }

  /**
   * Read a buffer from WASM memory
   * @param ptr - Pointer to buffer
   * @param length - Length of buffer in bytes
   * @returns Uint8Array view of the buffer
   */
  readBuffer(ptr: number, length: number): Uint8Array {
    if (ptr === 0 || length === 0) {
      return new Uint8Array(0);
    }

    return new Uint8Array(this.module.HEAPU8.buffer, ptr, length);
  }

  /**
   * Write model data to WASM filesystem
   * @param modelData - Model file data
   * @param filename - Filename to use in WASM filesystem
   * @returns Path to the file
   */
  writeModelToFS(modelData: ArrayBuffer, filename: string = '/model.gguf'): string {
    try {
      const uint8Data = new Uint8Array(modelData);
      this.module.FS.writeFile(filename, uint8Data);
      
      // Track model memory separately
      this.modelMemorySize = modelData.byteLength;
      
      return filename;
    } catch (error) {
      throw new Error(
        `Failed to write model to WASM filesystem: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Delete a file from WASM filesystem
   * @param filename - Path to file to delete
   */
  deleteFromFS(filename: string): void {
    try {
      this.module.FS.unlink(filename);
      
      // Clear model memory tracking if this was the model file
      if (filename.endsWith('.gguf')) {
        this.modelMemorySize = 0;
      }
    } catch (error) {
      throw new Error(
        `Failed to delete file from WASM filesystem: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Get current memory usage statistics
   */
  getStats(): MemoryStats {
    return {
      totalAllocated: this.totalAllocated,
      activeAllocations: this.allocations.size,
      peakUsage: this.peakUsage,
      modelMemory: this.modelMemorySize,
      heapSize: this.getHeapSize(),
    };
  }

  /**
   * Get the current WASM heap size
   */
  private getHeapSize(): number {
    try {
      return this.module.HEAPU8.length;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Get memory usage in megabytes
   */
  getMemoryUsageMB(): number {
    const stats = this.getStats();
    return (stats.totalAllocated + stats.modelMemory) / (1024 * 1024);
  }

  /**
   * Get detailed allocation report
   */
  getAllocationReport(): string {
    const stats = this.getStats();
    const lines: string[] = [
      'Memory Usage Report:',
      `  Total Allocated: ${(stats.totalAllocated / 1024 / 1024).toFixed(2)} MB`,
      `  Active Allocations: ${stats.activeAllocations}`,
      `  Peak Usage: ${(stats.peakUsage / 1024 / 1024).toFixed(2)} MB`,
      `  Model Memory: ${(stats.modelMemory / 1024 / 1024).toFixed(2)} MB`,
      `  Heap Size: ${(stats.heapSize / 1024 / 1024).toFixed(2)} MB`,
      '',
      'Active Allocations:',
    ];

    if (this.allocations.size === 0) {
      lines.push('  (none)');
    } else {
      const sorted = Array.from(this.allocations.values())
        .sort((a, b) => b.size - a.size);
      
      for (const alloc of sorted) {
        const sizeMB = (alloc.size / 1024 / 1024).toFixed(2);
        const age = Date.now() - alloc.timestamp;
        lines.push(`  ${alloc.purpose}: ${sizeMB} MB (ptr: ${alloc.ptr}, age: ${age}ms)`);
      }
    }

    return lines.join('\n');
  }

  /**
   * Free all tracked allocations
   * WARNING: This should only be called during cleanup
   */
  freeAll(): void {
    const ptrs = Array.from(this.allocations.keys());
    
    for (const ptr of ptrs) {
      try {
        this.free(ptr);
      } catch (error) {
        console.error(`Error freeing allocation at ${ptr}:`, error);
      }
    }

    this.allocations.clear();
    this.totalAllocated = 0;
  }

  /**
   * Check if memory usage is approaching limits
   * @param thresholdMB - Warning threshold in megabytes
   * @returns True if usage is above threshold
   */
  isMemoryPressure(thresholdMB: number = 1024): boolean {
    const usageMB = this.getMemoryUsageMB();
    return usageMB >= thresholdMB;
  }

  /**
   * Cleanup and reset memory manager
   */
  cleanup(): void {
    this.freeAll();
    this.modelMemorySize = 0;
    this.peakUsage = 0;
  }
}

/**
 * Create a memory manager for a WASM module
 */
export function createMemoryManager(module: LlamaWasmModule): MemoryManager {
  return new MemoryManager(module);
}
