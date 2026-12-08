import React, { useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { createPermissionChecker } from '../core/checker';
import type {
  PermissionCheckerOptions,
  PermissionScopesMap,
  PoliciesMap,
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
  RoleHierarchy,
  RolePermissionsMap,
} from '../core/types';
import { PermissionStore } from '../store/PermissionStore';
import type { PermissionProviderProps } from '../types';
import {
  PermissionContext,
  PermissionLoadingFallbackContext,
  PermissionStoreContext,
} from './PermissionContext';

/**
 * Collision-free canonical key for an array of strings (length-prefixed, sorted).
 */
function canonicalArrayKey(
  items?: readonly (string | null | undefined)[] | null,
): string {
  if (!items || !Array.isArray(items) || items.length === 0) return '';
  const cleaned: string[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0) cleaned.push(trimmed);
    }
  }
  cleaned.sort();
  return cleaned.map((s) => `${s.length}:${s}`).join('|');
}

/**
 * Order-independent canonical key for a map of string -> string[].
 */
function canonicalRecordOfArraysKey(
  record?: Partial<Record<string, readonly string[]>> | null,
): string {
  if (!record || typeof record !== 'object') return '';
  const keys = Object.keys(record).sort();
  return keys
    .map((k) => `${k.length}:${k}=${canonicalArrayKey(record[k])}`)
    .join(';');
}

function noopSubscribe(): () => void {
  return () => {};
}

/**
 * Top-level or scoped provider that supplies authorization state and methods to React children.
 *
 * Uses a stable external store (`useSyncExternalStore`) underneath so granular hooks like
 * `useCan` and `useHasRole` only re-render when their specific boolean decision changes.
 */
