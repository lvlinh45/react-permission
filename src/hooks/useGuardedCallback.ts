import { useCallback, useRef } from 'react';
import type {
  PermissionExplanation,
  RegisteredPermission,
  RegisteredResourceMap,
  ResourceFor,
  StringWithAutocomplete,
} from '../core/types';
import type { GuardedCallbackOptions } from '../types';
import { usePermissionStore } from './usePermissionContext';

/**
 * Wraps an event handler or action so it only executes if the user holds the required permission(s).
 * Always reads the freshest permission state at invocation time (zero stale closures).
 *
 * When unauthorized, invokes `options.onDenied(explanation)` instead of executing `callback`.
 *
 * @example
 * ```tsx
 * const handleDelete = useGuardedCallback(
 *   'posts.delete',
 *   () => deletePost(post.id),
 *   {
 *     resource: post,
 *     onDenied: ({ reason }) => toast.error(reason),
 *   },
 * );
 * ```
 */
export function useGuardedCallback<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  TArgs extends any[],
  TReturn,
  TPermission extends string = RegisteredPermission,
  P extends StringWithAutocomplete<TPermission> =
    StringWithAutocomplete<TPermission>,
>(
  permission: P | readonly StringWithAutocomplete<TPermission>[],
  callback: (...args: TArgs) => TReturn,
  options?: GuardedCallbackOptions<ResourceFor<RegisteredResourceMap, P>>,
): (...args: TArgs) => TReturn | undefined {
  const store = usePermissionStore<TPermission>();
  const latestRef = useRef({ permission, callback, options });
  latestRef.current = { permission, callback, options };

  return useCallback(
    (...args: TArgs): TReturn | undefined => {
      const { permission: perm, callback: fn, options: opts } = latestRef.current;
      const baseChecker = store.getSnapshot();
      const checker = opts?.scope
        ? baseChecker.forScope(opts.scope)
        : baseChecker;

      if (Array.isArray(perm)) {
        if (perm.length === 0) {
          opts?.onDenied?.({
            allowed: false,
            reason: 'No permissions specified for guarded callback',
            matchedType: 'none',
          });
          return undefined;
        }

        const mode = opts?.mode ?? 'all';
        const allowed =
          mode === 'any'
            ? checker.hasAnyPermission(perm, opts?.resource)
            : checker.hasAllPermissions(perm, opts?.resource);

        if (!allowed) {
          // Find the first denied permission explanation for diagnostic feedback
          let deniedExplanation: PermissionExplanation | undefined;
          for (let i = 0; i < perm.length; i++) {
            const exp = checker.explain(perm[i], opts?.resource as never);
            if (!exp.allowed) {
              deniedExplanation = exp;
              break;
            }
          }
          opts?.onDenied?.(
            deniedExplanation ?? {
              allowed: false,
              reason: `Required permissions (${mode}) were not satisfied`,
              matchedType: 'none',
            },
          );
          return undefined;
        }

        return fn(...args);
      }

      const singlePerm = perm as StringWithAutocomplete<TPermission>;
      const allowed = checker.can(singlePerm, opts?.resource as never);
      if (!allowed) {
        opts?.onDenied?.(checker.explain(singlePerm, opts?.resource as never));
        return undefined;
      }

      return fn(...args);
    },
    [store],
  );
}
