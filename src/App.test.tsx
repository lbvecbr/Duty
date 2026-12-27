import { fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { clearTokenCache } from './integrations/googleAuth';

const styles = readFileSync(resolve(process.cwd(), 'src', 'styles.css'), 'utf8');

describe('App shell', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    vi.stubEnv('VITE_GOOGLE_API_KEY', '');
    clearTokenCache();
    localStorage.clear();
  });

  it('mounts the Schedule and Settings screens with Ukrainian navigation', async () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Чергування 3 відділу' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Графік' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { name: 'Графік чергування' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Перейти до налаштувань' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Налаштування' }));
    expect(screen.getByRole('heading', { name: 'Налаштування' })).toBeInTheDocument();
    expect(screen.getByTestId('google-status')).toHaveTextContent('Google: не підключено');
    expect(screen.getByRole('button', { name: 'Увійти через Google' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'До графіка' }));
    expect(screen.getByRole('heading', { name: 'Графік чергування' })).toBeInTheDocument();
  });

  it('ships responsive phone-width layout rules', () => {
    expect(styles).toContain('@media (max-width: 680px)');
    expect(styles).toContain('grid-template-columns: 1fr');
    expect(styles).toContain('overflow-x: hidden');
  });
});
