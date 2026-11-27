import React from 'react';
import { useMcpChannel } from '../hook/useMcpChannel.js';

export default function McpChannelPage({ fullWidth = false }) {
  const {
    connection,
    mcpServerUrl,
    redirectUri,
    loading,
    error,
    isConnected,
    handshakeSteps,
    tokenInput,
    setTokenInput,
    showToolsDrawer,
    setShowToolsDrawer,
    startFacebookOAuth,
    connectWithAccessToken,
    verifyHandshake,
    changeAdAccount,
    disconnectMcp,
  } = useMcpChannel('default');

  return (
    <aside
      style={{
        ...styles.container,
        width: fullWidth ? 540 : 350,
      }}
    >
      {/* Connection Card */}
      <div style={styles.card}>
        <div style={styles.cardHeaderRow}>
          <span style={styles.cardTitle}>Meta Official MCP Channel</span>
          <span
            style={{
              ...styles.statusBadge,
              background: isConnected ? '#065f46' : '#334155',
              color: isConnected ? '#6ee7b7' : '#cbd5e1',
            }}
          >
            {isConnected ? '● Connected' : '○ Disconnected'}
          </span>
        </div>

        <div style={styles.metaLabel}>Official MCP Endpoint</div>
        <div style={styles.codePill}>{mcpServerUrl}</div>

        {redirectUri && (
          <>
            <div style={styles.metaLabel}>Active OAuth Callback (ngrok HTTPS)</div>
            <div style={{ ...styles.codePill, color: '#a78bfa' }}>{redirectUri}</div>
          </>
        )}

        {isConnected ? (
          <div style={styles.connectedSection}>
            <div style={styles.userRow}>
              <strong>Advertiser:</strong> {connection.metaUserName || 'Authenticated User'}
            </div>

            {connection.adAccounts?.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <label style={styles.metaLabel}>Selected Ad Account</label>
                <select
                  style={styles.select}
                  value={connection.selectedAdAccountId || ''}
                  onChange={(e) => changeAdAccount(e.target.value)}
                >
                  {connection.adAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name || acc.id} ({acc.id} • {acc.currency || 'USD'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div style={styles.btnRow}>
              <button
                style={styles.secondaryBtn}
                disabled={loading}
                onClick={verifyHandshake}
              >
                {loading ? 'Verifying...' : '↻ Re-Verify Handshake'}
              </button>
              <button style={styles.dangerBtn} onClick={disconnectMcp}>
                Disconnect
              </button>
            </div>
          </div>
        ) : (
          <div>
            <button
              style={styles.primaryBtn}
              onClick={startFacebookOAuth}
              disabled={loading}
            >
              Connect via Facebook OAuth (ngrok HTTPS)
            </button>

            <div style={styles.divider}>or paste Meta Access Token directly</div>

            <form onSubmit={connectWithAccessToken}>
              <input
                type="password"
                placeholder="Paste Meta Access Token (EAAB...)"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                style={styles.input}
              />
              <button
                type="submit"
                style={{ ...styles.secondaryBtn, width: '100%', marginTop: 8 }}
                disabled={loading || !tokenInput.trim()}
              >
                {loading ? 'Completing MCP Handshake...' : 'Connect & Complete Handshake'}
              </button>
            </form>
          </div>
        )}

        {(error || connection?.lastError) && (
          <div style={styles.errorBox}>{error || connection?.lastError}</div>
        )}
      </div>

      {/* 3-Step Handshake Card */}
      <div style={styles.card}>
        <div style={styles.cardTitle}>3-Step MCP Handshake Status</div>

        <div style={styles.stepList}>
          <div style={styles.stepRow}>
            <span>{handshakeSteps.initialize?.status === 'completed' ? '✅' : '⚪'}</span>
            <div>
              <div style={styles.stepTitle}>1. initialize (JSON-RPC)</div>
              <div style={styles.stepSub}>
                {handshakeSteps.initialize?.protocolVersion
                  ? `Protocol ${handshakeSteps.initialize.protocolVersion} • ${handshakeSteps.initialize.serverName}`
                  : 'Negotiates capabilities & session ID'}
              </div>
            </div>
          </div>

          <div style={styles.stepRow}>
            <span>
              {handshakeSteps.initializedNotification?.status === 'completed' ? '✅' : '⚪'}
            </span>
            <div>
              <div style={styles.stepTitle}>2. notifications/initialized</div>
              <div style={styles.stepSub}>
                {handshakeSteps.initializedNotification?.status === 'completed'
                  ? `Acknowledged (HTTP ${handshakeSteps.initializedNotification.httpStatus || 202})`
                  : 'Confirms client readiness'}
              </div>
            </div>
          </div>

          <div style={styles.stepRow}>
            <span>{handshakeSteps.toolsList?.status === 'completed' ? '✅' : '⚪'}</span>
            <div>
              <div style={styles.stepTitle}>3. tools/list Discovery</div>
              <div style={styles.stepSub}>
                {handshakeSteps.toolsList?.status === 'completed'
                  ? `${connection.tools?.length || 0} official Meta Ads tools unlocked`
                  : 'Discovers tool schemas for Claude Agent'}
              </div>
            </div>
          </div>
        </div>

        {connection.tools?.length > 0 && (
          <button
            style={{ ...styles.secondaryBtn, width: '100%', marginTop: 12 }}
            onClick={() => setShowToolsDrawer(!showToolsDrawer)}
          >
            {showToolsDrawer
              ? 'Hide Discovered MCP Tools'
              : `View ${connection.tools.length} Discovered Tools`}
          </button>
        )}

        {showToolsDrawer && (
          <div style={styles.toolsList}>
            {connection.tools.map((tool) => (
              <div key={tool.name} style={styles.toolItem}>
                <div style={styles.toolName}>{tool.name}</div>
                <div style={styles.toolDesc}>{tool.description}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}

const styles = {
  container: {
    background: '#0f172a',
    borderRight: '1px solid #1e293b',
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    overflowY: 'auto',
    flexShrink: 0,
  },
  card: {
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: 12,
    padding: 14,
  },
  cardHeaderRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTitle: { fontWeight: 600, fontSize: 13, color: '#f1f5f9' },
  statusBadge: {
    fontSize: 11,
    padding: '3px 9px',
    borderRadius: 999,
    fontWeight: 600,
  },
  metaLabel: {
    display: 'block',
    fontSize: 11,
    color: '#94a3b8',
    marginBottom: 4,
  },
  codePill: {
    fontFamily: 'monospace',
    fontSize: 11,
    background: '#0f172a',
    color: '#38bdf8',
    padding: '6px 8px',
    borderRadius: 6,
    marginBottom: 10,
    wordBreak: 'break-all',
  },
  primaryBtn: {
    width: '100%',
    background: '#2563eb',
    color: '#ffffff',
    border: 'none',
    borderRadius: 8,
    padding: '10px 12px',
    fontWeight: 600,
    fontSize: 13,
    cursor: 'pointer',
  },
  secondaryBtn: {
    background: '#334155',
    color: '#f8fafc',
    border: '1px solid #475569',
    borderRadius: 8,
    padding: '8px 10px',
    fontSize: 12,
    fontWeight: 500,
    cursor: 'pointer',
  },
  dangerBtn: {
    background: '#7f1d1d',
    color: '#fecaca',
    border: 'none',
    borderRadius: 8,
    padding: '8px 10px',
    fontSize: 12,
    fontWeight: 500,
    cursor: 'pointer',
  },
  divider: {
    textAlign: 'center',
    fontSize: 11,
    color: '#64748b',
    margin: '12px 0 8px',
  },
  input: {
    width: '100%',
    background: '#0f172a',
    border: '1px solid #334155',
    borderRadius: 8,
    padding: '8px 10px',
    color: '#f8fafc',
    fontSize: 12,
  },
  select: {
    width: '100%',
    background: '#0f172a',
    color: '#f8fafc',
    border: '1px solid #334155',
    borderRadius: 8,
    padding: '7px 8px',
    fontSize: 12,
  },
  connectedSection: { fontSize: 12 },
  userRow: { color: '#cbd5e1' },
  btnRow: { display: 'flex', gap: 8, marginTop: 12 },
  errorBox: {
    marginTop: 10,
    padding: 8,
    borderRadius: 6,
    background: '#450a0a',
    color: '#fca5a5',
    fontSize: 11,
  },
  stepList: { display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 },
  stepRow: { display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 12 },
  stepTitle: { fontWeight: 600, color: '#f1f5f9' },
  stepSub: { fontSize: 11, color: '#94a3b8' },
  toolsList: {
    marginTop: 10,
    maxHeight: 220,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  toolItem: {
    background: '#0f172a',
    padding: 8,
    borderRadius: 6,
    border: '1px solid #1e293b',
  },
  toolName: { fontFamily: 'monospace', fontSize: 11, color: '#38bdf8', fontWeight: 600 },
  toolDesc: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
};
