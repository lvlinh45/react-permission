import { useContext, useRef, useSyncExternalStore } from 'react';
import { PermissionStoreContext } from '../context/PermissionContext';
import type {
  PermissionChecker,
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
} from '../core/types';
import type { PermissionStore } from '../store/PermissionStore';

/**
 * Accesses the internal PermissionStore instance from React Context.
 * Throws a descriptive error if called outside a <PermissionProvider>.
 */
export function usePermissionStore<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(): PermissionStore<TPermission, TRole, TSubject, TResources> {
  const store = useContext(PermissionStoreContext);

  if (!store) {
    throw new Error(
      '[react-permission-control] usePermission must be used within a <PermissionProvider>. ' +
        'Please ensure your component tree is wrapped in <PermissionProvider>.',
    );
  }

  return store as PermissionStore<TPermission, TRole, TSubject, TResources>;
}

/**
 * Subscribes to a derived slice of the PermissionChecker using `useSyncExternalStore`.
 * Components only re-render when the selected value changes according to `isEqual` (defaults to `Object.is`).
 */
export function usePermissionSelector<
  TSelected,
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(
  selector: (
    checker: PermissionChecker<TPermission, TRole, TSubject, TResources>,
  ) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean = Object.is,
): TSelected {
  const store = usePermissionStore<
    TPermission,
    TRole,
    TSubject,
    TResources
  >();
  const lastResultRef = useRef<{ hasValue: boolean; value: TSelected }>({
    hasValue: false,
    value: undefined as TSelected,
  });

  const getSelectedSnapshot = (): TSelected => {
    const next = selector(store.getSnapshot());
    if (
      lastResultRef.current.hasValue &&
      isEqual(lastResultRef.current.value, next)
    ) {
      return lastResultRef.current.value;
    }
    lastResultRef.current = { hasValue: true, value: next };
    return next;
  };

  return useSyncExternalStore(
    store.subscribe,
    getSelectedSnapshot,
    getSelectedSnapshot,
  );
}

/**
 * Accesses the active PermissionChecker instance from React Context.
 * Automatically updates on both Provider prop updates and DevTools impersonation.
 */
export function usePermissionContext<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(): PermissionChecker<TPermission, TRole, TSubject, TResources> {
  const store = usePermissionStore<
    TPermission,
    TRole,
    TSubject,
    TResources
  >();

  return useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
}
