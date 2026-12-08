import { resolveRoleHierarchy } from './hierarchy';
import { normalizeIdentifiers } from './normalize';
import type {
  CustomCheckFn,
  PermissionAuditEvent,
  PermissionCheckContext,
  PermissionChecker,
  PermissionCheckerOptions,
  PermissionExplanation,
  PermissionSnapshot,
  PolicyFn,
  PolicyStrategy,
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
  ResourceFor,
  StringWithAutocomplete,
} from './types';
import { compileWildcardMatcher, isWildcardPattern } from './wildcard';

interface CompiledMatcherEntry {
  readonly pattern: string;
  readonly match: (permission: string) => boolean;
}

interface CompiledPolicyEntry<
  TPermission extends string,
  TRole extends string,
  TSubject,
> {
  readonly pattern: string;
  readonly match: (permission: string) => boolean;
  readonly fn: PolicyFn<unknown, TPermission, TRole, TSubject>;
}

/**
 * Splits a raw permission list into allow entries and `!`-prefixed deny entries.
 */
function splitAllowAndDeny<T extends string>(
  items?: readonly (T | string | null | undefined)[] | null,
): { allow: string[]; deny: string[] } {
  const allow: string[] = [];
  const deny: string[] = [];

  if (!items || !Array.isArray(items)) {
    return { allow, deny };
  }

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length === 0) continue;

    if (trimmed.startsWith('!')) {
      const target = trimmed.slice(1).trim();
      if (target.length > 0) {
        deny.push(target);
      }
    } else {
      allow.push(trimmed);
    }
  }

  return { allow, deny };
}

/**
 * Creates an immutable, pure TypeScript permission checker engine.
 *
 * Zero dependencies on React — safe for:
 * - Next.js App Router (Server Components, Server Actions, Edge Middleware)
 * - Node.js / Express / NestJS / Fastify / Hono APIs
 * - Cloudflare Workers / Deno / Bun
 * - Browser & React applications
 *
 * v2.0 Features:
 * - Explicit Deny rules (`denyPermissions` or `!permission` syntax) with deny-overrides-allow
 * - O(1) hash set lookups + ReDoS-safe linear-time glob & segment wildcards (`*`, `**`, `?`)
 * - Multi-level transitive role hierarchy with cycle protection
 * - Stateless ABAC resource policies with first-class `subject`, `policyStrategy`, and precompiled wildcard policies
 * - Multi-tenant scopes (`checker.forScope(scopeId)`)
 * - SSR hydration snapshots (`checker.toSnapshot()` / `snapshot`)
 * - Full diagnostics (`checker.explain()`) and observability hooks (`onCheck`, `onDenied`, `onError`)
 */