export function PermissionProvider<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>({
  permissions,
  denyPermissions,
  roles,
  wildcard,
  segmentWildcard,
  rolePermissions,
  roleHierarchy,
  policies,
  policyStrategy,
  requireResourceForPolicy,
  subject,
  scopes,
  snapshot,
  isLoading,
  loadingFallback,
  inherit = false,
  onError,
  onDenied,
  onCheck,
  children,
}: PermissionProviderProps<
  TPermission,
  TRole,
  TSubject,
  TResources
>): React.JSX.Element {
  const parentStore = useContext(PermissionStoreContext) as PermissionStore<
    TPermission,
    TRole,
    TSubject,
    TResources
  > | null;
  const parentLoadingFallback = useContext(PermissionLoadingFallbackContext);

  // Subscribe to parent store only when inherit={true}
  const parentChecker = useSyncExternalStore(
    inherit && parentStore ? parentStore.subscribe : noopSubscribe,
    () => (inherit && parentStore ? parentStore.getSnapshot() : null),
    () => (inherit && parentStore ? parentStore.getSnapshot() : null),
  );

  // Merge direct permissions only (preserving parent role_permission origins in explain())
  const effectivePermissions = useMemo(() => {
    const base =
      permissions !== undefined ? permissions : snapshot?.permissions;
    if (inherit && parentChecker) {
      return [...parentChecker.directPermissions, ...(base || [])];
    }
    return base;
  }, [inherit, parentChecker, permissions, snapshot?.permissions]);

  const effectiveDenyPermissions = useMemo(() => {
    const base =
      denyPermissions !== undefined
        ? denyPermissions
        : snapshot?.denyPermissions;
    if (inherit && parentChecker) {
      return [...parentChecker.directDenyPermissions, ...(base || [])];
    }
    return base;
  }, [inherit, parentChecker, denyPermissions, snapshot?.denyPermissions]);

  const effectiveRoles = useMemo(() => {
    const base = roles !== undefined ? roles : snapshot?.roles;
    if (inherit && parentChecker) {
      return [...parentChecker.roles, ...(base || [])];
    }
    return base;
  }, [inherit, parentChecker, roles, snapshot?.roles]);

  const effectiveRolePermissions = useMemo(() => {
    const base =
      rolePermissions !== undefined
        ? rolePermissions
        : snapshot?.rolePermissions;
    if (inherit && parentChecker && parentChecker.rolePermissions) {
      const merged: RolePermissionsMap<TRole, TPermission> = {
        ...parentChecker.rolePermissions,
      };
      if (base) {
        const keys = Object.keys(base) as (TRole | string)[];
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          const existing = merged[key] || [];
          const incoming = base[key] || [];
          merged[key] = [...existing, ...incoming];
        }
      }
      return merged;
    }
    return base;
  }, [inherit, parentChecker, rolePermissions, snapshot?.rolePermissions]);

  const effectiveRoleHierarchy = useMemo(() => {
    const base =
      roleHierarchy !== undefined ? roleHierarchy : snapshot?.roleHierarchy;
    if (inherit && parentChecker && parentChecker.roleHierarchy) {
      const merged: RoleHierarchy<TRole> = {
        ...parentChecker.roleHierarchy,
      };
      if (base) {
        const keys = Object.keys(base) as (TRole | string)[];
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          const existing = merged[key] || [];
          const incoming = base[key] || [];
          merged[key] = [...existing, ...incoming];
        }
      }
      return merged;
    }
    return base;
  }, [inherit, parentChecker, roleHierarchy, snapshot?.roleHierarchy]);

  const effectivePolicies = useMemo(() => {
    if (inherit && parentChecker && parentChecker.policies) {
      return {
        ...parentChecker.policies,
        ...policies,
      } as PoliciesMap<TPermission, TRole, TSubject, TResources>;
    }
    return policies;
  }, [inherit, parentChecker, policies]);

  const effectiveScopes = useMemo(() => {
    const base = scopes !== undefined ? scopes : snapshot?.scopes;
    if (inherit && parentChecker && parentChecker.scopes) {
      return {
        ...parentChecker.scopes,
        ...base,
      } as PermissionScopesMap<TPermission, TRole>;
    }
    return base;
  }, [inherit, parentChecker, scopes, snapshot?.scopes]);

  const effectiveWildcard =
    wildcard !== undefined
      ? Boolean(wildcard)
      : snapshot?.wildcard !== undefined
        ? Boolean(snapshot.wildcard)
        : inherit && parentChecker
          ? parentChecker.wildcard
          : true;

  const effectiveSegmentWildcard =
    segmentWildcard !== undefined
      ? Boolean(segmentWildcard)
      : snapshot?.segmentWildcard !== undefined
        ? Boolean(snapshot.segmentWildcard)
        : inherit && parentChecker
          ? parentChecker.segmentWildcard
          : false;

  const effectivePolicyStrategy =
    policyStrategy !== undefined
      ? policyStrategy
      : snapshot?.policyStrategy !== undefined
        ? snapshot.policyStrategy
        : inherit && parentChecker
          ? parentChecker.policyStrategy
          : 'override';

  const effectiveRequireResourceForPolicy =
    requireResourceForPolicy !== undefined
      ? Boolean(requireResourceForPolicy)
      : snapshot?.requireResourceForPolicy !== undefined
        ? Boolean(snapshot.requireResourceForPolicy)
        : inherit && parentChecker
          ? parentChecker.requireResourceForPolicy
          : false;

  const effectiveSubject =
    subject !== undefined
      ? subject
      : snapshot?.subject !== undefined
        ? snapshot.subject
        : inherit && parentChecker
          ? parentChecker.subject
          : undefined;

  const effectiveIsLoading =
    isLoading !== undefined
      ? Boolean(isLoading)
      : inherit && parentChecker
        ? parentChecker.isLoading
        : false;

  const effectiveLoadingFallback =
    loadingFallback !== undefined
      ? loadingFallback
      : inherit
        ? parentLoadingFallback
        : null;

  // Collision-free canonical keys for stable memoization
  const permissionsKey = canonicalArrayKey(effectivePermissions);
  const denyPermissionsKey = canonicalArrayKey(effectiveDenyPermissions);
  const rolesKey = canonicalArrayKey(effectiveRoles);
  const rolePermissionsKey = canonicalRecordOfArraysKey(
    effectiveRolePermissions,
  );
  const roleHierarchyKey = canonicalRecordOfArraysKey(effectiveRoleHierarchy);
  const scopesKey = effectiveScopes ? JSON.stringify(effectiveScopes) : '';

  const checkerOptions = useMemo<
    PermissionCheckerOptions<TPermission, TRole, TSubject, TResources>
  >(
    () => ({
      permissions: effectivePermissions,
      denyPermissions: effectiveDenyPermissions,
      roles: effectiveRoles,
      wildcard: effectiveWildcard,
      segmentWildcard: effectiveSegmentWildcard,
      rolePermissions: effectiveRolePermissions,
      roleHierarchy: effectiveRoleHierarchy,
      policies: effectivePolicies,
      policyStrategy: effectivePolicyStrategy,
      requireResourceForPolicy: effectiveRequireResourceForPolicy,
      subject: effectiveSubject,
      scopes: effectiveScopes,
      isLoading: effectiveIsLoading,
      onError,
      onDenied,
      onCheck,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      permissionsKey,
      denyPermissionsKey,
      rolesKey,
      effectiveWildcard,
      effectiveSegmentWildcard,
      rolePermissionsKey,
      roleHierarchyKey,
      effectivePolicies,
      effectivePolicyStrategy,
      effectiveRequireResourceForPolicy,
      effectiveSubject,
      scopesKey,
      effectiveIsLoading,
      onError,
      onDenied,
      onCheck,
    ],
  );

  const checker = useMemo(
    () => createPermissionChecker(checkerOptions),
    [checkerOptions],
  );

  // Maintain a single stable store reference across the provider lifetime
  const storeRef = useRef<PermissionStore<
    TPermission,
    TRole,
    TSubject,
    TResources
  > | null>(null);

  if (storeRef.current === null) {
    storeRef.current = new PermissionStore(checker, checkerOptions);
  } else {
    storeRef.current.syncFromProvider(checker, checkerOptions);
  }

  const store = storeRef.current;

  useEffect(() => {
    store.flushNotifications();
  }, [store, checker, checkerOptions]);

  return (
    <PermissionStoreContext.Provider value={store}>
      <PermissionContext.Provider value={store.getSnapshot()}>
        <PermissionLoadingFallbackContext.Provider
          value={effectiveLoadingFallback}
        >
          {children}
        </PermissionLoadingFallbackContext.Provider>
      </PermissionContext.Provider>
    </PermissionStoreContext.Provider>
  );
}

PermissionProvider.displayName = 'PermissionProvider';
