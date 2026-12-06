export interface ParsedCsvRecipient {
  key: string;
  email: string;
  fullName: string;
  ticketId: string;
  builderId: string;
  college: string;
}

export interface CsvParseSummary {
  recipients: ParsedCsvRecipient[];
  duplicateCount: number;
  invalidCount: number;
}

export interface ParsedMimePreview {
  detectedFormat: 'mime' | 'html';
  subject?: string;
  htmlContent: string;
  textContent: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Splits a single CSV row honoring RFC 4180 double-quoted fields.
 */
function splitCsvLine(line: string, delimiter = ','): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parses uploaded or pasted CSV text into normalized recipients with flexible column detection.
 */
export function parseCsvRecipients(rawText: string): CsvParseSummary {
  const clean = (rawText || '').replace(/^\uFEFF/, '').trim();
  if (!clean) {
    return { recipients: [], duplicateCount: 0, invalidCount: 0 };
  }

  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { recipients: [], duplicateCount: 0, invalidCount: 0 };
  }

  const firstLine = lines[0];
  const delimiter =
    (firstLine.match(/\t/g)?.length || 0) > (firstLine.match(/,/g)?.length || 0) ? '\t' : ',';

  const firstCells = splitCsvLine(firstLine, delimiter).map((c) =>
    c.toLowerCase().replace(/[\s_-]+/g, '')
  );

  const hasHeader = firstCells.some((c) =>
    ['email', 'emailaddress', 'mail', 'fullname', 'name', 'ticketid', 'passid', 'id', 'builderid'].includes(c)
  );

  let emailIdx = -1;
  let nameIdx = -1;
  let idIdx = -1;
  let builderIdx = -1;
  let collegeIdx = -1;
  let startRow = 0;

  if (hasHeader) {
    startRow = 1;
    emailIdx = firstCells.findIndex((c) => ['email', 'emailaddress', 'mail', 'registeredemail'].includes(c));
    nameIdx = firstCells.findIndex((c) => ['fullname', 'name', 'participant', 'attendeename'].includes(c));
    idIdx = firstCells.findIndex((c) => ['ticketid', 'passid', 'id', 'registrationid', 'pass'].includes(c));
    builderIdx = firstCells.findIndex((c) => ['builderid', 'builderalias', 'alias', 'awsbuilderid'].includes(c));
    collegeIdx = firstCells.findIndex((c) => ['college', 'institution', 'organization'].includes(c));
  }

  const recipients: ParsedCsvRecipient[] = [];
  const seen = new Set<string>();
  let duplicateCount = 0;
  let invalidCount = 0;

  for (let i = startRow; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], delimiter);
    if (cells.every((c) => !c)) continue;

    let email = emailIdx >= 0 ? (cells[emailIdx] || '').trim().toLowerCase() : '';
    if (!email) {
      const detectedCell = cells.find((c) => EMAIL_REGEX.test(c.trim()));
      email = detectedCell ? detectedCell.trim().toLowerCase() : '';
    }

    if (!EMAIL_REGEX.test(email)) {
      invalidCount++;
      continue;
    }

    if (seen.has(email)) {
      duplicateCount++;
      continue;
    }
    seen.add(email);

    const fallbackCells = cells.filter((c) => c.trim().toLowerCase() !== email);
    const fullName =
      (nameIdx >= 0 ? cells[nameIdx] : fallbackCells[0])?.trim() || email.split('@')[0];
    const ticketId = (idIdx >= 0 ? cells[idIdx] : fallbackCells[1])?.trim() || '';
    const builderId = ((builderIdx >= 0 ? cells[builderIdx] : '') || '').replace(/^@/, '').trim();
    const college = (collegeIdx >= 0 ? cells[collegeIdx] : '')?.trim() || '';

    recipients.push({
      key: `csv-${email}`,
      email,
      fullName,
      ticketId,
      builderId,
      college,
    });
  }

  return { recipients, duplicateCount, invalidCount };
}

function decodeQuotedPrintableBrowser(input: string): string {
  const unfolded = input.replace(/=(\r\n|\n|\r)/g, '');
  const bytes: number[] = [];
  const encoder = new TextEncoder();

  for (let i = 0; i < unfolded.length; i++) {
    const ch = unfolded[i];
    if (ch === '=' && /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))) {
      bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      for (const b of encoder.encode(ch)) bytes.push(b);
    }
  }

  return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
}

function decodeMimeHeaderValue(raw: string): string {
  return raw.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_m, _charset, encoding, data) => {
    try {
      if (encoding.toUpperCase() === 'B') {
        const bin = atob(data);
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      }
      return decodeQuotedPrintableBrowser(data.replace(/_/g, ' '));
    } catch {
      return data;
    }
  });
}

