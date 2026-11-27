import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism/index.js';

function CodeBlock({ language, codeString }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('Failed to copy code:', err);
    }
  };

  const displayLang = (language || 'plaintext').toLowerCase();

  return (
    <div
      style={{
        margin: '12px 0',
        borderRadius: 8,
        overflow: 'hidden',
        border: '1px solid #334155',
        backgroundColor: '#0f172a',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
      }}
    >
      {/* Code Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 12px',
          backgroundColor: '#1e293b',
          borderBottom: '1px solid #334155',
          fontSize: 11,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          color: '#94a3b8',
        }}
      >
        <span style={{ textTransform: 'lowercase', fontWeight: 600 }}>{displayLang}</span>
        <button
          onClick={handleCopy}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 8px',
            borderRadius: 5,
            border: '1px solid #475569',
            backgroundColor: copied ? '#065f46' : '#334155',
            color: copied ? '#34d399' : '#f8fafc',
            fontSize: 11,
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
          title="Copy Code"
        >
          {copied ? (
            <>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Copied!</span>
            </>
          ) : (
            <>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span>Copy Code</span>
            </>
          )}
        </button>
      </div>

      {/* Syntax Highlighting Body */}
      <div style={{ fontSize: 12.5, lineHeight: 1.5 }}>
        <SyntaxHighlighter
          language={displayLang}
          style={vscDarkPlus}
          customStyle={{
            margin: 0,
            padding: '12px',
            backgroundColor: '#0f172a',
            fontSize: '12.5px',
            lineHeight: '1.5',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          }}
        >
          {codeString}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}

export default function MarkdownMessage({ content = '' }) {
  return (
    <div className="newton-markdown-body" style={{ fontSize: 14, lineHeight: 1.6, color: '#1e293b' }}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ node, inline, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const codeString = String(children).replace(/\n$/, '');

            if (!inline && (match || codeString.includes('\n'))) {
              return (
                <CodeBlock
                  language={match ? match[1] : ''}
                  codeString={codeString}
                />
              );
            }

            return (
              <code
                style={{
                  backgroundColor: '#f1f5f9',
                  color: '#0f172a',
                  padding: '2px 5px',
                  borderRadius: 4,
                  fontSize: '85%',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                  border: '1px solid #e2e8f0',
                }}
                {...props}
              >
                {children}
              </code>
            );
          },

          table({ children }) {
            return (
              <div
                style={{
                  width: '100%',
                  overflowX: 'auto',
                  margin: '14px 0',
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                }}
              >
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    textAlign: 'left',
                    fontSize: 13,
                  }}
                >
                  {children}
                </table>
              </div>
            );
          },

          thead({ children }) {
            return (
              <thead style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                {children}
              </thead>
            );
          },

          tbody({ children }) {
            return <tbody>{children}</tbody>;
          },

          tr({ children }) {
            return (
              <tr
                style={{
                  borderBottom: '1px solid #f1f5f9',
                  transition: 'background-color 0.15s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                {children}
              </tr>
            );
          },

          th({ children }) {
            return (
              <th
                style={{
                  padding: '9px 12px',
                  fontWeight: 700,
                  color: '#334155',
                  fontSize: 12.5,
                  letterSpacing: '0.02em',
                }}
              >
                {children}
              </th>
            );
          },

          td({ children }) {
            return (
              <td
                style={{
                  padding: '9px 12px',
                  color: '#475569',
                  verticalAlign: 'top',
                }}
              >
                {children}
              </td>
            );
          },

          h1({ children }) {
            return (
              <h1 style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', margin: '18px 0 8px 0', lineHeight: 1.3 }}>
                {children}
              </h1>
            );
          },

          h2({ children }) {
            return (
              <h2 style={{ fontSize: 17, fontWeight: 700, color: '#0f172a', margin: '14px 0 6px 0', lineHeight: 1.35 }}>
                {children}
              </h2>
            );
          },

          h3({ children }) {
            return (
              <h3 style={{ fontSize: 15, fontWeight: 700, color: '#1e293b', margin: '12px 0 4px 0', lineHeight: 1.4 }}>
                {children}
              </h3>
            );
          },

          p({ children }) {
            return <p style={{ margin: '8px 0', lineHeight: 1.6 }}>{children}</p>;
          },

          ul({ children }) {
            return <ul style={{ margin: '8px 0 8px 20px', paddingLeft: 0, listStyleType: 'disc' }}>{children}</ul>;
          },

          ol({ children }) {
            return <ol style={{ margin: '8px 0 8px 20px', paddingLeft: 0, listStyleType: 'decimal' }}>{children}</ol>;
          },

          li({ children }) {
            return <li style={{ margin: '4px 0', lineHeight: 1.55 }}>{children}</li>;
          },

          blockquote({ children }) {
            return (
              <blockquote
                style={{
                  margin: '12px 0',
                  padding: '8px 14px',
                  backgroundColor: '#f8fafc',
                  borderLeft: '4px solid #3b82f6',
                  borderRadius: '0 6px 6px 0',
                  color: '#475569',
                  fontStyle: 'italic',
                }}
              >
                {children}
              </blockquote>
            );
          },

          hr() {
            return <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '16px 0' }} />;
          },

          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noreferrer noopener"
                style={{ color: '#2563eb', textDecoration: 'underline', fontWeight: 500 }}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
