import type {
  PermissionChecker,
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
} from '../core/types';
import { usePermissionContext } from './usePermissionContext';

/**
 * Primary hook for accessing the full PermissionChecker engine in React components.
 */
export function usePermission<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(): PermissionChecker<TPermission, TRole, TSubject, TResources> {
  return usePermissionContext<TPermission, TRole, TSubject, TResources>();
}
