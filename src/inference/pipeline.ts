/**
 * Inference Execution Pipeline
 * Orchestrates the complete inference process with streaming and metrics
 */

import type { 
  ChatOptions, 
  ChatResponse,
  GenerateOptions,
  GenerateResponse,
  TokenEvent 
} from '../types.js';
import { InferenceEngine } from './InferenceEngine.js';
import { ParameterManager, type InferenceOptions } from './parameters.js';
import { 
  formatChatMessages, 
  detectChatTemplate,
  type ChatTemplateType 
} from './chat-templates.js';
import type { InferenceStartEvent, InferenceEndEvent } from '../events/types.js';
import { InferenceError, ErrorFactory, isMLError, wrapError } from '../errors/index.js';

/**
 * Performance metrics for inference
 */
interface PerformanceMetrics {
  startTime: number;
  endTime: number;
  totalTimeMs: number;
  tokensGenerated: number;
  tokensPerSecond: number;
}

/**
 * Token usage statistics
 */
interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/**
 * Inference execution pipeline
 * Handles the complete inference flow from prompt to response
 */
export class InferencePipeline {
  private engine: InferenceEngine;
  private parameterManager: ParameterManager;
  private chatTemplate: ChatTemplateType | null = null;

  constructor(
    engine: InferenceEngine,
    defaultParams?: InferenceOptions
  ) {
    this.engine = engine;
    this.parameterManager = new ParameterManager(defaultParams);
  }

  /**
   * Sets the chat template to use
   */
  setChatTemplate(template: ChatTemplateType): void {
    this.chatTemplate = template;
  }

  /**
   * Executes a chat inference request
   */
  async chat(options: ChatOptions): Promise<ChatResponse> {
    const {
      model,
      messages,
      temperature,
      topP,
      topK,
      maxTokens,
      stream = false,
      onProgress,
      onToken,
    } = options;

    try {
      // Ensure model is loaded
      await this.engine.ensureModelLoaded(model, onProgress);

      // Format messages using chat template
      const templateType = this.chatTemplate || detectChatTemplate(model);
      const prompt = formatChatMessages(messages, templateType, model);

      // Prepare inference parameters
      const params = this.parameterManager.prepareParams({
        temperature,
        topP,
        topK,
        maxTokens,
      });

      // Execute inference
      const result = await this.executeInference(
        prompt,
        params,
        stream,
        onToken
      );

      // Build response
      const response: ChatResponse = {
        message: {
          role: 'assistant',
          content: result.text,
        },
        usage: result.usage,
        performance: result.performance,
      };

      return response;
    } catch (error) {
      // Wrap error if it's not already an MLError
      const mlError = isMLError(error) ? error : wrapError(error, 'Chat inference failed');
      
      // Emit error event
      const eventEmitter = this.engine.getEventEmitter();
      eventEmitter.emit('error', {
        code: mlError.code,
        category: mlError.category,
        message: mlError.message,
        recoverable: mlError.recoverable,
        retryable: mlError.retryable,
        error: mlError,
        details: mlError.details,
      });
      throw mlError;
    }
  }

  /**
   * Executes a text generation request
   */
  async generate(options: GenerateOptions): Promise<GenerateResponse> {
    const {
      model,
      prompt,
      temperature,
      topP,
      topK,
      maxTokens,
      stream = false,
      onProgress,
      onToken,
    } = options;

    try {
      // Ensure model is loaded
      await this.engine.ensureModelLoaded(model, onProgress);

      // Prepare inference parameters
      const params = this.parameterManager.prepareParams({
        temperature,
        topP,
        topK,
        maxTokens,
      });

      // Execute inference
      const result = await this.executeInference(
        prompt,
        params,
        stream,
        onToken
      );

      // Build response
      const response: GenerateResponse = {
        text: result.text,
        usage: result.usage,
        performance: result.performance,
      };

      return response;
    } catch (error) {
      // Wrap error if it's not already an MLError
      const mlError = isMLError(error) ? error : wrapError(error, 'Text generation failed');
      
      // Emit error event
      const eventEmitter = this.engine.getEventEmitter();
      eventEmitter.emit('error', {
        code: mlError.code,
        category: mlError.category,
        message: mlError.message,
        recoverable: mlError.recoverable,
        retryable: mlError.retryable,
        error: mlError,
        details: mlError.details,
      });
      throw mlError;
    }
  }

