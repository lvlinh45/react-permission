import { createContext, type Context, type ReactNode } from 'react';
import type { PermissionChecker } from '../core/types';
import type { PermissionStore } from '../store/PermissionStore';

const PERMISSION_CONTEXT_KEY = Symbol.for(
  'react-permission-control.PermissionContext',
);
const STORE_CONTEXT_KEY = Symbol.for(
  'react-permission-control.PermissionStoreContext',
);
const LOADING_CONTEXT_KEY = Symbol.for(
  'react-permission-control.PermissionLoadingFallbackContext',
);

function getOrCreateContext<T>(
  key: symbol,
  defaultValue: T,
  displayName: string,
): Context<T> {
  const g = globalThis as Record<symbol, Context<T> | undefined>;
  if (g[key]) {
    return g[key]!;
  }
  const ctx = createContext<T>(defaultValue);
  ctx.displayName = displayName;
  g[key] = ctx;
  return ctx;
}

/**
 * React context holding the active PermissionChecker instance.
 * Defaults to null so hooks can detect usage outside PermissionProvider and throw a helpful error.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PermissionContext = getOrCreateContext<PermissionChecker<any, any, any, any> | null>(
  PERMISSION_CONTEXT_KEY,
  null,
  'PermissionContext',
);

/**
 * Internal React context holding the stable PermissionStore reference for
 * granular `useSyncExternalStore` subscriptions and DevTools integration.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PermissionStoreContext = getOrCreateContext<PermissionStore<any, any, any, any> | null>(
  STORE_CONTEXT_KEY,
  null,
  'PermissionStoreContext',
);

/**
 * Internal React context for holding the active loadingFallback component.
 */
export const PermissionLoadingFallbackContext = getOrCreateContext<ReactNode | null>(
  LOADING_CONTEXT_KEY,
  null,
  'PermissionLoadingFallbackContext',
);
