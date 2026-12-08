# Changelog

All notable changes to `react-permission-control` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.1] - 2026-12-08

### Fixed
- Replaced raw Mermaid blocks in `README.md` (not rendered by npmjs.com) with a concise, high-level vector SVG architecture diagram (`docs/architecture.svg`) that renders cleanly on both npmjs.com and GitHub.

## [2.0.0] - 2026-12-08

### Added
- **Multi-Entry Subpath Exports & Next.js App Router (RSC) Support**:
  - `react-permission-control/core`: Pure TypeScript authorization engine with zero React imports — safe for Next.js Server Components, Server Actions, Edge Middleware, Node.js, Deno, and Bun.
  - `react-permission-control`: React 18 & 19 client package emitted with the `"use client";` directive.
  - `react-permission-control/devtools`: Optional interactive `<PermissionDevTools />` overlay for live state inspection, `explain()` testing, audit logs, and real-time role/permission impersonation.
- **Explicit Deny Rules (IAM Deny-Overrides-Allow)**:
  - Inline negation syntax (`!posts.delete`, `!billing.*`) inside `permissions` and `rolePermissions`.
  - Dedicated `denyPermissions` option and provider prop.
  - Explicit deny always overrides direct grants, wildcards, role inheritance, and ABAC policies, with full attribution in `explain()` (`denied_explicit`, `denied_wildcard`).
- **Stateless Full-Stack ABAC & Policy Controls**:
  - First-class `subject` prop/option exposed to all ABAC policies and custom `check()` predicates so policies can be defined once and shared across frontend and backend.
  - `policyStrategy: 'override' | 'requireBase'` to control whether policies stand alone or require base RBAC permission first.
  - `requireResourceForPolicy: boolean` to prevent accidentally bypassing a registered policy when `resource` is omitted.
  - Precompiled wildcard policy matching (eliminating runtime `RegExp` compilation).
- **Zero-Boilerplate TypeScript DX**:
  - `createPermissions<Schema>()` factory binding `permissions`, `roles`, `subject`, and `resources` (`ResourceMap`) once for automatic inference across all components, hooks, HOCs, and `createChecker()`.
  - Global module augmentation support via `PermissionRegistry`.
- **Granular Re-Render Performance (`useSyncExternalStore`)**:
  - Internal `PermissionStore` powers `useCan`, `useCannot`, `useHasRole`, `useExplain`, and `<Can>` via selector diffing so components only re-render when their specific authorization decision changes.
- **Multi-Tenant Scopes & SSR Hydration**:
  - `scopes` configuration + `checker.forScope(scopeId)`, `useScopedPermission(scopeId)`, and `scope` prop on `<Can>`, `<Cannot>`, `<Can.Switch>`, and hooks.
  - `checker.toSnapshot()` and `<PermissionProvider snapshot={...} />` for seamless SSR/RSC-to-client hydration.
- **Ergonomic Hooks & Utilities**:
  - `useExplain(permission, options?)` for tooltips and inline denial reasons.
  - `useGuardedCallback(permission, callback, { onDenied })` for action/event-handler protection without stale closures.
  - `useAuthorizedItems(items, permission, options?)` and `checker.filterAllowed(...)` for filtering menus, tabs, and data collections.
- **Observability Callbacks**:
  - `onError`, `onDenied`, and `onCheck` lifecycle callbacks for telemetry, logging, and debugging.
- **ReDoS-Safe Linear-Time Wildcard Engine**:
  - Replaced regex wildcard matching with a linear-time iterative matcher immune to catastrophic backtracking.
  - Added `segmentWildcard: true` mode distinguishing single-segment `*` from multi-segment `**`, plus `?` single-character wildcards and `compileWildcardMatcher()`.
- **Component & HOC Upgrades**:
  - `<Can>` render-prop now includes `explanation` alongside `{ allowed, checker, isLoading }`.
  - `<PermissionSwitch>` / `<Can.Switch>` now recursively flattens `React.Fragment` children and uses minification-safe markers.
  - `withPermission` and `withRole` now support `React.forwardRef`, dynamic `getResource(props)`, and `getScope(props)`.

### Fixed
- **Security / Fail-Closed Regression**: `useCan([])` now returns `false` and `useCannot([])` returns `true` (previously `Array.prototype.every()` on an empty array evaluated to `true`).
- **Hook Argument Ambiguity**: Added options object `{ resource, mode, scope }` to `useCan` / `useCannot` so string resources like `'all'` or `'any'` are never misinterpreted as `mode`.
- **Scoped Provider Inheritance (`inherit={true}`)**:
  - Now inherits `parentChecker.directPermissions` instead of flattened combined permissions, preserving accurate `role_permission` origins in `explain()`.
  - Properly inherits `wildcard={false}`, `segmentWildcard`, `denyPermissions`, `subject`, `scopes`, `policyStrategy`, and `requireResourceForPolicy` when omitted on child providers.
  - Replaced comma-joined memo keys with collision-free length-prefixed canonical serialization.
- **API Parity**: `checker.canAny`, `canAll`, `hasAnyPermission`, and `hasAllPermissions` now accept an optional `resource` parameter matching `<Can>` and `useCan`.

### Changed (Breaking Changes)
- `useCan([])` returns `false` and `useCannot([])` returns `true` (fail-closed consistency with core engine).
- `PermissionChecker.permissions` remains the combined active permissions list; direct-only permissions are now explicitly exposed as `PermissionChecker.directPermissions`.
- Built bundles are now minified by default with subpath exports (`.`, `./core`, `./devtools`) and `"use client";` directives on React entries.

---

## [1.1.1] - 2026-03-01

### Fixed
- Documentation and automated release workflow refinements.

## [1.1.0] - 2026-02-15

### Added
- Multi-level transitive role hierarchy (`roleHierarchy`) with cycle protection.
- ABAC resource-based policies (`policies` + `resource`).
- Declarative switch-case authorization (`<Can.Switch>` / `<PermissionSwitch>`).
- Scoped nested providers (`inherit={true}`).
- First-class async loading state (`isLoading`, `loadingFallback`).
- Diagnostic explanation engine (`checker.explain()`).

## [1.0.0] - 2026-01-10

### Added
- Initial release with `createPermissionChecker`, `<PermissionProvider>`, `<Can>`, `<Cannot>`, `usePermission`, `useCan`, `useCannot`, `useHasRole`, `withPermission`, `withRole`, wildcards, and role-permission mappings.
