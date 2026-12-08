import { createPermissionChecker } from '../core/checker';
import type {
  PermissionAuditEvent,
  PermissionChecker,
  PermissionCheckerOptions,
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
} from '../core/types';

export interface PermissionDevOverride {
  readonly roles?: readonly string[];
  readonly permissions?: readonly string[];
  readonly denyPermissions?: readonly string[];
}

type Listener = () => void;

/**
 * Lightweight external store compatible with React 18/19 `useSyncExternalStore`.
 *
 * Benefits:
 * - Granular selector subscriptions: components using `useCan` / `useHasRole` only re-render
 *   when their specific authorization boolean changes, not on every permission tree update.
 * - Live DevTools impersonation overrides without mutating application state.
 * - Optional ring-buffer audit trail for DevTools inspection.
 */
export class PermissionStore<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
> {
  private baseChecker: PermissionChecker<
    TPermission,
    TRole,
    TSubject,
    TResources
  >;
  private baseOptions: PermissionCheckerOptions<
    TPermission,
    TRole,
    TSubject,
    TResources
  >;
  private activeChecker: PermissionChecker<
    TPermission,
    TRole,
    TSubject,
    TResources
  >;
  private override: PermissionDevOverride | null = null;
  private listeners = new Set<Listener>();
  private auditListeners = new Set<Listener>();
  private auditEntries: PermissionAuditEvent[] = [];
  private maxAuditEntries = 50;
  private auditEnabled = false;
  private auditFlushScheduled = false;
  private version = 0;
  private lastNotifiedVersion = 0;

  constructor(
    initialChecker: PermissionChecker<TPermission, TRole, TSubject, TResources>,
    initialOptions: PermissionCheckerOptions<
      TPermission,
      TRole,
      TSubject,
      TResources
    >,
  ) {
    this.baseChecker = initialChecker;
    this.baseOptions = initialOptions;
    this.activeChecker = initialChecker;
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): PermissionChecker<
    TPermission,
    TRole,
    TSubject,
    TResources
  > => {
    return this.activeChecker;
  };

  getBaseChecker = (): PermissionChecker<
    TPermission,
    TRole,
    TSubject,
    TResources
  > => {
    return this.baseChecker;
  };

  getOverride = (): PermissionDevOverride | null => {
    return this.override;
  };

  /**
   * Synchronizes updated checker from Provider render pass without invoking listeners during render.
   * Call `flushNotifications()` inside `useEffect` to notify memoized subscribers safely.
   */
  syncFromProvider(
    nextChecker: PermissionChecker<TPermission, TRole, TSubject, TResources>,
    nextOptions: PermissionCheckerOptions<
      TPermission,
      TRole,
      TSubject,
      TResources
    >,
  ): void {
    if (this.baseChecker === nextChecker && this.baseOptions === nextOptions) {
      return;
    }
    this.baseChecker = nextChecker;
    this.baseOptions = nextOptions;
    this.rebuildActiveChecker();
    this.version++;
  }

  /**
   * Notifies subscribers if `syncFromProvider` changed the active checker since the last flush.
   */
  flushNotifications(): void {
    if (this.lastNotifiedVersion !== this.version) {
      this.lastNotifiedVersion = this.version;
      this.notifyAll();
    }
  }

  /**
   * Applies a live DevTools override (impersonation) and immediately updates subscribers.
   */
  setOverride(override: PermissionDevOverride | null): void {
    this.override = override;
    this.rebuildActiveChecker();
    this.version++;
    this.lastNotifiedVersion = this.version;
    this.notifyAll();
  }

  /**
   * Clears any active DevTools override and restores real application permissions.
   */
  clearOverride(): void {
    if (this.override === null) return;
    this.setOverride(null);
  }

  /**
   * Enables or disables DevTools audit recording on the store.
   */
  setAuditRecording(enabled: boolean, maxEntries = 50): void {
    const changed =
      this.auditEnabled !== enabled || this.maxAuditEntries !== maxEntries;
    this.auditEnabled = enabled;
    this.maxAuditEntries = Math.max(1, maxEntries);
    if (this.auditEntries.length > this.maxAuditEntries) {
      this.auditEntries = this.auditEntries.slice(0, this.maxAuditEntries);
    }
    if (changed) {
      this.rebuildActiveChecker();
      this.version++;
      this.lastNotifiedVersion = this.version;
      this.notifyAll();
    }
  }

  subscribeAudit = (listener: Listener): (() => void) => {
    this.auditListeners.add(listener);
    return () => {
      this.auditListeners.delete(listener);
    };
  };

  getAuditLog = (): readonly PermissionAuditEvent[] => {
    return this.auditEntries;
  };

  clearAuditLog(): void {
    this.auditEntries = [];
    this.notifyAuditListeners();
  }

  private recordAuditEvent = (event: PermissionAuditEvent): void => {
    this.auditEntries = [event, ...this.auditEntries].slice(
      0,
      this.maxAuditEntries,
    );
    if (!this.auditFlushScheduled) {
      this.auditFlushScheduled = true;
      queueMicrotask(() => {
        this.auditFlushScheduled = false;
        this.notifyAuditListeners();
      });
    }
  };

  private rebuildActiveChecker(): void {
    if (!this.override && !this.auditEnabled) {
      this.activeChecker = this.baseChecker;
      return;
    }

    const userOnCheck = this.baseOptions.onCheck;
    const wrappedOnCheck = this.auditEnabled
      ? (event: PermissionAuditEvent) => {
          this.recordAuditEvent(event);
          userOnCheck?.(event);
        }
      : userOnCheck;

    this.activeChecker = createPermissionChecker<
      TPermission,
      TRole,
      TSubject,
      TResources
    >({
      ...this.baseOptions,
      permissions:
        this.override?.permissions !== undefined
          ? (this.override.permissions as readonly (TPermission | string)[])
          : this.baseOptions.permissions,
      denyPermissions:
        this.override?.denyPermissions !== undefined
          ? (this.override.denyPermissions as readonly (TPermission | string)[])
          : this.baseOptions.denyPermissions,
      roles:
        this.override?.roles !== undefined
          ? (this.override.roles as readonly (TRole | string)[])
          : this.baseOptions.roles,
      onCheck: wrappedOnCheck,
    });
  }

  private notifyAll(): void {
    this.listeners.forEach((listener) => {
      listener();
    });
  }

  private notifyAuditListeners(): void {
    this.auditListeners.forEach((listener) => {
      listener();
    });
  }
}
