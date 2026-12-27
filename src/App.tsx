import { useDutyApp } from './app/useDutyApp';
import { NoticeBanner } from './ui/NoticeBanner';
import { OfflineBanner } from './ui/OfflineBanner';
import { SchedulePage } from './ui/SchedulePage';
import { SettingsPage } from './ui/SettingsPage';

export function App() {
  const app = useDutyApp();

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header__title">
          <h1>Чергування 3 відділу</h1>
          <p className="subtitle">Графік, накази та повідомлення</p>
        </div>
        <nav className="tabs" aria-label="Розділи">
          <button
            type="button"
            className={`tab${app.tab === 'schedule' ? ' tab--active' : ''}`}
            aria-current={app.tab === 'schedule' ? 'page' : undefined}
            onClick={() => app.setTab('schedule')}
          >
            Графік
          </button>
          <button
            type="button"
            className={`tab${app.tab === 'settings' ? ' tab--active' : ''}`}
            aria-current={app.tab === 'settings' ? 'page' : undefined}
            onClick={() => app.setTab('settings')}
          >
            Налаштування
          </button>
        </nav>
      </header>

      <OfflineBanner
        online={app.online}
        source={app.workbook?.source ?? null}
        cachedAt={app.workbook?.cachedAt}
      />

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
  );
}

export default App;
