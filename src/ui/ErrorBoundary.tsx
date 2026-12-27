import { Component, type ErrorInfo, type ReactNode } from 'react';
import { clearCache } from '../integrations/cache';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches unexpected render errors (for example a broken cached snapshot) and
 * shows a readable Ukrainian notice with a cache-reset action instead of a blank page.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Duty PWA render error', error, info);
  }

  private handleReset = async (): Promise<void> => {
    try {
      await clearCache();
    } catch {
      // ignore cache cleanup failures; reload still helps in most cases
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="app">
        <div className="card" role="alert">
          <h1>Щось пішло не так</h1>
          <p>
            Сталася помилка під час відображення застосунку. Спробуйте очистити локальний кеш
            даних і перезавантажити сторінку — дані у Google-таблиці при цьому не змінюються.
          </p>
          <p className="hint">{this.state.error.message}</p>
          <div className="button-row">
            <button
              type="button"
              className="button button--primary"
              onClick={() => void this.handleReset()}
            >
              Очистити кеш і перезавантажити
            </button>
            <button type="button" className="button" onClick={() => window.location.reload()}>
              Перезавантажити
            </button>
          </div>
        </div>
      </div>
    );
  }
}
