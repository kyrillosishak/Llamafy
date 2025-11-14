/**
 * WebAssembly Bridge Interface
 * Provides JavaScript to C++ bindings for llama.cpp functions
 */

import type { LlamaWasmModule } from './types.js';
import { MemoryManager, type MemoryStats } from './memory.js';
import { 
  createStreamingGenerator,
  type TokenGenerationEvent 
} from './streaming.js';
import { InferenceError } from '../errors/index.js';

/**
 * Model handle returned by llama.cpp
 */
export type ModelHandle = number;

/**
 * Context handle returned by llama.cpp
 */
export type ContextHandle = number;

/**
 * Inference parameters for generation
 */
export interface InferenceParams {
  temperature: number;
  topP: number;
  topK: number;
  repeatPenalty: number;
  maxTokens: number;
}

/**
 * Model configuration parameters
 */
export interface ModelConfig {
  contextLength?: number;
  threads?: number;
  batchSize?: number;
}

/**
 * Token callback for streaming generation
 */
export type TokenCallback = (token: string, position: number, isComplete: boolean) => void;

/**
 * WebAssembly Bridge
 * Manages the interface between JavaScript and llama.cpp WASM
 */
export class WasmBridge {
  private module: LlamaWasmModule;
  private memory: MemoryManager;
  private modelHandle: ModelHandle | null = null;
  private contextHandle: ContextHandle | null = null;
  private modelPath: string | null = null;

  constructor(module: LlamaWasmModule) {
    this.module = module;
    this.memory = new MemoryManager(module);
    this.initializeBackend();
  }

