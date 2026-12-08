import React, { forwardRef } from 'react';
import { Can } from '../components/Can';
import type {
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
  StringWithAutocomplete,
} from '../core/types';
import type { WithPermissionOptions } from '../types';

/**
 * Higher-Order Component (HOC) that wraps a component and only renders it
 * if the user has the required permission(s).
 *
 * Supports `forwardRef` and dynamic ABAC resource/scope extraction via `getResource` / `getScope`.
 *
 * @example
 * ```tsx
 * export const EditPostButton = withPermission(BaseButton, 'posts.edit', {
 *   getResource: (props) => props.post,
 *   fallback: <DisabledPlaceholder />,
 * });
 * ```
 */
export function withPermission<
  P extends object,
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(
  Component: React.ComponentType<P>,
  permission:
    | StringWithAutocomplete<TPermission>
    | readonly StringWithAutocomplete<TPermission>[],
  options?: WithPermissionOptions<
    P,
    TPermission,
    TRole,
    TSubject,
    TResources
  >,
) {
  const { getResource, getScope, ...canOptions } = options ?? {};

  const WrappedComponent = forwardRef<unknown, P>((props, ref) => {
    const isArray = Array.isArray(permission);
    const typedProps = props as P;
    const dynamicResource =
      typeof getResource === 'function'
        ? getResource(typedProps)
        : canOptions.resource;
    const dynamicScope =
      typeof getScope === 'function' ? getScope(typedProps) : canOptions.scope;

    const componentProps =
      ref !== null
        ? ({ ...typedProps, ref } as P & { ref: React.ForwardedRef<unknown> })
        : typedProps;

    return (
      <Can<TPermission, TRole, TSubject, TResources>
        permission={
          !isArray
            ? (permission as StringWithAutocomplete<TPermission>)
            : undefined
        }
        permissions={
          isArray
            ? (permission as readonly StringWithAutocomplete<TPermission>[])
            : undefined
        }
        {...canOptions}
        resource={dynamicResource}
        scope={dynamicScope}
      >
        <Component {...componentProps} />
      </Can>
    );
  });

  const name = Component.displayName || Component.name || 'Component';
  WrappedComponent.displayName = `withPermission(${name})`;

  return WrappedComponent;
}
