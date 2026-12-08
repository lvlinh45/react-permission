import type { ReactNode } from 'react';
import type {
  CustomCheckFn,
  PermissionAuditEvent,
  PermissionChecker,
  PermissionCheckerOptions,
  PermissionErrorContext,
  PermissionExplanation,
  PermissionMode,
  PermissionScopesMap,
  PermissionSnapshot,
  PoliciesMap,
  PolicyStrategy,
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
  RoleHierarchy,
  RolePermissionsMap,
  StringWithAutocomplete,
} from './core/types';

/**
 * Options object for `useCan`, `useCannot`, and `useExplain` hooks.
 */
export interface PermissionHookOptions<TResource = unknown> {
  /**
   * Evaluation mode when checking multiple permissions ('all' | 'any'). Defaults to 'all'.
   */
  mode?: PermissionMode;

  /**
   * Target resource instance evaluated against ABAC policies.
   */
  resource?: TResource;

  /**
   * Optional multi-tenant scope ID to evaluate against (`checker.forScope(scope)`).
   */
  scope?: string;
}

/**
 * Options for `useGuardedCallback`.
 */
export interface GuardedCallbackOptions<TResource = unknown>
  extends PermissionHookOptions<TResource> {
  /**
   * Invoked when the guarded callback is triggered without sufficient permission.
   */
  onDenied?: (explanation: PermissionExplanation) => void;
}

/**
 * Render prop signature for the <Can> and <Cannot> components.
 */
export type CanRenderProp<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
> = (props: {
  allowed: boolean;
  checker: PermissionChecker<TPermission, TRole, TSubject, TResources>;
  isLoading: boolean;
  explanation?: PermissionExplanation;
}) => ReactNode;

/**
 * Props for the declarative <Can> and <Cannot> authorization components.
 */
export interface CanProps<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
> {
  /**
   * Single permission required to render children.
   */
  permission?: StringWithAutocomplete<TPermission>;

  /**
   * Multiple permissions to check.
   */
  permissions?: readonly StringWithAutocomplete<TPermission>[];

  /**
   * Single role required to render children.
   */
  role?: StringWithAutocomplete<TRole>;

  /**
   * Multiple roles to check.
   */
  roles?: readonly StringWithAutocomplete<TRole>[];

  /**
   * Target resource object to evaluate against ABAC policies.
   */
  resource?: unknown;

  /**
   * Optional multi-tenant scope ID to evaluate against (`checker.forScope(scope)`).
   */
  scope?: string;

  /**
   * Evaluation mode when multiple permissions or roles are specified.
   * Defaults to 'all'.
   */
  mode?: PermissionMode;

  /**
   * Invert authorization decision (renders when condition is NOT satisfied).
   * Defaults to false.
   */
  not?: boolean;

  /**
   * Custom authorization predicate function.
   */
  check?: CustomCheckFn<TPermission, TRole, TSubject>;

  /**
   * Fallback UI to render if authorization fails. Defaults to null.
   */
  fallback?: ReactNode;

  /**
   * Override loading status for this component.
   */
  isLoading?: boolean;

  /**
   * Fallback UI to render while loading.
   */
  loadingFallback?: ReactNode;

  /**
   * Child elements to render if authorized, or a render-prop function.
   */
  children?: ReactNode | CanRenderProp<TPermission, TRole, TSubject, TResources>;
}

/**
 * Props for <PermissionSwitch.Case> and <Can.Case>.
 */
export interface PermissionCaseProps<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
> extends Omit<
    CanProps<TPermission, TRole, TSubject, TResources>,
    'fallback' | 'loadingFallback' | 'children'
  > {
  /**
   * Child elements to render if this case matches.
   */
  children?: ReactNode;
}

/**
 * Props for <PermissionSwitch.Default> and <Can.Default>.
 */
export interface PermissionDefaultProps {
  children?: ReactNode;
}

/**
 * Props for <PermissionSwitch> and <Can.Switch>.
 */
export interface PermissionSwitchProps {
  /**
   * Fallback UI to render if none of the cases match.
   */
  fallback?: ReactNode;

  /**
   * Optional default multi-tenant scope ID applied to cases that don't specify their own scope.
   */
  scope?: string;

  /**
   * Override loading status for the switch block.
   */
  isLoading?: boolean;

  /**
   * Fallback UI to render while loading.
   */
  loadingFallback?: ReactNode;

  /**
   * List of <PermissionSwitch.Case> or <PermissionSwitch.Default> children (Fragments supported).
   */
  children?: ReactNode;
}

/**
 * Options for `withPermission` Higher-Order Component.
 */
export interface WithPermissionOptions<
  P extends object = Record<string, unknown>,
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
> extends Omit<
    CanProps<TPermission, TRole, TSubject, TResources>,
    'children' | 'permission' | 'permissions'
  > {
  /**
   * Dynamically extracts an ABAC resource instance from the wrapped component's props.
   */
  getResource?: (props: P) => unknown;

  /**
   * Dynamically extracts a scope ID from the wrapped component's props.
   */
  getScope?: (props: P) => string | undefined;
}

/**
 * Options for `withRole` Higher-Order Component.
 */
export interface WithRoleOptions<
  P extends object = Record<string, unknown>,
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
> extends Omit<
    CanProps<TPermission, TRole, TSubject, TResources>,
    'children' | 'role' | 'roles'
  > {
  /**
   * Dynamically extracts a scope ID from the wrapped component's props.
   */
  getScope?: (props: P) => string | undefined;
}

/**
 * Props for the <PermissionProvider> component.
 */
export interface PermissionProviderProps<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
> extends Pick<
    PermissionCheckerOptions<TPermission, TRole, TSubject, TResources>,
    | 'permissions'
    | 'denyPermissions'
    | 'roles'
    | 'wildcard'
    | 'segmentWildcard'
    | 'rolePermissions'
    | 'roleHierarchy'
    | 'policies'
    | 'policyStrategy'
    | 'requireResourceForPolicy'
    | 'subject'
    | 'scopes'
    | 'snapshot'
    | 'isLoading'
    | 'onError'
    | 'onDenied'
    | 'onCheck'
  > {
  /**
   * Default loading fallback component (e.g. Skeleton loader, Spinner).
   */
  loadingFallback?: ReactNode;

  /**
   * If true, inherits roles, permissions, deny rules, policies, subject, and settings
   * from a parent <PermissionProvider>. Defaults to false.
   */
  inherit?: boolean;

  /**
   * React children to render within the permission context.
   */
  children: ReactNode;
}

/**
 * Schema definition accepted by `createPermissions<TSchema>()`.
 */
export interface PermissionSchema {
  permissions?: string;
  roles?: string;
  subject?: unknown;
  resources?: Record<string, unknown>;
}

/**
 * Props for the interactive `<PermissionDevTools />` overlay.
 */
export interface PermissionDevToolsProps {
  /**
   * Initial position of the floating trigger button. Defaults to `'bottom-right'`.
   */
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

  /**
   * Start with the panel expanded. Defaults to `false`.
   */
  defaultOpen?: boolean;

  /**
   * Maximum number of recent audit events kept in memory. Defaults to `50`.
   */
  maxAuditEntries?: number;
}

export type {
  CustomCheckFn,
  PermissionAuditEvent,
  PermissionChecker,
  PermissionCheckerOptions,
  PermissionErrorContext,
  PermissionExplanation,
  PermissionMode,
  PermissionScopesMap,
  PermissionSnapshot,
  PoliciesMap,
  PolicyStrategy,
  RoleHierarchy,
  RolePermissionsMap,
  StringWithAutocomplete,
};
