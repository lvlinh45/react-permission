import React, { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { PermissionStoreContext } from '../context/PermissionContext';
import type { PermissionDevToolsProps } from '../types';

type TabId = 'state' | 'explain' | 'audit';

const POSITION_STYLES: Record<
  NonNullable<PermissionDevToolsProps['position']>,
  React.CSSProperties
> = {
  'bottom-right': { bottom: 16, right: 16 },
  'bottom-left': { bottom: 16, left: 16 },
  'top-right': { top: 16, right: 16 },
  'top-left': { top: 16, left: 16 },
};

/**
 * Interactive developer overlay for inspecting active roles/permissions,
 * testing `explain()` diagnostics live, reviewing audit logs, and impersonating
 * roles or permissions in real time without modifying application code.
 *
 * Import from `react-permission-control/devtools` so it adds zero bytes to your production bundle.
 */
export function PermissionDevTools({
  position = 'bottom-right',
  defaultOpen = false,
  maxAuditEntries = 50,
}: PermissionDevToolsProps): React.JSX.Element | null {
  const store = useContext(PermissionStoreContext);
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [activeTab, setActiveTab] = useState<TabId>('state');
  const [testPermission, setTestPermission] = useState('');
  const [newRoleInput, setNewRoleInput] = useState('');
  const [newPermInput, setNewPermInput] = useState('');
  const [deniedOnly, setDeniedOnly] = useState(false);

  useEffect(() => {
    if (!store) return;
    store.setAuditRecording(true, maxAuditEntries);
    return () => {
      store.setAuditRecording(false, maxAuditEntries);
    };
  }, [store, maxAuditEntries]);

  const checker = useSyncExternalStore(
    store ? store.subscribe : () => () => {},
    () => (store ? store.getSnapshot() : null),
    () => (store ? store.getSnapshot() : null),
  );

  const auditLog = useSyncExternalStore(
    store ? store.subscribeAudit : () => () => {},
    () => (store ? store.getAuditLog() : []),
    () => (store ? store.getAuditLog() : []),
  );

  if (!store || !checker) {
    return null;
  }

  const override = store.getOverride();
  const isImpersonating = override !== null;
  const posStyle = POSITION_STYLES[position];

  const handleAddRole = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRoleInput.trim();
    if (!trimmed) return;
    const currentRoles = override?.roles ?? [...checker.roles];
    if (!currentRoles.includes(trimmed)) {
      store.setOverride({
        ...override,
        roles: [...currentRoles, trimmed],
      });
    }
    setNewRoleInput('');
  };

  const handleRemoveRole = (roleToRemove: string) => {
    const currentRoles = override?.roles ?? [...checker.roles];
    store.setOverride({
      ...override,
      roles: currentRoles.filter((r) => r !== roleToRemove),
    });
  };

  const handleAddPermission = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPermInput.trim();
    if (!trimmed) return;
    if (trimmed.startsWith('!')) {
      const denyTarget = trimmed.slice(1).trim();
      if (!denyTarget) return;
      const currentDeny = override?.denyPermissions ?? [
        ...checker.directDenyPermissions,
      ];
      if (!currentDeny.includes(denyTarget)) {
        store.setOverride({
          ...override,
          denyPermissions: [...currentDeny, denyTarget],
        });
      }
    } else {
      const currentPerms = override?.permissions ?? [
        ...checker.directPermissions,
      ];
      if (!currentPerms.includes(trimmed)) {
        store.setOverride({
          ...override,
          permissions: [...currentPerms, trimmed],
        });
      }
    }
    setNewPermInput('');
  };

  const handleRemovePermission = (permToRemove: string) => {
    const currentPerms = override?.permissions ?? [
      ...checker.directPermissions,
    ];
    store.setOverride({
      ...override,
      permissions: currentPerms.filter((p) => p !== permToRemove),
    });
  };

  const handleRemoveDeny = (denyToRemove: string) => {
    const currentDeny = override?.denyPermissions ?? [
      ...checker.directDenyPermissions,
    ];
    store.setOverride({
      ...override,
      denyPermissions: currentDeny.filter((p) => p !== denyToRemove),
    });
  };

  const filteredAudit = deniedOnly
    ? auditLog.filter((entry) => !entry.allowed)
    : auditLog;

  const explanation =
    testPermission.trim().length > 0
      ? checker.explain(testPermission.trim())
      : null;

  if (!isOpen) {
    return (
      <button
        type="button"
        aria-label="Open Permission DevTools"
        onClick={() => setIsOpen(true)}
        style={{
          position: 'fixed',
          ...posStyle,
          zIndex: 99999,
          background: isImpersonating ? '#b45309' : '#0f172a',
          color: '#f8fafc',
          border: '1px solid #334155',
          borderRadius: 999,
          padding: '8px 14px',
          fontSize: 12,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontWeight: 600,
          cursor: 'pointer',
          boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
        }}
      >
        {isImpersonating ? 'Permissions (Override)' : 'Permissions'}
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Permission DevTools"
      style={{
        position: 'fixed',
        ...posStyle,
        zIndex: 99999,
        width: 400,
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: 520,
        display: 'flex',
        flexDirection: 'column',
        background: '#0f172a',
        color: '#e2e8f0',
        border: '1px solid #334155',
        borderRadius: 10,
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
        fontSize: 12,
        boxShadow: '0 20px 45px rgba(0,0,0,0.45)',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 12px',
          borderBottom: '1px solid #1e293b',
          background: '#020617',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 13, color: '#f8fafc' }}>
            Permission DevTools
          </strong>
          {isImpersonating && (
            <span
              style={{
                background: '#b45309',
                color: '#fff',
                padding: '1px 6px',
                borderRadius: 4,
                fontSize: 10,
                fontWeight: 600,
              }}
            >
              IMPERSONATING
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {isImpersonating && (
            <button
              type="button"
              onClick={() => store.clearOverride()}
              style={{
                background: '#7f1d1d',
                color: '#fecaca',
                border: 'none',
                borderRadius: 4,
                padding: '3px 8px',
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              Reset
            </button>
          )}
          <button
            type="button"
            aria-label="Close Permission DevTools"
            onClick={() => setIsOpen(false)}
            style={{
              background: '#1e293b',
              color: '#cbd5e1',
              border: 'none',
              borderRadius: 4,
              padding: '3px 8px',
              fontSize: 11,
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: 'flex',
          borderBottom: '1px solid #1e293b',
          background: '#0f172a',
        }}
      >
        {(
          [
            ['state', 'State & Override'],
            ['explain', 'Explain Tester'],
            ['audit', `Audit (${auditLog.length})`],
          ] as [TabId, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            style={{
              flex: 1,
              padding: '8px 6px',
              border: 'none',
              borderBottom:
                activeTab === id ? '2px solid #38bdf8' : '2px solid transparent',
              background: 'transparent',
              color: activeTab === id ? '#38bdf8' : '#94a3b8',
              fontSize: 12,
              fontWeight: activeTab === id ? 600 : 400,
              cursor: 'pointer',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div style={{ padding: 12, overflowY: 'auto', flex: 1 }}>
        {activeTab === 'state' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ color: '#94a3b8', marginBottom: 4, fontWeight: 600 }}>
                Roles ({checker.roles.length} direct / {checker.effectiveRoles.length} effective)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                {checker.effectiveRoles.length === 0 ? (
                  <span style={{ color: '#64748b' }}>None</span>
                ) : (
                  checker.effectiveRoles.map((r) => {
                    const isDirect = checker.roles.includes(r);
                    return (
                      <span
                        key={r}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: isDirect ? '#1d4ed8' : '#1e293b',
                          color: '#f8fafc',
                          padding: '2px 7px',
                          borderRadius: 4,
                          fontSize: 11,
                        }}
                      >
                        {r}
                        {isDirect && (
                          <button
                            type="button"
                            aria-label={`Remove role ${r}`}
                            onClick={() => handleRemoveRole(r)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: '#bfdbfe',
                              cursor: 'pointer',
                              padding: 0,
                              fontSize: 11,
                            }}
                          >
                            x
                          </button>
                        )}
                      </span>
                    );
                  })
                )}
              </div>
              <form onSubmit={handleAddRole} style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  value={newRoleInput}
                  onChange={(e) => setNewRoleInput(e.target.value)}
                  placeholder="Add role (e.g. admin)"
                  style={{
                    flex: 1,
                    background: '#020617',
                    border: '1px solid #334155',
                    borderRadius: 4,
                    color: '#f8fafc',
                    padding: '4px 8px',
                    fontSize: 12,
                  }}
                />
                <button
                  type="submit"
                  style={{
                    background: '#2563eb',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 4,
                    padding: '4px 10px',
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  Add
                </button>
              </form>
            </div>

            <div>
              <div style={{ color: '#94a3b8', marginBottom: 4, fontWeight: 600 }}>
                Permissions ({checker.permissions.length}) & Denies ({checker.denyPermissions.length})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                {checker.permissions.map((p) => (
                  <span
                    key={`allow-${p}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: '#065f46',
                      color: '#d1fae5',
                      padding: '2px 7px',
                      borderRadius: 4,
                      fontSize: 11,
                    }}
                  >
                    {p}
                    {checker.directPermissions.includes(p) && (
                      <button
                        type="button"
                        aria-label={`Remove permission ${p}`}
                        onClick={() => handleRemovePermission(p)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#a7f3d0',
                          cursor: 'pointer',
                          padding: 0,
                          fontSize: 11,
                        }}
                      >
                        x
                      </button>
                    )}
                  </span>
                ))}
                {checker.denyPermissions.map((d) => (
                  <span
                    key={`deny-${d}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: '#991b1b',
                      color: '#fee2e2',
                      padding: '2px 7px',
                      borderRadius: 4,
                      fontSize: 11,
                    }}
                  >
                    !{d}
                    {checker.directDenyPermissions.includes(d) && (
                      <button
                        type="button"
                        aria-label={`Remove deny ${d}`}
                        onClick={() => handleRemoveDeny(d)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#fecaca',
                          cursor: 'pointer',
                          padding: 0,
                          fontSize: 11,
                        }}
                      >
                        x
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <form
                onSubmit={handleAddPermission}
                style={{ display: 'flex', gap: 6 }}
              >
                <input
                  type="text"
                  value={newPermInput}
                  onChange={(e) => setNewPermInput(e.target.value)}
                  placeholder="Add permission or !deny (e.g. !posts.delete)"
                  style={{
                    flex: 1,
                    background: '#020617',
                    border: '1px solid #334155',
                    borderRadius: 4,
                    color: '#f8fafc',
                    padding: '4px 8px',
                    fontSize: 12,
                  }}
                />
                <button
                  type="submit"
                  style={{
                    background: '#059669',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 4,
                    padding: '4px 10px',
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  Add
                </button>
              </form>
            </div>

            {checker.subject !== undefined && (
              <div>
                <div style={{ color: '#94a3b8', marginBottom: 4, fontWeight: 600 }}>
                  Subject
                </div>
                <pre
                  style={{
                    margin: 0,
                    padding: 8,
                    background: '#020617',
                    borderRadius: 6,
                    fontSize: 11,
                    overflowX: 'auto',
                    color: '#93c5fd',
                  }}
                >
                  {JSON.stringify(checker.subject, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}

        {activeTab === 'explain' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              type="text"
              value={testPermission}
              onChange={(e) => setTestPermission(e.target.value)}
              placeholder="Enter permission to explain (e.g. posts.delete)"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: '#020617',
                border: '1px solid #334155',
                borderRadius: 4,
                color: '#f8fafc',
                padding: '6px 8px',
                fontSize: 12,
              }}
            />
            {explanation ? (
              <div
                style={{
                  padding: 10,
                  borderRadius: 6,
                  background: '#020617',
                  border: `1px solid ${explanation.allowed ? '#059669' : '#dc2626'}`,
                }}
              >
                <div
                  style={{
                    fontWeight: 700,
                    color: explanation.allowed ? '#34d399' : '#f87171',
                    marginBottom: 4,
                  }}
                >
                  {explanation.allowed ? 'ALLOWED' : 'DENIED'} ({explanation.matchedType})
                </div>
                <div style={{ color: '#cbd5e1', marginBottom: 6 }}>
                  {explanation.reason}
                </div>
                {explanation.role && (
                  <div style={{ color: '#94a3b8', fontSize: 11 }}>
                    Role: {explanation.role}
                    {explanation.inheritedViaRole
                      ? ` (via ${explanation.inheritedViaRole})`
                      : ''}
                  </div>
                )}
                {explanation.matchedPattern && (
                  <div style={{ color: '#94a3b8', fontSize: 11 }}>
                    Pattern: {explanation.matchedPattern}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ color: '#64748b' }}>
                Type any permission above to inspect the exact decision trail.
              </div>
            )}
          </div>
        )}

        {activeTab === 'audit' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={deniedOnly}
                  onChange={(e) => setDeniedOnly(e.target.checked)}
                />
                Denied only
              </label>
              <button
                type="button"
                onClick={() => store.clearAuditLog()}
                style={{
                  background: '#1e293b',
                  color: '#cbd5e1',
                  border: 'none',
                  borderRadius: 4,
                  padding: '3px 8px',
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                Clear
              </button>
            </div>
            {filteredAudit.length === 0 ? (
              <div style={{ color: '#64748b' }}>No permission checks logged yet.</div>
            ) : (
              filteredAudit.map((entry, idx) => (
                <div
                  key={`${entry.timestamp}-${entry.permission}-${idx}`}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 4,
                    background: '#020617',
                    borderLeft: `3px solid ${entry.allowed ? '#10b981' : '#ef4444'}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong style={{ color: '#f8fafc' }}>{entry.permission}</strong>
                    <span
                      style={{
                        color: entry.allowed ? '#34d399' : '#f87171',
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    >
                      {entry.allowed ? 'ALLOW' : 'DENY'} ({entry.matchedType})
                    </span>
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: 11, marginTop: 2 }}>
                    {entry.reason}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

PermissionDevTools.displayName = 'PermissionDevTools';
