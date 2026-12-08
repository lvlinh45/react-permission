/**
 * Global type registry for TypeScript module augmentation.
 *
 * Users can augment this interface once in a `.d.ts` file to get automatic
 * project-wide typing without passing generics to every hook or component:
 *
 * @example
 * ```ts
 * declare module 'react-permission-control' {
 *   interface PermissionRegistry {
 *     permissions: 'posts.read' | 'posts.edit' | 'posts.delete';
 *     roles: 'admin' | 'editor' | 'viewer';
 *     subject: { id: string; department: string };
 *     resources: {
 *       'posts.edit': Post;
 *       'posts.delete': Post;
 *     };
 *   }
 * }
 * ```
 */
export interface PermissionRegistry {}

/**
 * Extracts registered permission union or falls back to `string`.
 */
export type RegisteredPermission = PermissionRegistry extends {
  permissions: infer P extends string;
}
  ? P
  : string;

/**
 * Extracts registered role union or falls back to `string`.
 */
export type RegisteredRole = PermissionRegistry extends {
  roles: infer R extends string;
}
  ? R
  : string;

/**
 * Extracts registered subject type or falls back to `unknown`.
 */
export type RegisteredSubject = PermissionRegistry extends {
  subject: infer S;
}
  ? S
  : unknown;

/**
 * Extracts registered resource map or falls back to `Record<string, unknown>`.
 */
export type RegisteredResourceMap = PermissionRegistry extends {
  resources: infer M extends Record<string, unknown>;
}
  ? M
  : Record<string, unknown>;

/**
 * Autocomplete-friendly string union helper.
 * Preserves IDE autocomplete for literal unions while accepting any string.
 */
export type StringWithAutocomplete<T extends string> = T | (string & {});

/**
 * Resolves the expected resource type for a given permission key from a ResourceMap.
 */
export type ResourceFor<
  TResources extends Record<string, unknown>,
  TPermission extends string,
> = TPermission extends keyof TResources ? TResources[TPermission] : unknown;

/**
 * Evaluation mode when checking multiple permissions or roles.
 * - 'all': Requires every specified permission or role to be granted (default).
 * - 'any': Requires at least one specified permission or role to be granted.
 */
export type PermissionMode = 'any' | 'all';

/**
 * Strategy for combining ABAC policies with base RBAC permissions.
 * - 'override': Policy decision stands on its own when a matching policy exists (default).
 * - 'requireBase': User must possess the base RBAC permission AND pass the ABAC policy.
 */
export type PolicyStrategy = 'override' | 'requireBase';

/**
 * Wildcard matching options.
 */
export interface WildcardOptions {
  /**
   * When `true`, single `*` only matches within a single segment (does not cross `.`, `:`, or `/`),
   * while `**` matches across multiple segments.
   * Standalone `*` always acts as a super-wildcard.
   * Defaults to `false`.
   */
  segmentWildcard?: boolean;
}

/**
 * Context provided to custom authorization predicate functions and ABAC policies.
 */
export interface PermissionCheckContext<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
> {
  /**
   * The list of active normalized permissions (direct + role-inherited).
   */
  readonly permissions: readonly TPermission[];

  /**
   * The list of direct assigned permissions (excluding role-inherited ones).
   */
  readonly directPermissions: readonly TPermission[];

  /**
   * The list of active normalized deny permissions (direct + role-inherited).
   */
  readonly denyPermissions: readonly TPermission[];

  /**
   * The list of direct assigned roles.
   */
  readonly roles: readonly TRole[];

  /**
   * The list of all effective roles (direct + transitively inherited).
   */
  readonly effectiveRoles: readonly TRole[];

  /**
   * Active user/subject attributes for stateless ABAC evaluation.
   */
  readonly subject: TSubject | undefined;

  /**
   * Checks if a single permission is granted.
   */
  hasPermission: (
    permission: StringWithAutocomplete<TPermission>,
    resource?: unknown,
  ) => boolean;

  /**
   * Checks if a single role is assigned (direct or inherited).
   */
  hasRole: (role: StringWithAutocomplete<TRole>) => boolean;
}

/**
 * Custom predicate function for complex or dynamic authorization logic.
 */
