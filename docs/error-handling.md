# Error Handling Guide

The Browser ML Inference Framework provides comprehensive error handling with detailed error information, recovery suggestions, and automatic retry capabilities.

## Error Classes

All errors in the framework extend the base `MLError` class, which provides:

- **Error Code**: A specific error code for programmatic handling
- **Error Category**: The category of error (network, storage, model, inference, browser)
- **Recoverable Flag**: Whether the error can be recovered from
- **Retryable Flag**: Whether the operation can be retried
- **Details**: Additional context about the error
- **Recovery Suggestions**: User-friendly suggestions for resolving the error

### Available Error Classes

```typescript
import {
  MLError,           // Base error class
  NetworkError,      // Network-related errors
  StorageError,      // Storage/quota errors
  ModelError,        // Model-related errors
  InferenceError,    // Inference execution errors
  BrowserError,      // Browser compatibility errors
  ErrorFactory,      // Factory for creating common errors
  isMLError,         // Type guard
  wrapError,         // Wraps unknown errors
} from 'browser-ml-inference';
```

## Error Codes

```typescript
type ErrorCode =
  | 'NETWORK_ERROR'              // Network request failed
  | 'STORAGE_QUOTA_EXCEEDED'     // Storage quota exceeded
  | 'MODEL_NOT_FOUND'            // Model not found in registry
  | 'INVALID_MODEL_FORMAT'       // Invalid model format
  | 'CHECKSUM_MISMATCH'          // Model checksum mismatch
  | 'OUT_OF_MEMORY'              // Out of memory
  | 'BROWSER_UNSUPPORTED'        // Browser not supported
  | 'INFERENCE_FAILED';          // Inference execution failed
```

## Error Categories

```typescript
type ErrorCategory = 
  | 'network'    // Network-related errors
  | 'storage'    // Storage-related errors
  | 'model'      // Model-related errors
  | 'inference'  // Inference-related errors
  | 'browser';   // Browser compatibility errors
```

## Handling Errors

### Basic Error Handling

```typescript
import { createEngine, isMLError } from 'browser-ml-inference';

try {
  const engine = await createEngine({
    modelServerUrl: 'https://models.example.com',
  });

  const response = await engine.chat({
    model: 'llama-2-7b-chat',
    messages: [{ role: 'user', content: 'Hello!' }],
  });
} catch (error) {
  if (isMLError(error)) {
    console.error('Error Code:', error.code);
    console.error('Category:', error.category);
    console.error('Message:', error.message);
    console.error('Recoverable:', error.recoverable);
    console.error('Retryable:', error.retryable);
    
    // Get user-friendly suggestions
    const suggestions = error.getRecoverySuggestions();
    console.log('Suggestions:', suggestions);
  } else {
    console.error('Unknown error:', error);
  }
}
```

### Handling Specific Error Types

```typescript
import {
  NetworkError,
  StorageError,
  ModelError,
  InferenceError,
  BrowserError,
} from 'browser-ml-inference';

try {
  // Your code here
} catch (error) {
  if (error instanceof NetworkError) {
    // Handle network errors
    if (error.retryable) {
      console.log('Network error - will retry automatically');
    }
  } else if (error instanceof StorageError) {
    // Handle storage errors
    if (error.code === 'STORAGE_QUOTA_EXCEEDED') {
      // Clear some cached models
      await engine.clearCache();
    }
  } else if (error instanceof ModelError) {
    // Handle model errors
    if (error.code === 'CHECKSUM_MISMATCH') {
      console.log('Model corrupted - will re-download');
    }
  } else if (error instanceof InferenceError) {
    // Handle inference errors
    if (error.code === 'OUT_OF_MEMORY') {
      console.log('Out of memory - try a smaller model');
    }
  } else if (error instanceof BrowserError) {
    // Handle browser compatibility errors
    console.log('Browser not supported');
  }
}
```

### Using Error Events

The framework emits error events that you can listen to:

```typescript
const engine = await createEngine({
  modelServerUrl: 'https://models.example.com',
});

engine.on('error', (errorEvent) => {
  console.error('Error occurred:', {
    code: errorEvent.code,
    category: errorEvent.category,
    message: errorEvent.message,
    recoverable: errorEvent.recoverable,
    retryable: errorEvent.retryable,
    details: errorEvent.details,
  });
  
  // Show user-friendly message
  if (errorEvent.retrySuggestion) {
    console.log('Suggestion:', errorEvent.retrySuggestion);
  }
});
```