  /**
   * Initialize the llama.cpp backend
   */
  private initializeBackend(): void {
    try {
      this.module._llama_backend_init();
    } catch (error) {
      throw new Error(
        `Failed to initialize llama.cpp backend: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Load a model from an ArrayBuffer
   * @param modelData - The model file data as ArrayBuffer
   * @param config - Model configuration options
   * @returns Model handle
   */
  async loadModel(modelData: ArrayBuffer, config: ModelConfig = {}): Promise<ModelHandle> {
    if (this.modelHandle !== null) {
      throw new Error('A model is already loaded. Unload it first.');
    }

    try {
      // Write model data to WASM filesystem using memory manager
      const modelFileName = '/model.gguf';
      this.modelPath = this.memory.writeModelToFS(modelData, modelFileName);

      // Get default model parameters
      const modelParamsPtr = this.module._llama_model_default_params();

      // Allocate string for model path using memory manager
      const pathPtr = this.memory.allocateString(modelFileName, 'model-path');

      // Load the model
      this.modelHandle = this.module._llama_model_load_from_file(pathPtr, modelParamsPtr);
      
      // Free the path string
      this.memory.free(pathPtr);

      if (this.modelHandle === 0) {
        // Check if it's an out-of-memory error
        const memStats = this.memory.getStats();
        throw new InferenceError(
          'Failed to load model from file',
          'OUT_OF_MEMORY',
          {
            recoverable: false,
            details: {
              reason: 'model_load_failed',
              memoryUsed: memStats.totalAllocated,
              heapSize: memStats.heapSize,
              peakUsage: memStats.peakUsage,
            },
          }
        );
      }

      // Create context with the model
      const contextParamsPtr = this.module._llama_context_default_params();
      
      // Set context parameters if provided
      if (config.contextLength || config.threads || config.batchSize) {
        // Note: In a real implementation, we would need to modify the params struct
        // For now, we use defaults
      }

      this.contextHandle = this.module._llama_new_context_with_model(
        this.modelHandle,
        contextParamsPtr
      );

      if (this.contextHandle === 0) {
        this.module._llama_free_model(this.modelHandle);
        this.modelHandle = null;
        
        // Check if it's an out-of-memory error
        const memStats = this.memory.getStats();
        throw new InferenceError(
          'Failed to create context with model',
          'OUT_OF_MEMORY',
          {
            recoverable: false,
            details: {
              reason: 'context_creation_failed',
              memoryUsed: memStats.totalAllocated,
              heapSize: memStats.heapSize,
              peakUsage: memStats.peakUsage,
            },
          }
        );
      }

      return this.modelHandle;
    } catch (error) {
      // Cleanup on error
      if (this.modelPath) {
        try {
          this.memory.deleteFromFS(this.modelPath);
        } catch (e) {
          // Ignore cleanup errors
        }
        this.modelPath = null;
      }
      
      throw new Error(
        `Failed to load model: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Run inference with the loaded model (callback-based)
   * @param prompt - The input prompt text
   * @param params - Inference parameters
   * @param onToken - Callback for streaming tokens
   * @returns Generated text
   */
  async inference(
    prompt: string,
    params: InferenceParams,
    onToken?: TokenCallback
  ): Promise<string> {
    if (this.modelHandle === null || this.contextHandle === null) {
      throw new Error('No model loaded. Call loadModel() first.');
    }

    try {
      // Tokenize the prompt
      const tokens = this.tokenize(prompt, true);
      
      if (tokens.length === 0) {
        throw new Error('Failed to tokenize prompt');
      }

      // Get special tokens
      const eosToken = this.module._llama_token_eos(this.contextHandle);
      
      // Generate tokens
      const generatedTokens: number[] = [];
      let generatedText = '';
      let position = 0;

      // Create batch for initial prompt
      const batchPtr = this.module._llama_batch_init(tokens.length, 0, 1);
      
      // Process prompt tokens (simplified - real implementation would populate batch properly)
      const decodeResult = this.module._llama_decode(this.contextHandle, batchPtr);
      
      if (decodeResult !== 0) {
        this.module._llama_batch_free(batchPtr);
        throw new Error('Failed to decode prompt');
      }

      // Generate new tokens
      for (let i = 0; i < params.maxTokens; i++) {
        // Get logits
        const logitsPtr = this.module._llama_get_logits(this.contextHandle);
        
        // Sample next token (simplified - real implementation would use proper sampling)
        const nextToken = this.sampleToken(logitsPtr, params);
        
        // Check for end of sequence
        if (nextToken === eosToken) {
          if (onToken) {
            onToken('', position, true);
          }
          break;
        }

        generatedTokens.push(nextToken);
        
        // Convert token to text
        const tokenText = this.tokenToString(nextToken);
        generatedText += tokenText;
        position++;

        // Call token callback
        if (onToken) {
          onToken(tokenText, position, false);
        }

        // Decode the new token for next iteration (simplified)
        const singleBatch = this.module._llama_batch_init(1, 0, 1);
        this.module._llama_decode(this.contextHandle, singleBatch);
        this.module._llama_batch_free(singleBatch);
      }

      // Free the batch
      this.module._llama_batch_free(batchPtr);

      return generatedText;
    } catch (error) {
      throw new Error(
        `Inference failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Run inference with streaming using async generator
   * @param prompt - The input prompt text
   * @param params - Inference parameters
   * @returns Async generator yielding token events
   */
  async *inferenceStream(
    prompt: string,
    params: InferenceParams
  ): AsyncGenerator<TokenGenerationEvent, void, unknown> {
    if (this.modelHandle === null || this.contextHandle === null) {
      throw new Error('No model loaded. Call loadModel() first.');
    }

    const generator = createStreamingGenerator();
    const controller = generator.getController();

    // Run inference in the background
    const inferencePromise = this.inference(
      prompt,
      params,
      (token, _position, isComplete) => {
        controller.emitToken(token, isComplete);
      }
    );

    // Yield tokens as they arrive
    try {
      yield* generator.stream();
    } finally {
      // Wait for inference to complete
      await inferencePromise;
    }
  }

  /**
   * Run inference and collect all tokens
   * @param prompt - The input prompt text
   * @param params - Inference parameters
   * @returns Object with generated text and token count
   */
  async generate(
    prompt: string,
    params: InferenceParams
  ): Promise<{ text: string; tokenCount: number }> {
    const tokens: string[] = [];
    let tokenCount = 0;

    await this.inference(
      prompt,
      params,
      (token, _position, isComplete) => {
        if (!isComplete) {
          tokens.push(token);
          tokenCount++;
        }
      }
    );

    return {
      text: tokens.join(''),
      tokenCount,
    };
  }

  /**
   * Unload the current model and free resources
   */
  async unloadModel(): Promise<void> {
    if (this.contextHandle !== null) {
      try {
        this.module._llama_free(this.contextHandle);
      } catch (error) {
        console.warn('Error freeing context:', error);
      }
      this.contextHandle = null;
    }

    if (this.modelHandle !== null) {
      try {
        this.module._llama_free_model(this.modelHandle);
      } catch (error) {
        console.warn('Error freeing model:', error);
      }
      this.modelHandle = null;
    }

    if (this.modelPath !== null) {
      try {
        this.memory.deleteFromFS(this.modelPath);
      } catch (error) {
        console.warn('Error deleting model file:', error);
      }
      this.modelPath = null;
    }

    // Free any remaining allocations
    this.memory.freeAll();
  }

  /**
   * Check if a model is currently loaded
   */
  isLoaded(): boolean {
    return this.modelHandle !== null && this.contextHandle !== null;
  }

  /**
   * Get the current model handle
   */
  getModelHandle(): ModelHandle | null {
    return this.modelHandle;
  }

  /**
   * Get the current context handle
   */
  getContextHandle(): ContextHandle | null {
    return this.contextHandle;
  }

  /**
   * Tokenize text into token IDs
   */
  private tokenize(text: string, addBos: boolean): number[] {
    if (this.contextHandle === null) {
      throw new Error('No context available');
    }

    const textPtr = this.memory.allocateString(text, 'tokenize-input');
    const maxTokens = text.length + (addBos ? 1 : 0) + 1;
    const tokensPtr = this.memory.allocate(maxTokens * 4, 'tokenize-output'); // 4 bytes per int32

    try {
      const numTokens = this.module._llama_tokenize(
        this.contextHandle,
        textPtr,
        text.length,
        tokensPtr,
        maxTokens,
        addBos,
        true // special tokens
      );

      if (numTokens < 0) {
        throw new Error('Tokenization failed');
      }

      // Read tokens from memory
      const tokens: number[] = [];
      const tokensView = new Int32Array(
        this.module.HEAPU8.buffer,
        tokensPtr,
        numTokens
      );
      
      for (let i = 0; i < numTokens; i++) {
        tokens.push(tokensView[i]);
      }

      return tokens;
    } finally {
      this.memory.free(textPtr);
      this.memory.free(tokensPtr);
    }
  }

  /**
   * Convert a token ID to its string representation
   */
  private tokenToString(token: number): string {
    if (this.contextHandle === null) {
      throw new Error('No context available');
    }

    const bufferSize = 32; // Reasonable size for most tokens
    const bufferPtr = this.memory.allocate(bufferSize, 'token-to-string');

    try {
      const length = this.module._llama_token_to_piece(
        this.contextHandle,
        token,
        bufferPtr,
        bufferSize
      );

      if (length < 0) {
        return '';
      }

      // Read string from memory using memory manager
      const bytes = this.memory.readBuffer(bufferPtr, length);
      
      return new TextDecoder().decode(bytes);
    } finally {
      this.memory.free(bufferPtr);
    }
  }

  /**
   * Sample the next token from logits
   * Simplified implementation - real version would implement proper sampling strategies
   */
  private sampleToken(_logitsPtr: number, _params: InferenceParams): number {
    if (this.contextHandle === null) {
      throw new Error('No context available');
    }

    // For now, use greedy sampling
    // Real implementation would use temperature, top-p, top-k sampling
    const candidatesPtr = 0; // Would need to create proper candidates array
    
    return this.module._llama_sample_token_greedy(this.contextHandle, candidatesPtr);
  }

  /**
   * Get memory usage statistics
   */
  getMemoryStats(): MemoryStats {
    return this.memory.getStats();
  }

  /**
   * Get memory usage in megabytes
   */
  getMemoryUsageMB(): number {
    return this.memory.getMemoryUsageMB();
  }

  /**
   * Get detailed memory allocation report
   */
  getMemoryReport(): string {
    return this.memory.getAllocationReport();
  }

  /**
   * Cleanup and free backend resources
   */
  destroy(): void {
    this.unloadModel();
    
    try {
      this.module._llama_backend_free();
    } catch (error) {
      console.warn('Error freeing backend:', error);
    }

    this.memory.cleanup();
  }
}