export type CustomCheckFn<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
> = (context: PermissionCheckContext<TPermission, TRole, TSubject>) => boolean;

/**
 * Attribute-Based Access Control (ABAC) / Resource policy function.
 * Evaluates whether an action on a specific resource instance is permitted.
 */
export type PolicyFn<
  TResource = unknown,
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
> = (
  resource: TResource,
  context: PermissionCheckContext<TPermission, TRole, TSubject>,
) => boolean;

/**
 * Strongly-typed map of permissions/actions to their ABAC resource policy evaluator functions.
 * When `TResources` maps specific permission keys to resource types, policy parameters are inferred automatically.
 */
export type PoliciesMap<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
> = {
  [K in keyof TResources as string extends K ? never : K]?: PolicyFn<
    TResources[K],
    TPermission,
    TRole,
    TSubject
  >;
} & Partial<
  Record<
    StringWithAutocomplete<TPermission>,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    PolicyFn<any, TPermission, TRole, TSubject>
  >
>;

/**
 * Role-to-permissions mapping matrix.
 * Supports explicit deny entries prefixed with `!` (e.g. `'!posts.delete'`).
 */
export type RolePermissionsMap<
  TRole extends string = RegisteredRole,
  TPermission extends string = RegisteredPermission,
> = Partial<Record<TRole | string, readonly (TPermission | string)[]>>;

/**
 * Hierarchical role inheritance mapping.
 * Each role inherits all permissions and sub-roles of the mapped roles.
 */
export type RoleHierarchy<TRole extends string = RegisteredRole> = Partial<
  Record<TRole | string, readonly (TRole | string)[]>
>;

/**
 * Scoped permission overrides for multi-tenant workspaces, organizations, or projects.
 */
export interface PermissionScopeConfig<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
> {
  readonly permissions?: readonly (TPermission | string)[] | null;
  readonly denyPermissions?: readonly (TPermission | string)[] | null;
  readonly roles?: readonly (TRole | string)[] | null;
}

/**
 * Map of scope identifiers (e.g. workspace ID, org ID) to their scoped permissions/roles.
 */
export type PermissionScopesMap<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
> = Readonly<Record<string, PermissionScopeConfig<TPermission, TRole>>>;

/**
 * Detailed diagnostic information explaining why a permission check was allowed or denied.
 */
export interface PermissionExplanation {
  /**
   * Whether access was granted.
   */
  readonly allowed: boolean;

  /**
   * Human-readable diagnostic description of the decision.
   */
  readonly reason: string;

  /**
   * Type of mechanism that determined the outcome.
   */
  readonly matchedType:
    | 'direct'
    | 'wildcard'
    | 'role_permission'
    | 'policy'
    | 'denied_explicit'
    | 'denied_wildcard'
    | 'none';

  /**
   * Wildcard pattern that matched (if applicable).
   */
  readonly matchedPattern?: string;

  /**
   * Role that granted or denied the permission (if applicable).
   */
  readonly role?: string;

  /**
   * Originating parent role that granted the role via hierarchy (if applicable).
   */
  readonly inheritedViaRole?: string;
}

/**
 * Payload passed to observability hooks (`onDenied`, `onCheck`).
 */
export interface PermissionAuditEvent extends PermissionExplanation {
  readonly permission: string;
  readonly resource?: unknown;
  readonly timestamp: number;
}

/**
 * Error context passed to `onError` callback when a policy or predicate throws.
 */
export interface PermissionErrorContext {
  readonly type: 'policy' | 'check';
  readonly permission?: string;
  readonly resource?: unknown;
}

/**
 * JSON-serializable snapshot of authorization state for SSR / Next.js Server -> Client hydration.
 */
export interface PermissionSnapshot<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
> {
  readonly version: 2;
  readonly permissions: readonly TPermission[];
  readonly denyPermissions: readonly TPermission[];
  readonly roles: readonly TRole[];
  readonly wildcard: boolean;
  readonly segmentWildcard: boolean;
  readonly policyStrategy: PolicyStrategy;
  readonly requireResourceForPolicy: boolean;
  readonly rolePermissions?: RolePermissionsMap<TRole, TPermission>;
  readonly roleHierarchy?: RoleHierarchy<TRole>;
  readonly subject?: TSubject;
  readonly scopes?: PermissionScopesMap<TPermission, TRole>;
}

