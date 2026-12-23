import React from 'react';

interface State {
  hasError: boolean;
  message: string;
  stack: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '', stack: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error',
      stack: error?.stack || '',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[Atlas ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          background: '#F7F6F2',
          color: '#131A22',
          fontFamily: "'IBM Plex Sans', -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: 540,
            width: '100%',
            background: '#FFFFFF',
            border: '1px solid #CBC3B5',
            borderTop: '4px solid #C83E2B',
            borderRadius: 12,
            padding: 22,
            boxShadow: '0 8px 24px rgba(19,26,34,0.1)',
          }}
        >
          <h1 style={{ fontFamily: "'Fraunces', Georgia, serif", fontSize: '1.35rem', marginBottom: 8 }}>
            Something went wrong while rendering the atlas
          </h1>
          <p style={{ fontSize: '0.88rem', color: '#3E4A59', marginBottom: 12 }}>
            {this.state.message}
          </p>
          {this.state.stack && (
            <pre
              style={{
                fontSize: '0.68rem',
                background: '#EFECE5',
                padding: 10,
                borderRadius: 6,
                overflowX: 'auto',
                maxHeight: 160,
                marginBottom: 14,
                fontFamily: "'IBM Plex Mono', monospace",
              }}
            >
              {this.state.stack.split('\n').slice(0, 6).join('\n')}
            </pre>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                background: '#131A22',
                color: '#F7F6F2',
                border: 'none',
                borderRadius: 6,
                padding: '10px 16px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reload Atlas
            </button>
            <button
              type="button"
              onClick={() => {
                const url = new URL(window.location.href);
                url.searchParams.set('fallback', '1');
                window.location.href = url.toString();
              }}
              style={{
                background: '#FFFFFF',
                color: '#131A22',
                border: '1px solid #CBC3B5',
                borderRadius: 6,
                padding: '10px 16px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Open Compatibility Map (2D)
            </button>
          </div>
        </div>
      </div>
    );
  }
}
