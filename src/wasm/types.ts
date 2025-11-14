/**
 * TypeScript declarations for llama.cpp WebAssembly bindings
 */

// WASM Module interface
export interface LlamaWasmModule extends EmscriptenModule {
  // Memory management
  _malloc(size: number): number;
  _free(ptr: number): void;
  
  // Backend initialization
  _llama_backend_init(): void;
  _llama_backend_free(): void;
  
  // Model parameters
  _llama_model_default_params(): number; // Returns pointer to llama_model_params
  
  // Context parameters
  _llama_context_default_params(): number; // Returns pointer to llama_context_params
  
  // Model loading
  _llama_model_load_from_file(path: number, params: number): number; // Returns model pointer
  
  // Context creation
  _llama_new_context_with_model(model: number, params: number): number; // Returns context pointer
  
  // Cleanup
  _llama_free(ctx: number): void;
  _llama_free_model(model: number): void;
  
  // Tokenization
  _llama_tokenize(
    ctx: number,
    text: number,
    text_len: number,
    tokens: number,
    n_max_tokens: number,
    add_bos: boolean,
    special: boolean
  ): number;
  
  _llama_token_to_piece(
    ctx: number,
    token: number,
    buf: number,
    length: number
  ): number;
  
  // Inference
  _llama_decode(ctx: number, batch: number): number;
  _llama_get_logits(ctx: number): number; // Returns pointer to logits array
  
  // Sampling
  _llama_sample_token_greedy(ctx: number, candidates: number): number;
  _llama_sample_token(ctx: number, candidates: number): number;
  
  // Token info
  _llama_token_bos(ctx: number): number;
  _llama_token_eos(ctx: number): number;
  _llama_n_vocab(ctx: number): number;
  _llama_n_ctx(ctx: number): number;
  
  // Batch operations
  _llama_batch_init(n_tokens: number, embd: number, n_seq_max: number): number;
  _llama_batch_free(batch: number): void;
  
  // Runtime methods
  ccall: typeof ccall;
  cwrap: typeof cwrap;
  FS: typeof FS;
  HEAPU8: Uint8Array;
}

// Emscripten base module interface
export interface EmscriptenModule {
  onRuntimeInitialized?: () => void;
  print?: (text: string) => void;
  printErr?: (text: string) => void;
  locateFile?: (path: string, prefix: string) => string;
  calledRun?: boolean;
}

// Emscripten runtime methods
declare function ccall(
  ident: string,
  returnType: string | null,
  argTypes: string[],
  args: any[],
  opts?: any
): any;

declare function cwrap(
  ident: string,
  returnType: string | null,
  argTypes: string[]
): (...args: any[]) => any;

declare const FS: {
  writeFile(path: string, data: Uint8Array): void;
  readFile(path: string): Uint8Array;
  unlink(path: string): void;
  mkdir(path: string): void;
};

// Model parameters structure
export interface LlamaModelParams {
  n_gpu_layers: number;
  main_gpu: number;
  use_mmap: boolean;
  use_mlock: boolean;
  vocab_only: boolean;
}

// Context parameters structure
export interface LlamaContextParams {
  n_ctx: number;
  n_batch: number;
  n_threads: number;
  rope_freq_base: number;
  rope_freq_scale: number;
}

// Inference parameters
export interface LlamaInferenceParams {
  temperature: number;
  top_p: number;
  top_k: number;
  repeat_penalty: number;
  n_predict: number;
}

// WASM module factory types
export type LlamaWasmFactory = (module?: Partial<EmscriptenModule>) => Promise<LlamaWasmModule>;

// Build variants
export type WasmBuildVariant = 'single' | 'multi' | 'no-simd';

export interface WasmBuildInfo {
  variant: WasmBuildVariant;
  simdSupported: boolean;
  threadsSupported: boolean;
  path: string;
}