/**
 * Options for initializing a permission checker instance.
 */
export interface PermissionCheckerOptions<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
> {
  /**
   * Permissions granted to the user or context.
   * Prefix an entry with `!` (e.g. `'!posts.delete'`) to explicitly deny it.
   */
  permissions?: readonly (TPermission | string)[] | null;

  /**
   * Permissions explicitly denied (deny always overrides allow).
   */
  denyPermissions?: readonly (TPermission | string)[] | null;

  /**
   * Roles assigned to the user or context.
   */
  roles?: readonly (TRole | string)[] | null;

  /**
   * Enable wildcard / glob pattern matching for permissions (e.g. 'posts.*', '*').
   * Defaults to `true`.
   */
  wildcard?: boolean;

  /**
   * When `true`, single `*` only matches within a single segment (`.`, `:`, `/`),
   * while `**` matches across multiple segments. Defaults to `false`.
   */
  segmentWildcard?: boolean;

  /**
   * Role-to-Permissions mapping matrix.
   * Permissions mapped to the user's active roles will automatically be granted.
   */
  rolePermissions?: RolePermissionsMap<TRole, TPermission>;

  /**
   * Role-to-Role inheritance hierarchy.
   */
  roleHierarchy?: RoleHierarchy<TRole>;

  /**
   * ABAC Resource-based policy evaluation functions.
   */
  policies?: PoliciesMap<TPermission, TRole, TSubject, TResources>;

  /**
   * Controls how ABAC policies interact with RBAC permissions.
   * - `'override'` (default): Matching policy determines access directly.
   * - `'requireBase'`: User must have the base RBAC permission AND pass the policy.
   */
  policyStrategy?: PolicyStrategy;

  /**
   * When `true`, if a policy is registered for a permission and `can(permission)` is called
   * without a `resource`, access is denied instead of falling back to RBAC.
   * Defaults to `false`.
   */
  requireResourceForPolicy?: boolean;

  /**
   * Subject / User attributes available to all ABAC policies and custom predicates.
   */
  subject?: TSubject;

  /**
   * Multi-tenant / workspace-scoped permission overrides accessible via `checker.forScope(scopeId)`.
   */
  scopes?: PermissionScopesMap<TPermission, TRole>;

  /**
   * Optional hydrated snapshot from SSR (`checker.toSnapshot()`).
   * Explicit options take precedence over snapshot values.
   */
  snapshot?: PermissionSnapshot<TPermission, TRole, TSubject> | null;

  /**
   * Flag indicating whether permissions are currently being loaded/fetched asynchronously.
   * Defaults to `false`.
   */
  isLoading?: boolean;

  /**
   * Callback invoked whenever a policy or custom predicate throws a runtime error.
   */
  onError?: (error: unknown, context: PermissionErrorContext) => void;

  /**
   * Callback invoked whenever a permission check evaluates to `false`.
   */
  onDenied?: (event: PermissionAuditEvent) => void;

  /**
   * Callback invoked on every permission evaluation (both allowed and denied).
   */
  onCheck?: (event: PermissionAuditEvent) => void;
}

/**
 * Core permission checker engine instance.
 * Completely independent of React and suitable for SSR, Node.js, Edge, and browser environments.
 */
