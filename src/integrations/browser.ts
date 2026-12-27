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

/**
 * Shares a generated `.docx` through the Web Share API when the browser can
 * share files; otherwise downloads it and opens the recipient's WhatsApp chat.
 */
export async function shareGeneratedFile(
  file: { fileName: string; blob: Blob },
  recipientPhone: string,
): Promise<'share' | 'download'> {
  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
    share?: (data?: ShareData) => Promise<void>;
  };
  const fileObj =
    typeof File !== 'undefined'
      ? new File([file.blob], file.fileName, { type: file.blob.type })
      : null;

  if (
    fileObj &&
    typeof nav.share === 'function' &&
    (typeof nav.canShare !== 'function' || nav.canShare({ files: [fileObj] }))
  ) {
    try {
      await nav.share({ files: [fileObj], title: file.fileName });
      return 'share';
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') {
        return 'share';
      }
      // fall through to the download fallback
    }
  }

  downloadBlob(file.blob, file.fileName);
  openExternal(buildWaMeChatLink(recipientPhone));
  return 'download';
}
