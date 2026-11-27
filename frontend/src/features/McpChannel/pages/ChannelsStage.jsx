import React, { useState } from 'react';
import { useMcpChannel } from '../hook/useMcpChannel.js';
import {
  MetaLogo,
  GoogleLogo,
  ShopifyLogo,
  LinkedInLogo,
  LivePulseDot,
} from '../../../components/icons.jsx';

export default function ChannelsStage({ onBackToChat }) {
  const {
    connection,
    mcpServerUrl,
    redirectUri,
    loading,
    error,
    isConnected,
    handshakeSteps,
    showToolsDrawer,
    setShowToolsDrawer,
    startFacebookOAuth,
    verifyHandshake,
    changeAdAccount,
    disconnectMcp,
  } = useMcpChannel('default');

  return (
    <div className="newton-main-stage">
      {/* Top Bar */}
      <header className="newton-topbar">
        <div className="newton-topbar-left">
          <div className="newton-topbar-title">Marketing Channels & MCP Connectors</div>
          <div className="newton-topbar-sub">
            Connect and orchestrate live marketing platforms via official MCP protocols
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            onClick={onBackToChat}
            style={{
              fontSize: 12.5,
              fontWeight: 600,
              color: '#2563eb',
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid #bfdbfe',
              backgroundColor: '#eff6ff',
            }}
          >
            ← Back to AI Agent
          </button>
          <div className="newton-live-badge">
            <LivePulseDot />
            <span>Live Sync</span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="newton-stage-body" style={{ paddingBottom: 40 }}>
        <div className="newton-channels-container">
          {/* Error Banner if any */}
          {error && (
            <div
              style={{
                marginBottom: 16,
                padding: '12px 16px',
                borderRadius: 12,
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#dc2626',
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>⚠️ {error}</span>
            </div>
          )}

          {/* Featured Primary Channel: Meta Ads Official MCP */}
          <div className="newton-channel-hero-card">
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                paddingBottom: 16,
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    border: '1px solid #bfdbfe',
                    backgroundColor: '#eff6ff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <MetaLogo size={28} />
                </div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                    Meta Ads Official MCP Channel
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    Endpoint: <code style={{ color: '#2563eb' }}>{mcpServerUrl}</code>
                  </div>
                </div>
              </div>

              {/* Status Badge */}
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 12px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 600,
                  backgroundColor: isConnected ? '#ecfdf5' : '#f1f5f9',
                  color: isConnected ? '#059669' : '#64748b',
                  border: isConnected ? '1px solid #a7f3d0' : '1px solid #e2e8f0',
                }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    backgroundColor: isConnected ? '#10b981' : '#94a3b8',
                  }}
                />
                {isConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>

            {/* Handshake Progress Steps */}
            <div style={{ marginTop: 18 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 8 }}>
                3-Step MCP Protocol Handshake
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {[
                  {
                    step: '1. Initialize (JSON-RPC)',
                    desc: 'Capabilities & session negotiation',
                    status: handshakeSteps?.initialize?.status || 'pending',
                  },
                  {
                    step: '2. notifications/initialized',
                    desc: 'Meta MCP server readiness confirmation',
                    status: handshakeSteps?.initializedNotification?.status || 'pending',
                  },
                  {
                    step: '3. tools/list Discovery',
                    desc: `${connection?.tools?.length || 0} tools ready for Claude Agent`,
                    status: handshakeSteps?.toolsList?.status || 'pending',
                  },
                ].map((item, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: '#1e293b' }}>
                      {item.step}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>
                      {item.desc}
                    </div>
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 10,
                        fontWeight: 600,
                        color: item.status === 'ok' ? '#16a34a' : '#94a3b8',
                      }}
                    >
                      {item.status === 'ok' ? '✓ Ready' : '• Pending'}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Connected State Controls */}
            {isConnected ? (
              <div
                style={{
                  marginTop: 20,
                  padding: 16,
                  borderRadius: 12,
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                      Authenticated Advertiser: {connection.metaUserName || 'Meta Advertiser'}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                      User ID: {connection.metaUserId || 'N/A'} • Last Verified:{' '}
                      {connection.lastVerifiedAt
                        ? new Date(connection.lastVerifiedAt).toLocaleTimeString()
                        : 'Just now'}
                    </div>
                  </div>

                  <button
                    onClick={() => setShowToolsDrawer(!showToolsDrawer)}
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: '#2563eb',
                      padding: '6px 12px',
                      borderRadius: 8,
                      border: '1px solid #bfdbfe',
                      backgroundColor: '#ffffff',
                    }}
                  >
                    {showToolsDrawer
                      ? 'Hide MCP Tools'
                      : `View ${connection.tools?.length || 0} Discovered Tools`}
                  </button>
                </div>

                {/* Ad Account Selector */}
                {connection.adAccounts?.length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <label style={{ fontSize: 11.5, fontWeight: 600, color: '#475569' }}>
                      Active Ad Account for Newton AI:
                    </label>
                    <select
                      value={connection.selectedAdAccountId || ''}
                      onChange={(e) => changeAdAccount(e.target.value)}
                      style={{
                        width: '100%',
                        marginTop: 6,
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        fontSize: 13,
                        backgroundColor: '#ffffff',
                        outline: 'none',
                      }}
                    >
                      {connection.adAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name || acc.id} ({acc.id} • {acc.currency || 'USD'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Tools Drawer */}
                {showToolsDrawer && (
                  <div
                    style={{
                      marginTop: 14,
                      padding: 12,
                      borderRadius: 10,
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      maxHeight: 220,
                      overflowY: 'auto',
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#0f172a' }}>
                      Discovered Official Meta MCP Tools ({connection.tools?.length || 0})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {(connection.tools || []).map((t) => (
                        <div
                          key={t.name}
                          style={{
                            padding: '6px 10px',
                            borderRadius: 6,
                            backgroundColor: '#f8fafc',
                            fontSize: 11.5,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <code style={{ color: '#2563eb', fontWeight: 600 }}>{t.name}</code>
                          <span style={{ color: '#64748b', fontSize: 11 }}>
                            {t.description?.slice(0, 60)}...
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                  <button
                    onClick={verifyHandshake}
                    disabled={loading}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 8,
                      fontSize: 12.5,
                      fontWeight: 600,
                      backgroundColor: '#ffffff',
                      border: '1px solid #cbd5e1',
                      color: '#0f172a',
                    }}
                  >
                    {loading ? 'Verifying...' : '↻ Re-Verify Handshake'}
                  </button>

                  <button
                    onClick={disconnectMcp}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 8,
                      fontSize: 12.5,
                      fontWeight: 600,
                      backgroundColor: '#ffffff',
                      border: '1px solid #fecaca',
                      color: '#dc2626',
                    }}
                  >
                    Disconnect
                  </button>
                </div>
              </div>
            ) : (
              /* Disconnected State: Connect Actions */
              <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', gap: 12 }}>
                  <button
                    onClick={startFacebookOAuth}
                    disabled={loading}
                    style={{
                      padding: '10px 18px',
                      borderRadius: 10,
                      backgroundColor: '#2563eb',
                      color: '#ffffff',
                      fontSize: 13,
                      fontWeight: 600,
                      boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)',
                    }}
                  >
                    Connect via Facebook OAuth (ngrok HTTPS)
                  </button>
                </div>

                {redirectUri && (
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    OAuth Redirect URI:{' '}
                    <code style={{ color: '#475569', backgroundColor: '#f1f5f9', padding: '2px 6px', borderRadius: 4 }}>
                      {redirectUri}
                    </code>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Other Marketing Platforms (Roadmap / Ready to Plug) */}
          <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginTop: 12, marginBottom: 8 }}>
            Additional Marketing Channels
          </div>

          <div className="newton-channel-grid">
            {/* Google Ads */}
            <div className="newton-channel-item-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <GoogleLogo size={26} />
                <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', backgroundColor: '#f1f5f9', padding: '2px 8px', borderRadius: 6 }}>
                  Available Soon
                </span>
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>Google Ads</div>
                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                  Search, Performance Max & YouTube campaign connector
                </div>
              </div>
            </div>

            {/* Shopify */}
            <div className="newton-channel-item-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <ShopifyLogo size={26} />
                <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', backgroundColor: '#f1f5f9', padding: '2px 8px', borderRadius: 6 }}>
                  Available Soon
                </span>
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>Shopify Store</div>
                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                  Product catalog sync and conversion tracking
                </div>
              </div>
            </div>

            {/* LinkedIn Ads */}
            <div className="newton-channel-item-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <LinkedInLogo size={24} />
                <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', backgroundColor: '#f1f5f9', padding: '2px 8px', borderRadius: 6 }}>
                  Available Soon
                </span>
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>LinkedIn Ads</div>
                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                  B2B audience targeting and lead generation
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

