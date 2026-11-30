"use client";

export interface ConnectionConfig {
  // Connection timeouts (in milliseconds)
  lostConnectionTimeout: number;
  backgroundKeepAliveTimeout: number;

  // Retry behavior
  maxRetries: number;
  retryBackoffMs: number;

  // Offline handling
  enablePreventUnsavedChanges: boolean;
  showOfflineBanner: boolean;

  // Error handling
  treatAuthErrorsAsNetworkErrors: boolean;
  customErrorMessages: {
    connectionLost: string;
    reconnecting: string;
    offline: string;
    authError: string;
    roomFull: string;
    roomChanged: string;
  };
}

// Default configuration
export const DEFAULT_CONNECTION_CONFIG: ConnectionConfig = {
  // Standard timeouts
  lostConnectionTimeout: 5000, // 5 seconds
  backgroundKeepAliveTimeout: 30000, // 30 seconds

  // Retry behavior
  maxRetries: 5,
  retryBackoffMs: 2000, // 2 seconds

  // Offline handling
  enablePreventUnsavedChanges: true,
  showOfflineBanner: true,

  // Error handling
  treatAuthErrorsAsNetworkErrors: false,
  customErrorMessages: {
    connectionLost: "Connection to server lost. Attempting to reconnect...",
    reconnecting: "Reconnecting to server...",
    offline: "You are currently offline.",
    authError: "Authentication error. Please check your credentials.",
    roomFull: "The room is full. Please try again later.",
    roomChanged: "The room has changed. Please refresh the page.",
  },
};

// Environment-specific configurations
export const getConnectionConfig = (): ConnectionConfig => {
  // Allow environment variables to override defaults
  const envTimeout = process.env.NEXT_PUBLIC_LIVEBLOCKS_LOST_CONNECTION_TIMEOUT;
  const envMaxRetries = process.env.NEXT_PUBLIC_LIVEBLOCKS_MAX_RETRIES;
  const envPreventUnsavedChanges = process.env.NEXT_PUBLIC_LIVEBLOCKS_PREVENT_UNSAVED_CHANGES;

  return {
    ...DEFAULT_CONNECTION_CONFIG,
    lostConnectionTimeout: envTimeout ? parseInt(envTimeout) : DEFAULT_CONNECTION_CONFIG.lostConnectionTimeout,
    maxRetries: envMaxRetries ? parseInt(envMaxRetries) : DEFAULT_CONNECTION_CONFIG.maxRetries,
    enablePreventUnsavedChanges: envPreventUnsavedChanges ? envPreventUnsavedChanges === 'true' : DEFAULT_CONNECTION_CONFIG.enablePreventUnsavedChanges,
  };
};