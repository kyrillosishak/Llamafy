/**
 * Inference Worker
 * Runs WASM loading and inference in a separate thread to avoid blocking the main thread
 */

import { WasmModuleLoader } from '../wasm/loader.js';
import { WasmBridge, type InferenceParams, type ModelConfig } from '../wasm/bridge.js';

/**
 * Worker state
 */
interface WorkerState {
  loader: WasmModuleLoader | null;
  bridge: WasmBridge | null;
  currentModel: string | null;
  isInitialized: boolean;
}

const state: WorkerState = {
  loader: null,
  bridge: null,
  currentModel: null,
  isInitialized: false,
};

/**
 * Message types for worker communication
 */
export type WorkerMessageType =
  | 'initialize'
  | 'loadModel'
  | 'inference'
  | 'inferenceStream'
  | 'unloadModel'
  | 'getStatus'
  | 'getMemoryStats'
  | 'destroy';

export type WorkerResponseType =
  | 'initialized'
  | 'modelLoaded'
  | 'inferenceResult'
  | 'token'
  | 'inferenceComplete'
  | 'modelUnloaded'
  | 'status'
  | 'memoryStats'
  | 'error';

/**
 * Worker message structure
 */
export interface WorkerMessage {
  id: string;
  type: WorkerMessageType;
  payload?: any;
}

/**
 * Worker response structure
 */
export interface WorkerResponse {
  id: string;
  type: WorkerResponseType;
  payload?: any;
  error?: string;
}

/**
 * Initialize the worker and WASM module
 */
async function handleInitialize(id: string): Promise<void> {
  try {
    if (state.isInitialized) {
      postResponse(id, 'initialized', {
        message: 'Worker already initialized',
        capabilities: state.loader?.getCapabilities(),
      });
      return;
    }

    // Initialize WASM loader
    state.loader = new WasmModuleLoader();
    await state.loader.initialize();

    const capabilities = state.loader.getCapabilities();
    const module = await state.loader.loadModule();
    
    // Create WASM bridge
    state.bridge = new WasmBridge(module);
    state.isInitialized = true;

    postResponse(id, 'initialized', {
      capabilities,
      buildInfo: state.loader.getBuildInfo(),
    });
  } catch (error) {
    postError(id, error);
  }
}

/**
 * Load a model into WASM
 */
async function handleLoadModel(
  id: string,
  payload: { modelName: string; modelData: ArrayBuffer; config?: ModelConfig }
): Promise<void> {
  try {
    if (!state.bridge) {
      throw new Error('Worker not initialized. Call initialize() first.');
    }

    // Unload existing model if any
    if (state.currentModel) {
      await state.bridge.unloadModel();
    }

    // Load the new model
    await state.bridge.loadModel(payload.modelData, payload.config || {});
    state.currentModel = payload.modelName;

    postResponse(id, 'modelLoaded', {
      modelName: payload.modelName,
      memoryUsage: state.bridge.getMemoryUsageMB(),
    });
  } catch (error) {
    postError(id, error);
  }
}

/**
 * Run inference (non-streaming)
 */
async function handleInference(
  id: string,
  payload: { prompt: string; params: InferenceParams }
): Promise<void> {
  try {
    if (!state.bridge || !state.currentModel) {
      throw new Error('No model loaded. Call loadModel() first.');
    }

    const startTime = performance.now();
    
    const result = await state.bridge.generate(payload.prompt, payload.params);
    
    const endTime = performance.now();
    const totalTimeMs = endTime - startTime;
    const tokensPerSecond = (result.tokenCount / totalTimeMs) * 1000;

    postResponse(id, 'inferenceResult', {
      text: result.text,
      tokenCount: result.tokenCount,
      performance: {
        tokensPerSecond,
        totalTimeMs,
      },
    });
  } catch (error) {
    postError(id, error);
  }
}

/**
 * Run streaming inference
 */
