/**
 * Example: Using the WebAssembly Bridge Interface
 * 
 * This example demonstrates how to use the WasmBridge to:
 * 1. Load a WASM module
 * 2. Load a model from an ArrayBuffer
 * 3. Run inference with streaming tokens
 * 4. Monitor memory usage
 * 5. Clean up resources
 */

import { createWasmLoader, WasmBridge } from '../src/wasm/index.js';

async function main() {
  console.log('=== WebAssembly Bridge Example ===\n');

  // Step 1: Initialize and load WASM module
  console.log('1. Loading WASM module...');
  const loader = await createWasmLoader();
  
  console.log('   Capabilities:');
  console.log(loader.getCapabilityReport());
  console.log();

  const wasmModule = await loader.loadModule();
  console.log('   ✓ WASM module loaded');
  console.log('   Build info:', loader.getBuildInfo());
  console.log();

  // Step 2: Create bridge
  console.log('2. Creating WebAssembly bridge...');
  const bridge = new WasmBridge(wasmModule);
  console.log('   ✓ Bridge created');
  console.log();

  // Step 3: Load a model (simulated - in real usage, this would be actual model data)
  console.log('3. Loading model...');
  console.log('   Note: This example uses simulated model data');
  console.log('   In production, load actual GGUF model from cache or download');
  
  try {
    // In a real application, you would load the model like this:
    // const modelData = await cacheManager.getModel('llama-2-7b-chat-q4');
    // await bridge.loadModel(modelData, { contextLength: 2048, threads: 4 });
    
    console.log('   (Skipping actual model load in this example)');
    console.log();

    // Step 4: Memory usage
    console.log('4. Memory usage:');
    const memStats = bridge.getMemoryStats();
    console.log(`   Total allocated: ${(memStats.totalAllocated / 1024 / 1024).toFixed(2)} MB`);
    console.log(`   Active allocations: ${memStats.activeAllocations}`);
    console.log(`   Peak usage: ${(memStats.peakUsage / 1024 / 1024).toFixed(2)} MB`);
    console.log(`   Model memory: ${(memStats.modelMemory / 1024 / 1024).toFixed(2)} MB`);
    console.log();

    // Step 5: Inference with callbacks (would work with loaded model)
    console.log('5. Inference with callbacks:');
    console.log('   Example callback-based streaming:');
    console.log('   ```typescript');
    console.log('   const result = await bridge.inference(');
    console.log('     "Hello, how are you?",');
    console.log('     {');
    console.log('       temperature: 0.7,');
    console.log('       topP: 0.9,');
    console.log('       topK: 40,');
    console.log('       repeatPenalty: 1.1,');
    console.log('       maxTokens: 100');
    console.log('     },');
    console.log('     (token, position, isComplete) => {');
    console.log('       if (!isComplete) {');
    console.log('         process.stdout.write(token);');
    console.log('       }');
    console.log('     }');
    console.log('   );');
    console.log('   ```');
    console.log();

    // Step 6: Inference with async generator
    console.log('6. Inference with async generator:');
    console.log('   Example streaming with async iteration:');
    console.log('   ```typescript');
    console.log('   for await (const event of bridge.inferenceStream(prompt, params)) {');
    console.log('     console.log(`Token ${event.position}: ${event.token}`);');
    console.log('     if (event.isComplete) {');
    console.log('       console.log("Generation complete!");');
    console.log('     }');
    console.log('   }');
    console.log('   ```');
    console.log();

    // Step 7: Simple generation
    console.log('7. Simple generation (non-streaming):');
    console.log('   Example collecting all tokens:');
    console.log('   ```typescript');
    console.log('   const result = await bridge.generate(prompt, params);');
    console.log('   console.log(`Generated: ${result.text}`);');
    console.log('   console.log(`Token count: ${result.tokenCount}`);');
    console.log('   ```');
    console.log();

  } catch (error) {
    console.error('Error:', error);
  }

  // Step 8: Cleanup
  console.log('8. Cleanup:');
  console.log('   Unloading model and freeing resources...');
  await bridge.unloadModel();
  bridge.destroy();
  loader.unload();
  console.log('   ✓ Cleanup complete');
  console.log();

  console.log('=== Example Complete ===');
}

// Run the example
main().catch(console.error);
