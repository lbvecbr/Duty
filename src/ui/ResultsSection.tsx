import { useEffect, useMemo, useState } from 'react';
import { formatDateDots } from '../domain/dates';
import { buildMobilMessage, buildNasheMessage } from '../domain/messages';
import { recipientLabel, withCurrentRecipient } from '../domain/recipients';
import type { FormState, OrderRecipientsSettings, ReferenceData } from '../domain/types';
import {
  copyTextToClipboard,
  downloadBlob,
  messageShareLink,
  shareGeneratedFile,
} from '../integrations/browser';
import { userMessage } from '../integrations/errors';
import type { GeneratedDoc, GeneratedOrders } from '../integrations/orderService';

export interface ResultsSectionProps {
  dateIso: string;
  form: FormState;
  reference: Pick<ReferenceData, 'staff' | 'recipients'>;
  settings: OrderRecipientsSettings;
  onUpdateSettings: (patch: Partial<OrderRecipientsSettings>) => void | Promise<void>;
  onGenerate: (dateIso: string, form: FormState) => Promise<GeneratedOrders>;
}

export function ResultsSection({
  dateIso,
  form,
  reference,
  settings,
  onUpdateSettings,
  onGenerate,
}: ResultsSectionProps) {
  const mobil = useMemo(
    () => buildMobilMessage({ dateIso, form, reference }),
    [dateIso, form, reference],
  );
  const nashe = useMemo(
    () => buildNasheMessage({ dateIso, form, reference }),
    [dateIso, form, reference],
  );

  const [docs, setDocs] = useState<GeneratedOrders | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<{ mobil?: string; nashe?: string }>({});
  const [sendStatus, setSendStatus] = useState<string | null>(null);

  useEffect(() => {
    setDocs(null);
    setGenerateError(null);
    setSendStatus(null);
  }, [dateIso, form]);

  async function handleGenerate() {
    setGenerating(true);
    setGenerateError(null);
    setSendStatus(null);
    try {
      const generated = await onGenerate(dateIso, form);
      setDocs(generated);
    } catch (error) {
      setDocs(null);
      setGenerateError(userMessage(error));
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy(kind: 'mobil' | 'nashe', text: string) {
    const ok = await copyTextToClipboard(text);
    setCopyStatus((prev) => ({
      ...prev,
      [kind]: ok ? 'Скопійовано' : 'Не вдалося скопіювати',
    }));
  }

  async function handleSend(doc: GeneratedDoc, recipient: string) {
    setSendStatus(null);
    try {
      const result = await shareGeneratedFile(doc, recipient);
      if (result.method === 'share') {
        setSendStatus('Відкрито меню «Поділитися» з файлом.');
      } else {
        const recipientNote = recipient ? '' : ' Отримувача не вибрано.';
        const detail = result.detail ? ` Причина: ${result.detail}.` : '';
        setSendStatus(
          `Файл завантажено, відкрито чат WhatsApp з отримувачем.${recipientNote}${detail}`,
        );
      }
    } catch (error) {
      setSendStatus(`Не вдалося надіслати файл: ${userMessage(error)}`);
    }
  }

  const orderRecipients = withCurrentRecipient(reference.recipients.order, settings.recipientOrder);
  const dailyRecipients = withCurrentRecipient(reference.recipients.daily, settings.recipientDaily);

  return (
    <section className="results" aria-labelledby="results-title">
      <h2 id="results-title">Результати на {formatDateDots(dateIso)}</h2>

      <div className="card">
        <h3>Повідомлення для WhatsApp</h3>

        <article className="message-card">
          <h4>«Мобіл» — для групи 3-го відділу</h4>
          <pre className="message-text" data-testid="mobil-message">
            {mobil}
          </pre>
          <div className="button-row">
            <button type="button" className="button" onClick={() => void handleCopy('mobil', mobil)}>
              Копіювати «Мобіл»
            </button>
            <a
              className="button"
              href={messageShareLink(mobil)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Поділитися «Мобіл» у WhatsApp
            </a>
          </div>
          {copyStatus.mobil && (
            <p className="hint" role="status">
              {copyStatus.mobil}
            </p>
          )}
        </article>

        <article className="message-card">
          <h4>«Наше» — добовий наряд</h4>
          <pre className="message-text" data-testid="nashe-message">
            {nashe}
          </pre>
          <div className="button-row">
            <button type="button" className="button" onClick={() => void handleCopy('nashe', nashe)}>
              Копіювати «Наше»
            </button>
            <a
              className="button"
              href={messageShareLink(nashe)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Поділитися «Наше» у WhatsApp
            </a>
          </div>
          {copyStatus.nashe && (
            <p className="hint" role="status">
              {copyStatus.nashe}
            </p>
          )}
        </article>
      </div>

      <div className="card">
        <h3>Накази (.docx)</h3>

        <div className="recipients-grid">
          <div className="field">
            <label htmlFor="recipient-order">Отримувач «Наказу»</label>
            <select
              id="recipient-order"
              value={settings.recipientOrder}
              onChange={(event) => void onUpdateSettings({ recipientOrder: event.target.value })}
            >
              <option value="">— не вибрано —</option>
              {orderRecipients.map((recipient) => (
                <option key={recipient.phone} value={recipient.phone}>
                  {recipientLabel(recipient)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="recipient-daily">Отримувач «Добового»</label>
            <select
              id="recipient-daily"
              value={settings.recipientDaily}
              onChange={(event) => void onUpdateSettings({ recipientDaily: event.target.value })}
            >
              <option value="">— не вибрано —</option>
              {dailyRecipients.map((recipient) => (
                <option key={recipient.phone} value={recipient.phone}>
                  {recipientLabel(recipient)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="button-row">
          <button
            type="button"
            className="button button--primary"
            onClick={() => void handleGenerate()}
            disabled={generating}
          >
            {generating ? 'Формування…' : 'Сформувати накази'}
          </button>
        </div>

        {generateError && (
          <p className="form-error" role="alert">
            {generateError}
          </p>
        )}

        {sendStatus && (
          <p className="hint" role="status">
            {sendStatus}
          </p>
        )}

        {docs && (
          <div className="orders-grid">
            <article className="order-card" data-testid="order-nakaz">
              <h4>Наказ на чергування</h4>
              <p className="file-name">{docs.nakaz.fileName}</p>
              <div className="button-row">
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => void handleSend(docs.nakaz, settings.recipientOrder)}
                >
                  Надіслати Наказ
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={() => downloadBlob(docs.nakaz.blob, docs.nakaz.fileName)}
                >
                  Завантажити Наказ
                </button>
              </div>
            </article>
            <article className="order-card" data-testid="order-dobovyi">
              <h4>Добовий наказ</h4>
              <p className="file-name">{docs.dobovyi.fileName}</p>
              <div className="button-row">
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => void handleSend(docs.dobovyi, settings.recipientDaily)}
                >
                  Надіслати Добовий
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={() => downloadBlob(docs.dobovyi.blob, docs.dobovyi.fileName)}
                >
                  Завантажити Добовий
                </button>
              </div>
            </article>
          </div>
        )}
      </div>
    </section>
  );
}
