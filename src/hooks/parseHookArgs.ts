import type { PermissionMode } from '../core/types';
import type { PermissionHookOptions } from '../types';

const OPTION_KEYS = new Set(['mode', 'resource', 'scope']);

function isPermissionHookOptions(
  value: unknown,
): value is PermissionHookOptions<unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return false;
  }

  const keys = Object.keys(value);
  if (keys.length === 0) {
    return false;
  }

  for (let i = 0; i < keys.length; i++) {
    if (!OPTION_KEYS.has(keys[i])) {
      return false;
    }
  }

  const record = value as Record<string, unknown>;
  if (
    'mode' in record &&
    record.mode !== undefined &&
    record.mode !== 'any' &&
    record.mode !== 'all'
  ) {
    return false;
  }
  if (
    'scope' in record &&
    record.scope !== undefined &&
    typeof record.scope !== 'string'
  ) {
    return false;
  }

  return true;
}

/**
 * Normalizes overloaded hook arguments `(resourceOrModeOrOptions, mode)` into
 * a canonical `{ resource, mode, scope }` tuple.
 */
export function parsePermissionHookArgs(
  resourceOrModeOrOptions?: unknown,
  mode?: PermissionMode,
): {
  resource: unknown;
  mode: PermissionMode;
  scope?: string;
} {
  if (isPermissionHookOptions(resourceOrModeOrOptions)) {
    return {
      resource: resourceOrModeOrOptions.resource,
      mode: resourceOrModeOrOptions.mode ?? mode ?? 'all',
      scope: resourceOrModeOrOptions.scope,
    };
  }

  if (
    typeof resourceOrModeOrOptions === 'string' &&
    (resourceOrModeOrOptions === 'any' || resourceOrModeOrOptions === 'all') &&
    mode === undefined
  ) {
    return {
      resource: undefined,
      mode: resourceOrModeOrOptions,
      scope: undefined,
    };
  }

  return {
    resource: resourceOrModeOrOptions,
    mode: mode === 'any' || mode === 'all' ? mode : 'all',
    scope: undefined,
  };
}
