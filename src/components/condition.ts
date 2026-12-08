import type {
  CustomCheckFn,
  PermissionChecker,
  PermissionMode,
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
  StringWithAutocomplete,
} from '../core/types';

export interface ConditionEvaluationProps<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
> {
  permission?: StringWithAutocomplete<TPermission>;
  permissions?: readonly StringWithAutocomplete<TPermission>[];
  role?: StringWithAutocomplete<TRole>;
  roles?: readonly StringWithAutocomplete<TRole>[];
  resource?: unknown;
  scope?: string;
  mode?: PermissionMode;
  not?: boolean;
  check?: CustomCheckFn<TPermission, TRole, TSubject>;
}

/**
 * Shared evaluation logic for permission, role, scope, ABAC resource, and predicate conditions.
 * Used by <Can />, <Cannot />, and <PermissionSwitch />.
 */
export function evaluateCondition<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(
  props: ConditionEvaluationProps<TPermission, TRole, TSubject>,
  baseChecker: PermissionChecker<TPermission, TRole, TSubject, TResources>,
): boolean {
  const {
    permission,
    permissions,
    role,
    roles,
    resource,
    scope,
    mode = 'all',
    not = false,
    check,
  } = props;

  const checker = scope ? baseChecker.forScope(scope) : baseChecker;

  let hasPermissionCondition = false;
  let permissionConditionMet = true;

  // Single permission evaluation
  if (typeof permission === 'string') {
    hasPermissionCondition = true;
    permissionConditionMet = checker.can(permission, resource as never);
  }

  // Multiple permissions evaluation
  if (Array.isArray(permissions) && permissions.length > 0) {
    hasPermissionCondition = true;
    const multiPermissionMet =
      mode === 'any'
        ? checker.hasAnyPermission(permissions, resource)
        : checker.hasAllPermissions(permissions, resource);

    permissionConditionMet = permissionConditionMet && multiPermissionMet;
  }

  let hasRoleCondition = false;
  let roleConditionMet = true;

  // Single role evaluation
  if (typeof role === 'string') {
    hasRoleCondition = true;
    roleConditionMet = checker.hasRole(role);
  }

  // Multiple roles evaluation
  if (Array.isArray(roles) && roles.length > 0) {
    hasRoleCondition = true;
    const multiRoleMet =
      mode === 'any'
        ? checker.hasAnyRole(roles)
        : checker.hasAllRoles(roles);

    roleConditionMet = roleConditionMet && multiRoleMet;
  }

  let hasCheckCondition = false;
  let checkConditionMet = true;

  // Custom predicate check evaluation
  if (typeof check === 'function') {
    hasCheckCondition = true;
    checkConditionMet = checker.check(check);
  }

  // If no conditions were specified at all, allow by default
  const hasAnyConditionSpecified =
    hasPermissionCondition || hasRoleCondition || hasCheckCondition;

  const conditionPassed = hasAnyConditionSpecified
    ? permissionConditionMet && roleConditionMet && checkConditionMet
    : true;

  return not ? !conditionPassed : conditionPassed;
}