export interface PermissionChecker<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
> {
  /**
   * Active list of all normalized allowed permissions (direct + role-inherited).
   */
  readonly permissions: readonly TPermission[];

  /**
   * Active list of normalized direct permissions only (excluding role-inherited permissions).
   */
  readonly directPermissions: readonly TPermission[];

  /**
   * Active list of all normalized deny permissions (direct + role-inherited).
   */
  readonly denyPermissions: readonly TPermission[];

  /**
   * Active list of normalized direct deny permissions only.
   */
  readonly directDenyPermissions: readonly TPermission[];

  /**
   * Active list of normalized direct roles.
   */
  readonly roles: readonly TRole[];

  /**
   * Active list of all effective roles (direct + inherited).
   */
  readonly effectiveRoles: readonly TRole[];

  /**
   * Active subject/user attributes.
   */
  readonly subject: TSubject | undefined;

  /**
   * Whether wildcard matching is active.
   */
  readonly wildcard: boolean;

  /**
   * Whether single `*` is restricted to one segment while `**` crosses segments.
   */
  readonly segmentWildcard: boolean;

  /**
   * Active policy evaluation strategy.
   */
  readonly policyStrategy: PolicyStrategy;

  /**
   * Whether registered policies require a resource argument to evaluate.
   */
  readonly requireResourceForPolicy: boolean;

  /**
   * Whether authorization state is currently loading.
   */
  readonly isLoading: boolean;

  /**
   * Active role hierarchy configuration.
   */
  readonly roleHierarchy?: RoleHierarchy<TRole>;

  /**
   * Active resource policies configuration.
   */
  readonly policies?: PoliciesMap<TPermission, TRole, TSubject, TResources>;

  /**
   * Active role permissions configuration.
   */
  readonly rolePermissions?: RolePermissionsMap<TRole, TPermission>;

  /**
   * Active scoped permission configurations.
   */
  readonly scopes?: PermissionScopesMap<TPermission, TRole>;

  /**
   * Checks if the given permission (and optional resource) is granted.
   */
  can: <P extends StringWithAutocomplete<TPermission>>(
    permission: P,
    resource?: ResourceFor<TResources, P>,
  ) => boolean;

  /**
   * Checks if the given permission is NOT granted.
   * Equivalent to `!can(permission, resource)`.
   */
  cannot: <P extends StringWithAutocomplete<TPermission>>(
    permission: P,
    resource?: ResourceFor<TResources, P>,
  ) => boolean;

  /**
   * Provides detailed diagnostics on why a permission was allowed or denied.
   */
  explain: <P extends StringWithAutocomplete<TPermission>>(
    permission: P,
    resource?: ResourceFor<TResources, P>,
  ) => PermissionExplanation;

  /**
   * Checks if a single role is assigned (direct or inherited).
   */
  hasRole: (role: StringWithAutocomplete<TRole>) => boolean;

  /**
   * Checks if ANY of the given roles are assigned.
   */
  hasAnyRole: (roles: readonly StringWithAutocomplete<TRole>[]) => boolean;

  /**
   * Checks if ALL of the given roles are assigned.
   */
  hasAllRoles: (roles: readonly StringWithAutocomplete<TRole>[]) => boolean;

  /**
   * Checks if ANY of the given permissions are granted (optionally for a resource).
   * Alias for `hasAnyPermission`.
   */
  canAny: (
    permissions: readonly StringWithAutocomplete<TPermission>[],
    resource?: unknown,
  ) => boolean;

  /**
   * Checks if ALL of the given permissions are granted (optionally for a resource).
   * Alias for `hasAllPermissions`.
   */
  canAll: (
    permissions: readonly StringWithAutocomplete<TPermission>[],
    resource?: unknown,
  ) => boolean;

  /**
   * Checks if ANY of the given permissions are granted (optionally for a resource).
   */
  hasAnyPermission: (
    permissions: readonly StringWithAutocomplete<TPermission>[],
    resource?: unknown,
  ) => boolean;

  /**
   * Checks if ALL of the given permissions are granted (optionally for a resource).
   */
  hasAllPermissions: (
    permissions: readonly StringWithAutocomplete<TPermission>[],
    resource?: unknown,
  ) => boolean;

  /**
   * Runs a custom authorization predicate function.
   */
  check: (fn: CustomCheckFn<TPermission, TRole, TSubject>) => boolean;

  /**
   * Filters a collection of items, returning only items the user is permitted to access.
   */
  filterAllowed: <TItem>(
    items: readonly TItem[],
    permission:
      | StringWithAutocomplete<TPermission>
      | ((item: TItem) => StringWithAutocomplete<TPermission> | null | undefined),
    getResource?: (item: TItem) => unknown,
  ) => TItem[];

  /**
   * Returns a memoized scoped PermissionChecker merging base config with the given scopeId.
   */
  forScope: (
    scopeId: string,
  ) => PermissionChecker<TPermission, TRole, TSubject, TResources>;

  /**
   * Serializes the authorization state into a JSON-safe snapshot for SSR hydration.
   */
  toSnapshot: () => PermissionSnapshot<TPermission, TRole, TSubject>;
}
