import { createRef, forwardRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  Can,
  createPermissionChecker,
  createPermissions,
  PermissionProvider,
  usePermission,
  withPermission,
  withRole,
} from '../../src';

interface Post {
  id: string;
  authorId: string;
}

interface CurrentUser {
  id: string;
  orgId: string;
}

type AppPerm = 'posts.read' | 'posts.edit' | 'posts.delete' | 'billing.view';
type AppRole = 'admin' | 'editor' | 'viewer';

const AppAuth = createPermissions<{
  permissions: AppPerm;
  roles: AppRole;
  subject: CurrentUser;
  resources: {
    'posts.edit': Post;
    'posts.delete': Post;
  };
}>();

describe('v2.0 Factory, Components, HOCs & Inherit Fixes', () => {
  it('supports zero-boilerplate createPermissions() factory with typed resources and subject', () => {
    const myPost: Post = { id: 'p1', authorId: 'u1' };
    const otherPost: Post = { id: 'p2', authorId: 'u2' };

    function PostActions() {
      const canEditMine = AppAuth.useCan('posts.edit', { resource: myPost });
      const canEditOther = AppAuth.useCan('posts.edit', {
        resource: otherPost,
      });
      const exp = AppAuth.useExplain('posts.edit', { resource: otherPost });

      return (
        <div>
          <span data-testid="mine">{String(canEditMine)}</span>
          <span data-testid="other">{String(canEditOther)}</span>
          <span data-testid="reason">{exp.matchedType}</span>
          <AppAuth.Can permission="posts.edit" resource={myPost}>
            <span data-testid="can-edit-mine">Edit My Post</span>
          </AppAuth.Can>
          <AppAuth.Can.Switch>
            <AppAuth.Can.Case role="admin">
              <span>Admin Branch</span>
            </AppAuth.Can.Case>
            <AppAuth.Can.Case role="editor">
              <span data-testid="editor-branch">Editor Branch</span>
            </AppAuth.Can.Case>
          </AppAuth.Can.Switch>
        </div>
      );
    }

    render(
      <AppAuth.PermissionProvider
        subject={{ id: 'u1', orgId: 'org-1' }}
        roles={['editor']}
        policies={{
          'posts.edit': (post, { subject, hasRole }) =>
            post.authorId === subject?.id || hasRole('admin'),
        }}
      >
        <PostActions />
      </AppAuth.PermissionProvider>,
    );

    expect(screen.getByTestId('mine')).toHaveTextContent('true');
    expect(screen.getByTestId('other')).toHaveTextContent('false');
    expect(screen.getByTestId('reason')).toHaveTextContent('policy');
    expect(screen.getByTestId('can-edit-mine')).toBeInTheDocument();
    expect(screen.getByTestId('editor-branch')).toBeInTheDocument();
  });

  it('passes explanation into <Can> render prop for tooltips and inline feedback', () => {
    render(
      <PermissionProvider permissions={['posts.*', '!posts.delete']}>
        <Can permission="posts.delete">
          {({ allowed, explanation }) => (
            <button data-testid="btn" disabled={!allowed}>
              {explanation?.matchedType}
            </button>
          )}
        </Can>
      </PermissionProvider>,
    );

    const btn = screen.getByTestId('btn');
    expect(btn).toBeDisabled();
    expect(btn).toHaveTextContent('denied_explicit');
  });

  it('flattens React.Fragment children inside <Can.Switch>', () => {
    render(
      <PermissionProvider roles={['editor']}>
        <Can.Switch fallback={<span>Fallback</span>}>
          <>
            <Can.Case role="superadmin">
              <span>SuperAdmin</span>
            </Can.Case>
            <Can.Case role="editor">
              <span data-testid="fragment-match">Fragment Editor</span>
            </Can.Case>
          </>
          <Can.Default>
            <span>Default</span>
          </Can.Default>
        </Can.Switch>
      </PermissionProvider>,
    );

    expect(screen.getByTestId('fragment-match')).toBeInTheDocument();
  });

  it('forwards refs and extracts dynamic ABAC resources in withPermission & withRole', () => {
    const BaseInput = forwardRef<HTMLInputElement, { post: Post }>(
      ({ post }, ref) => (
        <input ref={ref} data-testid={`input-${post.id}`} defaultValue={post.id} />
      ),
    );
    BaseInput.displayName = 'BaseInput';

    const GuardedInput = withPermission(BaseInput, 'posts.edit', {
      getResource: (props) => props.post,
      fallback: <span data-testid="denied">Locked</span>,
    });

    const BaseBadge = forwardRef<HTMLSpanElement, { label: string }>(
      ({ label }, ref) => (
        <span ref={ref} data-testid="role-badge">
          {label}
        </span>
      ),
    );
    const AdminBadge = withRole(BaseBadge, 'admin');

    const inputRef = createRef<HTMLInputElement>();
    const badgeRef = createRef<HTMLSpanElement>();

    render(
      <PermissionProvider
        subject={{ id: 'u1' }}
        roles={['admin']}
        policies={{
          'posts.edit': (p: Post, { subject }) =>
            p.authorId === (subject as { id: string })?.id,
        }}
      >
        <GuardedInput ref={inputRef} post={{ id: 'p1', authorId: 'u1' }} />
        <GuardedInput post={{ id: 'p2', authorId: 'u2' }} />
        <AdminBadge ref={badgeRef} label="Admin" />
      </PermissionProvider>,
    );

    expect(screen.getByTestId('input-p1')).toBeInTheDocument();
    expect(inputRef.current).toBeInstanceOf(HTMLInputElement);
    expect(screen.getByTestId('denied')).toBeInTheDocument();
    expect(badgeRef.current).toBeInstanceOf(HTMLSpanElement);
  });

  it('preserves role_permission explain origins and wildcard=false across inherit={true}', () => {
    function ChildInspector() {
      const { explain, can, wildcard } = usePermission();
      const exp = explain('posts.read');
      return (
        <div>
          <span data-testid="matched-type">{exp.matchedType}</span>
          <span data-testid="role">{exp.role ?? ''}</span>
          <span data-testid="wildcard-flag">{String(wildcard)}</span>
          <span data-testid="wildcard-eval">{String(can('docs.edit'))}</span>
          <span data-testid="denied-inherited">
            {String(can('posts.delete'))}
          </span>
        </div>
      );
    }

    render(
      <PermissionProvider
        roles={['viewer']}
        permissions={['docs.*', '!posts.delete']}
        rolePermissions={{ viewer: ['posts.read'] }}
        wildcard={false}
      >
        <PermissionProvider inherit={true} permissions={['workspace.view']}>
          <ChildInspector />
        </PermissionProvider>
      </PermissionProvider>,
    );

    // Must remain role_permission (not flattened into 'direct')
    expect(screen.getByTestId('matched-type')).toHaveTextContent(
      'role_permission',
    );
    expect(screen.getByTestId('role')).toHaveTextContent('viewer');
    // Must inherit parent wildcard={false}
    expect(screen.getByTestId('wildcard-flag')).toHaveTextContent('false');
    expect(screen.getByTestId('wildcard-eval')).toHaveTextContent('false');
    // Must inherit parent deny rules
    expect(screen.getByTestId('denied-inherited')).toHaveTextContent('false');
  });

  it('hydrates PermissionProvider directly from an SSR snapshot', () => {
    const serverChecker = createPermissionChecker({
      roles: ['editor'],
      rolePermissions: { editor: ['posts.edit'] },
      denyPermissions: ['posts.delete'],
    });
    const snapshot = JSON.parse(JSON.stringify(serverChecker.toSnapshot()));

    render(
      <PermissionProvider snapshot={snapshot}>
        <Can permission="posts.edit">
          <span data-testid="hydrated-edit">Can Edit</span>
        </Can>
        <Can permission="posts.delete">
          <span data-testid="hydrated-delete">Can Delete</span>
        </Can>
      </PermissionProvider>,
    );

    expect(screen.getByTestId('hydrated-edit')).toBeInTheDocument();
    expect(screen.queryByTestId('hydrated-delete')).not.toBeInTheDocument();
  });
});
