/**
 * WebAssembly module loader
 * Detects browser capabilities and loads the appropriate WASM build
 */

import type { 
  LlamaWasmModule, 
  LlamaWasmFactory, 
  WasmBuildVariant,
  WasmBuildInfo 
} from './types.js';
import { 
  detectCapabilities, 
  getCapabilityReport,
  type BrowserCapabilities 
} from './capabilities.js';

export class WasmModuleLoader {
  private capabilities: BrowserCapabilities | null = null;
  private module: LlamaWasmModule | null = null;
  private buildInfo: WasmBuildInfo | null = null;

  /**
   * Initialize the loader and detect capabilities
   */
  async initialize(): Promise<void> {
    this.capabilities = await detectCapabilities();
    
    if (!this.capabilities.webAssembly) {
      throw new Error(
        'WebAssembly is not supported in this browser. ' +
        'Please use a modern browser (Chrome 90+, Firefox 88+, Safari 14+, Edge 90+)'
      );
    }
  }

  /**
   * Get detected browser capabilities
   */
  getCapabilities(): BrowserCapabilities {
    if (!this.capabilities) {
      throw new Error('Loader not initialized. Call initialize() first.');
    }
    return this.capabilities;
  }

  /**
   * Get a human-readable capability report
   */
  getCapabilityReport(): string {
    if (!this.capabilities) {
      throw new Error('Loader not initialized. Call initialize() first.');
    }
    return getCapabilityReport(this.capabilities);
  }

  /**
   * Determine the best WASM build variant for this browser
   */
  private selectBuildVariant(): WasmBuildVariant {
    if (!this.capabilities) {
      throw new Error('Loader not initialized. Call initialize() first.');
    }

    // Prefer multi-threaded if available
    if (this.capabilities.threads && this.capabilities.simd) {
      return 'multi';
    }

    // Use single-threaded with SIMD if available
    if (this.capabilities.simd) {
      return 'single';
    }

    // Fallback to no-SIMD build
    return 'no-simd';
  }

  /**
   * Get the path to the WASM module for a given variant
   */
  private getModulePath(variant: WasmBuildVariant): string {
    const basePath = '/wasm';
    
    switch (variant) {
      case 'multi':
        return `${basePath}/llama-multi.js`;
      case 'single':
        return `${basePath}/llama-single.js`;
      case 'no-simd':
        return `${basePath}/llama-no-simd.js`;
      default:
        throw new Error(`Unknown build variant: ${variant}`);
    }
  }

  /**
   * Load the appropriate WASM module
   */
  async loadModule(): Promise<LlamaWasmModule> {
    if (!this.capabilities) {
      throw new Error('Loader not initialized. Call initialize() first.');
    }

    if (this.module) {
      return this.module;
    }

    const variant = this.selectBuildVariant();
    const modulePath = this.getModulePath(variant);

    console.log(`Loading WASM module: ${variant} (${modulePath})`);

    try {
      // Dynamically import the WASM module
      const moduleFactory = await this.importWasmModule(modulePath);
      
      // Create the module with custom configuration
      this.module = await moduleFactory({
        locateFile: (path: string, prefix: string) => {
          // Ensure WASM files are loaded from the correct path
          if (path.endsWith('.wasm') || path.endsWith('.worker.js')) {
            return `/wasm/${path}`;
          }
          return prefix + path;
        },
        print: (text: string) => {
          console.log('[WASM]', text);
        },
        printErr: (text: string) => {
          console.error('[WASM Error]', text);
        },
      });

      // Wait for runtime initialization
      await this.waitForRuntime(this.module);

      this.buildInfo = {
        variant,
        simdSupported: this.capabilities.simd,
        threadsSupported: this.capabilities.threads,
        path: modulePath,
      };

      console.log('WASM module loaded successfully:', this.buildInfo);

      return this.module;
    } catch (error) {
      throw new Error(
        `Failed to load WASM module (${variant}): ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Dynamically import the WASM module factory
   */
  private async importWasmModule(path: string): Promise<LlamaWasmFactory> {
    try {
      const module = await import(/* @vite-ignore */ path);
      
      // The module exports a default factory function
      if (typeof module.default === 'function') {
        return module.default as LlamaWasmFactory;
      }
      
      // Try named exports for different build variants
      if (typeof module.createLlamaMultiThread === 'function') {
        return module.createLlamaMultiThread as LlamaWasmFactory;
      }
      if (typeof module.createLlamaSingleThread === 'function') {
        return module.createLlamaSingleThread as LlamaWasmFactory;
      }
      if (typeof module.createLlamaNoSimd === 'function') {
        return module.createLlamaNoSimd as LlamaWasmFactory;
      }
      
      throw new Error('WASM module does not export a valid factory function');
    } catch (error) {
      throw new Error(
        `Failed to import WASM module from ${path}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Wait for the WASM runtime to be initialized
   */
  private waitForRuntime(module: LlamaWasmModule): Promise<void> {
    return new Promise((resolve, reject) => {
      // If already initialized, resolve immediately
      if (module.calledRun) {
        resolve();
        return;
      }

      // Set up initialization callback
      const originalCallback = module.onRuntimeInitialized;
      module.onRuntimeInitialized = () => {
        if (originalCallback) {
          originalCallback();
        }
        resolve();
      };

      // Timeout after 30 seconds
      setTimeout(() => {
        reject(new Error('WASM runtime initialization timeout'));
      }, 30000);
    });
  }

  /**
   * Get the loaded module
   */
  getModule(): LlamaWasmModule {
    if (!this.module) {
      throw new Error('WASM module not loaded. Call loadModule() first.');
    }
    return this.module;
  }

  /**
   * Get information about the loaded build
   */
  getBuildInfo(): WasmBuildInfo {
    if (!this.buildInfo) {
      throw new Error('WASM module not loaded. Call loadModule() first.');
    }
    return this.buildInfo;
  }

  /**
   * Check if a module is loaded
   */
  isLoaded(): boolean {
    return this.module !== null;
  }

  /**
   * Unload the module and free resources
   */
  unload(): void {
    if (this.module) {
      // Call backend cleanup if available
      try {
        this.module._llama_backend_free();
      } catch (e) {
        console.warn('Error during WASM cleanup:', e);
      }
      
      this.module = null;
      this.buildInfo = null;
    }
  }
}

/**
 * Create and initialize a WASM module loader
 */
export async function createWasmLoader(): Promise<WasmModuleLoader> {
  const loader = new WasmModuleLoader();
  await loader.initialize();
  return loader;
}
