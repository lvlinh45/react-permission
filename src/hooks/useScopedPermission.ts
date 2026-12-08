import type {
  PermissionChecker,
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
} from '../core/types';
import { usePermissionSelector } from './usePermissionContext';

/**
 * Returns a memoized `PermissionChecker` scoped to a specific tenant/workspace/project ID
 * configured via `<PermissionProvider scopes={{ ... }} />`.
 *
 * @example
 * ```tsx
 * const workspacePerms = useScopedPermission(workspace.id);
 * if (workspacePerms.can('billing.edit')) { ... }
 * ```
 */
export function useScopedPermission<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(
  scopeId: string,
): PermissionChecker<TPermission, TRole, TSubject, TResources> {
  return usePermissionSelector<
    PermissionChecker<TPermission, TRole, TSubject, TResources>,
    TPermission,
    TRole,
    TSubject,
    TResources
  >((checker) => checker.forScope(scopeId));
}
