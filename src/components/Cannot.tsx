import React from 'react';
import type {
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
} from '../core/types';
import type { CanProps } from '../types';
import { Can } from './Can';

/**
 * Inverse declarative component for rendering children when permissions/roles are NOT granted.
 *
 * @example
 * ```tsx
 * <Cannot permission="premium.feature" fallback={<PremiumDashboard />}>
 *   <UpgradeBanner />
 * </Cannot>
 * ```
 */
export function Cannot<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(props: CanProps<TPermission, TRole, TSubject, TResources>): React.ReactNode {
  return <Can {...props} not={props.not === undefined ? true : !props.not} />;
}

Cannot.displayName = 'Cannot';
