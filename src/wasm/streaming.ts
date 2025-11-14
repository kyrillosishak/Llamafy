/**
 * Streaming Token Generation
 * Provides async generator and callback mechanisms for streaming inference
 */

/**
 * Token generation event
 */
export interface TokenGenerationEvent {
  token: string;
  position: number;
  isComplete: boolean;
  timestamp: number;
}

/**
 * Token callback function type
 */
export type TokenCallback = (event: TokenGenerationEvent) => void;

/**
 * Streaming controller for token generation
 */
export class StreamingController {
  private callbacks: Set<TokenCallback> = new Set();
  private position: number = 0;
  private isComplete: boolean = false;
  private tokens: string[] = [];

  /**
   * Register a callback for token events
   */
  onToken(callback: TokenCallback): void {
    this.callbacks.add(callback);
  }

  /**
   * Unregister a callback
   */
  offToken(callback: TokenCallback): void {
    this.callbacks.delete(callback);
  }

  /**
   * Emit a token to all registered callbacks
   */
  emitToken(token: string, isComplete: boolean = false): void {
    const event: TokenGenerationEvent = {
      token,
      position: this.position,
      isComplete,
      timestamp: Date.now(),
    };

    this.tokens.push(token);
    this.position++;
    this.isComplete = isComplete;

    // Call all registered callbacks
    this.callbacks.forEach((callback) => {
      try {
        callback(event);
      } catch (error) {
        console.error('Error in token callback:', error);
      }
    });
  }

  /**
   * Get all generated tokens
   */
  getTokens(): string[] {
    return [...this.tokens];
  }

  /**
   * Get the full generated text
   */
  getText(): string {
    return this.tokens.join('');
  }

  /**
   * Get current position
   */
  getPosition(): number {
    return this.position;
  }

  /**
   * Check if generation is complete
   */
  isGenerationComplete(): boolean {
    return this.isComplete;
  }

  /**
   * Reset the controller for a new generation
   */
  reset(): void {
    this.position = 0;
    this.isComplete = false;
    this.tokens = [];
  }

  /**
   * Clear all callbacks
   */
  clearCallbacks(): void {
    this.callbacks.clear();
  }
}

/**
 * Async generator wrapper for streaming inference
 */
export class StreamingGenerator {
  private controller: StreamingController;
  private queue: TokenGenerationEvent[] = [];
  private resolveNext: ((value: IteratorResult<TokenGenerationEvent>) => void) | null = null;
  private isActive: boolean = false;

  constructor() {
    this.controller = new StreamingController();
    
    // Set up internal callback to queue tokens
    this.controller.onToken((event) => {
      this.enqueueToken(event);
    });
  }

  /**
   * Start the generator
   */
  start(): void {
    this.isActive = true;
  }

  /**
   * Stop the generator
   */
  stop(): void {
    this.isActive = false;
    
    // Resolve any pending next() call
    if (this.resolveNext) {
      this.resolveNext({ done: true, value: undefined });
      this.resolveNext = null;
    }
  }

  /**
   * Get the streaming controller
   */
  getController(): StreamingController {
    return this.controller;
  }

  /**
   * Enqueue a token event
   */
  private enqueueToken(event: TokenGenerationEvent): void {
    if (this.resolveNext) {
      // Someone is waiting for the next token
      this.resolveNext({ done: false, value: event });
      this.resolveNext = null;
    } else {
      // Queue the token for later
      this.queue.push(event);
    }

    // If this is the completion event, stop the generator
    if (event.isComplete) {
      this.stop();
    }
  }

  /**
   * Create an async iterator for token generation
   */
  async *stream(): AsyncGenerator<TokenGenerationEvent, void, unknown> {
    this.start();

    while (this.isActive || this.queue.length > 0) {
      // If we have queued tokens, yield them first
      if (this.queue.length > 0) {
        const event = this.queue.shift()!;
        yield event;
        
        if (event.isComplete) {
          return;
        }
        continue;
      }

      // Wait for the next token
      const result = await new Promise<IteratorResult<TokenGenerationEvent>>((resolve) => {
        this.resolveNext = resolve;
      });

      if (result.done) {
        return;
      }

      yield result.value;
      
      if (result.value.isComplete) {
        return;
      }
    }
  }

  /**
   * Reset the generator for reuse
   */
  reset(): void {
    this.queue = [];
    this.resolveNext = null;
    this.isActive = false;
    this.controller.reset();
  }
}

/**
 * Create a streaming generator
 */
export function createStreamingGenerator(): StreamingGenerator {
  return new StreamingGenerator();
}

/**
 * Helper to collect all tokens from a stream
 */
export async function collectStream(
  generator: AsyncGenerator<TokenGenerationEvent, void, unknown>
): Promise<string> {
  const tokens: string[] = [];
  
  for await (const event of generator) {
    tokens.push(event.token);
  }
  
  return tokens.join('');
}

/**
 * Helper to create a simple callback-based streaming interface
 */
export function createCallbackStream(
  onToken: (token: string, position: number) => void,
  onComplete?: () => void
): StreamingController {
  const controller = new StreamingController();
  
  controller.onToken((event) => {
    if (event.isComplete) {
      if (onComplete) {
        onComplete();
      }
    } else {
      onToken(event.token, event.position);
    }
  });
  
  return controller;
}
