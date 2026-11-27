import React, { useState } from 'react';
import MarkdownMessage from './MarkdownMessage.jsx';
import { NewtonLogo } from '../../../components/icons.jsx';

export default function MessageItem({ message, onResume }) {
  const [copied, setCopied] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const isUser = message.senderRole === 'user' || message.role === 'user';
  const isStopped = message.status === 'stopped';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('Failed to copy text:', err);
    }
  };

  const formattedTime = message.createdAt
    ? new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  if (isUser) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          margin: '12px 0',
          position: 'relative',
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <div style={{ maxWidth: '80%', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          {/* User Bubble */}
          <div
            style={{
              padding: '10px 16px',
              borderRadius: '18px 18px 4px 18px',
              backgroundColor: '#2563eb',
              color: '#ffffff',
              fontSize: 13.5,
              lineHeight: 1.5,
              wordBreak: 'break-word',
              whiteSpace: 'pre-wrap',
              boxShadow: '0 2px 8px rgba(37, 99, 235, 0.2)',
            }}
          >
            {message.content}
          </div>

          {/* User Action Bar (Copy Button on Hover) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginTop: 4,
              opacity: isHovered || copied ? 1 : 0,
              transition: 'opacity 0.15s ease',
            }}
          >
            <span style={{ fontSize: 10, color: '#94a3b8' }}>{formattedTime}</span>
            <button
              onClick={handleCopy}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 6px',
                borderRadius: 4,
                border: 'none',
                backgroundColor: 'transparent',
                color: copied ? '#10b981' : '#64748b',
                fontSize: 11,
                cursor: 'pointer',
              }}
              title="Copy prompt"
            >
              {copied ? (
                <>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Assistant Message (Full-width structured layout with AI avatar)
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 12,
        margin: '20px 0',
        padding: '8px 0',
      }}
    >
      {/* Newton AI Avatar Icon */}
      <div
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          marginTop: 2,
          boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
          overflow: 'hidden',
        }}
      >
        <NewtonLogo size={32} />
      </div>

      {/* Main Response Body */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Header with Name & Timestamp */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>Newton AI</span>
          <span style={{ fontSize: 11, color: '#94a3b8' }}>{formattedTime}</span>
          {isStopped && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '1px 6px',
                borderRadius: 4,
                backgroundColor: '#fef3c7',
                color: '#b45309',
                border: '1px solid #fde68a',
              }}
            >
              ⏹ Generation Stopped
            </span>
          )}
        </div>

        {/* Rich Markdown Formatted Body */}
        <MarkdownMessage content={message.content} />

        {/* MCP Tool Calls Stack (if any) */}
        {message.toolCalls?.length > 0 && (
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {message.toolCalls.map((tc, idx) => (
              <div
                key={idx}
                style={{
                  padding: '7px 10px',
                  borderRadius: 6,
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  fontSize: 11.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>🔧 Tool: <code>{tc.name}</code></span>
                <span style={{ color: '#10b981', fontWeight: 600 }}>{tc.status || 'completed'}</span>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Action Bar: Dedicated Copy Button */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            marginTop: 10,
            paddingTop: 6,
            borderTop: '1px solid #f1f5f9',
          }}
        >
          <button
            onClick={handleCopy}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 9px',
              borderRadius: 6,
              border: '1px solid #e2e8f0',
              backgroundColor: copied ? '#ecfdf5' : '#ffffff',
              color: copied ? '#059669' : '#64748b',
              fontSize: 11.5,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            title="Copy entire response"
          >
            {copied ? (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Copied to Clipboard!</span>
              </>
            ) : (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                <span>Copy</span>
              </>
            )}
          </button>

          {isStopped && onResume && (
            <button
              onClick={onResume}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 9px',
                borderRadius: 6,
                border: '1px solid #bfdbfe',
                backgroundColor: '#eff6ff',
                color: '#2563eb',
                fontSize: 11.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
              title="Resume generation from prompt"
            >
              ▶ Resume Generation
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
