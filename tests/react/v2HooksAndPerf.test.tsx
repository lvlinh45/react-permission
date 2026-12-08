import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  Can,
  PermissionProvider,
  useAuthorizedItems,
  useCan,
  useCannot,
  useExplain,
  useGuardedCallback,
  useHasRole,
  useScopedPermission,
} from '../../src';

describe('v2.0 Hooks, Regression Fixes & Granular Re-render Performance', () => {
  it('prevents unnecessary re-renders via useSyncExternalStore selector diffing', () => {
    const stableRenderSpy = vi.fn();
    const billingRenderSpy = vi.fn();

    const StablePostsButton = React.memo(function StablePostsButton() {
      stableRenderSpy();
      const canView = useCan('posts.view');
      return <div data-testid="stable">{canView ? 'CAN_VIEW' : 'NO_VIEW'}</div>;
    });

    const BillingButton = React.memo(function BillingButton() {
      billingRenderSpy();
      const canBill = useCan('billing.edit');
      return (
        <div data-testid="billing">{canBill ? 'CAN_BILL' : 'NO_BILL'}</div>
      );
    });

    const StableCanWrapper = React.memo(function StableCanWrapper() {
      return (
        <>
          <StablePostsButton />
          <BillingButton />
        </>
      );
    });

    function App() {
      const [perms, setPerms] = useState<string[]>(['posts.view']);
      return (
        <div>
          <button
            data-testid="grant-billing"
            onClick={() => setPerms(['posts.view', 'billing.edit'])}
          >
            Grant Billing
          </button>
          <PermissionProvider permissions={perms}>
            <StableCanWrapper />
          </PermissionProvider>
        </div>
      );
    }

    render(<App />);

    expect(stableRenderSpy).toHaveBeenCalledTimes(1);
    expect(billingRenderSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('billing')).toHaveTextContent('NO_BILL');

    act(() => {
      fireEvent.click(screen.getByTestId('grant-billing'));
    });

    // BillingButton MUST re-render because its permission changed
    expect(screen.getByTestId('billing')).toHaveTextContent('CAN_BILL');
    expect(billingRenderSpy).toHaveBeenCalledTimes(2);

    // StablePostsButton MUST NOT re-render because 'posts.view' remained true
    expect(stableRenderSpy).toHaveBeenCalledTimes(1);
  });

  it('fails closed on empty permission/role arrays (regression fix)', () => {
    function EmptyCheckConsumer() {
      const canEmptyAll = useCan([]);
      const canEmptyAny = useCan([], 'any');
      const cannotEmpty = useCannot([]);
      const hasRoleEmpty = useHasRole([]);

      return (
        <div>
          <span data-testid="can-empty-all">{String(canEmptyAll)}</span>
          <span data-testid="can-empty-any">{String(canEmptyAny)}</span>
          <span data-testid="cannot-empty">{String(cannotEmpty)}</span>
          <span data-testid="role-empty">{String(hasRoleEmpty)}</span>
        </div>
      );
    }

    render(
      <PermissionProvider permissions={['*']} roles={['superadmin']}>
        <EmptyCheckConsumer />
      </PermissionProvider>,
    );

    expect(screen.getByTestId('can-empty-all')).toHaveTextContent('false');
    expect(screen.getByTestId('can-empty-any')).toHaveTextContent('false');
    expect(screen.getByTestId('cannot-empty')).toHaveTextContent('true');
    expect(screen.getByTestId('role-empty')).toHaveTextContent('false');
  });

  it('disambiguates resource values equal to "all" or "any" via options object', () => {
    function AmbiguityConsumer() {
      // Previously passing 'all' as 2nd arg would be misread as mode='all'
      const canAll = useCan('channels.post', { resource: 'all' });
      const canGeneral = useCan('channels.post', { resource: 'general' });

      return (
        <div>
          <span data-testid="can-all">{String(canAll)}</span>
          <span data-testid="can-general">{String(canGeneral)}</span>
        </div>
      );
    }

    render(
      <PermissionProvider
        policies={{
          'channels.post': (channelName: string) => channelName === 'all',
        }}
      >
        <AmbiguityConsumer />
      </PermissionProvider>,
    );

    expect(screen.getByTestId('can-all')).toHaveTextContent('true');
    expect(screen.getByTestId('can-general')).toHaveTextContent('false');
  });

  it('provides live diagnostic explanations with useExplain()', () => {
    function DeleteButton() {
      const exp = useExplain('posts.delete');
      return (
        <button disabled={!exp.allowed} title={exp.reason} data-testid="del">
          {exp.matchedType}
        </button>
      );
    }

    render(
      <PermissionProvider permissions={['posts.*', '!posts.delete']}>
        <DeleteButton />
      </PermissionProvider>,
    );

    const btn = screen.getByTestId('del');
    expect(btn).toBeDisabled();
    expect(btn).toHaveTextContent('denied_explicit');
    expect(btn.getAttribute('title')).toContain('posts.delete');
  });

  it('protects event handlers with useGuardedCallback() and invokes onDenied', () => {
    const onExecute = vi.fn();
    const onDenied = vi.fn();

    function ActionPanel() {
      const [perms, setPerms] = useState<string[]>(['posts.read']);

      return (
        <div>
          <button
            data-testid="upgrade"
            onClick={() => setPerms(['posts.read', 'posts.delete'])}
          >
            Upgrade
          </button>
          <PermissionProvider permissions={perms}>
            <GuardedButton />
          </PermissionProvider>
        </div>
      );
    }

    function GuardedButton() {
      const guardedDelete = useGuardedCallback(
        'posts.delete',
        (id: string) => onExecute(id),
        { onDenied },
      );

      return (
        <button data-testid="delete" onClick={() => guardedDelete('post-42')}>
          Delete
        </button>
      );
    }

    render(<ActionPanel />);

    // First click denied
    act(() => {
      fireEvent.click(screen.getByTestId('delete'));
    });
    expect(onExecute).not.toHaveBeenCalled();
    expect(onDenied).toHaveBeenCalledTimes(1);
    expect(onDenied.mock.calls[0][0].allowed).toBe(false);

    // Upgrade permissions and click again (verifies zero stale closures)
    act(() => {
      fireEvent.click(screen.getByTestId('upgrade'));
    });
    act(() => {
      fireEvent.click(screen.getByTestId('delete'));
    });
    expect(onExecute).toHaveBeenCalledWith('post-42');
  });

  it('filters UI collections with useAuthorizedItems() and evaluates scopes with useScopedPermission()', () => {
    const NAV = [
      { id: 'home', perm: null },
      { id: 'analytics', perm: 'analytics.view' },
      { id: 'billing', perm: 'billing.manage' },
    ];

    function Sidebar() {
      const items = useAuthorizedItems(NAV, (item) => item.perm, {
        scope: 'ws-pro',
      });
      const wsPro = useScopedPermission('ws-pro');
      const wsFree = useScopedPermission('ws-free');

      return (
        <div>
          <div data-testid="nav">{items.map((i) => i.id).join(',')}</div>
          <div data-testid="pro-billing">
            {String(wsPro.can('billing.manage'))}
          </div>
          <div data-testid="free-billing">
            {String(wsFree.can('billing.manage'))}
          </div>
          <Can permission="billing.manage" scope="ws-pro">
            <span data-testid="scoped-can">Scoped Pro Billing</span>
          </Can>
        </div>
      );
    }

    render(
      <PermissionProvider
        permissions={['analytics.view']}
        scopes={{
          'ws-pro': { permissions: ['billing.manage'] },
          'ws-free': { denyPermissions: ['analytics.view'] },
        }}
      >
        <Sidebar />
      </PermissionProvider>,
    );

    expect(screen.getByTestId('nav')).toHaveTextContent(
      'home,analytics,billing',
    );
    expect(screen.getByTestId('pro-billing')).toHaveTextContent('true');
    expect(screen.getByTestId('free-billing')).toHaveTextContent('false');
    expect(screen.getByTestId('scoped-can')).toBeInTheDocument();
  });
});
