// Components
export { Can } from './components/Can';
export { Cannot } from './components/Cannot';
export {
  PermissionCase,
  PermissionDefault,
  PermissionSwitch,
} from './components/PermissionSwitch';

// Factory (Zero-boilerplate schema binding)
export { createPermissions } from './factory/createPermissions';

// Higher-Order Components (HOC)
export { withPermission } from './hoc/withPermission';
export { withRole } from './hoc/withRole';

// Context & Provider
export {
  PermissionContext,
  PermissionLoadingFallbackContext,
  PermissionStoreContext,
} from './context/PermissionContext';
export { PermissionProvider } from './context/PermissionProvider';
export { PermissionStore } from './store/PermissionStore';
export type { PermissionDevOverride } from './store/PermissionStore';

// Hooks
export { useAuthorizedItems } from './hooks/useAuthorizedItems';
export { useCan } from './hooks/useCan';
export { useCannot } from './hooks/useCannot';
export { useExplain } from './hooks/useExplain';
export { useGuardedCallback } from './hooks/useGuardedCallback';
export { useHasRole } from './hooks/useHasRole';
export type { HasRoleHookOptions } from './hooks/useHasRole';
export { usePermission } from './hooks/usePermission';
export {
  usePermissionContext,
  usePermissionSelector,
  usePermissionStore,
} from './hooks/usePermissionContext';
export { useScopedPermission } from './hooks/useScopedPermission';

// Core standalone engine (also available via 'react-permission-control/core' with zero React imports)
export { createPermissionChecker } from './core/checker';
export { resolveRoleHierarchy } from './core/hierarchy';
export type { ResolvedRoleHierarchy } from './core/hierarchy';
export { normalizeIdentifiers } from './core/normalize';
export {
  compileWildcardMatcher,
  isWildcardPattern,
  matchesWildcard,
} from './core/wildcard';

// Types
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
} from './core/types';

export type {
  CanProps,
  CanRenderProp,
  GuardedCallbackOptions,
  PermissionCaseProps,
  PermissionDefaultProps,
  PermissionDevToolsProps,
  PermissionHookOptions,
  PermissionProviderProps,
  PermissionSchema,
  PermissionSwitchProps,
  WithPermissionOptions,
  WithRoleOptions,
} from './types';