async function handleInferenceStream(
  id: string,
  payload: { prompt: string; params: InferenceParams }
): Promise<void> {
  try {
    if (!state.bridge || !state.currentModel) {
      throw new Error('No model loaded. Call loadModel() first.');
    }

    const startTime = performance.now();
    let tokenCount = 0;

    // Use callback-based inference for streaming
    await state.bridge.inference(
      payload.prompt,
      payload.params,
      (token: string, position: number, isComplete: boolean) => {
        if (isComplete) {
          const endTime = performance.now();
          const totalTimeMs = endTime - startTime;
          const tokensPerSecond = tokenCount > 0 ? (tokenCount / totalTimeMs) * 1000 : 0;

          postResponse(id, 'inferenceComplete', {
            tokenCount,
            performance: {
              tokensPerSecond,
              totalTimeMs,
            },
          });
        } else {
          tokenCount++;
          postResponse(id, 'token', {
            token,
            position,
          });
        }
      }
    );
  } catch (error) {
    postError(id, error);
  }
}

/**
 * Unload the current model
 */
async function handleUnloadModel(id: string): Promise<void> {
  try {
    if (!state.bridge) {
      throw new Error('Worker not initialized');
    }

    await state.bridge.unloadModel();
    state.currentModel = null;

    postResponse(id, 'modelUnloaded', {});
  } catch (error) {
    postError(id, error);
  }
}

/**
 * Get worker status
 */
function handleGetStatus(id: string): void {
  postResponse(id, 'status', {
    isInitialized: state.isInitialized,
    currentModel: state.currentModel,
    isModelLoaded: state.bridge?.isLoaded() || false,
  });
}

/**
 * Get memory statistics
 */
function handleGetMemoryStats(id: string): void {
  try {
    if (!state.bridge) {
      throw new Error('Worker not initialized');
    }

    const stats = state.bridge.getMemoryStats();
    const usageMB = state.bridge.getMemoryUsageMB();

    postResponse(id, 'memoryStats', {
      stats,
      usageMB,
    });
  } catch (error) {
    postError(id, error);
  }
}

/**
 * Destroy worker and cleanup resources
 */
async function handleDestroy(id: string): Promise<void> {
  try {
    if (state.bridge) {
      state.bridge.destroy();
      state.bridge = null;
    }

    if (state.loader) {
      state.loader.unload();
      state.loader = null;
    }

    state.currentModel = null;
    state.isInitialized = false;

    postResponse(id, 'status', {
      message: 'Worker destroyed',
    });
  } catch (error) {
    postError(id, error);
  }
}

/**
 * Post a response message to the main thread
 */
function postResponse(id: string, type: WorkerResponseType, payload?: any): void {
  const response: WorkerResponse = {
    id,
    type,
    payload,
  };
  self.postMessage(response);
}

/**
 * Post an error response to the main thread
 */
function postError(id: string, error: unknown): void {
  const response: WorkerResponse = {
    id,
    type: 'error',
    error: error instanceof Error ? error.message : String(error),
  };
  self.postMessage(response);
}

/**
 * Message handler for worker
 */
self.addEventListener('message', async (event: MessageEvent<WorkerMessage>) => {
  const { id, type, payload } = event.data;

  try {
    switch (type) {
      case 'initialize':
        await handleInitialize(id);
        break;

      case 'loadModel':
        await handleLoadModel(id, payload);
        break;

      case 'inference':
        await handleInference(id, payload);
        break;

      case 'inferenceStream':
        await handleInferenceStream(id, payload);
        break;

      case 'unloadModel':
        await handleUnloadModel(id);
        break;

      case 'getStatus':
        handleGetStatus(id);
        break;

      case 'getMemoryStats':
        handleGetMemoryStats(id);
        break;

      case 'destroy':
        await handleDestroy(id);
        break;

      default:
        postError(id, new Error(`Unknown message type: ${type}`));
    }
  } catch (error) {
    postError(id, error);
  }
});

// Signal that worker is ready
self.postMessage({ type: 'ready' });
