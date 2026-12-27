import {
  DOCX_MIME,
  dobovyiFileName,
  nakazFileName,
  renderDobovyiOrder,
  renderNakazOrder,
} from '../domain/orders';
import type { FormState, ReferenceData } from '../domain/types';
import { loadTemplate, saveTemplate, type TemplateKind } from './cache';
import { downloadTemplate } from './drive';
import { AppError, toAppError } from './errors';
import type { PickedFile } from './storage';

export interface GeneratedDoc {
  kind: 'nakaz' | 'dobovyi';
  fileName: string;
  bytes: Uint8Array;
  blob: Blob;
}

export interface GeneratedOrders {
  nakaz: GeneratedDoc;
  dobovyi: GeneratedDoc;
}

export interface GenerateOrdersInput {
  dateIso: string;
  form: FormState;
  reference: Pick<ReferenceData, 'staff'>;
  token: string;
  templates: {
    order: PickedFile | null;
    daily: PickedFile | null;
  };
}

async function loadTemplateBytes(
  kind: TemplateKind,
  file: PickedFile,
  token: string,
): Promise<Uint8Array> {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (!offline) {
    try {
      const bytes = await downloadTemplate(file, token);
      await saveTemplate(kind, {
        fileId: file.id,
        name: file.name,
        bytes,
        savedAt: new Date().toISOString(),
      });
      return bytes;
    } catch (error) {
      const appError = toAppError(error);
      if (appError.code !== 'offline') throw appError;
    }
  }
  const cached = await loadTemplate(kind, file.id);
  if (cached) return cached.bytes;
  throw new AppError(
    'offline',
    `Немає з’єднання з інтернетом, а шаблон «${file.name}» ще не завантажено на цей пристрій.`,
  );
}

function toGeneratedDoc(
  kind: GeneratedDoc['kind'],
  fileName: string,
  bytes: Uint8Array,
): GeneratedDoc {
  const blob = new Blob([new Uint8Array(bytes)], { type: DOCX_MIME });
  return { kind, fileName, bytes, blob };
}

/** Downloads both current templates from Drive (or uses cached bytes offline) and fills them. */
export async function generateOrderDocs(input: GenerateOrdersInput): Promise<GeneratedOrders> {
  const { dateIso, form, reference, token, templates } = input;
  if (!templates.order || !templates.daily) {
    throw new AppError(
      'config',
      'Виберіть обидва шаблони (Наказ і Добовий) у налаштуваннях.',
    );
  }

  const orderTemplate = await loadTemplateBytes('order', templates.order, token);
  const dailyTemplate = await loadTemplateBytes('daily', templates.daily, token);

  const nakazBytes = await renderNakazOrder(orderTemplate, dateIso, form, reference);
  const dobovyiBytes = await renderDobovyiOrder(dailyTemplate, dateIso, form, reference);

  return {
    nakaz: toGeneratedDoc('nakaz', nakazFileName(dateIso), nakazBytes),
    dobovyi: toGeneratedDoc('dobovyi', dobovyiFileName(dateIso), dobovyiBytes),
  };
}
