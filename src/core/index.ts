export { createPermissionChecker } from './checker';
export { resolveRoleHierarchy } from './hierarchy';
export type { ResolvedRoleHierarchy } from './hierarchy';
export { normalizeIdentifiers } from './normalize';
export {
  compileWildcardMatcher,
  isWildcardPattern,
  matchesWildcard,
} from './wildcard';

export type {
  CustomCheckFn,
  PermissionAuditEvent,
  PermissionCheckContext,
  PermissionChecker,
  PermissionCheckerOptions,
  PermissionErrorContext,
  PermissionExplanation,
  PermissionMode,
  PermissionRegistry,
  PermissionScopeConfig,
  PermissionScopesMap,
  PermissionSnapshot,
  PoliciesMap,
  PolicyFn,
  PolicyStrategy,
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
  ResourceFor,
  RoleHierarchy,
  RolePermissionsMap,
  StringWithAutocomplete,
  WildcardOptions,
} from './types';
