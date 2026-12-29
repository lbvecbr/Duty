export interface OfflineBannerProps {
  online: boolean;
  source: 'network' | 'cache' | null;
  cachedAt?: string | null;
}

function formatSavedAt(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('uk-UA');
}

export function OfflineBanner({ online, source, cachedAt }: OfflineBannerProps) {
  if (online && source !== 'cache') return null;
  const saved = formatSavedAt(cachedAt);
  const text = !online
    ? 'Офлайн-режим: показано збережені дані, зберегти зміни зараз неможливо.'
    : `Показано збережені дані${saved ? ` (оновлено ${saved})` : ''}.`;
  return (
    <div
      className={`offline-banner${online ? '' : ' offline-banner--offline'}`}
      role="status"
      data-testid="offline-banner"
    >
      {text}
    </div>
  );
}
