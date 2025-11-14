/**
 * Inference Parameter Handling
 * Validates and manages inference parameters with defaults
 */

import type { InferenceParams } from '../wasm/bridge.js';
import { ErrorFactory } from '../errors/index.js';

/**
 * User-facing inference options
 */
export interface InferenceOptions {
  temperature?: number;
  topP?: number;
  topK?: number;
  maxTokens?: number;
  repeatPenalty?: number;
}

/**
 * Default inference parameter values
 */
export const DEFAULT_PARAMETERS: Required<InferenceOptions> = {
  temperature: 0.7,
  topP: 0.9,
  topK: 40,
  maxTokens: 512,
  repeatPenalty: 1.1,
};

/**
 * Parameter validation constraints
 */
const PARAMETER_CONSTRAINTS = {
  temperature: { min: 0.0, max: 2.0 },
  topP: { min: 0.0, max: 1.0 },
  topK: { min: 1, max: 100 },
  maxTokens: { min: 1, max: 4096 },
  repeatPenalty: { min: 0.0, max: 2.0 },
};

/**
 * Validation error for invalid parameters
 * @deprecated Use ErrorFactory.invalidParameters instead
 */
export class ParameterValidationError extends Error {
  constructor(
    public parameterName: string,
    public value: number,
    public constraint: { min: number; max: number }
  ) {
    super(
      `Invalid value for ${parameterName}: ${value}. Must be between ${constraint.min} and ${constraint.max}`
    );
    this.name = 'ParameterValidationError';
  }
}

/**
 * Validates a single parameter value
 */
function validateParameter(
  name: keyof InferenceOptions,
  value: number
): void {
  const constraint = PARAMETER_CONSTRAINTS[name];
  
  if (value < constraint.min || value > constraint.max) {
    throw ErrorFactory.invalidParameters(
      `Invalid value for ${name}: ${value}. Must be between ${constraint.min} and ${constraint.max}`,
      { [name]: value, constraint }
    );
  }

  // Additional validation for specific parameters
  if (name === 'topK' && !Number.isInteger(value)) {
    throw ErrorFactory.invalidParameters(
      `${name} must be an integer`,
      { [name]: value }
    );
  }

  if (name === 'maxTokens' && !Number.isInteger(value)) {
    throw ErrorFactory.invalidParameters(
      `${name} must be an integer`,
      { [name]: value }
    );
  }
}

/**
 * Validates all inference options
 */
export function validateInferenceOptions(options: InferenceOptions): void {
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined) {
      validateParameter(key as keyof InferenceOptions, value);
    }
  }
}

/**
 * Merges user options with defaults
 */
export function mergeWithDefaults(
  options: InferenceOptions = {}
): Required<InferenceOptions> {
  return {
    temperature: options.temperature ?? DEFAULT_PARAMETERS.temperature,
    topP: options.topP ?? DEFAULT_PARAMETERS.topP,
    topK: options.topK ?? DEFAULT_PARAMETERS.topK,
    maxTokens: options.maxTokens ?? DEFAULT_PARAMETERS.maxTokens,
    repeatPenalty: options.repeatPenalty ?? DEFAULT_PARAMETERS.repeatPenalty,
  };
}

/**
 * Converts user-facing options to llama.cpp format
 */
export function convertToLlamaParams(
  options: InferenceOptions
): InferenceParams {
  // Validate options first
  validateInferenceOptions(options);

  // Merge with defaults
  const merged = mergeWithDefaults(options);

  // Convert to llama.cpp format
  return {
    temperature: merged.temperature,
    topP: merged.topP,
    topK: merged.topK,
    repeatPenalty: merged.repeatPenalty,
    maxTokens: merged.maxTokens,
  };
}

/**
 * Parameter manager for handling inference parameters
 */
export class ParameterManager {
  private defaultParams: Required<InferenceOptions>;

  constructor(defaults?: Partial<InferenceOptions>) {
    this.defaultParams = mergeWithDefaults(defaults);
  }

  /**
   * Gets the current default parameters
   */
  getDefaults(): Required<InferenceOptions> {
    return { ...this.defaultParams };
  }

  /**
   * Updates the default parameters
   */
  setDefaults(params: Partial<InferenceOptions>): void {
    validateInferenceOptions(params);
    this.defaultParams = mergeWithDefaults({
      ...this.defaultParams,
      ...params,
    });
  }

  /**
   * Validates and prepares parameters for inference
   * Merges request-specific overrides with defaults
   */
  prepareParams(overrides: InferenceOptions = {}): InferenceParams {
    // Merge overrides with defaults
    const merged = {
      ...this.defaultParams,
      ...overrides,
    };

    // Convert to llama.cpp format (includes validation)
    return convertToLlamaParams(merged);
  }

  /**
   * Validates parameters without converting
   */
  validate(params: InferenceOptions): boolean {
    try {
      validateInferenceOptions(params);
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Gets validation constraints for a parameter
   */
  getConstraints(parameterName: keyof InferenceOptions) {
    return PARAMETER_CONSTRAINTS[parameterName];
  }

  /**
   * Gets all parameter constraints
   */
  getAllConstraints() {
    return { ...PARAMETER_CONSTRAINTS };
  }
}