  /**
   * Executes the actual inference through WASM bridge
   */
  private async executeInference(
    prompt: string,
    params: any,
    stream: boolean,
    onToken?: (event: TokenEvent) => void
  ): Promise<{
    text: string;
    usage: TokenUsage;
    performance: PerformanceMetrics;
  }> {
    const wasmBridge = this.engine.getWasmBridge();
    if (!wasmBridge) {
      throw new InferenceError('WASM bridge not initialized', 'INFERENCE_FAILED', {
        recoverable: false,
        details: { reason: 'wasm_not_initialized' },
      });
    }

    const modelName = this.engine.getCurrentModel();
    if (!modelName) {
      throw new InferenceError('No model loaded', 'INFERENCE_FAILED', {
        recoverable: false,
        details: { reason: 'no_model_loaded' },
      });
    }

    // Estimate prompt tokens (rough approximation)
    const promptTokens = this.estimateTokenCount(prompt);
    
    // Get model context length from metadata
    const modelMetadata = await this.engine.getModelMetadata(modelName);
    const contextLength = modelMetadata?.metadata?.contextLength || 2048;
    
    // Validate context length
    const totalRequiredTokens = promptTokens + (params.maxTokens || 512);
    if (totalRequiredTokens > contextLength) {
      throw ErrorFactory.contextLengthExceeded(promptTokens, contextLength);
    }

    // Emit inference start event
    const eventEmitter = this.engine.getEventEmitter();
    eventEmitter.emit('inference-start', {
      modelName,
      promptLength: promptTokens,
      timestamp: Date.now(),
    } as InferenceStartEvent);

    // Start performance tracking
    const startTime = performance.now();
    let tokensGenerated = 0;
    const generatedTokens: string[] = [];

    // Execute inference with streaming
    if (stream && onToken) {
      // Streaming mode with callbacks
      await wasmBridge.inference(
        prompt,
        params,
        (token: string, position: number, isComplete: boolean) => {
          if (!isComplete) {
            generatedTokens.push(token);
            tokensGenerated++;
          }

          // Create token event
          const tokenEvent: TokenEvent = {
            token,
            position,
            isComplete,
          };

          // Emit token event to callback
          onToken(tokenEvent);
        }
      );
    } else {
      // Non-streaming mode
      const result = await wasmBridge.generate(prompt, params);
      generatedTokens.push(result.text);
      tokensGenerated = result.tokenCount;
    }

    // End performance tracking
    const endTime = performance.now();
    const totalTimeMs = endTime - startTime;
    const tokensPerSecond = (tokensGenerated / totalTimeMs) * 1000;

    // Emit inference end event
    eventEmitter.emit('inference-end', {
      modelName,
      tokensGenerated,
      tokensPerSecond,
      totalTimeMs,
      timestamp: Date.now(),
    } as InferenceEndEvent);

    // Build result
    const text = generatedTokens.join('');
    const completionTokens = tokensGenerated;
    const totalTokens = promptTokens + completionTokens;

    return {
      text,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens,
      },
      performance: {
        startTime,
        endTime,
        totalTimeMs,
        tokensGenerated,
        tokensPerSecond,
      },
    };
  }

  /**
   * Estimates token count for a text string
   * Uses a simple heuristic: ~4 characters per token
   */
  private estimateTokenCount(text: string): number {
    // Simple estimation: average of 4 characters per token
    // This is a rough approximation
    return Math.ceil(text.length / 4);
  }

  /**
   * Gets the current parameter defaults
   */
  getDefaultParameters(): Required<InferenceOptions> {
    return this.parameterManager.getDefaults();
  }

  /**
   * Updates the default parameters
   */
  setDefaultParameters(params: Partial<InferenceOptions>): void {
    this.parameterManager.setDefaults(params);
  }

  /**
   * Validates inference parameters
   */
  validateParameters(params: InferenceOptions): boolean {
    return this.parameterManager.validate(params);
  }
}
