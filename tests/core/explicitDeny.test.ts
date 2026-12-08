import { describe, expect, it } from 'vitest';
import { createPermissionChecker } from '../../src/core';

describe('Explicit Deny (IAM Deny-Overrides-Allow)', () => {
  it('supports inline !permission syntax overriding wildcard and super-wildcard', () => {
    const checker = createPermissionChecker({
      permissions: ['posts.*', '!posts.delete'],
    });

    expect(checker.can('posts.read')).toBe(true);
    expect(checker.can('posts.edit')).toBe(true);
    expect(checker.can('posts.delete')).toBe(false);
    expect(checker.cannot('posts.delete')).toBe(true);

    const exp = checker.explain('posts.delete');
    expect(exp.allowed).toBe(false);
    expect(exp.matchedType).toBe('denied_explicit');
    expect(exp.reason).toContain('posts.delete');
  });

  it('supports dedicated denyPermissions option with wildcard deny patterns', () => {
    const checker = createPermissionChecker({
      permissions: ['*'],
      denyPermissions: ['billing.*', 'system.shutdown'],
    });

    expect(checker.can('posts.delete')).toBe(true);
    expect(checker.can('billing.refund')).toBe(false);
    expect(checker.can('billing.view')).toBe(false);
    expect(checker.can('system.shutdown')).toBe(false);

    const expWild = checker.explain('billing.refund');
    expect(expWild.allowed).toBe(false);
    expect(expWild.matchedType).toBe('denied_wildcard');
    expect(expWild.matchedPattern).toBe('billing.*');

    const expExact = checker.explain('system.shutdown');
    expect(expExact.allowed).toBe(false);
    expect(expExact.matchedType).toBe('denied_explicit');
  });

  it('supports explicit deny inside rolePermissions and propagates through roleHierarchy', () => {
    const checker = createPermissionChecker({
      roles: ['lead_editor'],
      roleHierarchy: {
        lead_editor: ['editor'],
      },
      rolePermissions: {
        editor: ['posts.*', '!posts.purge'],
        lead_editor: ['posts.purge'], // Even if parent role grants it, explicit deny wins
      },
    });

    expect(checker.can('posts.edit')).toBe(true);
    expect(checker.can('posts.purge')).toBe(false);

    const exp = checker.explain('posts.purge');
    expect(exp.allowed).toBe(false);
    expect(exp.matchedType).toBe('denied_explicit');
    expect(exp.role).toBe('editor');
    expect(exp.inheritedViaRole).toBe('lead_editor');
  });

  it('ensures explicit deny overrides ABAC resource policies', () => {
    const checker = createPermissionChecker({
      permissions: ['posts.edit'],
      denyPermissions: ['posts.edit'],
      policies: {
        'posts.edit': () => true,
      },
    });

    expect(checker.can('posts.edit', { id: 'p1' })).toBe(false);
    expect(checker.explain('posts.edit', { id: 'p1' }).matchedType).toBe(
      'denied_explicit',
    );
  });

  it('exposes separate directPermissions and denyPermissions lists', () => {
    const checker = createPermissionChecker({
      permissions: ['posts.read', '!posts.delete'],
      denyPermissions: ['billing.refund'],
      roles: ['editor'],
      rolePermissions: {
        editor: ['posts.edit', '!admin.panel'],
      },
    });

    expect(checker.directPermissions).toEqual(['posts.read']);
    expect(checker.permissions).toEqual(['posts.read', 'posts.edit']);
    expect(checker.directDenyPermissions).toEqual([
      'posts.delete',
      'billing.refund',
    ]);
    expect(checker.denyPermissions).toEqual([
      'posts.delete',
      'billing.refund',
      'admin.panel',
    ]);
  });
});
