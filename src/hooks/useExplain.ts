import type {
  PermissionExplanation,
  RegisteredPermission,
  RegisteredResourceMap,
  ResourceFor,
  StringWithAutocomplete,
} from '../core/types';
import type { PermissionHookOptions } from '../types';
import { parsePermissionHookArgs } from './parseHookArgs';
import { usePermissionSelector } from './usePermissionContext';

function areExplanationsEqual(
  a: PermissionExplanation,
  b: PermissionExplanation,
): boolean {
  return (
    a.allowed === b.allowed &&
    a.reason === b.reason &&
    a.matchedType === b.matchedType &&
    a.matchedPattern === b.matchedPattern &&
    a.role === b.role &&
    a.inheritedViaRole === b.inheritedViaRole
  );
}

/**
 * Granular hook returning the full `PermissionExplanation` for a permission check.
 * Ideal for disabled button tooltips, audit banners, and inline diagnostics.
 *
 * Only triggers a re-render when the explanation fields actually change.
 *
 * @example
 * ```tsx
 * const { allowed, reason } = useExplain('posts.delete', { resource: post });
 * return <button disabled={!allowed} title={allowed ? 'Delete' : reason}>Delete</button>;
 * ```
 */
export function useExplain<
  TPermission extends string = RegisteredPermission,
  P extends StringWithAutocomplete<TPermission> =
    StringWithAutocomplete<TPermission>,
>(
  permission: P,
  resourceOrOptions?:
    | ResourceFor<RegisteredResourceMap, P>
    | PermissionHookOptions<ResourceFor<RegisteredResourceMap, P>>,
): PermissionExplanation {
  const parsed = parsePermissionHookArgs(resourceOrOptions);

  return usePermissionSelector<PermissionExplanation, TPermission>(
    (baseChecker) => {
      const checker = parsed.scope
        ? baseChecker.forScope(parsed.scope)
        : baseChecker;
      return checker.explain(permission, parsed.resource as never);
    },
    areExplanationsEqual,
  );
}