export function createPermissionChecker<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(
  options?: PermissionCheckerOptions<TPermission, TRole, TSubject, TResources>,
): PermissionChecker<TPermission, TRole, TSubject, TResources> {
  const snap = options?.snapshot ?? undefined;

  const isWildcardEnabled =
    options?.wildcard !== undefined
      ? Boolean(options.wildcard)
      : snap?.wildcard !== undefined
        ? Boolean(snap.wildcard)
        : true;

  const isSegmentWildcard =
    options?.segmentWildcard !== undefined
      ? Boolean(options.segmentWildcard)
      : Boolean(snap?.segmentWildcard);

  const policyStrategy: PolicyStrategy =
    options?.policyStrategy ?? snap?.policyStrategy ?? 'override';

  const requireResourceForPolicy =
    options?.requireResourceForPolicy !== undefined
      ? Boolean(options.requireResourceForPolicy)
      : Boolean(snap?.requireResourceForPolicy);

  const isLoading = Boolean(options?.isLoading);
  const subject =
    options?.subject !== undefined ? options.subject : snap?.subject;

  const rawPermissions =
    options?.permissions !== undefined ? options.permissions : snap?.permissions;
  const rawDenyPermissions =
    options?.denyPermissions !== undefined
      ? options.denyPermissions
      : snap?.denyPermissions;
  const rawRoles = options?.roles !== undefined ? options.roles : snap?.roles;
  const activeRolePermissions =
    options?.rolePermissions !== undefined
      ? options.rolePermissions
      : snap?.rolePermissions;
  const activeRoleHierarchy =
    options?.roleHierarchy !== undefined
      ? options.roleHierarchy
      : snap?.roleHierarchy;
  const activeScopes =
    options?.scopes !== undefined ? options.scopes : snap?.scopes;
  const activePolicies = options?.policies;

  const onError = options?.onError;
  const onDenied = options?.onDenied;
  const onCheck = options?.onCheck;
  const hasAuditHooks =
    typeof onDenied === 'function' || typeof onCheck === 'function';

  // 1. Normalize direct roles & resolve transitive hierarchy
  const [directRolesList] = normalizeIdentifiers<TRole>(rawRoles);

  const { effectiveRolesList, effectiveRolesSet, inheritanceMap } =
    resolveRoleHierarchy<TRole>(directRolesList, activeRoleHierarchy);

  // 2. Separate direct allow and direct deny permissions (supports both `!perm` and `denyPermissions`)
  const splitDirect = splitAllowAndDeny<TPermission>(rawPermissions);
  const splitExplicitDeny = splitAllowAndDeny<TPermission>(rawDenyPermissions);

  const [directPermissionsList, directPermissionSet] =
    normalizeIdentifiers<TPermission>(splitDirect.allow);

  const [directDenyPermissionsList, directDenyPermissionSet] =
    normalizeIdentifiers<TPermission>([
      ...splitDirect.deny,
      ...splitExplicitDeny.allow,
      ...splitExplicitDeny.deny,
    ]);

  // 3. Expand rolePermissions into role-inherited allow & deny permissions
  const roleAllowOriginMap = new Map<
    TPermission,
    { role: TRole; inheritedVia?: TRole }
  >();
  const roleDenyOriginMap = new Map<
    TPermission,
    { role: TRole; inheritedVia?: TRole }
  >();
  const roleInheritedAllow: TPermission[] = [];
  const roleInheritedDeny: TPermission[] = [];

  if (activeRolePermissions && typeof activeRolePermissions === 'object') {
    for (let i = 0; i < effectiveRolesList.length; i++) {
      const role = effectiveRolesList[i];
      if (Object.prototype.hasOwnProperty.call(activeRolePermissions, role)) {
        const mapped = activeRolePermissions[role];
        if (mapped && Array.isArray(mapped)) {
          const parents = inheritanceMap.get(role);
          const inheritedVia =
            parents && parents.length > 0 ? parents[0] : undefined;

          const { allow, deny } = splitAllowAndDeny<TPermission>(mapped);

          for (let j = 0; j < allow.length; j++) {
            const perm = allow[j] as TPermission;
            roleInheritedAllow.push(perm);
            if (!roleAllowOriginMap.has(perm)) {
              roleAllowOriginMap.set(perm, { role, inheritedVia });
            }
          }

          for (let j = 0; j < deny.length; j++) {
            const perm = deny[j] as TPermission;
            roleInheritedDeny.push(perm);
            if (!roleDenyOriginMap.has(perm)) {
              roleDenyOriginMap.set(perm, { role, inheritedVia });
            }
          }
        }
      }
    }
  }

  // 4. Combined normalized allow & deny sets
  const [permissionsList, permissionSet] = normalizeIdentifiers<TPermission>([
    ...directPermissionsList,
    ...roleInheritedAllow,
  ]);

  const [denyPermissionsList, denyPermissionSet] =
    normalizeIdentifiers<TPermission>([
      ...directDenyPermissionsList,
      ...roleInheritedDeny,
    ]);

  // 5. Precompile allow & deny wildcard matchers (ReDoS-safe)
  const compiledAllowWildcards: CompiledMatcherEntry[] = [];
  let hasSuperAllowWildcard = false;
  const compiledDenyWildcards: CompiledMatcherEntry[] = [];
  let hasSuperDenyWildcard = false;

  const wildcardOpts = { segmentWildcard: isSegmentWildcard };

  if (isWildcardEnabled) {
    for (let i = 0; i < permissionsList.length; i++) {
      const p = permissionsList[i];
      if (typeof p === 'string' && isWildcardPattern(p)) {
        if (p === '*' || p === '**') {
          hasSuperAllowWildcard = true;
        } else {
          compiledAllowWildcards.push({
            pattern: p,
            match: compileWildcardMatcher(p, wildcardOpts),
          });
        }
      }
    }

    for (let i = 0; i < denyPermissionsList.length; i++) {
      const p = denyPermissionsList[i];
      if (typeof p === 'string' && isWildcardPattern(p)) {
        if (p === '*' || p === '**') {
          hasSuperDenyWildcard = true;
        } else {
          compiledDenyWildcards.push({
            pattern: p,
            match: compileWildcardMatcher(p, wildcardOpts),
          });
        }
      }
    }
  }

  // 6. Precompile exact & wildcard ABAC policies once (no runtime Object.keys or RegExp compilation)
  const exactPolicies = new Map<
    string,
    PolicyFn<unknown, TPermission, TRole, TSubject>
  >();
  const compiledPolicyWildcards: CompiledPolicyEntry<
    TPermission,
    TRole,
    TSubject
  >[] = [];

  if (activePolicies && typeof activePolicies === 'object') {
    const policyKeys = Object.keys(activePolicies);
    for (let i = 0; i < policyKeys.length; i++) {
      const key = policyKeys[i];
      if (!Object.prototype.hasOwnProperty.call(activePolicies, key)) continue;
      const fn = activePolicies[key as keyof typeof activePolicies];
      if (typeof fn !== 'function') continue;

      const trimmedKey = key.trim();
      if (trimmedKey.length === 0) continue;

      if (isWildcardEnabled && isWildcardPattern(trimmedKey)) {
        compiledPolicyWildcards.push({
          pattern: trimmedKey,
          match: compileWildcardMatcher(trimmedKey, wildcardOpts),
          fn: fn as PolicyFn<unknown, TPermission, TRole, TSubject>,
        });
      } else {
        exactPolicies.set(
          trimmedKey,
          fn as PolicyFn<unknown, TPermission, TRole, TSubject>,
        );
      }
    }
  }

  // Fast deny check
  const isExplicitlyDenied = (trimmed: string): boolean => {
    if (denyPermissionSet.has(trimmed as TPermission)) {
      return true;
    }
    if (isWildcardEnabled) {
      if (hasSuperDenyWildcard) return true;
      for (let i = 0; i < compiledDenyWildcards.length; i++) {
        if (compiledDenyWildcards[i].match(trimmed)) {
          return true;
        }
      }
    }
    return false;
  };

  // Fast base RBAC allow check (without deny or resource policy)
  const baseAllow = (trimmed: string): boolean => {
    if (permissionSet.has(trimmed as TPermission)) {
      return true;
    }
    if (isWildcardEnabled) {
      if (hasSuperAllowWildcard) return true;
      for (let i = 0; i < compiledAllowWildcards.length; i++) {
        if (compiledAllowWildcards[i].match(trimmed)) {
          return true;
        }
      }
    }
    return false;
  };

  const findPolicy = (
    trimmed: string,
  ):
    | {
        fn: PolicyFn<unknown, TPermission, TRole, TSubject>;
        pattern?: string;
      }
    | undefined => {
    const exact = exactPolicies.get(trimmed);
    if (exact) {
      return { fn: exact };
    }
    if (isWildcardEnabled) {
      for (let i = 0; i < compiledPolicyWildcards.length; i++) {
        const entry = compiledPolicyWildcards[i];
        if (entry.match(trimmed)) {
          return { fn: entry.fn, pattern: entry.pattern };
        }
      }
    }
    return undefined;
  };

  const hasRole = (role: StringWithAutocomplete<TRole>): boolean => {
    if (typeof role !== 'string') return false;
    const trimmed = role.trim();
    if (trimmed.length === 0) return false;
    return effectiveRolesSet.has(trimmed as TRole);
  };

  // Re-entrancy guard prevents infinite recursion if a policy checks its own permission + resource
  const evaluatingPolicies = new Set<string>();

  const checkContext: PermissionCheckContext<TPermission, TRole, TSubject> =
    Object.freeze({
      permissions: permissionsList,
      directPermissions: directPermissionsList,
      denyPermissions: denyPermissionsList,
      roles: directRolesList,
      effectiveRoles: effectiveRolesList,
      subject,
      hasPermission: (
        p: StringWithAutocomplete<TPermission>,
        resource?: unknown,
      ) => evaluateFast(p, resource),
      hasRole,
    });

  const emitAudit = (
    explanation: PermissionExplanation,
    permission: string,
    resource?: unknown,
  ): void => {
    if (!hasAuditHooks) return;
    const event: PermissionAuditEvent = {
      ...explanation,
      permission,
      resource,
      timestamp: Date.now(),
    };
    if (typeof onCheck === 'function') {
      try {
        onCheck(event);
      } catch {
        // Never allow telemetry hooks to crash authorization checks
      }
    }
    if (!explanation.allowed && typeof onDenied === 'function') {
      try {
        onDenied(event);
      } catch {
        // Never allow telemetry hooks to crash authorization checks
      }
    }
  };

  const computeExplanation = (
    permission: StringWithAutocomplete<TPermission>,
    resource?: unknown,
  ): PermissionExplanation => {
    if (typeof permission !== 'string') {
      return {
        allowed: false,
        reason: 'Invalid permission provided: must be a non-empty string',
        matchedType: 'none',
      };
    }

    const trimmed = permission.trim();
    if (trimmed.length === 0) {
      return {
        allowed: false,
        reason: 'Empty permission string provided',
        matchedType: 'none',
      };
    }

    // 1. Explicit Deny ALWAYS overrides allow & policies (IAM deny-overrides-allow)
    if (directDenyPermissionSet.has(trimmed as TPermission)) {
      return {
        allowed: false,
        reason: `Explicitly denied by direct deny rule "${trimmed}"`,
        matchedType: 'denied_explicit',
      };
    }

    const roleDenyOrigin = roleDenyOriginMap.get(trimmed as TPermission);
    if (roleDenyOrigin) {
      const inheritedText = roleDenyOrigin.inheritedVia
        ? ` (inherited via role "${roleDenyOrigin.inheritedVia}")`
        : '';
      return {
        allowed: false,
        reason: `Explicitly denied by role "${roleDenyOrigin.role}"${inheritedText} for permission "${trimmed}"`,
        matchedType: 'denied_explicit',
        role: roleDenyOrigin.role,
        inheritedViaRole: roleDenyOrigin.inheritedVia,
      };
    }

    if (isWildcardEnabled) {
      if (hasSuperDenyWildcard) {
        const superDenyOrigin =
          roleDenyOriginMap.get('*' as TPermission) ??
          roleDenyOriginMap.get('**' as TPermission);
        return {
          allowed: false,
          reason: superDenyOrigin
            ? `Explicitly denied by super wildcard deny pattern "*" (via role "${superDenyOrigin.role}")`
            : 'Explicitly denied by super wildcard deny pattern "*"',
          matchedType: 'denied_wildcard',
          matchedPattern: '*',
          role: superDenyOrigin?.role,
          inheritedViaRole: superDenyOrigin?.inheritedVia,
        };
      }

      for (let i = 0; i < compiledDenyWildcards.length; i++) {
        const item = compiledDenyWildcards[i];
        if (item.match(trimmed)) {
          const wildOrigin = roleDenyOriginMap.get(item.pattern as TPermission);
          return {
            allowed: false,
            reason: `Explicitly denied by wildcard deny pattern "${item.pattern}"`,
            matchedType: 'denied_wildcard',
            matchedPattern: item.pattern,
            role: wildOrigin?.role,
            inheritedViaRole: wildOrigin?.inheritedVia,
          };
        }
      }
    }

    // 2. ABAC Resource Policy evaluation
    const policyMatch = findPolicy(trimmed);
    if (policyMatch) {
      if (resource !== undefined) {
        if (policyStrategy === 'requireBase' && !baseAllow(trimmed)) {
          return {
            allowed: false,
            reason: `Denied: base RBAC permission "${trimmed}" is required before evaluating resource policy`,
            matchedType: 'none',
          };
        }

        if (!evaluatingPolicies.has(trimmed)) {
          evaluatingPolicies.add(trimmed);
          try {
            const policyPassed = Boolean(
              policyMatch.fn(resource, checkContext),
            );
            if (policyPassed) {
              return {
                allowed: true,
                reason: `Granted by resource policy for "${trimmed}"`,
                matchedType: 'policy',
                matchedPattern: policyMatch.pattern,
              };
            }
            return {
              allowed: false,
              reason: `Denied by resource policy for "${trimmed}" on the provided resource`,
              matchedType: 'policy',
              matchedPattern: policyMatch.pattern,
            };
          } catch (err) {
            if (typeof onError === 'function') {
              try {
                onError(err, {
                  type: 'policy',
                  permission: trimmed,
                  resource,
                });
              } catch {
                // Ignore errors thrown by onError itself
              }
            }
            return {
              allowed: false,
              reason: `Error during resource policy evaluation for "${trimmed}": ${String(err)}`,
              matchedType: 'policy',
              matchedPattern: policyMatch.pattern,
            };
          } finally {
            evaluatingPolicies.delete(trimmed);
          }
        }
      } else if (requireResourceForPolicy) {
        return {
          allowed: false,
          reason: `Denied: resource is required to evaluate policy for "${trimmed}"`,
          matchedType: 'policy',
          matchedPattern: policyMatch.pattern,
        };
      }
    }

    // 3. Direct allow permission match
    if (directPermissionSet.has(trimmed as TPermission)) {
      return {
        allowed: true,
        reason: `Granted by direct permission "${trimmed}"`,
        matchedType: 'direct',
      };
    }

    // 4. Inherited via role permissions (exact)
    const roleOrigin = roleAllowOriginMap.get(trimmed as TPermission);
    if (roleOrigin) {
      const inheritedText = roleOrigin.inheritedVia
        ? ` (inherited via role "${roleOrigin.inheritedVia}")`
        : '';
      return {
        allowed: true,
        reason: `Granted by role "${roleOrigin.role}"${inheritedText} for permission "${trimmed}"`,
        matchedType: 'role_permission',
        role: roleOrigin.role,
        inheritedViaRole: roleOrigin.inheritedVia,
      };
    }

    // 5. Wildcard allow matching
    if (isWildcardEnabled) {
      if (hasSuperAllowWildcard) {
        const superOrigin =
          roleAllowOriginMap.get('*' as TPermission) ??
          roleAllowOriginMap.get('**' as TPermission);
        return {
          allowed: true,
          reason: superOrigin
            ? `Granted by super wildcard pattern "*" (via role "${superOrigin.role}")`
            : 'Granted by super wildcard pattern "*"',
          matchedType: 'wildcard',
          matchedPattern: '*',
          role: superOrigin?.role,
          inheritedViaRole: superOrigin?.inheritedVia,
        };
      }

      for (let i = 0; i < compiledAllowWildcards.length; i++) {
        const item = compiledAllowWildcards[i];
        if (item.match(trimmed)) {
          const wildOrigin = roleAllowOriginMap.get(
            item.pattern as TPermission,
          );
          return {
            allowed: true,
            reason: `Granted by wildcard pattern "${item.pattern}"`,
            matchedType: 'wildcard',
            matchedPattern: item.pattern,
            role: wildOrigin?.role,
            inheritedViaRole: wildOrigin?.inheritedVia,
          };
        }
      }
    }

    // 6. Default deny
    return {
      allowed: false,
      reason: `Permission "${trimmed}" is not granted to user`,
      matchedType: 'none',
    };
  };

  // Fast boolean path (avoids explanation object allocation when no audit hooks are registered)
  const evaluateFast = (
    permission: StringWithAutocomplete<TPermission>,
    resource?: unknown,
  ): boolean => {
    if (typeof permission !== 'string') return false;
    const trimmed = permission.trim();
    if (trimmed.length === 0) return false;

    if (isExplicitlyDenied(trimmed)) {
      return false;
    }

    const policyMatch = findPolicy(trimmed);
    if (policyMatch) {
      if (resource !== undefined) {
        if (policyStrategy === 'requireBase' && !baseAllow(trimmed)) {
          return false;
        }
        if (!evaluatingPolicies.has(trimmed)) {
          evaluatingPolicies.add(trimmed);
          try {
            return Boolean(policyMatch.fn(resource, checkContext));
          } catch (err) {
            if (typeof onError === 'function') {
              try {
                onError(err, {
                  type: 'policy',
                  permission: trimmed,
                  resource,
                });
              } catch {
                // Ignore errors thrown by onError itself
              }
            }
            return false;
          } finally {
            evaluatingPolicies.delete(trimmed);
          }
        }
      } else if (requireResourceForPolicy) {
        return false;
      }
    }

    return baseAllow(trimmed);
  };

  const can = <P extends StringWithAutocomplete<TPermission>>(
    permission: P,
    resource?: ResourceFor<TResources, P>,
  ): boolean => {
    if (hasAuditHooks) {
      const exp = computeExplanation(permission, resource);
      emitAudit(
        exp,
        typeof permission === 'string' ? permission.trim() : String(permission),
        resource,
      );
      return exp.allowed;
    }
    return evaluateFast(permission, resource);
  };

  const cannot = <P extends StringWithAutocomplete<TPermission>>(
    permission: P,
    resource?: ResourceFor<TResources, P>,
  ): boolean => {
    return !can(permission, resource);
  };

  const explain = <P extends StringWithAutocomplete<TPermission>>(
    permission: P,
    resource?: ResourceFor<TResources, P>,
  ): PermissionExplanation => {
    return computeExplanation(permission, resource);
  };

  const hasAnyRole = (
    roles: readonly StringWithAutocomplete<TRole>[],
  ): boolean => {
    if (!roles || !Array.isArray(roles) || roles.length === 0) return false;
    for (let i = 0; i < roles.length; i++) {
      if (hasRole(roles[i])) return true;
    }
    return false;
  };

  const hasAllRoles = (
    roles: readonly StringWithAutocomplete<TRole>[],
  ): boolean => {
    if (!roles || !Array.isArray(roles) || roles.length === 0) return false;
    for (let i = 0; i < roles.length; i++) {
      if (!hasRole(roles[i])) return false;
    }
    return true;
  };

  const hasAnyPermission = (
    permissions: readonly StringWithAutocomplete<TPermission>[],
    resource?: unknown,
  ): boolean => {
    if (!permissions || !Array.isArray(permissions) || permissions.length === 0)
      return false;
    for (let i = 0; i < permissions.length; i++) {
      if (can(permissions[i], resource as never)) return true;
    }
    return false;
  };

  const hasAllPermissions = (
    permissions: readonly StringWithAutocomplete<TPermission>[],
    resource?: unknown,
  ): boolean => {
    if (!permissions || !Array.isArray(permissions) || permissions.length === 0)
      return false;
    for (let i = 0; i < permissions.length; i++) {
      if (!can(permissions[i], resource as never)) return false;
    }
    return true;
  };

  const check = (fn: CustomCheckFn<TPermission, TRole, TSubject>): boolean => {
    if (typeof fn !== 'function') return false;
    try {
      return Boolean(fn(checkContext));
    } catch (err) {
      if (typeof onError === 'function') {
        try {
          onError(err, { type: 'check' });
        } catch {
          // Ignore errors thrown by onError itself
        }
      }
      return false;
    }
  };

  const filterAllowed = <TItem>(
    items: readonly TItem[],
    permission:
      | StringWithAutocomplete<TPermission>
      | ((
          item: TItem,
        ) => StringWithAutocomplete<TPermission> | null | undefined),
    getResource?: (item: TItem) => unknown,
  ): TItem[] => {
    if (!items || !Array.isArray(items) || items.length === 0) {
      return [];
    }

    const result: TItem[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const perm =
        typeof permission === 'function' ? permission(item) : permission;

      // Items without a required permission are considered unrestricted
      if (perm === null || perm === undefined) {
        result.push(item);
        continue;
      }

      const res =
        typeof getResource === 'function' ? getResource(item) : undefined;
      if (can(perm, res as never)) {
        result.push(item);
      }
    }
    return result;
  };

  // Lazy memoized cache for multi-tenant scopes
  const scopedCheckersCache = new Map<
    string,
    PermissionChecker<TPermission, TRole, TSubject, TResources>
  >();

  const checkerRef: {
    current: PermissionChecker<TPermission, TRole, TSubject, TResources> | null;
  } = { current: null };

  const forScope = (
    scopeId: string,
  ): PermissionChecker<TPermission, TRole, TSubject, TResources> => {
    if (typeof scopeId !== 'string' || scopeId.trim().length === 0) {
      return checkerRef.current!;
    }

    const trimmedScope = scopeId.trim();
    const cached = scopedCheckersCache.get(trimmedScope);
    if (cached) {
      return cached;
    }

    const scopeConfig =
      activeScopes &&
      typeof activeScopes === 'object' &&
      Object.prototype.hasOwnProperty.call(activeScopes, trimmedScope)
        ? activeScopes[trimmedScope]
        : undefined;

    if (!scopeConfig) {
      return checkerRef.current!;
    }

    const scopedChecker = createPermissionChecker<
      TPermission,
      TRole,
      TSubject,
      TResources
    >({
      permissions: [
        ...directPermissionsList,
        ...(scopeConfig.permissions ?? []),
      ],
      denyPermissions: [
        ...directDenyPermissionsList,
        ...(scopeConfig.denyPermissions ?? []),
      ],
      roles: [...directRolesList, ...(scopeConfig.roles ?? [])],
      wildcard: isWildcardEnabled,
      segmentWildcard: isSegmentWildcard,
      rolePermissions: activeRolePermissions,
      roleHierarchy: activeRoleHierarchy,
      policies: activePolicies,
      policyStrategy,
      requireResourceForPolicy,
      subject,
      scopes: activeScopes,
      isLoading,
      onError,
      onDenied,
      onCheck,
    });

    scopedCheckersCache.set(trimmedScope, scopedChecker);
    return scopedChecker;
  };

  const toSnapshot = (): PermissionSnapshot<TPermission, TRole, TSubject> => {
    const snapshot: PermissionSnapshot<TPermission, TRole, TSubject> = {
      version: 2,
      permissions: [...directPermissionsList],
      denyPermissions: [...directDenyPermissionsList],
      roles: [...directRolesList],
      wildcard: isWildcardEnabled,
      segmentWildcard: isSegmentWildcard,
      policyStrategy,
      requireResourceForPolicy,
      ...(activeRolePermissions !== undefined && {
        rolePermissions: activeRolePermissions,
      }),
      ...(activeRoleHierarchy !== undefined && {
        roleHierarchy: activeRoleHierarchy,
      }),
      ...(subject !== undefined && { subject }),
      ...(activeScopes !== undefined && { scopes: activeScopes }),
    };
    return snapshot;
  };

  const instance: PermissionChecker<TPermission, TRole, TSubject, TResources> =
    Object.freeze({
      permissions: permissionsList,
      directPermissions: directPermissionsList,
      denyPermissions: denyPermissionsList,
      directDenyPermissions: directDenyPermissionsList,
      roles: directRolesList,
      effectiveRoles: effectiveRolesList,
      subject,
      wildcard: isWildcardEnabled,
      segmentWildcard: isSegmentWildcard,
      policyStrategy,
      requireResourceForPolicy,
      isLoading,
      roleHierarchy: activeRoleHierarchy,
      rolePermissions: activeRolePermissions,
      policies: activePolicies,
      scopes: activeScopes,
      can,
      cannot,
      explain,
      canAny: hasAnyPermission,
      canAll: hasAllPermissions,
      hasRole,
      hasAnyRole,
      hasAllRoles,
      hasAnyPermission,
      hasAllPermissions,
      check,
      filterAllowed,
      forScope,
      toSnapshot,
    });

  checkerRef.current = instance;
  return instance;
}
