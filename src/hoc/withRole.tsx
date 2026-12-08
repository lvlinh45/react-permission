import React, { forwardRef } from 'react';
import { Can } from '../components/Can';
import type {
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
  StringWithAutocomplete,
} from '../core/types';
import type { WithRoleOptions } from '../types';

/**
 * Higher-Order Component (HOC) that wraps a component and only renders it
 * if the user has the required role(s).
 *
 * Supports `forwardRef` and dynamic scope extraction via `getScope`.
 *
 * @example
 * ```tsx
 * export const AdminPanel = withRole(BaseAdminPanel, 'admin', {
 *   fallback: <UnauthorizedNotice />,
 * });
 * ```
 */
export function withRole<
  P extends object,
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(
  Component: React.ComponentType<P>,
  role:
    | StringWithAutocomplete<TRole>
    | readonly StringWithAutocomplete<TRole>[],
  options?: WithRoleOptions<P, TPermission, TRole, TSubject, TResources>,
) {
  const { getScope, ...canOptions } = options ?? {};

  const WrappedComponent = forwardRef<unknown, P>((props, ref) => {
    const isArray = Array.isArray(role);
    const typedProps = props as P;
    const dynamicScope =
      typeof getScope === 'function' ? getScope(typedProps) : canOptions.scope;

    const componentProps =
      ref !== null
        ? ({ ...typedProps, ref } as P & { ref: React.ForwardedRef<unknown> })
        : typedProps;

    return (
      <Can<TPermission, TRole, TSubject, TResources>
        role={!isArray ? (role as StringWithAutocomplete<TRole>) : undefined}
        roles={
          isArray
            ? (role as readonly StringWithAutocomplete<TRole>[])
            : undefined
        }
        {...canOptions}
        scope={dynamicScope}
      >
        <Component {...componentProps} />
      </Can>
    );
  });

  const name = Component.displayName || Component.name || 'Component';
  WrappedComponent.displayName = `withRole(${name})`;

  return WrappedComponent;
}