## Common Error Scenarios

### Network Errors

Network errors occur when downloading models or fetching the registry:

```typescript
try {
  await engine.refreshRegistry();
} catch (error) {
  if (error instanceof NetworkError) {
    // The framework automatically retries with exponential backoff
    // Falls back to cached registry if available
    console.log('Using cached registry due to network error');
  }
}
```

**Automatic Handling:**
- Retries up to 3 times with exponential backoff
- Falls back to cached registry on failure
- Timeout after 30 seconds per attempt

### Storage Quota Exceeded

Storage errors occur when there's not enough space to cache models:

```typescript
try {
  await engine.chat({
    model: 'large-model',
    messages: [{ role: 'user', content: 'Hello!' }],
  });
} catch (error) {
  if (error instanceof StorageError && error.code === 'STORAGE_QUOTA_EXCEEDED') {
    // Get cache info
    const cacheInfo = await engine.getCacheInfo();
    console.log('Cache usage:', cacheInfo.totalSizeBytes, '/', cacheInfo.quotaBytes);
    
    // Clear some models
    await engine.deleteModel('old-model');
    
    // Retry
    await engine.chat({
      model: 'large-model',
      messages: [{ role: 'user', content: 'Hello!' }],
    });
  }
}
```

**Automatic Handling:**
- LRU eviction of cached models when quota is exceeded
- Clear error messages with storage statistics

### Model Not Found

Model errors occur when a requested model doesn't exist:

```typescript
try {
  await engine.chat({
    model: 'non-existent-model',
    messages: [{ role: 'user', content: 'Hello!' }],
  });
} catch (error) {
  if (error instanceof ModelError && error.code === 'MODEL_NOT_FOUND') {
    // List available models
    const models = await engine.listModels();
    console.log('Available models:', models.map(m => m.name));
  }
}
```

### Checksum Mismatch

Checksum errors occur when a downloaded model is corrupted:

```typescript
// The framework automatically handles this:
// 1. Detects checksum mismatch
// 2. Deletes corrupted model
// 3. Re-downloads automatically
// 4. Verifies checksum again

// You can listen for the retry:
engine.on('error', (errorEvent) => {
  if (errorEvent.code === 'CHECKSUM_MISMATCH') {
    console.log('Model corrupted, re-downloading...');
  }
});
```

### Out of Memory

Memory errors occur when loading large models:

```typescript
try {
  await engine.chat({
    model: 'very-large-model',
    messages: [{ role: 'user', content: 'Hello!' }],
  });
} catch (error) {
  if (error instanceof InferenceError && error.code === 'OUT_OF_MEMORY') {
    console.log('Model too large for available memory');
    console.log('Try using a quantized model (Q4, Q5) instead');
    
    // Use a smaller model
    await engine.chat({
      model: 'small-model-q4',
      messages: [{ role: 'user', content: 'Hello!' }],
    });
  }
}
```

### Context Length Exceeded

Context length errors occur when the prompt is too long:

```typescript
try {
  await engine.chat({
    model: 'llama-2-7b-chat',
    messages: [
      { role: 'user', content: 'Very long prompt...' }
    ],
    maxTokens: 2000,
  });
} catch (error) {
  if (error instanceof InferenceError && 
      error.details?.reason === 'context_length_exceeded') {
    console.log('Prompt too long for model context');
    console.log('Prompt tokens:', error.details.promptTokens);
    console.log('Max tokens:', error.details.maxTokens);
    
    // Reduce prompt or maxTokens
    await engine.chat({
      model: 'llama-2-7b-chat',
      messages: [
        { role: 'user', content: 'Shorter prompt' }
      ],
      maxTokens: 512,
    });
  }
}
```

### Invalid Parameters

Parameter validation errors occur when invalid inference parameters are provided:

```typescript
try {
  await engine.chat({
    model: 'llama-2-7b-chat',
    messages: [{ role: 'user', content: 'Hello!' }],
    temperature: 5.0, // Invalid: must be between 0 and 2
  });
} catch (error) {
  if (error instanceof InferenceError && 
      error.details?.reason === 'invalid_parameters') {
    console.log('Invalid parameters:', error.details.parameters);
    
    // Use valid parameters
    await engine.chat({
      model: 'llama-2-7b-chat',
      messages: [{ role: 'user', content: 'Hello!' }],
      temperature: 0.7, // Valid
    });
  }
}
```

### Browser Not Supported

