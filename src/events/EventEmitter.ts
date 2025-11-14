/**
 * EventEmitter - Type-safe event emitter for the ML inference framework
 * 
 * Provides a robust event system with:
 * - Type-safe event handling
 * - Error handling for callbacks
 * - Support for multiple listeners per event
 */

import type { EngineEvent, EventCallback } from '../types.js';

export class EventEmitter {
  private listeners: Map<EngineEvent, Set<EventCallback>>;

  constructor() {
    this.listeners = new Map();
  }

  /**
   * Register an event listener
   * @param event - The event type to listen for
   * @param callback - The callback function to invoke when the event is emitted
   */
  on(event: EngineEvent, callback: EventCallback): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    
    const callbacks = this.listeners.get(event)!;
    callbacks.add(callback);
  }

  /**
   * Unregister an event listener
   * @param event - The event type to stop listening for
   * @param callback - The callback function to remove
   */
  off(event: EngineEvent, callback: EventCallback): void {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.delete(callback);
      
      // Clean up empty sets
      if (callbacks.size === 0) {
        this.listeners.delete(event);
      }
    }
  }

  /**
   * Emit an event to all registered listeners
   * @param event - The event type to emit
   * @param data - The event data to pass to listeners
   */
  emit(event: EngineEvent, data?: any): void {
    const callbacks = this.listeners.get(event);
    
    if (!callbacks || callbacks.size === 0) {
      return;
    }

    // Execute all callbacks with error handling
    callbacks.forEach((callback) => {
      try {
        callback(data);
      } catch (error) {
        // Log the error but don't stop other callbacks from executing
        console.error(`Error in event listener for "${event}":`, error);
        
        // Emit an error event if this isn't already an error event (prevent infinite loop)
        if (event !== 'error') {
          this.emit('error', {
            message: 'Event listener threw an error',
            originalEvent: event,
            error: error instanceof Error ? error : new Error(String(error))
          });
        }
      }
    });
  }

  /**
   * Register a one-time event listener that will be automatically removed after first invocation
   * @param event - The event type to listen for
   * @param callback - The callback function to invoke once
   */
  once(event: EngineEvent, callback: EventCallback): void {
    const onceWrapper: EventCallback = (data: any) => {
      this.off(event, onceWrapper);
      callback(data);
    };
    
    this.on(event, onceWrapper);
  }

  /**
   * Remove all listeners for a specific event, or all listeners if no event specified
   * @param event - Optional event type to clear listeners for
   */
  removeAllListeners(event?: EngineEvent): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }

  /**
   * Get the number of listeners for a specific event
   * @param event - The event type to count listeners for
   * @returns The number of registered listeners
   */
  listenerCount(event: EngineEvent): number {
    const callbacks = this.listeners.get(event);
    return callbacks ? callbacks.size : 0;
  }

  /**
   * Get all event types that have registered listeners
   * @returns Array of event types with active listeners
   */
  eventNames(): EngineEvent[] {
    return Array.from(this.listeners.keys());
  }
}
