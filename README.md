<div align="center">

# react-permission-control

**Type-safe, zero-dependency RBAC & ABAC authorization for React 18/19, Next.js App Router (RSC), and Node.js.**

[![npm version](https://img.shields.io/npm/v/react-permission-control.svg?style=flat-square)](https://www.npmjs.com/package/react-permission-control)
[![core size](https://img.shields.io/badge/core%20gzip-3.4%20KB-brightgreen?style=flat-square)](https://bundlephobia.com/package/react-permission-control)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict%20Types-blue?style=flat-square)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18%20%7C%2019%20%7C%20RSC-61dafb?style=flat-square)](https://react.dev/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-success?style=flat-square)](https://www.npmjs.com/package/react-permission-control)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](https://opensource.org/licenses/MIT)

<p align="center">
  Declarative UI guards, granular <code>useSyncExternalStore</code> subscriptions, IAM explicit deny rules, transitive role hierarchies, stateless ABAC policies, multi-tenant scopes, SSR snapshot hydration, and interactive DevTools.
</p>

[Architecture](#architecture) • [Quick Start](#quick-start) • [What's New in v2.0](#whats-new-in-v20) • [Guides & Recipes](#guides--recipes) • [TypeScript](#typescript-guide) • [API Reference](#api-reference) • [Migration Guide](#migrating-from-v1-to-v2)

</div>

---

## Why `react-permission-control`?

Most React authorization libraries force an awkward trade-off: heavyweight policy DSLs with large runtime footprints, or naive React Context wrappers that re-render the entire component tree on every state update and break in Next.js Server Components.

`react-permission-control` v2 is engineered from the ground up as a **modular, full-stack authorization platform**:

| Capability | `react-permission-control` v2 | `@casl/react` | Custom Context Wrapper |
| :--- | :---: | :---: | :---: |
| **Runtime Dependencies** | **0** (React peer only) | Multiple | 0 |
| **Bundle Footprint (minified + gzip)** | **3.4 KB** (`/core`) • **7.8 KB** (full React) | ~8–10 KB | Varies |
| **Next.js App Router (RSC / Edge)** | **Subpath `/core` + `"use client"` boundary** | Manual setup | Manual setup |
| **Re-Render Performance** | **Granular `useSyncExternalStore` selectors** | Context / Observer | Full tree re-render |
| **Explicit Deny (IAM)** | **Built-in (`!perm` & `denyPermissions`)** | `cannot()` rules | Manual |
| **Role Hierarchy** | **Transitive DAG with cycle protection** | Manual | Manual |
| **ABAC & Shared Policies** | **Stateless `subject` + typed `ResourceMap`** | Mongo-like DSL | Manual |
| **Wildcards / Globs** | **ReDoS-safe linear matcher (`*`, `**`, `?`)** | Custom | Manual |
| **Multi-Tenant Scopes** | **Built-in `scopes` + `forScope()` + `inherit`** | Manual | Manual |
| **TypeScript DX** | **`createPermissions()` factory + Registry** | Complex generics | Manual |
| **Diagnostics & DevTools** | **`explain()`, `useExplain()`, `/devtools`** | Limited | None |
| **SSR Hydration** | **`toSnapshot()` / `snapshot` prop** | Manual | Manual |

---

## Architecture

### 1. System & Subpath Package Architecture

`react-permission-control` separates its pure authorization engine from React client primitives and developer tooling via standard Node.js `exports` subpaths:

```mermaid
flowchart TB
    subgraph Server["Server / Edge / Node.js Runtime"]
        Core["react-permission-control/core\n(Zero React Imports • 3.4 KB gzip)"]
        SharedPolicies["Shared ABAC Policies\n& Role Matrix"]
        RSC["Next.js RSC / Middleware\nExpress / NestJS / Workers"]
        SharedPolicies --> Core
        Core --> RSC
    end

    Snapshot["JSON PermissionSnapshot\nchecker.toSnapshot()"]
    RSC -->|"SSR / RSC Serialization"| Snapshot

    subgraph Client["React 18 & 19 Client Runtime ('use client')"]
        Provider["PermissionProvider\n(Hydrates snapshot, merges inherit & scopes)"]
        Store["PermissionStore\n(External Store • useSyncExternalStore)"]

        subgraph Selectors["Granular Selector Subscriptions (Zero Unnecessary Re-renders)"]
            Hooks["useCan / useCannot / useHasRole\nuseExplain / useGuardedCallback"]
            Components["Can / Cannot / Can.Switch\nwithPermission / withRole"]
            Factory["createPermissions() Factory\n(Schema-Bound Typed API)"]
        end

        Snapshot --> Provider
        Core --> Provider
        Provider --> Store
        Store -->|"Object.is / Shallow Diff"| Hooks
        Store -->|"Slice Subscription"| Components
        Factory -.->|"Binds Types Once"| Provider
        Factory -.->|"Binds Types Once"| Hooks
        Factory -.->|"Binds Types Once"| Components
    end

    subgraph Dev["Development Only (0 KB in Production)"]
        DevTools["react-permission-control/devtools\n(Live Inspector, Impersonator & Audit Log)"]
    end

    Store <-->|"Live Override & Audit Stream"| DevTools
```

### 2. Authorization Evaluation Pipeline

Every call to `can()`, `cannot()`, `explain()`, or `<Can />` follows a deterministic, fail-closed **IAM Deny-Overrides-Allow** evaluation order:

```mermaid
flowchart TD
    Start(["can(permission, resource?)"]) --> Validate{"Valid non-empty\nstring?"}
    Validate -- No --> DenyInvalid["DENY (matchedType: 'none')"]

    Validate -- Yes --> DenyCheck{"Matches Explicit Deny?\n(direct / role / wildcard '!')"}
    DenyCheck -- Yes --> DeniedExplicit["DENY\n(denied_explicit / denied_wildcard)"]

    DenyCheck -- No --> PolicyLookup{"Matching ABAC Policy?\n(exact or precompiled wildcard)"}
    PolicyLookup -- Yes --> HasResource{"resource !== undefined?"}

    HasResource -- Yes --> Strategy{"policyStrategy ==\n'requireBase'?"}
    Strategy -- Yes --> CheckBaseFirst{"Has Base RBAC\nPermission?"}
    CheckBaseFirst -- No --> DenyNoBase["DENY (base permission required)"]
    CheckBaseFirst -- Yes --> RunPolicy["Evaluate policy(resource, ctx)"]
    Strategy -- No --> RunPolicy
    RunPolicy --> PolicyResult{"Returns true?"}
    PolicyResult -- Yes --> AllowPolicy["ALLOW (matchedType: 'policy')"]
    PolicyResult -- No / Error --> DenyPolicy["DENY (onError invoked if thrown)"]

    HasResource -- No --> ReqRes{"requireResourceForPolicy\nenabled?"}
    ReqRes -- Yes --> DenyMissingRes["DENY (resource required)"]
    ReqRes -- No --> DirectCheck

    PolicyLookup -- No --> DirectCheck{"In direct\npermission Set? O(1)"}
    DirectCheck -- Yes --> AllowDirect["ALLOW (matchedType: 'direct')"]

    DirectCheck -- No --> RoleCheck{"Granted via\neffectiveRoles? O(1)"}
    RoleCheck -- Yes --> AllowRole["ALLOW (matchedType: 'role_permission')"]

    RoleCheck -- No --> WildcardCheck{"Matches precompiled\nwildcard (*, **, ?)\nLinear-time ReDoS-safe"}
    WildcardCheck -- Yes --> AllowWild["ALLOW (matchedType: 'wildcard')"]
    WildcardCheck -- No --> DenyDefault["DENY (matchedType: 'none')"]

    AllowPolicy --> Audit["Emit onCheck / onDenied\n& DevTools Audit Stream"]
    AllowDirect --> Audit
    AllowRole --> Audit
    AllowWild --> Audit
    DeniedExplicit --> Audit
    DenyPolicy --> Audit
    DenyDefault --> Audit
```

---

## Installation

```bash
# npm
npm install react-permission-control

# pnpm
pnpm add react-permission-control

# yarn
yarn add react-permission-control

# bun
bun add react-permission-control
```

---

## What's New in v2.0

- **Subpath Exports & Next.js RSC Ready**: Import pure server/edge logic from `react-permission-control/core` (zero React imports), client UI from `react-permission-control` (`"use client"`), and dev overlays from `react-permission-control/devtools`.
- **IAM Explicit Deny**: Revoke permissions from wildcards, roles, or policies using `!permission` syntax or `denyPermissions`.
- **Granular Re-Render Performance**: Powered by an external `PermissionStore` and React's `useSyncExternalStore` — changing unrelated permissions no longer re-renders unaffected `<Can>` or `useCan()` consumers.
- **Zero-Boilerplate TypeScript**: Bind `permissions`, `roles`, `subject`, and `resources` once via `createPermissions<Schema>()` (or global `PermissionRegistry` augmentation).
- **Stateless Full-Stack ABAC**: Pass `subject` into the provider/checker so policies stay pure and shareable across frontend and backend, with optional `policyStrategy: 'requireBase'` and `requireResourceForPolicy: true`.
- **Multi-Tenant Scopes & SSR Hydration**: Evaluate workspace/org rules via `scopes` + `forScope()` / `useScopedPermission()`, and hydrate SSR state cleanly with `toSnapshot()` / `snapshot`.
- **New Ergonomic Hooks**: `useExplain()`, `useGuardedCallback()`, `useAuthorizedItems()`, and `useScopedPermission()`.
- **ReDoS-Safe Linear-Time Wildcards**: Iterative glob matching with `segmentWildcard` mode (`*` vs `**`) and `?` support.
- **Interactive DevTools**: Live role/permission impersonation, `explain()` tester, and audit log viewer.

---

## Quick Start

### 1. Define Your Typed Authorization Schema Once

Create a central `auth.ts` file using `createPermissions()` to eliminate repetitive generics across your entire application:

```ts
// src/auth.ts
import { createPermissions } from 'react-permission-control';

export interface User {
  id: string;
  department: string;
}

export interface Post {
  id: string;
  authorId: string;
  status: 'draft' | 'published';
}

export type AppPermission =
  | 'posts.read'
  | 'posts.create'
  | 'posts.edit'
  | 'posts.delete'
  | 'users.manage'
  | 'billing.view'
  | 'billing.manage';

export type AppRole = 'superadmin' | 'admin' | 'editor' | 'viewer';

export const {
  PermissionProvider,
  Can,
  Cannot,
  useCan,
  useCannot,
  useHasRole,
  useExplain,
  useGuardedCallback,
  useAuthorizedItems,
  useScopedPermission,
  usePermission,
  withPermission,
  withRole,
  createChecker,
} = createPermissions<{
  permissions: AppPermission;
  roles: AppRole;
  subject: User;
  resources: {
    'posts.edit': Post;
    'posts.delete': Post;
  };
}>();
```

### 2. Wrap Your App with `<PermissionProvider />`

```tsx
import { PermissionProvider } from './auth';

const roleHierarchy = {
  superadmin: ['admin'],
  admin: ['editor'],
  editor: ['viewer'],
} as const;

const rolePermissions = {
  viewer: ['posts.read'],
  editor: ['posts.create', 'posts.edit'],
  admin: ['posts.*', 'users.manage'],
  superadmin: ['*'],
} as const;

// Stateless policies — can be imported on both frontend and backend!
const policies = {
  'posts.edit': (post, { subject, hasRole }) =>
    post.authorId === subject?.id || hasRole('admin'),
  'posts.delete': (post, { subject, hasRole }) =>
    (post.authorId === subject?.id && post.status === 'draft') || hasRole('admin'),
};

export function Root({ user, isLoading }: { user: User & { roles: AppRole[] }; isLoading: boolean }) {
  return (
    <PermissionProvider
      subject={user}
      roles={user.roles}
      permissions={['billing.view', '!posts.delete']} // Explicit deny overrides wildcards
      roleHierarchy={roleHierarchy}
      rolePermissions={rolePermissions}
      policies={policies}
      isLoading={isLoading}
      loadingFallback={<div>Loading permissions...</div>}
    >
      <App />
    </PermissionProvider>
  );
}
```

### 3. Guard UI Declaratively & Imperatively

```tsx
import { Can, Cannot, useCan, useExplain, useGuardedCallback } from './auth';
import type { Post } from './auth';

export function PostToolbar({ post }: { post: Post }) {
  // TypeScript infers `resource` must be `Post`!
  const canEdit = useCan('posts.edit', { resource: post });
  const deleteInfo = useExplain('posts.delete', { resource: post });

  const handleDelete = useGuardedCallback(
    'posts.delete',
    () => deletePostApi(post.id),
    {
      resource: post,
      onDenied: ({ reason }) => alert(reason),
    },
  );

  return (
    <div>
      {canEdit && <button>Edit Post</button>}

      <button disabled={!deleteInfo.allowed} title={deleteInfo.reason} onClick={handleDelete}>
        Delete Post
      </button>

      <Can.Switch fallback={<p>Guest mode</p>}>
        <Can.Case role="admin">
          <AdminBanner />
        </Can.Case>
        <Can.Case permission="posts.create">
          <AuthorBanner />
        </Can.Case>
        <Can.Default>
          <ViewerBanner />
        </Can.Default>
      </Can.Switch>

      <Cannot permission="billing.manage">
        <UpgradeBanner />
      </Cannot>
    </div>
  );
}
```

---

## Guides & Recipes

### 1. Explicit Deny (IAM Deny-Overrides-Allow)

Revoke specific permissions from wildcard grants, inherited roles, or ABAC policies using either inline `!` prefixes or the dedicated `denyPermissions` array:

```tsx
<PermissionProvider
  roles={['admin']}
  rolePermissions={{ admin: ['posts.*', 'billing.*'] }}
  denyPermissions={['billing.refund', 'posts.delete']}
  // Or inline: permissions={['posts.*', '!posts.delete']}
>
  <App />
</PermissionProvider>
```

Explicit denies always take precedence over grants and report `matchedType: 'denied_explicit'` or `'denied_wildcard'` in `explain()`.

### 2. Stateless ABAC Policies & Strict Strategies

By passing `subject` into `PermissionProvider` (or `createPermissionChecker`), ABAC policies no longer need closures over component state and can be shared directly with your backend API:

```ts
import { createPermissionChecker } from 'react-permission-control/core';

const checker = createPermissionChecker({
  subject: currentUser,
  permissions: ['docs.edit'],
  policies: {
    'docs.edit': (doc: Doc, { subject, hasRole }) =>
      doc.ownerId === subject?.id || hasRole('admin'),
  },
  // Require BOTH the base RBAC permission AND the ABAC policy to pass:
  policyStrategy: 'requireBase',
  // Prevent accidentally bypassing the policy if `resource` is omitted:
  requireResourceForPolicy: true,
});

checker.can('docs.edit'); // false (resource required by policy)
checker.can('docs.edit', myDoc); // true
```

### 3. Next.js App Router (RSC + SSR Hydration)

Evaluate permissions on the server using the zero-React `/core` subpath, serialize the state with `toSnapshot()`, and hydrate the client provider without loading flashes:

```tsx
// app/layout.tsx (Next.js Server Component — zero client JS)
import { createPermissionChecker } from 'react-permission-control/core';
import { ClientAuthProvider } from './ClientAuthProvider';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();

  const serverChecker = createPermissionChecker({
    subject: session.user,
    roles: session.roles,
    permissions: session.permissions,
    roleHierarchy,
    rolePermissions,
    scopes: session.workspaceScopes,
  });

  if (!serverChecker.can('app.access')) {
    redirect('/unauthorized');
  }

  // JSON-safe snapshot passed from Server Component to Client Component
  const snapshot = serverChecker.toSnapshot();

  return (
    <html>
      <body>
        <ClientAuthProvider snapshot={snapshot}>{children}</ClientAuthProvider>
      </body>
    </html>
  );
}
```

```tsx
// app/ClientAuthProvider.tsx
'use client';

import type { PermissionSnapshot } from 'react-permission-control';
import { PermissionProvider } from './auth';
import { sharedPolicies } from './policies';

export function ClientAuthProvider({
  snapshot,
  children,
}: {
  snapshot: PermissionSnapshot;
  children: React.ReactNode;
}) {
  return (
    <PermissionProvider snapshot={snapshot} policies={sharedPolicies}>
      {children}
    </PermissionProvider>
  );
}
```

### 4. Multi-Tenant Scopes & Nested Providers

Handle multi-workspace SaaS applications either declaratively via `scopes` (no extra providers required) or via nested `<PermissionProvider inherit={true}>`:

```tsx
<PermissionProvider
  roles={['member']}
  rolePermissions={{
    member: ['org.view'],
    workspace_admin: ['billing.manage', 'members.invite'],
  }}
  scopes={{
    'ws-alpha': { roles: ['workspace_admin'] },
    'ws-beta': { denyPermissions: ['org.view'] },
  }}
>
  <Can permission="billing.manage" scope="ws-alpha">
    <BillingSettings workspaceId="ws-alpha" />
  </Can>
</PermissionProvider>
```

Or imperatively with `useScopedPermission(workspaceId)`:

```tsx
const wsAuth = useScopedPermission(activeWorkspaceId);
const canInvite = wsAuth.can('members.invite');
```

### 5. Filtering Menus, Tabs & Collections

Use `useAuthorizedItems` (or `checker.filterAllowed` on the server) to filter navigation items cleanly. Items returning `null` or `undefined` are treated as unrestricted:

```tsx
const NAV_ITEMS = [
  { label: 'Home', href: '/', permission: null },
  { label: 'Analytics', href: '/analytics', permission: 'analytics.view' },
  { label: 'Billing', href: '/billing', permission: 'billing.manage' },
] as const;

function Sidebar() {
  const visibleItems = useAuthorizedItems(NAV_ITEMS, (item) => item.permission);
  return visibleItems.map((item) => <a key={item.href} href={item.href}>{item.label}</a>);
}
```

### 6. Segment-Aware & ReDoS-Safe Wildcards

By default, `*` matches across segments (`posts.*` matches `posts.read` and `posts.comments.delete`). Enable `segmentWildcard: true` for strict hierarchical matching where `*` matches a single segment (`.`, `:`, `/`) and `**` matches multiple segments:

```ts
const checker = createPermissionChecker({
  permissions: ['posts.*', 'audit.**', 'v?.reports.read'],
  segmentWildcard: true,
});

checker.can('posts.read'); // true
checker.can('posts.comments.delete'); // false (requires 'posts.**')
checker.can('audit.logs.export.csv'); // true
checker.can('v2.reports.read'); // true
```

### 7. Higher-Order Components with `forwardRef` & Dynamic Resources

```tsx
import { withPermission, withRole } from './auth';

export const ProtectedPostEditor = withPermission(PostEditor, 'posts.edit', {
  getResource: (props) => props.post,
  getScope: (props) => props.workspaceId,
  fallback: <ReadOnlyNotice />,
});

export const AdminSettings = withRole(SettingsPage, 'admin', {
  fallback: <AccessDenied />,
});
```

### 8. Interactive DevTools (`react-permission-control/devtools`)

Mount `<PermissionDevTools />` in development to inspect active roles/permissions, live-test `explain()`, monitor denied checks, and impersonate any role or `!deny` rule on the fly:

```tsx
import { PermissionDevTools } from 'react-permission-control/devtools';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <PermissionProvider {...authProps}>
      {children}
      {process.env.NODE_ENV === 'development' && <PermissionDevTools position="bottom-right" />}
    </PermissionProvider>
  );
}
```

### 9. Observability & Audit Hooks

Capture security telemetry, policy exceptions, and denied attempts via `onCheck`, `onDenied`, and `onError`:

```tsx
<PermissionProvider
  permissions={user.permissions}
  policies={policies}
  onError={(err, ctx) => Sentry.captureException(err, { extra: ctx })}
  onDenied={(event) => analytics.track('permission_denied', event)}
>
  <App />
</PermissionProvider>
```

---

## TypeScript Guide

You have two ways to achieve strict project-wide type safety:

1. **Recommended — `createPermissions<Schema>()` Factory** (shown in [Quick Start](#quick-start)): Best for full inference of `permissions`, `roles`, `subject`, and per-permission `resources` maps.
2. **Global Module Augmentation (`PermissionRegistry`)**: Prefer direct imports from `'react-permission-control'`? Augment `PermissionRegistry` once in a `.d.ts` file:

```ts
// src/permissions.d.ts
import 'react-permission-control/core';

declare module 'react-permission-control/core' {
  interface PermissionRegistry {
    permissions: 'posts.read' | 'posts.edit' | 'posts.delete';
    roles: 'admin' | 'editor' | 'viewer';
    subject: { id: string; orgId: string };
    resources: {
      'posts.edit': Post;
      'posts.delete': Post;
    };
  }
}
```

---

## API Reference

### Subpath Exports

| Import Path | Environment | Gzip Size | Contents |
| :--- | :--- | :---: | :--- |
| `react-permission-control` | Client (`"use client"`) | ~7.8 KB (full) | Provider, `<Can>`, `<Cannot>`, `<PermissionSwitch>`, Hooks, HOCs, `createPermissions`, Core re-exports |
| `react-permission-control/core` | Server / Edge / Node / Browser | **~3.4 KB** | `createPermissionChecker`, `resolveRoleHierarchy`, `matchesWildcard`, `compileWildcardMatcher`, `normalizeIdentifiers`, pure TS types |
| `react-permission-control/devtools` | Client Dev Only (`"use client"`) | ~2.8 KB | `<PermissionDevTools />` |

### `<PermissionProvider />` Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `permissions` | `readonly string[] \| null` | `[]` | Granted permissions. Prefix with `!` to explicitly deny. |
| `denyPermissions` | `readonly string[] \| null` | `[]` | Explicitly denied permissions (always overrides allow). |
| `roles` | `readonly string[] \| null` | `[]` | Directly assigned user roles. |
| `roleHierarchy` | `RoleHierarchy` | `undefined` | Transitive role inheritance graph (`{ superadmin: ['admin'] }`). |
| `rolePermissions` | `RolePermissionsMap` | `undefined` | Role-to-permissions matrix (supports `!` deny entries). |
| `policies` | `PoliciesMap` | `undefined` | ABAC resource policy evaluator functions. |
| `policyStrategy` | `'override' \| 'requireBase'` | `'override'` | Whether policies stand alone or require base RBAC permission first. |
| `requireResourceForPolicy` | `boolean` | `false` | Deny instead of falling back to RBAC when a policy exists but `resource` is omitted. |
| `subject` | `TSubject` | `undefined` | User/subject attributes passed into all policies and `check()` predicates. |
| `scopes` | `PermissionScopesMap` | `undefined` | Multi-tenant scope overrides accessible via `scope` prop or `forScope()`. |
| `snapshot` | `PermissionSnapshot \| null` | `undefined` | Hydrate state from `serverChecker.toSnapshot()`. |
| `wildcard` | `boolean` | `true` | Enable wildcard matching (`*`, `**`, `?`). |
| `segmentWildcard` | `boolean` | `false` | Restrict single `*` to one segment (`.`, `:`, `/`) while `**` crosses segments. |
| `isLoading` | `boolean` | `false` | Async loading state flag. |
| `loadingFallback` | `ReactNode` | `null` | Default fallback rendered while loading. |
| `inherit` | `boolean` | `false` | Merge parent provider's direct permissions, denies, roles, policies, and settings. |
| `onError` / `onDenied` / `onCheck` | Callbacks | `undefined` | Lifecycle hooks for error tracking and audit telemetry. |

### `<Can />` and `<Cannot />` Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `permission` | `string` | `undefined` | Single required permission. |
| `permissions` | `readonly string[]` | `undefined` | Multiple permissions to evaluate. |
| `role` / `roles` | `string` / `readonly string[]` | `undefined` | Single or multiple required roles. |
| `resource` | `unknown` | `undefined` | Resource instance passed to ABAC policies. |
| `scope` | `string` | `undefined` | Evaluate against a named multi-tenant scope. |
| `mode` | `'any' \| 'all'` | `'all'` | Multi-permission / multi-role evaluation mode. |
| `not` | `boolean` | `false` (`true` on `<Cannot>`) | Invert the authorization decision. |
| `check` | `(ctx) => boolean` | `undefined` | Custom predicate function. |
| `fallback` | `ReactNode` | `null` | UI rendered when unauthorized. |
| `isLoading` / `loadingFallback` | `boolean` / `ReactNode` | Inherited | Loading state override and fallback. |
| `children` | `ReactNode \| ({ allowed, checker, isLoading, explanation }) => ReactNode` | `null` | Content or render prop. |

### Hooks Summary

```ts
const allowed = useCan('posts.edit', { resource, scope });
const allowedMulti = useCan(['posts.edit', 'posts.delete'], { mode: 'any', resource, scope });
const denied = useCannot('posts.delete', { resource, scope });
const isAdmin = useHasRole('admin'); // or useHasRole(['admin', 'manager'], { mode: 'any', scope })
const explanation = useExplain('posts.delete', { resource, scope });
const safeDelete = useGuardedCallback('posts.delete', deleteFn, { resource, onDenied });
const visibleNav = useAuthorizedItems(items, (item) => item.perm, { scope });
const scopedChecker = useScopedPermission('workspace-123');
const checker = usePermission();
```

---

## Migrating from v1 to v2

v2.0.0 is designed for a smooth upgrade while fixing subtle v1 edge cases:

1. **Empty Array Checks Are Now Fail-Closed (Breaking Fix)**:
   - In v1, `useCan([])` accidentally returned `true` due to `[].every()`. In v2, `useCan([])` returns `false` and `useCannot([])` returns `true`, matching `checker.hasAllPermissions([])`.
2. **Preferred Options Object for `useCan` / `useCannot`**:
   - Existing calls like `useCan('posts.edit', post)` and `useCan(['a', 'b'], 'any')` continue to work, and you can now use the unambiguous options object `useCan('posts.edit', { resource: post, scope: 'org-1' })` (especially helpful if a resource string can be `'all'` or `'any'`).
3. **Server-Side / Next.js RSC Imports**:
   - Switch server-only imports from `'react-permission-control'` to `'react-permission-control/core'` to avoid pulling React client context into Server Components or Edge Middleware.
4. **Direct vs Combined Permissions**:
   - `checker.permissions` continues to contain all active permissions (direct + role-inherited). Direct-only permissions are now exposed separately via `checker.directPermissions` (and `checker.directDenyPermissions`).
5. **Typed Schema Factory (Optional Upgrade)**:
   - Replace repetitive `<AppPermission, AppRole>` generics across components with a single `createPermissions<{ permissions, roles, subject, resources }>()` call.

---

## Contributing & Development

```bash
npm install
npm run typecheck   # Strict TypeScript check
npm run lint        # ESLint across src/, tests/, and examples/
npm test            # Vitest unit & React component test suite
npm run build       # Multi-entry ESM + CJS + DTS bundle via tsup
```

See [CHANGELOG.md](./CHANGELOG.md) for the full release history.

---

## License

MIT © [lvlinh45](https://github.com/lvlinh45)
