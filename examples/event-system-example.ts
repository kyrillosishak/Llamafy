/**
 * Event System Example
 * Demonstrates how to use the event system for monitoring ML operations
 */

import { 
  EventEmitter,
  type ErrorEvent,
  type ModelDownloadProgressEvent,
  type ModelLoadedEvent,
  type InferenceStartEvent,
  type InferenceEndEvent,
  type RegistryUpdatedEvent,
} from '../src/index.js';

// Create an event emitter instance
const eventEmitter = new EventEmitter();

// Listen for registry updates
eventEmitter.on('registry-updated', (event: RegistryUpdatedEvent) => {
  console.log(`Registry updated: ${event.modelCount} models available (version ${event.version})`);
});

// Listen for model download progress
eventEmitter.on('model-download-progress', (event: ModelDownloadProgressEvent) => {
  console.log(
    `Downloading ${event.modelName}: ${event.progress.toFixed(1)}% ` +
    `(${(event.bytesTransferred! / 1024 / 1024).toFixed(2)} MB / ` +
    `${(event.totalBytes! / 1024 / 1024).toFixed(2)} MB)`
  );
  
  if (event.estimatedTimeRemainingMs) {
    const seconds = Math.ceil(event.estimatedTimeRemainingMs / 1000);
    console.log(`  Estimated time remaining: ${seconds}s`);
  }
});

// Listen for model loaded events
eventEmitter.on('model-loaded', (event: ModelLoadedEvent) => {
  console.log(
    `Model ${event.modelName} loaded successfully ` +
    `(${(event.memoryUsage / 1024 / 1024).toFixed(2)} MB, ` +
    `${event.loadTimeMs.toFixed(0)}ms)`
  );
});

// Listen for inference start
eventEmitter.on('inference-start', (event: InferenceStartEvent) => {
  console.log(`Starting inference with ${event.modelName} (prompt: ${event.promptLength} tokens)`);
});

// Listen for inference end
eventEmitter.on('inference-end', (event: InferenceEndEvent) => {
  console.log(
    `Inference completed: ${event.tokensGenerated} tokens generated ` +
    `(${event.tokensPerSecond.toFixed(2)} tokens/sec, ${event.totalTimeMs.toFixed(0)}ms)`
  );
});

// Listen for errors
eventEmitter.on('error', (event: ErrorEvent) => {
  console.error(`Error [${event.code}]: ${event.message}`);
  
  if (event.retryable && event.retrySuggestion) {
    console.log(`  Retry suggestion: ${event.retrySuggestion}`);
  }
  
  if (event.details) {
    console.log('  Details:', event.details);
  }
});

// Example: Using once() for one-time listeners
eventEmitter.once('model-loaded', (event: ModelLoadedEvent) => {
  console.log('First model loaded! This listener will only fire once.');
});

// Example: Removing listeners
const progressHandler = (event: ModelDownloadProgressEvent) => {
  console.log(`Progress: ${event.progress}%`);
};

eventEmitter.on('model-download-progress', progressHandler);

// Later, remove the listener
setTimeout(() => {
  eventEmitter.off('model-download-progress', progressHandler);
  console.log('Progress handler removed');
}, 5000);

// Example: Get listener count
console.log(`Number of error listeners: ${eventEmitter.listenerCount('error')}`);

// Example: Get all event names with listeners
console.log('Events with listeners:', eventEmitter.eventNames());

// Example: Remove all listeners for a specific event
// eventEmitter.removeAllListeners('error');

// Example: Remove all listeners for all events
// eventEmitter.removeAllListeners();

export { eventEmitter };
