/**
 * Chat Template Processing
 * Formats chat messages for different model types
 */

import type { ChatMessage } from '../types.js';

/**
 * Supported chat template types
 */
export type ChatTemplateType = 
  | 'chatml'
  | 'llama2'
  | 'llama3'
  | 'vicuna'
  | 'alpaca'
  | 'mistral'
  | 'generic';

/**
 * Chat template interface
 */
export interface ChatTemplate {
  name: ChatTemplateType;
  formatMessages(messages: ChatMessage[]): string;
  formatSystemPrompt(content: string): string;
  formatUserMessage(content: string): string;
  formatAssistantMessage(content: string): string;
}

/**
 * ChatML template (used by GPT-4, many open models)
 * Format: <|im_start|>role\ncontent<|im_end|>
 */
class ChatMLTemplate implements ChatTemplate {
  name: ChatTemplateType = 'chatml';

  formatMessages(messages: ChatMessage[]): string {
    return messages
      .map(msg => this.formatMessage(msg))
      .join('\n') + '\n<|im_start|>assistant\n';
  }

  formatSystemPrompt(content: string): string {
    return `<|im_start|>system\n${content}<|im_end|>`;
  }

  formatUserMessage(content: string): string {
    return `<|im_start|>user\n${content}<|im_end|>`;
  }

  formatAssistantMessage(content: string): string {
    return `<|im_start|>assistant\n${content}<|im_end|>`;
  }

  private formatMessage(message: ChatMessage): string {
    switch (message.role) {
      case 'system':
        return this.formatSystemPrompt(message.content);
      case 'user':
        return this.formatUserMessage(message.content);
      case 'assistant':
        return this.formatAssistantMessage(message.content);
      default:
        throw new Error(`Unknown message role: ${message.role}`);
    }
  }
}

/**
 * Llama 2 template
 * Format: [INST] <<SYS>>\nsystem\n<</SYS>>\n\nuser [/INST] assistant
 */
class Llama2Template implements ChatTemplate {
  name: ChatTemplateType = 'llama2';

  formatMessages(messages: ChatMessage[]): string {
    // Extract system message if present
    const systemMessage = messages.find(m => m.role === 'system');
    const conversationMessages = messages.filter(m => m.role !== 'system');

    let prompt = '';
    let isFirstUser = true;

    for (let i = 0; i < conversationMessages.length; i++) {
      const message = conversationMessages[i];

      if (message.role === 'user') {
        if (isFirstUser && systemMessage) {
          // Include system message with first user message
          prompt += `[INST] <<SYS>>\n${systemMessage.content}\n<</SYS>>\n\n${message.content} [/INST] `;
          isFirstUser = false;
        } else {
          prompt += `[INST] ${message.content} [/INST] `;
        }
      } else if (message.role === 'assistant') {
        prompt += `${message.content} `;
      }
    }

    return prompt;
  }

  formatSystemPrompt(content: string): string {
    return `<<SYS>>\n${content}\n<</SYS>>`;
  }

  formatUserMessage(content: string): string {
    return `[INST] ${content} [/INST]`;
  }

  formatAssistantMessage(content: string): string {
    return content;
  }
}

/**
 * Llama 3 template
 * Format: <|start_header_id|>role<|end_header_id|>\n\ncontent<|eot_id|>
 */
class Llama3Template implements ChatTemplate {
  name: ChatTemplateType = 'llama3';

  formatMessages(messages: ChatMessage[]): string {
    let prompt = '<|begin_of_text|>';
    
    for (const message of messages) {
      prompt += this.formatMessage(message);
    }
    
    // Add assistant header to prompt for response
    prompt += '<|start_header_id|>assistant<|end_header_id|>\n\n';
    
    return prompt;
  }

  formatSystemPrompt(content: string): string {
    return `<|start_header_id|>system<|end_header_id|>\n\n${content}<|eot_id|>`;
  }

  formatUserMessage(content: string): string {
    return `<|start_header_id|>user<|end_header_id|>\n\n${content}<|eot_id|>`;
  }

  formatAssistantMessage(content: string): string {
    return `<|start_header_id|>assistant<|end_header_id|>\n\n${content}<|eot_id|>`;
  }

  private formatMessage(message: ChatMessage): string {
    switch (message.role) {
      case 'system':
        return this.formatSystemPrompt(message.content);
      case 'user':
        return this.formatUserMessage(message.content);
      case 'assistant':
        return this.formatAssistantMessage(message.content);
      default:
        throw new Error(`Unknown message role: ${message.role}`);
    }
  }
}

/**
 * Vicuna template
 * Format: SYSTEM: system\nUSER: user\nASSISTANT: assistant
 */
class VicunaTemplate implements ChatTemplate {
  name: ChatTemplateType = 'vicuna';

  formatMessages(messages: ChatMessage[]): string {
    return messages
      .map(msg => this.formatMessage(msg))
      .join('\n') + '\nASSISTANT:';
  }

  formatSystemPrompt(content: string): string {
    return `SYSTEM: ${content}`;
  }

  formatUserMessage(content: string): string {
    return `USER: ${content}`;
  }

  formatAssistantMessage(content: string): string {
    return `ASSISTANT: ${content}`;
  }

  private formatMessage(message: ChatMessage): string {
    switch (message.role) {
      case 'system':
        return this.formatSystemPrompt(message.content);
      case 'user':
        return this.formatUserMessage(message.content);
      case 'assistant':
        return this.formatAssistantMessage(message.content);
      default:
        throw new Error(`Unknown message role: ${message.role}`);
    }
  }
}

