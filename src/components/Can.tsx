import React, { useContext } from 'react';
import { PermissionLoadingFallbackContext } from '../context/PermissionContext';
import type {
  PermissionChecker,
  PermissionExplanation,
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
} from '../core/types';
import {
  usePermissionSelector,
  usePermissionStore,
} from '../hooks/usePermissionContext';
import type { CanProps, CanRenderProp } from '../types';
import { evaluateCondition } from './condition';
import {
  PermissionCase,
  PermissionDefault,
  PermissionSwitch,
} from './PermissionSwitch';

interface CanSlice {
  readonly allowed: boolean;
  readonly isLoading: boolean;
}

function isCanSliceEqual(a: CanSlice, b: CanSlice): boolean {
  return a.allowed === b.allowed && a.isLoading === b.isLoading;
}

/**
 * Declarative component for conditional rendering based on permissions, roles,
 * explicit deny rules, ABAC policies, scopes, or custom predicates.
 *
 * Uses granular `useSyncExternalStore` selection so non-render-prop `<Can>` instances
 * only re-render when their specific `allowed` or `isLoading` state changes.
 */
export function Can<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>({
  permission,
  permissions,
  role,
  roles,
  resource,
  scope,
  mode = 'all',
  not = false,
  check,
  fallback = null,
  isLoading,
  loadingFallback,
  children,
}: CanProps<TPermission, TRole, TSubject, TResources>): React.ReactNode {
  const store = usePermissionStore<TPermission, TRole, TSubject, TResources>();
  const parentLoadingFallback = useContext(PermissionLoadingFallbackContext);
  const isRenderProp = typeof children === 'function';

  // For standard children, subscribe only to { allowed, isLoading } to skip unnecessary re-renders.
  // For render-prop children, subscribe to the active checker reference so `checker` is always fresh.
  const slice = usePermissionSelector<
    CanSlice & {
      checker?: PermissionChecker<TPermission, TRole, TSubject, TResources>;
    },
    TPermission,
    TRole,
    TSubject,
    TResources
  >(
    (baseChecker) => {
      const effectiveLoading =
        isLoading !== undefined ? Boolean(isLoading) : baseChecker.isLoading;

      if (effectiveLoading && !isRenderProp) {
        return { allowed: false, isLoading: true };
      }

      const allowed = evaluateCondition(
        {
          permission,
          permissions,
          role,
          roles,
          resource,
          scope,
          mode,
          not,
          check,
        },
        baseChecker,
      );

      if (isRenderProp) {
        const scopedChecker = scope ? baseChecker.forScope(scope) : baseChecker;
        return {
          allowed,
          isLoading: effectiveLoading,
          checker: scopedChecker,
        };
      }

      return { allowed, isLoading: effectiveLoading };
    },
    isRenderProp
      ? (a, b) =>
          a.allowed === b.allowed &&
          a.isLoading === b.isLoading &&
          a.checker === b.checker
      : isCanSliceEqual,
  );

  const effectiveFallback =
    loadingFallback !== undefined ? loadingFallback : parentLoadingFallback;

  if (slice.isLoading && !isRenderProp) {
    return effectiveFallback ?? null;
  }

  if (isRenderProp) {
    const activeChecker =
      slice.checker ??
      (scope ? store.getSnapshot().forScope(scope) : store.getSnapshot());
    const explanation: PermissionExplanation | undefined =
      typeof permission === 'string'
        ? activeChecker.explain(permission, resource as never)
        : undefined;

    return (children as CanRenderProp<TPermission, TRole, TSubject, TResources>)(
      {
        allowed: slice.allowed,
        checker: activeChecker,
        isLoading: slice.isLoading,
        explanation,
      },
    );
  }

  if (slice.allowed) {
    return children ?? null;
  }

  return fallback ?? null;
}

Can.displayName = 'Can';

// Attach Switch, Case, and Default subcomponents for intuitive declarative syntax
Can.Switch = PermissionSwitch;
Can.Case = PermissionCase;
Can.Default = PermissionDefault;
