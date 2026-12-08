import { useMemo } from 'react';
import type {
  RegisteredPermission,
  StringWithAutocomplete,
} from '../core/types';
import { usePermissionContext } from './usePermissionContext';

/**
 * Filters a list of UI items (navigation links, tabs, table actions, menu items)
 * returning only the items the current user is permitted to access.
 *
 * Items whose permission getter returns `null` or `undefined` are kept as unrestricted.
 *
 * @example
 * ```tsx
 * const visibleTabs = useAuthorizedItems(
 *   TABS,
 *   (tab) => tab.requiredPermission,
 * );
 * ```
 */
export function useAuthorizedItems<
  TItem,
  TPermission extends string = RegisteredPermission,
>(
  items: readonly TItem[],
  permission:
    | StringWithAutocomplete<TPermission>
    | ((
        item: TItem,
      ) => StringWithAutocomplete<TPermission> | null | undefined),
  options?: {
    getResource?: (item: TItem) => unknown;
    scope?: string;
  },
): TItem[] {
  const baseChecker = usePermissionContext<TPermission>();
  const getResource = options?.getResource;
  const scope = options?.scope;

  return useMemo(() => {
    const checker = scope ? baseChecker.forScope(scope) : baseChecker;
    return checker.filterAllowed(items, permission, getResource);
  }, [baseChecker, scope, items, permission, getResource]);
}
