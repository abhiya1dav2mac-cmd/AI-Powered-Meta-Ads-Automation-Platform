import React, { useState } from 'react';
import { useChat } from '../hook/useChat.js';
import MessageItem from '../components/MessageItem.jsx';
import ChatActionButton from '../components/ChatActionButton.jsx';
import {
  NewtonLogoBadge,
  MetaLogo,
  GoogleLogo,
  ShopifyLogo,
  LinkedInLogo,
  RobotMascotLogo,
  LivePulseDot,
} from '../../../components/icons.jsx';

export default function AgentChatStage({
  onNavigateToChannels,
  isSidebarCollapsed = false,
  onToggleSidebar,
  onNewChat,
}) {
  const {
    messages,
    isLoadingMessages,
    streamingText,
    activeToolCalls,
    isStreaming,
    isGenerating,
    isStopped,
    lastStoppedPrompt,
    error,
    connection,
    input,
    setInput,
    bottomRef,
    sendMessage,
    stopGeneration,
    resumeGeneration,
    clearChat,
  } = useChat('default');

  const [marketingMode, setMarketingMode] = useState('Performance Marketing');
  const [showModeDropdown, setShowModeDropdown] = useState(false);

  const isMetaConnected = connection?.handshakeStatus === 'connected';

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isGenerating && input.trim()) {
        sendMessage();
      }
    }
  };

  const handleQuickPrompt = (promptText) => {
    sendMessage(promptText);
  };

  return (
    <div className="newton-main-stage">
      {/* Top Bar */}
      <header className={`newton-topbar ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        <div className="newton-topbar-left">
          <div className="newton-topbar-title">Newton AI Agent</div>
          <div className="newton-topbar-sub">Ask me anything about your marketing campaigns</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {messages.length > 0 && (
            <button
              onClick={clearChat}
              style={{
                fontSize: 12,
                color: '#64748b',
                padding: '4px 8px',
                borderRadius: 6,
                border: '1px solid #e2e8f0',
                background: 'transparent',
                cursor: 'pointer',
              }}
            >
              Clear History
            </button>
          )}
          <div className="newton-live-badge">
            <LivePulseDot />
            <span>Live</span>
          </div>
        </div>
      </header>

      {/* Stage Body */}
      <div className="newton-stage-body">
        {isLoadingMessages ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '65%',
              gap: 14,
              color: '#64748b',
            }}
          >
            <div
              style={{
                width: 30,
                height: 30,
                border: '3px solid #e2e8f0',
                borderTopColor: '#2563eb',
                borderRadius: '50%',
                animation: 'newton-spin 0.75s linear infinite',
              }}
            />
            <span style={{ fontSize: 13, fontWeight: 500 }}>Loading conversation...</span>
          </div>
        ) : messages.length === 0 && !isStreaming && !isGenerating ? (
          <div className="newton-empty-hero">
            <NewtonLogoBadge size={58} />

            <h1 className="newton-empty-heading">Good afternoon, Utsav</h1>
            <p className="newton-empty-sub">
              Connect with 100s of marketing platforms to run campaigns, acquire users, and optimize ad performance.
            </p>

            {/* Platform Connection Icons Row */}
            <div className="newton-platform-pills">
              {/* Meta Ads Pill */}
              <div
                className={`newton-platform-pill ${isMetaConnected ? 'connected' : ''}`}
                title={isMetaConnected ? 'Meta Official MCP Connected' : 'Connect Meta Ads MCP'}
                onClick={onNavigateToChannels}
                style={{ cursor: 'pointer' }}
              >
                <MetaLogo size={24} />
                {isMetaConnected && <span className="newton-platform-dot" />}
              </div>

              {/* Google Ads Pill */}
              <div
                className="newton-platform-pill"
                title="Google Ads"
                onClick={() => handleQuickPrompt('How should I structure my Google Ads Performance Max campaign?')}
                style={{ cursor: 'pointer' }}
              >
                <GoogleLogo size={22} />
              </div>

              {/* Shopify Pill */}
              <div
                className="newton-platform-pill"
                title="Shopify"
                onClick={() => handleQuickPrompt('Give me advice on boosting Shopify conversion rate from Meta Ads traffic')}
                style={{ cursor: 'pointer' }}
              >
                <ShopifyLogo size={22} />
              </div>

              {/* LinkedIn Pill */}
              <div
                className="newton-platform-pill"
                title="LinkedIn Ads"
                onClick={() => handleQuickPrompt('Compare LinkedIn Ads CPA versus Meta Ads for B2B acquisition')}
                style={{ cursor: 'pointer' }}
              >
                <LinkedInLogo size={20} />
              </div>

              {/* Robot/Mascot Pill */}
              <div
                className="newton-platform-pill"
                title="Autonomous Agent Actions"
                onClick={() => handleQuickPrompt('What automated marketing audits and actions can you perform?')}
                style={{ cursor: 'pointer' }}
              >
                <RobotMascotLogo size={22} />
              </div>
            </div>
          </div>
        ) : (
          <div className="newton-message-thread" style={{ paddingBottom: 120 }}>
            {messages.map((msg) => (
              <MessageItem
                key={msg.id || msg._id || `${msg.senderRole}_${msg.createdAt}`}
                message={msg}
                onResume={resumeGeneration}
              />
            ))}

            {(isStreaming || isGenerating) && (
              <div style={{ marginTop: 8 }}>
                <MessageItem
                  message={{
                    id: 'streaming_placeholder',
                    senderRole: 'assistant',
                    role: 'assistant',
                    content: streamingText || 'Thinking & querying Meta Ads campaign data...',
                    status: 'completed',
                    toolCalls: activeToolCalls,
                    createdAt: new Date().toISOString(),
                  }}
                  isStreaming={true}
                />
              </div>
            )}

            {error && (
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: 12,
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#dc2626',
                  fontSize: 13,
                  marginTop: 8,
                }}
              >
                ⚠️ {error}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Floating Bottom Input Card */}
      <div className="newton-floating-input-container">
        <div className="newton-input-card">
          <textarea
            className="newton-textarea"
            rows={2}
            placeholder={
              isGenerating
                ? 'Generating response... (Click stop icon to abort)'
                : 'Ask Newton to analyze ad sets, write copy, or plan a campaign...'
            }
            value={input}
            disabled={isGenerating}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
          />

          <div className="newton-input-bottom-row">
            <div className="newton-input-actions-left">
              {/* Mode Dropdown */}
              <div style={{ position: 'relative' }}>
                <button
                  className="newton-pill-btn"
                  onClick={() => setShowModeDropdown(!showModeDropdown)}
                >
                  <span>📈</span>
                  <span>{marketingMode}</span>
                  <span style={{ fontSize: 10 }}>⌄</span>
                </button>

                {showModeDropdown && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: '100%',
                      left: 0,
                      marginBottom: 6,
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: 10,
                      boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
                      padding: 4,
                      zIndex: 50,
                      minWidth: 190,
                    }}
                  >
                    {['Performance Marketing', 'Creative Strategy', 'Technical MCP Ops'].map((mode) => (
                      <div
                        key={mode}
                        style={{
                          padding: '7px 10px',
                          fontSize: 12,
                          cursor: 'pointer',
                          borderRadius: 6,
                          fontWeight: marketingMode === mode ? 600 : 400,
                          backgroundColor: marketingMode === mode ? '#f1f5f9' : 'transparent',
                        }}
                        onClick={() => {
                          setMarketingMode(mode);
                          setShowModeDropdown(false);
                        }}
                      >
                        {mode}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Platforms indicator with Meta badge */}
              <div className="newton-platform-tag">
                <span>Platforms:</span>
                <span
                  className="newton-platform-badge"
                  onClick={onNavigateToChannels}
                  title="Official Meta Ads MCP"
                  style={{ cursor: 'pointer' }}
                >
                  <MetaLogo size={14} />
                  {isMetaConnected && (
                    <span
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: '50%',
                        backgroundColor: '#10b981',
                      }}
                    />
                  )}
                </span>
                <button
                  style={{
                    fontSize: 11.5,
                    color: '#2563eb',
                    fontWeight: 500,
                    padding: '2px 4px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                  onClick={onNavigateToChannels}
                >
                  + Add
                </button>
              </div>
            </div>

            {/* 3-State Action Button: Send -> Generating (Stop) -> Stopped (Resume) */}
            <ChatActionButton
              isGenerating={isGenerating}
              isStopped={isStopped}
              hasInput={Boolean(input.trim())}
              hasResumablePrompt={Boolean(lastStoppedPrompt)}
              onSend={() => sendMessage()}
              onStop={stopGeneration}
              onResume={resumeGeneration}
            />
          </div>
        </div>

        <div className="newton-disclaimer">
          Newton may make mistakes. Verify important marketing and budget decisions.
        </div>
      </div>
    </div>
  );
}
