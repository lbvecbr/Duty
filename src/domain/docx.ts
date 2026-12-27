import JSZip from 'jszip';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const PLACEHOLDER_RE = /<<\[([^\]]+)\]>>/g;

export interface CleanupRule {
  /** Placeholder key whose paragraph gets its text transformed after replacement. */
  anchorKey: string;
  transform: (paragraphText: string) => string;
}

export interface RenderDocxOptions {
  values: Record<string, string>;
  /** When set, clones the paragraph containing this placeholder and inserts the text after it. */
  insertParagraphAfterToken?: { tokenKey: string; text: string };
  cleanups?: CleanupRule[];
}

interface TextRange {
  node: Element;
  start: number;
  end: number;
}

interface Replacement {
  start: number;
  end: number;
  value: string;
}

function textNodes(paragraph: Element): Element[] {
  return Array.from(paragraph.getElementsByTagNameNS(W_NS, 't')) as Element[];
}

export function paragraphText(paragraph: Element): string {
  return textNodes(paragraph)
    .map((node) => node.textContent ?? '')
    .join('');
}

function setNodeText(node: Element, text: string): void {
  node.textContent = text;
  node.setAttributeNS(XML_NS, 'xml:space', 'preserve');
}

function replaceInParagraph(paragraph: Element, values: Record<string, string>): void {
  const nodes = textNodes(paragraph);
  if (nodes.length === 0) return;
  const original = nodes.map((node) => node.textContent ?? '').join('');
  if (!original.includes('<<[')) return;

  const replacements: Replacement[] = [];
  for (const match of original.matchAll(PLACEHOLDER_RE)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const key = match[1].trim();
    replacements.push({ start, end, value: values[key] ?? '' });
  }
  if (replacements.length === 0) return;

  const ranges: TextRange[] = [];
  let offset = 0;
  for (const node of nodes) {
    const length = (node.textContent ?? '').length;
    ranges.push({ node, start: offset, end: offset + length });
    offset += length;
  }

  for (const range of ranges) {
    if (range.start === range.end) continue;
    let out = '';
    let index = range.start;
    while (index < range.end) {
      const replacement = replacements.find((item) => index >= item.start && index < item.end);
      if (replacement) {
        if (index === replacement.start) out += replacement.value;
        index = Math.min(range.end, replacement.end);
      } else {
        const next = replacements.find((item) => item.start > index);
        const stop = Math.min(range.end, next ? next.start : range.end);
        out += original.slice(index, stop);
        index = stop;
      }
    }
    setNodeText(range.node, out);
  }
}

function overwriteParagraphText(paragraph: Element, text: string): void {
  const nodes = textNodes(paragraph);
  if (nodes.length === 0) return;
  setNodeText(nodes[0], text);
  for (let index = 1; index < nodes.length; index += 1) {
    setNodeText(nodes[index], '');
  }
}

/**
 * Fills `<<[Key]>>` placeholders in `word/document.xml` of a `.docx` package.
 * Placeholders split across several Word runs are handled; other package parts stay untouched.
 */
export async function renderDocx(
  template: Uint8Array | ArrayBuffer,
  options: RenderDocxOptions,
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(template);
  const entry = zip.file('word/document.xml');
  if (!entry) throw new Error('Шаблон .docx не містить word/document.xml');
  const xml = await entry.async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Не вдалося розібрати шаблон .docx');
  }

  const paragraphs = Array.from(doc.getElementsByTagNameNS(W_NS, 'p')) as Element[];
  const originalTexts = new Map<Element, string>();
  for (const paragraph of paragraphs) {
    originalTexts.set(paragraph, paragraphText(paragraph));
  }

  let anchor: Element | null = null;
  if (options.insertParagraphAfterToken) {
    const token = `<<[${options.insertParagraphAfterToken.tokenKey}]>>`;
    anchor = paragraphs.find((paragraph) => (originalTexts.get(paragraph) ?? '').includes(token)) ?? null;
  }

  for (const paragraph of paragraphs) {
    replaceInParagraph(paragraph, options.values);
  }

  if (options.cleanups) {
    for (const rule of options.cleanups) {
      const token = `<<[${rule.anchorKey}]>>`;
      for (const paragraph of paragraphs) {
        if ((originalTexts.get(paragraph) ?? '').includes(token)) {
          overwriteParagraphText(paragraph, rule.transform(paragraphText(paragraph)));
        }
      }
    }
  }

  if (anchor && options.insertParagraphAfterToken) {
    const clone = anchor.cloneNode(true) as Element;
    overwriteParagraphText(clone, options.insertParagraphAfterToken.text);
    anchor.parentNode?.insertBefore(clone, anchor.nextSibling);
  }

  let serialized = new XMLSerializer().serializeToString(doc);
  serialized = serialized.replace(/^<\?xml[^>]*\?>\s*/, '');
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${serialized}`,
  );
  return zip.generateAsync({ type: 'uint8array' });
}

/** Returns paragraph texts of a `.docx` package (used by tests and previews). */
export async function extractDocxParagraphs(data: Uint8Array | ArrayBuffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(data);
  const entry = zip.file('word/document.xml');
  if (!entry) throw new Error('Файл .docx не містить word/document.xml');
  const xml = await entry.async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagNameNS(W_NS, 'p')) as Element[];
  return paragraphs.map((paragraph) => paragraphText(paragraph));
}

export async function extractDocxText(data: Uint8Array | ArrayBuffer): Promise<string> {
  return (await extractDocxParagraphs(data)).join('\n');
}
