import type {
  PermissionMode,
  RegisteredPermission,
  RegisteredResourceMap,
  ResourceFor,
  StringWithAutocomplete,
} from '../core/types';
import type { PermissionHookOptions } from '../types';
import { parsePermissionHookArgs } from './parseHookArgs';
import { usePermissionSelector } from './usePermissionContext';

/**
 * Direct granular hook to evaluate whether the current user DOES NOT have the specified permission(s).
 *
 * Uses `useSyncExternalStore` selector diffing so the component ONLY re-renders when
 * this specific boolean decision changes.
 *
 * @example
 * ```tsx
 * const cannotEdit = useCannot('posts.edit');
 * const cannotEditPost = useCannot('posts.edit', { resource: post });
 * ```
 */
export function useCannot<
  TPermission extends string = RegisteredPermission,
  P extends StringWithAutocomplete<TPermission> =
    StringWithAutocomplete<TPermission>,
>(
  permission: P,
  options?: PermissionHookOptions<ResourceFor<RegisteredResourceMap, P>>,
): boolean;
export function useCannot<TPermission extends string = RegisteredPermission>(
  permission: readonly StringWithAutocomplete<TPermission>[],
  optionsOrMode?: PermissionHookOptions<unknown> | PermissionMode,
): boolean;
export function useCannot<
  TPermission extends string = RegisteredPermission,
  TResource = unknown,
>(
  permission:
    | StringWithAutocomplete<TPermission>
    | readonly StringWithAutocomplete<TPermission>[],
  resource: TResource,
  mode?: PermissionMode,
): boolean;
export function useCannot<
  TPermission extends string = RegisteredPermission,
  TResource = unknown,
>(
  permission:
    | StringWithAutocomplete<TPermission>
    | readonly StringWithAutocomplete<TPermission>[],
  resourceOrModeOrOptions?:
    | TResource
    | PermissionMode
    | PermissionHookOptions<TResource>,
  mode?: PermissionMode,
): boolean {
  const parsed = parsePermissionHookArgs(resourceOrModeOrOptions, mode);

  return usePermissionSelector<boolean, TPermission>((baseChecker) => {
    const checker = parsed.scope
      ? baseChecker.forScope(parsed.scope)
      : baseChecker;

    if (Array.isArray(permission)) {
      if (permission.length === 0) return true;
      const allowed =
        parsed.mode === 'any'
          ? checker.hasAnyPermission(permission, parsed.resource)
          : checker.hasAllPermissions(permission, parsed.resource);
      return !allowed;
    }

    return !checker.can(
      permission as StringWithAutocomplete<TPermission>,
      parsed.resource as never,
    );
  });
}
