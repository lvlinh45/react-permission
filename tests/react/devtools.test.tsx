import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Can, PermissionProvider, useCan } from '../../src';
import { PermissionDevTools } from '../../src/devtools';

function DemoArea() {
  const canDelete = useCan('posts.delete');
  return (
    <div>
      <Can role="admin" fallback={<span data-testid="no-admin">No Admin</span>}>
        <span data-testid="admin-only">Admin Secret</span>
      </Can>
      <span data-testid="can-delete">{String(canDelete)}</span>
    </div>
  );
}

describe('<PermissionDevTools />', () => {
  it('allows live role/permission impersonation, explain testing, audit viewing, and reset', () => {
    render(
      <PermissionProvider
        roles={['viewer']}
        permissions={['posts.read']}
        rolePermissions={{ admin: ['posts.*'] }}
      >
        <DemoArea />
        <PermissionDevTools />
      </PermissionProvider>,
    );

    expect(screen.getByTestId('no-admin')).toBeInTheDocument();
    expect(screen.getByTestId('can-delete')).toHaveTextContent('false');

    // Open DevTools panel
    act(() => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Open Permission DevTools' }),
      );
    });
    expect(
      screen.getByRole('dialog', { name: 'Permission DevTools' }),
    ).toBeInTheDocument();

    // Impersonate 'admin' role live
    const roleInput = screen.getByPlaceholderText('Add role (e.g. admin)');
    act(() => {
      fireEvent.change(roleInput, { target: { value: 'admin' } });
      fireEvent.submit(roleInput.closest('form')!);
    });

    // App UI updates instantaneously!
    expect(screen.getByTestId('admin-only')).toBeInTheDocument();
    expect(screen.getByTestId('can-delete')).toHaveTextContent('true');

    // Add an explicit !posts.delete deny override live
    const permInput = screen.getByPlaceholderText(
      'Add permission or !deny (e.g. !posts.delete)',
    );
    act(() => {
      fireEvent.change(permInput, { target: { value: '!posts.delete' } });
      fireEvent.submit(permInput.closest('form')!);
    });
    expect(screen.getByTestId('can-delete')).toHaveTextContent('false');

    // Switch to Explain Tester tab
    act(() => {
      fireEvent.click(screen.getByText('Explain Tester'));
    });
    const explainInput = screen.getByPlaceholderText(
      'Enter permission to explain (e.g. posts.delete)',
    );
    act(() => {
      fireEvent.change(explainInput, { target: { value: 'posts.delete' } });
    });
    expect(screen.getByText(/DENIED \(denied_explicit\)/)).toBeInTheDocument();

    // Switch to Audit tab
    act(() => {
      fireEvent.click(screen.getByText(/^Audit \(/));
    });
    expect(screen.getByText('Denied only')).toBeInTheDocument();

    // Reset override restores original viewer state
    act(() => {
      fireEvent.click(screen.getByText('Reset'));
    });
    expect(screen.getByTestId('no-admin')).toBeInTheDocument();
    expect(screen.getByTestId('can-delete')).toHaveTextContent('false');
  });
});
