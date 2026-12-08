import { describe, expect, it, vi } from 'vitest';
import {
  compileWildcardMatcher,
  createPermissionChecker,
  matchesWildcard,
} from '../../src/core';

interface UserSubject {
  id: string;
  department: string;
  tier: 'free' | 'pro';
}

interface DocumentResource {
  id: string;
  ownerId: string;
  department: string;
}

describe('Core Engine v2.0 Features', () => {
  describe('Segment-aware & ReDoS-safe Wildcards', () => {
    it('distinguishes single-segment * from multi-segment ** when segmentWildcard is enabled', () => {
      expect(
        matchesWildcard('posts.*', 'posts.read', { segmentWildcard: true }),
      ).toBe(true);
      expect(
        matchesWildcard('posts.*', 'posts.comments.delete', {
          segmentWildcard: true,
        }),
      ).toBe(false);
      expect(
        matchesWildcard('posts.**', 'posts.comments.delete', {
          segmentWildcard: true,
        }),
      ).toBe(true);
      expect(
        matchesWildcard('users:*:view', 'users:admin:view', {
          segmentWildcard: true,
        }),
      ).toBe(true);
      expect(
        matchesWildcard('users:*:view', 'users:org:admin:view', {
          segmentWildcard: true,
        }),
      ).toBe(false);
      expect(
        matchesWildcard('users:**:view', 'users:org:admin:view', {
          segmentWildcard: true,
        }),
      ).toBe(true);
    });

    it('supports ? single-character wildcard and compiled matchers', () => {
      const matcher = compileWildcardMatcher('v?.posts.*');
      expect(matcher('v1.posts.read')).toBe(true);
      expect(matcher('v2.posts.edit')).toBe(true);
      expect(matcher('v10.posts.read')).toBe(false);
    });

    it('is immune to catastrophic ReDoS backtracking on pathological wildcard patterns', () => {
      const pathologicalPattern = 'a*a*a*a*a*a*a*a*a*a*b';
      const longTarget = 'a'.repeat(5000) + 'c';
      const start = performance.now();
      expect(matchesWildcard(pathologicalPattern, longTarget)).toBe(false);
      const elapsed = performance.now() - start;
      expect(elapsed).toBeLessThan(100);
    });

    it('applies segmentWildcard inside createPermissionChecker', () => {
      const checker = createPermissionChecker({
        permissions: ['posts.*', 'audit.**'],
        segmentWildcard: true,
      });

      expect(checker.can('posts.read')).toBe(true);
      expect(checker.can('posts.comments.delete')).toBe(false);
      expect(checker.can('audit.logs.export.csv')).toBe(true);
    });
  });

  describe('Stateless ABAC with subject, policyStrategy & requireResourceForPolicy', () => {
    const sharedPolicies = {
      'docs.edit': (
        doc: DocumentResource,
        ctx: { subject?: UserSubject; hasRole: (r: string) => boolean },
      ) =>
        doc.ownerId === ctx.subject?.id ||
        (doc.department === ctx.subject?.department && ctx.hasRole('lead')),
    };

    it('passes subject into ABAC policies and custom check predicates', () => {
      const checker = createPermissionChecker<string, string, UserSubject>({
        subject: { id: 'u1', department: 'eng', tier: 'pro' },
        roles: ['lead'],
        policies: sharedPolicies,
      });

      expect(
        checker.can('docs.edit', { id: 'd1', ownerId: 'u1', department: 'hr' }),
      ).toBe(true);
      expect(
        checker.can('docs.edit', {
          id: 'd2',
          ownerId: 'u2',
          department: 'eng',
        }),
      ).toBe(true);
      expect(
        checker.can('docs.edit', { id: 'd3', ownerId: 'u2', department: 'hr' }),
      ).toBe(false);
      expect(checker.check(({ subject }) => subject?.tier === 'pro')).toBe(
        true,
      );
    });

    it('enforces base RBAC permission first when policyStrategy is "requireBase"', () => {
      const doc: DocumentResource = {
        id: 'd1',
        ownerId: 'u1',
        department: 'eng',
      };

      const withoutBase = createPermissionChecker<string, string, UserSubject>({
        subject: { id: 'u1', department: 'eng', tier: 'free' },
        permissions: [],
        policies: sharedPolicies,
        policyStrategy: 'requireBase',
      });

      expect(withoutBase.can('docs.edit', doc)).toBe(false);
      expect(withoutBase.explain('docs.edit', doc).reason).toContain(
        'base RBAC permission',
      );

      const withBase = createPermissionChecker<string, string, UserSubject>({
        subject: { id: 'u1', department: 'eng', tier: 'free' },
        permissions: ['docs.edit'],
        policies: sharedPolicies,
        policyStrategy: 'requireBase',
      });

      expect(withBase.can('docs.edit', doc)).toBe(true);
    });

    it('blocks policy bypass when requireResourceForPolicy is true and resource is omitted', () => {
      const checker = createPermissionChecker<string, string, UserSubject>({
        subject: { id: 'u1', department: 'eng', tier: 'pro' },
        permissions: ['docs.edit'],
        policies: sharedPolicies,
        requireResourceForPolicy: true,
      });

      // Omitting resource must NOT bypass the policy
      expect(checker.can('docs.edit')).toBe(false);
      expect(checker.explain('docs.edit').reason).toContain(
        'resource is required',
      );
      expect(
        checker.can('docs.edit', { id: 'd1', ownerId: 'u1', department: 'eng' }),
      ).toBe(true);
    });

    it('supports resource parameter in canAny / canAll / hasAnyPermission / hasAllPermissions', () => {
      const checker = createPermissionChecker({
        policies: {
          'posts.edit': (p: { authorId: string }) => p.authorId === 'u1',
          'posts.delete': (p: { status: string }) => p.status === 'draft',
        },
      });

      const draftOwnPost = { authorId: 'u1', status: 'draft' };
      const publishedOwnPost = { authorId: 'u1', status: 'published' };

      expect(checker.canAll(['posts.edit', 'posts.delete'], draftOwnPost)).toBe(
        true,
      );
      expect(
        checker.canAll(['posts.edit', 'posts.delete'], publishedOwnPost),
      ).toBe(false);
      expect(
        checker.canAny(['posts.edit', 'posts.delete'], publishedOwnPost),
      ).toBe(true);
    });
  });

  describe('Observability Hooks (onError, onDenied, onCheck)', () => {
    it('invokes onError when a policy or custom check throws', () => {
      const onError = vi.fn();
      const checker = createPermissionChecker({
        policies: {
          'broken.policy': () => {
            throw new Error('Policy boom');
          },
        },
        onError,
      });

      expect(checker.can('broken.policy', { id: 1 })).toBe(false);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError.mock.calls[0][1]).toEqual({
        type: 'policy',
        permission: 'broken.policy',
        resource: { id: 1 },
      });

      expect(
        checker.check(() => {
          throw new Error('Check boom');
        }),
      ).toBe(false);
      expect(onError).toHaveBeenCalledTimes(2);
      expect(onError.mock.calls[1][1]).toEqual({ type: 'check' });
    });

    it('invokes onCheck for all evaluations and onDenied only for denied checks', () => {
      const onCheck = vi.fn();
      const onDenied = vi.fn();

      const checker = createPermissionChecker({
        permissions: ['posts.read'],
        onCheck,
        onDenied,
      });

      expect(checker.can('posts.read')).toBe(true);
      expect(checker.can('posts.delete')).toBe(false);

      expect(onCheck).toHaveBeenCalledTimes(2);
      expect(onDenied).toHaveBeenCalledTimes(1);
      expect(onDenied.mock.calls[0][0].permission).toBe('posts.delete');
      expect(onDenied.mock.calls[0][0].allowed).toBe(false);
    });
  });

  describe('filterAllowed, Multi-Tenant scopes & SSR Snapshot Hydration', () => {
    it('filters items by static or dynamic permissions and preserves unrestricted items', () => {
      const checker = createPermissionChecker({
        permissions: ['nav.dashboard', 'nav.users'],
      });

      const menuItems = [
        { id: 'home', perm: null },
        { id: 'dashboard', perm: 'nav.dashboard' },
        { id: 'users', perm: 'nav.users' },
        { id: 'billing', perm: 'nav.billing' },
      ];

      const visible = checker.filterAllowed(menuItems, (item) => item.perm);
      expect(visible.map((i) => i.id)).toEqual(['home', 'dashboard', 'users']);
    });

    it('resolves multi-tenant scopes via forScope() with memoization', () => {
      const checker = createPermissionChecker({
        roles: ['member'],
        rolePermissions: {
          member: ['org.view'],
          org_admin: ['billing.manage', 'members.invite'],
        },
        scopes: {
          'org-alpha': {
            roles: ['org_admin'],
            permissions: ['alpha.special'],
          },
          'org-beta': {
            denyPermissions: ['org.view'],
          },
        },
      });

      expect(checker.can('org.view')).toBe(true);
      expect(checker.can('billing.manage')).toBe(false);

      const alpha = checker.forScope('org-alpha');
      expect(alpha).toBe(checker.forScope('org-alpha')); // Memoized
      expect(alpha.can('org.view')).toBe(true);
      expect(alpha.can('billing.manage')).toBe(true);
      expect(alpha.can('alpha.special')).toBe(true);

      const beta = checker.forScope('org-beta');
      expect(beta.can('org.view')).toBe(false); // Explicitly denied in org-beta
      expect(beta.can('billing.manage')).toBe(false);

      // Unknown scope falls back cleanly to base checker
      expect(checker.forScope('unknown-org')).toBe(checker);
    });

    it('serializes to JSON snapshot and hydrates identically on the client', () => {
      const serverChecker = createPermissionChecker<string, string, UserSubject>({
        subject: { id: 'u-99', department: 'finance', tier: 'pro' },
        roles: ['manager'],
        permissions: ['reports.export', '!reports.purge'],
        roleHierarchy: { manager: ['analyst'] },
        rolePermissions: { analyst: ['reports.view', 'reports.purge'] },
        scopes: { 'dept-fin': { permissions: ['ledger.approve'] } },
        segmentWildcard: true,
        policyStrategy: 'requireBase',
      });

      const serialized = JSON.stringify(serverChecker.toSnapshot());
      const hydrated = createPermissionChecker<string, string, UserSubject>({
        snapshot: JSON.parse(serialized),
      });

      expect(hydrated.subject).toEqual(serverChecker.subject);
      expect(hydrated.can('reports.view')).toBe(true);
      expect(hydrated.can('reports.export')).toBe(true);
      expect(hydrated.can('reports.purge')).toBe(false);
      expect(hydrated.forScope('dept-fin').can('ledger.approve')).toBe(true);
      expect(hydrated.segmentWildcard).toBe(true);
      expect(hydrated.policyStrategy).toBe('requireBase');
    });
  });
});
