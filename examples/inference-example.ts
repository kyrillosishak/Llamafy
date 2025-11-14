/**
 * Inference Engine Example
 * Demonstrates how to use the inference engine for chat and text generation
 */

import {
  CacheManager,
  RegistryManager,
  ModelDownloader,
  InferenceEngine,
  InferencePipeline,
} from '../src/index.js';

async function main() {
  // Initialize components
  const cacheManager = new CacheManager();
  const registryManager = new RegistryManager('https://models.example.com');
  const downloader = new ModelDownloader();

  // Create inference engine
  const engine = new InferenceEngine(
    cacheManager,
    registryManager,
    downloader
  );

  // Create inference pipeline with default parameters
  const pipeline = new InferencePipeline(engine, {
    temperature: 0.7,
    topP: 0.9,
    topK: 40,
    maxTokens: 512,
  });

  // Example 1: Chat completion
  console.log('Example 1: Chat Completion');
  try {
    const chatResponse = await pipeline.chat({
      model: 'llama-2-7b-chat-q4',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful AI assistant.',
        },
        {
          role: 'user',
          content: 'What is the capital of France?',
        },
      ],
      stream: true,
      onProgress: (event) => {
        console.log(`Progress: ${event.stage} - ${event.progress}%`);
      },
      onToken: (event) => {
        if (!event.isComplete) {
          process.stdout.write(event.token);
        }
      },
    });

    console.log('\n\nResponse:', chatResponse.message.content);
    console.log('Tokens:', chatResponse.usage);
    console.log('Performance:', chatResponse.performance);
  } catch (error) {
    console.error('Chat error:', error);
  }

  // Example 2: Text generation
  console.log('\n\nExample 2: Text Generation');
  try {
    const generateResponse = await pipeline.generate({
      model: 'llama-2-7b-chat-q4',
      prompt: 'Once upon a time in a distant galaxy,',
      temperature: 0.8,
      maxTokens: 256,
      stream: false,
      onProgress: (event) => {
        console.log(`Progress: ${event.stage} - ${event.progress}%`);
      },
    });

    console.log('Generated text:', generateResponse.text);
    console.log('Tokens:', generateResponse.usage);
    console.log('Performance:', generateResponse.performance);
  } catch (error) {
    console.error('Generation error:', error);
  }

  // Example 3: Using different chat templates
  console.log('\n\nExample 3: Custom Chat Template');
  pipeline.setChatTemplate('chatml');
  
  try {
    const response = await pipeline.chat({
      model: 'gpt-style-model',
      messages: [
        { role: 'user', content: 'Hello!' },
      ],
    });

    console.log('Response:', response.message.content);
  } catch (error) {
    console.error('Template error:', error);
  }

  // Cleanup
  await engine.destroy();
}

// Run the example
main().catch(console.error);
