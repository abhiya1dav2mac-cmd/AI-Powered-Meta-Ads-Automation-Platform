import { StrictMode, Component } from 'react';
import { createRoot } from 'react-dom/client';
import './app/index.css';
import App from './app/App.jsx';
import { Provider } from 'react-redux';
import { Store } from './store/Store.js';

class RootErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Newton AI Global Error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.href = window.location.pathname;
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            height: '100vh',
            width: '100vw',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            backgroundColor: '#0f172a',
            color: '#f8fafc',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: 540,
              backgroundColor: '#1e293b',
              border: '1px solid #334155',
              borderRadius: 12,
              padding: 24,
              boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <span style={{ fontSize: 24 }}>⚠️</span>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: '#f87171' }}>
                Application Error Detected
              </h2>
            </div>
            <p style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.5, marginBottom: 14 }}>
              An unexpected error occurred during rendering. Details:
            </p>
            <pre
              style={{
                backgroundColor: '#0b101b',
                padding: 12,
                borderRadius: 8,
                fontSize: 12,
                color: '#fca5a5',
                overflowX: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                border: '1px solid #450a0a',
                marginBottom: 18,
              }}
            >
              {this.state.error?.toString() || 'Unknown render error'}
            </pre>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={this.handleReload}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  borderRadius: 6,
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                  border: 'none',
                }}
              >
                🔄 Reload App
              </button>
              <button
                onClick={this.handleReset}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#334155',
                  color: '#e2e8f0',
                  borderRadius: 6,
                  fontWeight: 500,
                  fontSize: 13,
                  cursor: 'pointer',
                  border: '1px solid #475569',
                }}
              >
                Clear Storage & Reset
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RootErrorBoundary>
      <Provider store={Store}>
        <App />
      </Provider>
    </RootErrorBoundary>
  </StrictMode>
);