function splitHeaderAndBody(raw: string): { headersText: string; bodyText: string } {
  const normalized = raw.replace(/\r\n/g, '\n');
  const idx = normalized.indexOf('\n\n');
  if (idx === -1) return { headersText: '', bodyText: normalized };
  return { headersText: normalized.slice(0, idx), bodyText: normalized.slice(idx + 2) };
}

function parseHeadersMap(headersText: string): Record<string, string> {
  const unfolded = headersText.replace(/\n[ \t]+/g, ' ');
  const map: Record<string, string> = {};
  for (const line of unfolded.split('\n')) {
    const colon = line.indexOf(':');
    if (colon > 0) {
      map[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
    }
  }
  return map;
}

function decodePartBody(body: string, encoding?: string): string {
  const enc = (encoding || '').toLowerCase().trim();
  if (enc === 'quoted-printable') {
    return decodeQuotedPrintableBrowser(body);
  }
  if (enc === 'base64') {
    try {
      const bin = atob(body.replace(/\s+/g, ''));
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    } catch {
      return body;
    }
  }
  return body;
}

function extractMimeParts(headers: Record<string, string>, body: string, out: { html?: string; text?: string }) {
  const contentType = headers['content-type'] || '';
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^\s;]+))/i);

  if (boundaryMatch) {
    const boundary = boundaryMatch[1] || boundaryMatch[2];
    const normalizedBody = body.replace(/\r\n/g, '\n');
    for (const section of normalizedBody.split(`--${boundary}`).slice(1)) {
      const trimmed = section.trim();
      if (!trimmed || trimmed.startsWith('--')) break;
      const { headersText, bodyText } = splitHeaderAndBody(section.replace(/^\n+/, ''));
      extractMimeParts(parseHeadersMap(headersText), bodyText, out);
    }
    return;
  }

  const decoded = decodePartBody(body, headers['content-transfer-encoding']).trim();
  if (/text\/html/i.test(contentType) || (!contentType && /<html|<body|<table/i.test(decoded))) {
    out.html = out.html || decoded;
  } else if (/text\/plain/i.test(contentType)) {
    out.text = out.text || decoded;
  }
}

export function htmlToPlainTextPreview(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6])[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&rsquo;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&middot;/gi, '·')
    .replace(/&rarr;/gi, '->')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Parses either raw pasted HTML or a MIME/EML message for live preview in the Admin Email Sender.
 */
export function parseMimeOrHtmlPreview(rawInput: string): ParsedMimePreview {
  const trimmed = (rawInput || '').trim();
  const startsAsRawHtml = /^(<!doctype|<html|<head|<body|<table|<div)/i.test(trimmed);
  const looksLikeMime =
    !startsAsRawHtml &&
    (/^(mime-version|content-type|from|to|subject|date):/im.test(trimmed.slice(0, 1500)) ||
      /content-type:\s*multipart\//i.test(trimmed.slice(0, 2000)));

  if (!looksLikeMime) {
    return {
      detectedFormat: 'html',
      htmlContent: trimmed,
      textContent: htmlToPlainTextPreview(trimmed),
    };
  }

  const { headersText, bodyText } = splitHeaderAndBody(trimmed);
  const headers = parseHeadersMap(headersText);
  const extracted: { html?: string; text?: string } = {};

  if (headers['content-type']) {
    extractMimeParts(headers, bodyText, extracted);
  } else {
    extracted.html = bodyText;
  }

  const subject = headers['subject'] ? decodeMimeHeaderValue(headers['subject']).trim() : undefined;
  const htmlContent = extracted.html || (extracted.text ? `<pre style="font-family:sans-serif;white-space:pre-wrap;">${extracted.text}</pre>` : trimmed);
  const textContent = extracted.text || htmlToPlainTextPreview(htmlContent);

  return {
    detectedFormat: 'mime',
    subject,
    htmlContent,
    textContent,
  };
}

export function applyTemplateVariablesPreview(
  text: string,
  sample: {
    fullName?: string;
    ticketId?: string;
    email?: string;
    builderId?: string;
    college?: string;
  }
): string {
  return (text || '')
    .replace(/\{\{\s*(FULL[_ ]NAME|NAME)\s*\}\}/gi, sample.fullName || 'Saurabh Girase')
    .replace(/\{\{\s*(TICKET[_ ]ID|PASS[_ ]ID|ID)\s*\}\}/gi, sample.ticketId || 'riv-26-7023')
    .replace(/\{\{\s*(BUILDER[_ ]ID|BUILDER[_ ]ALIAS)\s*\}\}/gi, (sample.builderId || 'saurabhrajput').replace(/^@/, ''))
    .replace(/\{\{\s*EMAIL\s*\}\}/gi, sample.email || 'attendee@example.com')
    .replace(/\{\{\s*(COLLEGE|INSTITUTION)\s*\}\}/gi, sample.college || "SVKM's IOT, Dhule");
}
