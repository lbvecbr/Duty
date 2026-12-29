import { buildWaMeChatLink, buildWaMeMessageLink, buildWhatsAppAppLink } from '../domain/phone';

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok =
      typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function openExternal(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function messageShareLink(text: string): string {
  return buildWaMeMessageLink(text);
}

export function messageAppLink(text: string): string {
  return buildWhatsAppAppLink(text);
}

export function chatLink(phone: string): string {
  return buildWaMeChatLink(phone);
}

export interface ShareResult {
  method: 'share' | 'download';
  detail?: string;
}

function errorText(error: unknown): string {
  if (!error) return 'невідома помилка';
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

/**
 * Shares a generated `.docx` through the Web Share API when the browser can
 * share files; otherwise downloads it and opens the recipient's WhatsApp chat.
 */
export async function shareGeneratedFile(
  file: { fileName: string; blob: Blob },
  recipientPhone: string,
): Promise<ShareResult> {
  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
    share?: (data?: ShareData) => Promise<void>;
  };
  const notes: string[] = [];
  const hasShare = typeof nav.share === 'function';
  const hasCanShare = typeof nav.canShare === 'function';
  if (!hasShare) notes.push('немає navigator.share');
  if (hasShare && !hasCanShare) notes.push('немає navigator.canShare');

  const candidates: File[] = [];
  if (typeof File !== 'undefined') {
    const types = [file.blob.type, 'application/octet-stream'].filter(
      (type, index, list) => type && list.indexOf(type) === index,
    );
    for (const type of types) {
      try {
        candidates.push(new File([file.blob], file.fileName, { type }));
      } catch (error) {
        notes.push(`File(${type}): ${errorText(error)}`);
      }
    }
  } else {
    notes.push('немає конструктора File');
  }

  if (hasShare && candidates.length > 0) {
    const shareable: File[] = [];
    if (hasCanShare) {
      for (const candidate of candidates) {
        try {
          const allowed = Boolean(nav.canShare({ files: [candidate] }));
          notes.push(`canShare(${candidate.type || 'без типу'})=${allowed}`);
          if (allowed) shareable.push(candidate);
        } catch (error) {
          notes.push(`canShare(${candidate.type || 'без типу'}) помилка: ${errorText(error)}`);
        }
      }
    } else {
      shareable.push(candidates[0]);
    }

    const attempts = shareable.length > 0 ? shareable : hasCanShare ? [candidates[0]] : [];
    for (const candidate of attempts) {
      try {
        await nav.share!({ files: [candidate], title: file.fileName });
        return { method: 'share' };
      } catch (error) {
        if ((error as { name?: string } | null)?.name === 'AbortError') {
          return { method: 'share' };
        }
        notes.push(`share() помилка: ${errorText(error)}`);
      }
    }
  }

  downloadBlob(file.blob, file.fileName);
  openExternal(buildWaMeChatLink(recipientPhone));
  return { method: 'download', detail: notes.join('; ') };
}
