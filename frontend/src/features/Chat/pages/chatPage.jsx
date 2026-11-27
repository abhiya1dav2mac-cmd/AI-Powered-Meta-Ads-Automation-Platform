import React from 'react';
import { useChat } from '../hook/useChat.js';

const QUICK_PROMPTS = [
  'List all my connected Meta Ad Accounts with their status and currency',
  'Show my active campaigns and their performance over the last 7 days',
  'Audit my ad account for delivery issues or high CPA ad sets',
  'Explain how we should structure a full-funnel Meta Ads campaign',
];

export default function ChatPage() {
  const {
    messages,
    streamingText,
    activeToolCalls,
    isStreaming,
    error,
    connection,
    input,
    setInput,
    bottomRef,
    sendMessage,
    clearChat,
  } = useChat('default');

  const isMcpConnected = connection?.handshakeStatus === 'connected';

  return (
    <main style={styles.chatMain}>
      {/* Header */}
      <header style={styles.header}>
        <div>
          <div style={styles.headerTitle}>Claude Agent Chat</div>
          <div style={styles.headerSub}>
            {isMcpConnected
              ? `Meta MCP Active (${connection.tools?.length || 0} tools ready • Account: ${connection.selectedAdAccountId || 'auto'})`
              : 'General Conversational Mode — Connect Meta MCP on the left panel to run live ad account tools'}
          </div>
        </div>
        <button style={styles.clearBtn} onClick={clearChat}>
          Clear History
        </button>
      </header>

      {/* Message Feed */}
      <div style={styles.feed}>
        {messages.length === 0 && !isStreaming && (
          <div style={styles.emptyCard}>
            <h3 style={{ marginBottom: 8, color: '#f8fafc' }}>
              Say Anything — General Chat & Live Meta Ads MCP
            </h3>
            <p style={{ fontSize: 13, color: '#94a3b8', marginBottom: 16 }}>
              Your agent answers any question immediately and invokes official{' '}
              <code>https://mcp.facebook.com/ads</code> tools when connected.
            </p>
            <div style={styles.chipGrid}>
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  style={styles.chipBtn}
                  onClick={() => sendMessage(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              ...styles.msgRow,
              justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
            }}
          >
            <div
              style={{
                ...styles.bubble,
                background: msg.role === 'user' ? '#2563eb' : '#1e293b',
                borderColor: msg.role === 'user' ? '#3b82f6' : '#334155',
              }}
            >
              {msg.toolCalls?.length > 0 && (
                <div style={styles.toolCallStack}>
                  {msg.toolCalls.map((tc, idx) => (
                    <details key={tc.id || idx} style={styles.toolDetails}>
                      <summary style={styles.toolSummary}>
                        ⚡ MCP Tool: <code>{tc.name}</code> ({tc.status})
                      </summary>
                      <pre style={styles.toolPre}>
                        Input: {JSON.stringify(tc.input, null, 2)}
                        {tc.output ? `\nOutput: ${JSON.stringify(tc.output, null, 2)}` : ''}
                      </pre>
                    </details>
                  ))}
                </div>
              )}
              <div style={styles.msgText}>{msg.content}</div>
            </div>
          </div>
        ))}

        {isStreaming && (
          <div style={{ ...styles.msgRow, justifyContent: 'flex-start' }}>
            <div style={{ ...styles.bubble, background: '#1e293b', borderColor: '#334155' }}>
              {activeToolCalls.map((tc) => (
                <div key={tc.id} style={styles.liveToolBadge}>
                  ⚙️ Executing Meta MCP Tool: <code>{tc.name}</code>...
                </div>
              ))}
              <div style={styles.msgText}>
                {streamingText || 'Claude Agent is thinking...'}
              </div>
            </div>
          </div>
        )}

        {error && <div style={styles.errorBanner}>⚠️ {error}</div>}
        <div ref={bottomRef} />
      </div>

      {/* Input Composer */}
      <form
        style={styles.composer}
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
      >
        <input
          type="text"
          placeholder="Say anything to your Claude Agent or ask about your Meta Ads..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          style={styles.chatInput}
          disabled={isStreaming}
        />
        <button
          type="submit"
          style={styles.sendBtn}
          disabled={isStreaming || !input.trim()}
        >
          {isStreaming ? 'Running...' : 'Send'}
        </button>
      </form>
    </main>
  );
}

const styles = {
  chatMain: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    background: '#0b0f19',
    height: '100%',
    overflow: 'hidden',
  },
  header: {
    padding: '12px 20px',
    borderBottom: '1px solid #1e293b',
    background: '#0f172a',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { fontWeight: 700, fontSize: 14 },
  headerSub: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  clearBtn: {
    background: 'transparent',
    border: '1px solid #334155',
    color: '#cbd5e1',
    borderRadius: 8,
    padding: '6px 12px',
    fontSize: 12,
    cursor: 'pointer',
  },
  feed: {
    flex: 1,
    overflowY: 'auto',
    padding: '20px 24px',
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  emptyCard: {
    margin: 'auto',
    maxWidth: 560,
    textAlign: 'center',
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: 16,
    padding: 24,
  },
  chipGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 10,
  },
  chipBtn: {
    background: '#0f172a',
    border: '1px solid #334155',
    color: '#e2e8f0',
    padding: '10px 12px',
    borderRadius: 10,
    fontSize: 12,
    textAlign: 'left',
    cursor: 'pointer',
  },
  msgRow: { display: 'flex', width: '100%' },
  bubble: {
    maxWidth: '76%',
    padding: '12px 16px',
    borderRadius: 14,
    border: '1px solid',
    fontSize: 14,
    lineHeight: 1.55,
  },
  msgText: { whiteSpace: 'pre-wrap', wordBreak: 'break-word' },
  toolCallStack: {
    marginBottom: 8,
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  toolDetails: {
    background: '#0f172a',
    border: '1px solid #334155',
    borderRadius: 8,
    padding: '6px 10px',
    fontSize: 12,
  },
  toolSummary: { cursor: 'pointer', color: '#38bdf8', fontWeight: 600 },
  toolPre: {
    margin: '6px 0 0',
    fontSize: 11,
    color: '#cbd5e1',
    overflowX: 'auto',
    maxHeight: 180,
  },
  liveToolBadge: {
    background: '#0f172a',
    color: '#38bdf8',
    padding: '6px 10px',
    borderRadius: 8,
    fontSize: 12,
    marginBottom: 8,
  },
  errorBanner: {
    background: '#450a0a',
    border: '1px solid #7f1d1d',
    color: '#fca5a5',
    padding: '10px 14px',
    borderRadius: 10,
    fontSize: 13,
  },
  composer: {
    padding: '14px 20px',
    borderTop: '1px solid #1e293b',
    background: '#0f172a',
    display: 'flex',
    gap: 10,
  },
  chatInput: {
    flex: 1,
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: 10,
    padding: '12px 14px',
    color: '#f8fafc',
    fontSize: 14,
    outline: 'none',
  },
  sendBtn: {
    background: '#2563eb',
    color: '#ffffff',
    border: 'none',
    borderRadius: 10,
    padding: '0 22px',
    fontWeight: 600,
    fontSize: 14,
    cursor: 'pointer',
  },
};

