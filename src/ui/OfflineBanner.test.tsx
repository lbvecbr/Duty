import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OfflineBanner } from './OfflineBanner';

describe('OfflineBanner', () => {
  it('is hidden while online with fresh network data', () => {
    const { container } = render(<OfflineBanner online source="network" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('explains the offline mode and that saving is unavailable', () => {
    render(<OfflineBanner online={false} source="cache" cachedAt="2026-12-27T10:00:00.000Z" />);
    expect(screen.getByTestId('offline-banner')).toHaveTextContent('Офлайн-режим');
    expect(screen.getByTestId('offline-banner')).toHaveTextContent('зберегти зміни зараз неможливо');
  });

  it('labels cached data shown while online', () => {
    render(<OfflineBanner online source="cache" cachedAt="2026-12-27T10:00:00.000Z" />);
    expect(screen.getByTestId('offline-banner')).toHaveTextContent('Показано збережені дані');
    expect(screen.getByTestId('offline-banner')).toHaveTextContent('оновлено');
  });
});
