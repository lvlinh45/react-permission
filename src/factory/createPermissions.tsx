import React from 'react';
import { Can as BaseCan } from '../components/Can';
import { Cannot as BaseCannot } from '../components/Cannot';
import {
  PermissionCase as BasePermissionCase,
  PermissionDefault as BasePermissionDefault,
  PermissionSwitch as BasePermissionSwitch,
} from '../components/PermissionSwitch';
import { PermissionProvider as BasePermissionProvider } from '../context/PermissionProvider';
import { createPermissionChecker } from '../core/checker';
import type {
  PermissionChecker,
  PermissionCheckerOptions,
  PermissionExplanation,
  PermissionMode,
  ResourceFor,
  StringWithAutocomplete,
} from '../core/types';
import { withPermission as baseWithPermission } from '../hoc/withPermission';
import { withRole as baseWithRole } from '../hoc/withRole';
import { useAuthorizedItems as baseUseAuthorizedItems } from '../hooks/useAuthorizedItems';
import { useCan as baseUseCan } from '../hooks/useCan';
import { useCannot as baseUseCannot } from '../hooks/useCannot';
import { useExplain as baseUseExplain } from '../hooks/useExplain';
import { useGuardedCallback as baseUseGuardedCallback } from '../hooks/useGuardedCallback';
import {
  type HasRoleHookOptions,
  useHasRole as baseUseHasRole,
} from '../hooks/useHasRole';
import { usePermission as baseUsePermission } from '../hooks/usePermission';
import { useScopedPermission as baseUseScopedPermission } from '../hooks/useScopedPermission';
import type {
  CanProps,
  GuardedCallbackOptions,
  PermissionCaseProps,
  PermissionHookOptions,
  PermissionProviderProps,
  PermissionSchema,
  WithPermissionOptions,
  WithRoleOptions,
} from '../types';

type SchemaPermission<S extends PermissionSchema> = S['permissions'] extends string
  ? S['permissions']
  : string;

type SchemaRole<S extends PermissionSchema> = S['roles'] extends string
  ? S['roles']
  : string;

type SchemaSubject<S extends PermissionSchema> = 'subject' extends keyof S
  ? S['subject']
  : unknown;

type SchemaResources<S extends PermissionSchema> =
  S['resources'] extends Record<string, unknown>
    ? S['resources']
    : Record<string, unknown>;

/**
 * Factory that binds your application's `permissions`, `roles`, `subject`, and `resources`
 * schema once and returns fully typed Components, Hooks, HOCs, and standalone checker creator.
 *
 * Eliminates repetitive `<AppPermission, AppRole>` generics across your entire codebase.
 *
 * @example
 * ```ts
 * export const {
 *   PermissionProvider,
 *   Can,
 *   Cannot,
 *   useCan,
 *   useExplain,
 *   usePermission,
 *   createChecker,
 * } = createPermissions<{
 *   permissions: 'posts.read' | 'posts.edit' | 'posts.delete';
 *   roles: 'admin' | 'editor' | 'viewer';
 *   subject: { id: string; orgId: string };
 *   resources: {
 *     'posts.edit': Post;
 *     'posts.delete': Post;
 *   };
 * }>();
 * ```
 */
