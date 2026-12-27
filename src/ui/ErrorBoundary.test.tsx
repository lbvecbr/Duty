import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

function Broken(): never {
  throw new Error('Несумісний кеш');
}

describe('ErrorBoundary', () => {
  it('shows a readable notice with recovery actions instead of a blank page', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Щось пішло не так');
    expect(screen.getByRole('alert')).toHaveTextContent('локальний кеш даних');
    expect(
      screen.getByRole('button', { name: 'Очистити кеш і перезавантажити' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Перезавантажити' })).toBeInTheDocument();
    consoleError.mockRestore();
  });

  it('renders children when there is no error', () => {
    render(
      <ErrorBoundary>
        <p>Вміст застосунку</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Вміст застосунку')).toBeInTheDocument();
  });
});