Browser compatibility errors occur when required features are missing:

```typescript
try {
  const engine = await createEngine({
    modelServerUrl: 'https://models.example.com',
  });
} catch (error) {
  if (error instanceof BrowserError) {
    console.log('Browser not supported');
    console.log('Missing features:', error.details?.missingFeatures);
    console.log('Please update your browser or use a modern browser');
  }
}
```

## Error Factory

The `ErrorFactory` provides convenient methods for creating common errors:

```typescript
import { ErrorFactory } from 'browser-ml-inference';

// Network errors
const networkError = ErrorFactory.fromFetchError(error, url);
const httpError = ErrorFactory.fromHttpError(404, 'Not Found', url);

// Storage errors
const quotaError = ErrorFactory.storageQuotaExceeded(requiredBytes, availableBytes);

// Model errors
const notFoundError = ErrorFactory.modelNotFound('model-name');
const formatError = ErrorFactory.invalidModelFormat('model-name', 'reason');
const checksumError = ErrorFactory.checksumMismatch('model-name', expected, actual);

// Inference errors
const memoryError = ErrorFactory.outOfMemory('model-name', requiredMB);
const contextError = ErrorFactory.contextLengthExceeded(promptTokens, maxTokens);
const paramError = ErrorFactory.invalidParameters('message', params);

// Browser errors
const browserError = ErrorFactory.browserUnsupported(['WebAssembly', 'IndexedDB']);
```

## Best Practices

1. **Always check error types**: Use `isMLError()` or `instanceof` to check error types
2. **Handle recoverable errors**: Check the `recoverable` flag and provide recovery options
3. **Listen to error events**: Use the event system to monitor errors across the application
4. **Show user-friendly messages**: Use `getRecoverySuggestions()` to provide helpful guidance
5. **Log error details**: Include error details in logs for debugging
6. **Handle retryable errors**: The framework automatically retries, but you can implement additional retry logic
7. **Monitor storage**: Regularly check cache info to prevent quota errors
8. **Validate parameters**: Validate inference parameters before making requests

## Error Recovery Strategies

### Automatic Recovery

The framework automatically handles many error scenarios:

- **Network errors**: Automatic retry with exponential backoff
- **Checksum mismatches**: Automatic re-download
- **Storage quota**: Automatic LRU eviction
- **Registry failures**: Fallback to cached registry

### Manual Recovery

For errors that require user intervention:

```typescript
async function handleError(error: unknown, engine: MLEngine) {
  if (!isMLError(error)) {
    console.error('Unknown error:', error);
    return;
  }

  switch (error.code) {
    case 'STORAGE_QUOTA_EXCEEDED':
      // Show UI to let user clear cache
      const cacheInfo = await engine.getCacheInfo();
      showCacheManagementUI(cacheInfo);
      break;

    case 'OUT_OF_MEMORY':
      // Suggest smaller model
      const models = await engine.listModels();
      const smallerModels = models.filter(m => 
        m.quantization === 'Q4_0' || m.quantization === 'Q5_0'
      );
      showModelSelectionUI(smallerModels);
      break;

    case 'BROWSER_UNSUPPORTED':
      // Show browser upgrade message
      showBrowserUpgradeMessage(error.details?.missingFeatures);
      break;

    case 'MODEL_NOT_FOUND':
      // Show available models
      const availableModels = await engine.listModels();
      showModelListUI(availableModels);
      break;

    default:
      // Show generic error message
      showErrorMessage(error.getUserMessage());
  }
}
```

## Debugging

Enable detailed error logging:

```typescript
engine.on('error', (errorEvent) => {
  console.group('Error Details');
  console.log('Code:', errorEvent.code);
  console.log('Category:', errorEvent.category);
  console.log('Message:', errorEvent.message);
  console.log('Recoverable:', errorEvent.recoverable);
  console.log('Retryable:', errorEvent.retryable);
  console.log('Details:', errorEvent.details);
  console.log('Stack:', errorEvent.error?.stack);
  console.groupEnd();
});
```

## TypeScript Support

All error classes are fully typed:

```typescript
import type { MLError, ErrorCode, ErrorCategory } from 'browser-ml-inference';

function handleMLError(error: MLError) {
  const code: ErrorCode = error.code;
  const category: ErrorCategory = error.category;
  const recoverable: boolean = error.recoverable;
  const retryable: boolean = error.retryable;
  const details: Record<string, any> | undefined = error.details;
}
```