/**
 * Alpaca template
 * Format: ### Instruction:\nuser\n\n### Response:\nassistant
 */
class AlpacaTemplate implements ChatTemplate {
  name: ChatTemplateType = 'alpaca';

  formatMessages(messages: ChatMessage[]): string {
    // Extract system message if present
    const systemMessage = messages.find(m => m.role === 'system');
    const conversationMessages = messages.filter(m => m.role !== 'system');

    let prompt = '';

    if (systemMessage) {
      prompt += `${systemMessage.content}\n\n`;
    }

    for (const message of conversationMessages) {
      if (message.role === 'user') {
        prompt += `### Instruction:\n${message.content}\n\n`;
      } else if (message.role === 'assistant') {
        prompt += `### Response:\n${message.content}\n\n`;
      }
    }

    prompt += '### Response:\n';

    return prompt;
  }

  formatSystemPrompt(content: string): string {
    return content;
  }

  formatUserMessage(content: string): string {
    return `### Instruction:\n${content}`;
  }

  formatAssistantMessage(content: string): string {
    return `### Response:\n${content}`;
  }
}

/**
 * Mistral template (similar to Llama 2 but slightly different)
 * Format: [INST] user [/INST] assistant
 */
class MistralTemplate implements ChatTemplate {
  name: ChatTemplateType = 'mistral';

  formatMessages(messages: ChatMessage[]): string {
    let prompt = '';
    
    for (let i = 0; i < messages.length; i++) {
      const message = messages[i];

      if (message.role === 'system') {
        // System messages are typically prepended to the first user message
        continue;
      } else if (message.role === 'user') {
        const systemMessage = messages.find(m => m.role === 'system');
        const content = systemMessage && i === 0
          ? `${systemMessage.content}\n\n${message.content}`
          : message.content;
        prompt += `[INST] ${content} [/INST]`;
      } else if (message.role === 'assistant') {
        prompt += ` ${message.content}</s>`;
      }
    }

    return prompt;
  }

  formatSystemPrompt(content: string): string {
    return content;
  }

  formatUserMessage(content: string): string {
    return `[INST] ${content} [/INST]`;
  }

  formatAssistantMessage(content: string): string {
    return `${content}</s>`;
  }
}

/**
 * Generic template (simple format)
 * Format: System: system\nUser: user\nAssistant: assistant
 */
class GenericTemplate implements ChatTemplate {
  name: ChatTemplateType = 'generic';

  formatMessages(messages: ChatMessage[]): string {
    return messages
      .map(msg => this.formatMessage(msg))
      .join('\n\n') + '\n\nAssistant:';
  }

  formatSystemPrompt(content: string): string {
    return `System: ${content}`;
  }

  formatUserMessage(content: string): string {
    return `User: ${content}`;
  }

  formatAssistantMessage(content: string): string {
    return `Assistant: ${content}`;
  }

  private formatMessage(message: ChatMessage): string {
    switch (message.role) {
      case 'system':
        return this.formatSystemPrompt(message.content);
      case 'user':
        return this.formatUserMessage(message.content);
      case 'assistant':
        return this.formatAssistantMessage(message.content);
      default:
        throw new Error(`Unknown message role: ${message.role}`);
    }
  }
}

/**
 * Template registry
 */
const TEMPLATES: Record<ChatTemplateType, ChatTemplate> = {
  chatml: new ChatMLTemplate(),
  llama2: new Llama2Template(),
  llama3: new Llama3Template(),
  vicuna: new VicunaTemplate(),
  alpaca: new AlpacaTemplate(),
  mistral: new MistralTemplate(),
  generic: new GenericTemplate(),
};

/**
 * Gets a chat template by type
 */
export function getChatTemplate(type: ChatTemplateType): ChatTemplate {
  const template = TEMPLATES[type];
  if (!template) {
    throw new Error(`Unknown chat template type: ${type}`);
  }
  return template;
}

/**
 * Detects the appropriate chat template for a model name
 */
export function detectChatTemplate(modelName: string): ChatTemplateType {
  const lowerName = modelName.toLowerCase();

  if (lowerName.includes('llama-3') || lowerName.includes('llama3')) {
    return 'llama3';
  }
  if (lowerName.includes('llama-2') || lowerName.includes('llama2')) {
    return 'llama2';
  }
  if (lowerName.includes('mistral')) {
    return 'mistral';
  }
  if (lowerName.includes('vicuna')) {
    return 'vicuna';
  }
  if (lowerName.includes('alpaca')) {
    return 'alpaca';
  }
  if (lowerName.includes('chatml') || lowerName.includes('gpt')) {
    return 'chatml';
  }

  // Default to generic template
  return 'generic';
}

/**
 * Formats chat messages using the appropriate template
 */
export function formatChatMessages(
  messages: ChatMessage[],
  templateType?: ChatTemplateType,
  modelName?: string
): string {
  // Detect template if not specified
  const type = templateType || (modelName ? detectChatTemplate(modelName) : 'generic');
  
  const template = getChatTemplate(type);
  return template.formatMessages(messages);
}

/**
 * Injects a system prompt into a message array
 */
export function injectSystemPrompt(
  messages: ChatMessage[],
  systemPrompt: string
): ChatMessage[] {
  // Check if there's already a system message
  const hasSystemMessage = messages.some(m => m.role === 'system');

  if (hasSystemMessage) {
    // Replace existing system message
    return messages.map(m =>
      m.role === 'system'
        ? { role: 'system', content: systemPrompt }
        : m
    );
  } else {
    // Add system message at the beginning
    return [
      { role: 'system', content: systemPrompt },
      ...messages,
    ];
  }
}
