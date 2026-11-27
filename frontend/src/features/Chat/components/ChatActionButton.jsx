import React from 'react';

/**
 * Dynamic Action Button implementing the 3-state machine:
 * 1. Idle (Ready to Send): UpArrow / Send Icon
 * 2. Processing (Generating): Spinning Loading Ring around Square Stop Icon
 * 3. Stopped / Resume: Resume / Send Icon
 */
export default function ChatActionButton({
  isGenerating,
  isStopped,
  hasInput,
  hasResumablePrompt,
  onSend,
  onStop,
  onResume,
}) {
  // State 2: Active Generation (Spinning Ring + Stop Square)
  if (isGenerating) {
    return (
      <button
        onClick={(e) => {
          e.preventDefault();
          onStop?.();
        }}
        title="Stop generating response"
        style={{
          position: 'relative',
          width: 32,
          height: 32,
          borderRadius: '50%',
          border: 'none',
          backgroundColor: '#0f172a',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.25)',
          transition: 'transform 0.15s ease',
        }}
      >
        {/* Spinning Circular Ring around Stop Button (Gemini style) */}
        <svg
          style={{
            position: 'absolute',
            top: -2,
            left: -2,
            width: 36,
            height: 36,
            animation: 'spin 1.2s linear infinite',
          }}
          viewBox="0 0 36 36"
        >
          <circle
            cx="18"
            cy="18"
            r="16"
            fill="none"
            stroke="#93c5fd"
            strokeWidth="2.5"
            strokeDasharray="40 60"
            strokeLinecap="round"
          />
        </svg>

        {/* Square Stop Icon */}
        <span
          style={{
            width: 10,
            height: 10,
            borderRadius: 2,
            backgroundColor: '#ffffff',
            display: 'inline-block',
          }}
        />

        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </button>
    );
  }

  // State 3: Stopped (and can resume last prompt if no new input)
  if (isStopped && !hasInput && hasResumablePrompt) {
    return (
      <button
        onClick={(e) => {
          e.preventDefault();
          onResume?.();
        }}
        title="Resume interrupted generation"
        style={{
          width: 32,
          height: 32,
          borderRadius: '50%',
          border: '1px solid #bfdbfe',
          backgroundColor: '#eff6ff',
          color: '#2563eb',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          boxShadow: '0 2px 8px rgba(37, 99, 235, 0.2)',
          transition: 'all 0.15s ease',
        }}
      >
        {/* Resume Arrow Icon */}
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="5 3 19 12 5 21 5 3" />
        </svg>
      </button>
    );
  }

  // State 1: Idle (Ready to Send)
  const canSend = Boolean(hasInput);
  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        if (canSend) onSend?.();
      }}
      disabled={!canSend}
      title={canSend ? 'Send Prompt' : 'Type a prompt to send'}
      style={{
        width: 32,
        height: 32,
        borderRadius: '50%',
        border: 'none',
        backgroundColor: canSend ? '#0f172a' : '#e2e8f0',
        color: canSend ? '#ffffff' : '#94a3b8',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: canSend ? 'pointer' : 'default',
        boxShadow: canSend ? '0 2px 8px rgba(15, 23, 42, 0.25)' : 'none',
        transition: 'all 0.15s ease',
      }}
    >
      {/* Up Arrow Send Icon */}
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="19" x2="12" y2="5" />
        <polyline points="5 12 12 5 19 12" />
      </svg>
    </button>
  );
}
