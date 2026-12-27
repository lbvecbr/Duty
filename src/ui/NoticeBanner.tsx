import type { Notice } from '../app/useDutyApp';

export interface NoticeBannerProps {
  notice: Notice;
  onDismiss?: () => void;
}

export function NoticeBanner({ notice, onDismiss }: NoticeBannerProps) {
  return (
    <div
      className={`notice notice--${notice.kind}`}
      role={notice.kind === 'error' ? 'alert' : 'status'}
      data-testid="notice-banner"
    >
      <span className="notice__text">{notice.text}</span>
      {notice.retry && (
        <button type="button" className="button button--small" onClick={notice.retry}>
          Повторити
        </button>
      )}
      {onDismiss && (
        <button
          type="button"
          className="button button--small button--ghost"
          onClick={onDismiss}
          aria-label="Закрити повідомлення"
        >
          ×
        </button>
      )}
    </div>
  );
}
