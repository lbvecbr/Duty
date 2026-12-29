import { useDutyApp } from './app/useDutyApp';
import { NoticeBanner } from './ui/NoticeBanner';
import { OfflineBanner } from './ui/OfflineBanner';
import { SchedulePage } from './ui/SchedulePage';
import { SettingsPage } from './ui/SettingsPage';

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.26 2.26-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V20.6h-3.2v-.08a1.7 1.7 0 0 0-1.1-1.58 1.7 1.7 0 0 0-1.87.34l-.06.06-2.26-2.26.06-.06a1.7 1.7 0 0 0 .34-1.88 1.7 1.7 0 0 0-1.56-1.03H3.4v-3.2h.08a1.7 1.7 0 0 0 1.58-1.1 1.7 1.7 0 0 0-.34-1.87l-.06-.06 2.26-2.26.06.06a1.7 1.7 0 0 0 1.88.34H9a1.7 1.7 0 0 0 1.03-1.56V3.4h3.2v.08a1.7 1.7 0 0 0 1.1 1.58 1.7 1.7 0 0 0 1.87-.34l.06-.06 2.26 2.26-.06.06a1.7 1.7 0 0 0-.34 1.88V9a1.7 1.7 0 0 0 1.56 1.03h.08v3.2h-.08a1.7 1.7 0 0 0-1.58 1.1Z" />
    </svg>
  );
}

export function App() {
  const app = useDutyApp();

  return (
    <div className="app-shell">
      <aside className="rail">
        <div className="rail-logo" aria-hidden="true">
          3
        </div>
        <nav className="rail-nav" aria-label="Розділи">
          <button
            type="button"
            className={`rail-btn${app.tab === 'schedule' ? ' rail-btn--active' : ''}`}
            aria-label="Графік"
            title="Графік"
            aria-current={app.tab === 'schedule' ? 'page' : undefined}
            onClick={() => app.setTab('schedule')}
          >
            <CalendarIcon />
            <span className="rail-btn__label">Графік</span>
          </button>
          <button
            type="button"
            className={`rail-btn${app.tab === 'settings' ? ' rail-btn--active' : ''}`}
            aria-label="Налаштування"
            title="Налаштування"
            aria-current={app.tab === 'settings' ? 'page' : undefined}
            onClick={() => app.setTab('settings')}
          >
            <SettingsIcon />
            <span className="rail-btn__label">Налаштування</span>
          </button>
        </nav>
      </aside>

      <div className="app-body">
        <header className="app-header">
          <div className="app-header__title">
            <h1>Чергування 3 відділу</h1>
            <p className="subtitle">Графік, накази та повідомлення</p>
          </div>
          <div className="app-header__meta">
            <OfflineBanner
              online={app.online}
              source={app.workbook?.source ?? null}
              cachedAt={app.workbook?.cachedAt}
            />
            <button
              type="button"
              className={`google-login-button${
                app.tokenPresent ? ' google-login-button--done' : ''
              }`}
              data-testid="header-google-status"
              onClick={() => {
                if (!app.tokenPresent) void app.signIn();
              }}
              disabled={app.busy === 'signin'}
            >
              {app.tokenPresent && <span className="google-login-button__dot" aria-hidden="true" />}
              {app.busy === 'signin' ? 'Вхід…' : app.tokenPresent ? 'Вхід виконано' : 'Вхід'}
            </button>
          </div>
        </header>

        {app.notice && <NoticeBanner notice={app.notice} onDismiss={app.dismissNotice} />}

        <main className="app-main">
          {app.tab === 'schedule' ? (
            <SchedulePage
              workbook={app.workbook}
              loading={app.loading}
              settings={app.settings}
              onUpdateSettings={app.updateSettings}
              onSave={app.saveSchedule}
              onGenerate={app.generateOrders}
              onOpenSettings={() => app.setTab('settings')}
              onRefresh={app.refresh}
            />
          ) : (
            <SettingsPage
              selection={app.selection}
              tokenPresent={app.tokenPresent}
              workbook={app.workbook}
              loading={app.loading}
              busy={app.busy}
              preparing={app.preparing}
              settings={app.settings}
              onSignIn={app.signIn}
              onPickWorkbook={app.pickWorkbook}
              onPickTemplate={app.pickTemplate}
              onPrepare={app.prepareTable}
              onRefresh={app.refresh}
              onUpdateSettings={app.updateSettings}
              onOpenSchedule={() => app.setTab('schedule')}
            />
          )}
        </main>

        <footer className="app-footer">
          <p>Дані зберігаються у вашій Google-таблиці; застосунок працює без сервера.</p>
        </footer>
      </div>
    </div>
  );
}

export default App;
