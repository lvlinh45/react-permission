import type {
  PermissionMode,
  RegisteredRole,
  StringWithAutocomplete,
} from '../core/types';
import { usePermissionSelector } from './usePermissionContext';

export interface HasRoleHookOptions {
  mode?: PermissionMode;
  scope?: string;
}

/**
 * Direct granular hook to evaluate whether the current user has the specified role(s).
 *
 * Uses `useSyncExternalStore` selector diffing so the component ONLY re-renders when
 * this specific boolean decision changes.
 *
 * @example
 * ```tsx
 * const isAdmin = useHasRole('admin');
 * const isStaff = useHasRole(['admin', 'manager'], 'any');
 * const isWorkspaceAdmin = useHasRole('admin', { scope: 'workspace-1' });
 * ```
 */
export function useHasRole<TRole extends string = RegisteredRole>(
  role:
    | StringWithAutocomplete<TRole>
    | readonly StringWithAutocomplete<TRole>[],
  modeOrOptions: PermissionMode | HasRoleHookOptions = 'all',
): boolean {
  const mode: PermissionMode =
    typeof modeOrOptions === 'string'
      ? modeOrOptions
      : (modeOrOptions?.mode ?? 'all');
  const scope =
    typeof modeOrOptions === 'object' && modeOrOptions !== null
      ? modeOrOptions.scope
      : undefined;

  return usePermissionSelector<boolean, string, TRole>((baseChecker) => {
    const checker = scope ? baseChecker.forScope(scope) : baseChecker;

    if (Array.isArray(role)) {
      if (role.length === 0) return false;
      return mode === 'any'
        ? checker.hasAnyRole(role)
        : checker.hasAllRoles(role);
    }

    return checker.hasRole(role as StringWithAutocomplete<TRole>);
  });
}
