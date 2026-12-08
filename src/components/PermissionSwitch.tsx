import React, { Fragment, isValidElement, useContext } from 'react';
import { PermissionLoadingFallbackContext } from '../context/PermissionContext';
import type {
  RegisteredPermission,
  RegisteredResourceMap,
  RegisteredRole,
  RegisteredSubject,
} from '../core/types';
import { usePermissionContext } from '../hooks/usePermissionContext';
import type {
  PermissionCaseProps,
  PermissionDefaultProps,
  PermissionSwitchProps,
} from '../types';
import { evaluateCondition } from './condition';

const CASE_MARKER = '__PERMISSION_CASE__';
const DEFAULT_MARKER = '__PERMISSION_DEFAULT__';

interface MarkedComponent {
  displayName?: string;
  name?: string;
  [CASE_MARKER]?: boolean;
  [DEFAULT_MARKER]?: boolean;
}

/**
 * Declares a conditional case inside a <PermissionSwitch /> or <Can.Switch /> block.
 */
export function PermissionCase<
  TPermission extends string = RegisteredPermission,
  TRole extends string = RegisteredRole,
  TSubject = RegisteredSubject,
  TResources extends Record<string, unknown> = RegisteredResourceMap,
>(
  props: PermissionCaseProps<TPermission, TRole, TSubject, TResources>,
): React.ReactNode {
  return props.children ?? null;
}
PermissionCase.displayName = 'PermissionCase';
(PermissionCase as MarkedComponent)[CASE_MARKER] = true;

/**
 * Declares the default fallback case inside a <PermissionSwitch /> or <Can.Switch /> block.
 * Rendered when none of the preceding cases match.
 */
export function PermissionDefault(
  props: PermissionDefaultProps,
): React.ReactNode {
  return props.children ?? null;
}
PermissionDefault.displayName = 'PermissionDefault';
(PermissionDefault as MarkedComponent)[DEFAULT_MARKER] = true;

/**
 * Recursively flattens `React.Fragment` children so `<Can.Case>` elements wrapped in
 * fragments work seamlessly inside `<Can.Switch>`.
 */
function flattenSwitchChildren(children: React.ReactNode): React.ReactNode[] {
  const result: React.ReactNode[] = [];
  React.Children.forEach(children, (child) => {
    if (isValidElement(child) && child.type === Fragment) {
      const fragmentProps = child.props as { children?: React.ReactNode };
      result.push(...flattenSwitchChildren(fragmentProps.children));
    } else if (child !== null && child !== undefined && typeof child !== 'boolean') {
      result.push(child);
    }
  });
  return result;
}

/**
 * Declarative switch-case authorization component.
 * Evaluates child Cases sequentially (including those inside React.Fragment)
 * and renders the first matching case.
 */
export function PermissionSwitch({
  fallback = null,
  scope,
  isLoading,
  loadingFallback,
  children,
}: PermissionSwitchProps): React.ReactNode {
  const checker = usePermissionContext();
  const parentLoadingFallback = useContext(PermissionLoadingFallbackContext);

  const effectiveLoading =
    isLoading !== undefined ? Boolean(isLoading) : checker.isLoading;
  const effectiveFallback =
    loadingFallback !== undefined ? loadingFallback : parentLoadingFallback;

  if (effectiveLoading) {
    return effectiveFallback ?? null;
  }

  const childArray = flattenSwitchChildren(children);
  let defaultChild: React.ReactElement<PermissionDefaultProps> | null = null;

  for (let i = 0; i < childArray.length; i++) {
    const child = childArray[i];
    if (!isValidElement(child)) continue;

    const childType = child.type as MarkedComponent;
    const displayName = childType.displayName || childType.name;

    // Check if this is the Default branch (minification-safe via symbol/property marker)
    if (
      childType === PermissionDefault ||
      childType[DEFAULT_MARKER] === true ||
      displayName === 'PermissionDefault' ||
      displayName === 'Can.Default'
    ) {
      if (!defaultChild) {
        defaultChild = child as React.ReactElement<PermissionDefaultProps>;
      }
      continue;
    }

    // Check if this is a Case branch
    const isCase =
      childType === PermissionCase ||
      childType[CASE_MARKER] === true ||
      displayName === 'PermissionCase' ||
      displayName === 'Can.Case';

    if (isCase) {
      const caseProps = child.props as PermissionCaseProps;
      const effectiveCaseProps =
        caseProps.scope === undefined && scope !== undefined
          ? { ...caseProps, scope }
          : caseProps;

      if (evaluateCondition(effectiveCaseProps, checker)) {
        return (caseProps.children as React.ReactNode) ?? null;
      }
    }
  }

  // If no case matched, render default child if present
  if (defaultChild) {
    return defaultChild.props.children ?? null;
  }

  return fallback ?? null;
}

PermissionSwitch.displayName = 'PermissionSwitch';
PermissionSwitch.Case = PermissionCase;
PermissionSwitch.Default = PermissionDefault;
