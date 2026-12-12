import React from 'react';
import { Button } from '../../ui';

interface State {
  hasError: boolean;
  message: string;
  stack: string;
}

export class BsodErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, message: '', stack: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Unexpected runtime fault.',
      stack: error?.stack || '',
    };
  }

  private handleCopy = () => {
    const details = `HABITAT.EXE FATAL\n${this.state.message}\n\n${this.state.stack}`;
    navigator.clipboard?.writeText(details).catch(() => {});
  };

  private handleRestore = () => {
    try {
      const keys = Object.keys(localStorage).filter((k) =>
        k.startsWith('habitat_backup_')
      );
      if (keys.length > 0) {
        const latest = keys.sort().pop()!;
        const data = localStorage.getItem(latest);
        if (data) localStorage.setItem('habitat_exe_preview_data_v1', data);
      }
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="bsod-screen" role="alert">
        <span className="bsod-screen__badge">HABITAT.EXE</span>
        <p style={{ margin: 0, maxWidth: 680 }}>
          A problem has been detected and the shell has stopped to protect your local log.
        </p>
        <p style={{ margin: 0, fontSize: 'var(--fs-sm)', opacity: 0.9 }}>
          {this.state.message}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
          <Button variant="primary" onClick={() => window.location.reload()}>
            Reload
          </Button>
          <Button onClick={this.handleCopy}>Copy details</Button>
          <Button onClick={this.handleRestore}>Restore last backup</Button>
        </div>
      </div>
    );
  }
}