export function createPermissions<TSchema extends PermissionSchema>() {
  type TPerm = SchemaPermission<TSchema>;
  type TRole = SchemaRole<TSchema>;
  type TSubj = SchemaSubject<TSchema>;
  type TRes = SchemaResources<TSchema>;

  const TypedProvider = (
    props: PermissionProviderProps<TPerm, TRole, TSubj, TRes>,
  ) => <BasePermissionProvider<TPerm, TRole, TSubj, TRes> {...props} />;
  TypedProvider.displayName = 'PermissionProvider';

  const TypedCase = (
    props: PermissionCaseProps<TPerm, TRole, TSubj, TRes>,
  ) => <BasePermissionCase<TPerm, TRole, TSubj, TRes> {...props} />;
  TypedCase.displayName = 'PermissionCase';
  (TypedCase as unknown as Record<string, boolean>)['__PERMISSION_CASE__'] =
    true;

  const TypedCanBase = (props: CanProps<TPerm, TRole, TSubj, TRes>) => (
    <BaseCan<TPerm, TRole, TSubj, TRes> {...props} />
  );
  TypedCanBase.displayName = 'Can';

  const TypedCan = Object.assign(TypedCanBase, {
    Switch: BasePermissionSwitch,
    Case: TypedCase,
    Default: BasePermissionDefault,
  });

  const TypedCannot = (props: CanProps<TPerm, TRole, TSubj, TRes>) => (
    <BaseCannot<TPerm, TRole, TSubj, TRes> {...props} />
  );
  TypedCannot.displayName = 'Cannot';

  function useTypedPermission(): PermissionChecker<TPerm, TRole, TSubj, TRes> {
    return baseUsePermission<TPerm, TRole, TSubj, TRes>();
  }

  function useTypedScopedPermission(
    scopeId: string,
  ): PermissionChecker<TPerm, TRole, TSubj, TRes> {
    return baseUseScopedPermission<TPerm, TRole, TSubj, TRes>(scopeId);
  }

  function useTypedCan<P extends StringWithAutocomplete<TPerm>>(
    permission: P,
    options?: PermissionHookOptions<ResourceFor<TRes, P>>,
  ): boolean;
  function useTypedCan(
    permission: readonly StringWithAutocomplete<TPerm>[],
    optionsOrMode?: PermissionHookOptions<unknown> | PermissionMode,
  ): boolean;
  function useTypedCan<P extends StringWithAutocomplete<TPerm>>(
    permission: P,
    resource: ResourceFor<TRes, P>,
    mode?: PermissionMode,
  ): boolean;
  function useTypedCan(
    permission:
      | StringWithAutocomplete<TPerm>
      | readonly StringWithAutocomplete<TPerm>[],
    resourceOrModeOrOptions?: unknown,
    mode?: PermissionMode,
  ): boolean {
    return baseUseCan<TPerm>(
      permission as StringWithAutocomplete<TPerm>,
      resourceOrModeOrOptions as never,
      mode,
    );
  }

  function useTypedCannot<P extends StringWithAutocomplete<TPerm>>(
    permission: P,
    options?: PermissionHookOptions<ResourceFor<TRes, P>>,
  ): boolean;
  function useTypedCannot(
    permission: readonly StringWithAutocomplete<TPerm>[],
    optionsOrMode?: PermissionHookOptions<unknown> | PermissionMode,
  ): boolean;
  function useTypedCannot<P extends StringWithAutocomplete<TPerm>>(
    permission: P,
    resource: ResourceFor<TRes, P>,
    mode?: PermissionMode,
  ): boolean;
  function useTypedCannot(
    permission:
      | StringWithAutocomplete<TPerm>
      | readonly StringWithAutocomplete<TPerm>[],
    resourceOrModeOrOptions?: unknown,
    mode?: PermissionMode,
  ): boolean {
    return baseUseCannot<TPerm>(
      permission as StringWithAutocomplete<TPerm>,
      resourceOrModeOrOptions as never,
      mode,
    );
  }

  function useTypedHasRole(
    role:
      | StringWithAutocomplete<TRole>
      | readonly StringWithAutocomplete<TRole>[],
    modeOrOptions?: PermissionMode | HasRoleHookOptions,
  ): boolean {
    return baseUseHasRole<TRole>(role, modeOrOptions);
  }

  function useTypedExplain<P extends StringWithAutocomplete<TPerm>>(
    permission: P,
    resourceOrOptions?:
      | ResourceFor<TRes, P>
      | PermissionHookOptions<ResourceFor<TRes, P>>,
  ): PermissionExplanation {
    return baseUseExplain<TPerm>(permission, resourceOrOptions as never);
  }

  function useTypedGuardedCallback<
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    TArgs extends any[],
    TReturn,
    P extends StringWithAutocomplete<TPerm> = StringWithAutocomplete<TPerm>,
  >(
    permission: P | readonly StringWithAutocomplete<TPerm>[],
    callback: (...args: TArgs) => TReturn,
    options?: GuardedCallbackOptions<ResourceFor<TRes, P>>,
  ): (...args: TArgs) => TReturn | undefined {
    return baseUseGuardedCallback<TArgs, TReturn, TPerm>(
      permission as StringWithAutocomplete<TPerm>,
      callback,
      options as never,
    );
  }

  function useTypedAuthorizedItems<TItem>(
    items: readonly TItem[],
    permission:
      | StringWithAutocomplete<TPerm>
      | ((item: TItem) => StringWithAutocomplete<TPerm> | null | undefined),
    options?: {
      getResource?: (item: TItem) => unknown;
      scope?: string;
    },
  ): TItem[] {
    return baseUseAuthorizedItems<TItem, TPerm>(items, permission, options);
  }

  function typedWithPermission<P extends object>(
    Component: React.ComponentType<P>,
    permission:
      | StringWithAutocomplete<TPerm>
      | readonly StringWithAutocomplete<TPerm>[],
    options?: WithPermissionOptions<P, TPerm, TRole, TSubj, TRes>,
  ) {
    return baseWithPermission<P, TPerm, TRole, TSubj, TRes>(
      Component,
      permission,
      options,
    );
  }

  function typedWithRole<P extends object>(
    Component: React.ComponentType<P>,
    role:
      | StringWithAutocomplete<TRole>
      | readonly StringWithAutocomplete<TRole>[],
    options?: WithRoleOptions<P, TPerm, TRole, TSubj, TRes>,
  ) {
    return baseWithRole<P, TPerm, TRole, TSubj, TRes>(Component, role, options);
  }

  function createTypedChecker(
    options?: PermissionCheckerOptions<TPerm, TRole, TSubj, TRes>,
  ): PermissionChecker<TPerm, TRole, TSubj, TRes> {
    return createPermissionChecker<TPerm, TRole, TSubj, TRes>(options);
  }

  return {
    PermissionProvider: TypedProvider,
    Can: TypedCan,
    Cannot: TypedCannot,
    PermissionSwitch: BasePermissionSwitch,
    PermissionCase: TypedCase,
    PermissionDefault: BasePermissionDefault,
    usePermission: useTypedPermission,
    useScopedPermission: useTypedScopedPermission,
    useCan: useTypedCan,
    useCannot: useTypedCannot,
    useHasRole: useTypedHasRole,
    useExplain: useTypedExplain,
    useGuardedCallback: useTypedGuardedCallback,
    useAuthorizedItems: useTypedAuthorizedItems,
    withPermission: typedWithPermission,
    withRole: typedWithRole,
    createChecker: createTypedChecker,
  };
}
