import { config } from '../../config/env.js';

export interface EmailRecipientInput {
  email: string;
  fullName?: string;
  id?: string;
  ticketId?: string;
  builderId?: string;
  college?: string;
}

export interface ParsedMimeEmail {
  detectedFormat: 'mime' | 'html';
  subject?: string;
  htmlContent: string;
  textContent: string;
}

export interface SendCampaignInput {
  subject: string;
  rawContent: string;
  textContent?: string;
  replyTo?: string;
  senderName?: string;
  recipients: EmailRecipientInput[];
}

export interface RecipientSendResult {
  email: string;
  fullName: string;
  ticketId: string;
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Decodes RFC 2047 encoded-word header strings (e.g. =?UTF-8?Q?...?= or =?UTF-8?B?...?=).
 */
function decodeMimeHeaderValue(raw: string): string {
  return raw.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_m, _charset, encoding, data) => {
    try {
      if (encoding.toUpperCase() === 'B') {
        return Buffer.from(data, 'base64').toString('utf8');
      }
      const qp = data.replace(/_/g, ' ');
      return decodeQuotedPrintable(qp);
    } catch {
      return data;
    }
  });
}

/**
 * Decodes Quoted-Printable content to UTF-8 string.
 */
function decodeQuotedPrintable(input: string): string {
  const withoutSoftBreaks = input.replace(/=(\r\n|\n|\r)/g, '');
  const bytes: number[] = [];

  for (let i = 0; i < withoutSoftBreaks.length; i++) {
    const ch = withoutSoftBreaks[i];
    if (ch === '=' && /^[0-9A-Fa-f]{2}$/.test(withoutSoftBreaks.slice(i + 1, i + 3))) {
      bytes.push(parseInt(withoutSoftBreaks.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const charBytes = Buffer.from(ch, 'utf8');
      for (const b of charBytes) bytes.push(b);
    }
  }

  return Buffer.from(bytes).toString('utf8');
}

/**
 * Generates a clean readable plain-text fallback from an HTML body.
 */
export function htmlToPlainText(html: string): string {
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

function splitHeaderAndBody(raw: string): { headersText: string; bodyText: string } {
  const normalized = raw.replace(/\r\n/g, '\n');
  const idx = normalized.indexOf('\n\n');
  if (idx === -1) {
    return { headersText: '', bodyText: normalized };
  }
  return {
    headersText: normalized.slice(0, idx),
    bodyText: normalized.slice(idx + 2),
  };
}

function parseHeadersMap(headersText: string): Record<string, string> {
  const unfolded = headersText.replace(/\n[ \t]+/g, ' ');
  const map: Record<string, string> = {};
  for (const line of unfolded.split('\n')) {
    const colon = line.indexOf(':');
    if (colon > 0) {
      const key = line.slice(0, colon).trim().toLowerCase();
      const val = line.slice(colon + 1).trim();
      map[key] = val;
    }
  }
  return map;
}

function decodeBodyByTransferEncoding(body: string, encoding?: string): string {
  const enc = (encoding || '').toLowerCase().trim();
  if (enc === 'quoted-printable') {
    return decodeQuotedPrintable(body);
  }
  if (enc === 'base64') {
    try {
      return Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8');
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
    const sections = normalizedBody.split(`--${boundary}`);
    for (const section of sections.slice(1)) {
      const trimmed = section.trim();
      if (!trimmed || trimmed.startsWith('--')) break;
      const { headersText, bodyText } = splitHeaderAndBody(section.replace(/^\n+/, ''));
      const partHeaders = parseHeadersMap(headersText);
      extractMimeParts(partHeaders, bodyText, out);
    }
    return;
  }

  const decoded = decodeBodyByTransferEncoding(body, headers['content-transfer-encoding']).trim();
  if (/text\/html/i.test(contentType) || (!contentType && /<html|<body|<table/i.test(decoded))) {
    out.html = out.html || decoded;
  } else if (/text\/plain/i.test(contentType)) {
    out.text = out.text || decoded;
  }
}

/**
 * Parses either raw pasted HTML or a full MIME/EML message into HTML + plain text + optional Subject.
 */
export function parseMimeOrHtmlInput(rawInput: string): ParsedMimeEmail {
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
      textContent: htmlToPlainText(trimmed),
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
  const textContent = extracted.text || htmlToPlainText(htmlContent);

  return {
    detectedFormat: 'mime',
    subject,
    htmlContent,
    textContent,
  };
}

/**
 * Replaces personalization placeholders cleanly for each recipient.
 */
export function applyRecipientPlaceholders(text: string, recipient: EmailRecipientInput): string {
  const fullName = (recipient.fullName || 'Attendee').trim();
  const ticketId = (recipient.ticketId || recipient.id || '').trim();
  const builderId = (recipient.builderId || '').replace(/^@/, '').trim();
  const email = (recipient.email || '').trim();
  const college = (recipient.college || '').trim();

  return text
    .replace(/\{\{\s*(FULL[_ ]NAME|NAME)\s*\}\}/gi, fullName)
    .replace(/\{\{\s*(TICKET[_ ]ID|PASS[_ ]ID|ID)\s*\}\}/gi, ticketId)
    .replace(/\{\{\s*(BUILDER[_ ]ID|BUILDER[_ ]ALIAS)\s*\}\}/gi, builderId)
    .replace(/\{\{\s*EMAIL\s*\}\}/gi, email)
    .replace(/\{\{\s*(COLLEGE|INSTITUTION)\s*\}\}/gi, college);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class AdminEmailService {
  /**
   * Fetches remaining Brevo credits and verified sender configuration without exposing secrets.
   */
  public async getQuotaInfo(): Promise<{
    configured: boolean;
    senderEmail: string;
    senderName: string;
    creditsRemaining: number | null;
    planType: string | null;
    accountEmail: string | null;
  }> {
    const senderEmail = config.brevoSenderEmail || 'noreply@reinvent.awssbgdhule.in';
    const senderName = config.brevoSenderName || 'AWS re:Invent Dhule 2026';

    if (!config.brevoApiKey) {
      return {
        configured: false,
        senderEmail,
        senderName,
        creditsRemaining: null,
        planType: null,
        accountEmail: null,
      };
    }

    try {
      const res = await fetch('https://api.brevo.com/v3/account', {
        headers: {
          'api-key': config.brevoApiKey,
          Accept: 'application/json',
        },
      });
      const data = (await res.json()) as any;
      const plan = Array.isArray(data?.plan) ? data.plan[0] : null;
      return {
        configured: true,
        senderEmail,
        senderName,
        creditsRemaining: typeof plan?.credits === 'number' ? plan.credits : null,
        planType: plan?.type || null,
        accountEmail: data?.email || null,
      };
    } catch {
      return {
        configured: true,
        senderEmail,
        senderName,
        creditsRemaining: null,
        planType: null,
        accountEmail: null,
      };
    }
  }

  /**
   * Dispatches personalized MIME/HTML emails to a list of recipients via Brevo API.
   */
  public async sendBulkCampaign(input: SendCampaignInput): Promise<{
    sentCount: number;
    failedCount: number;
    totalRequested: number;
    results: RecipientSendResult[];
  }> {
    if (!config.brevoApiKey) {
      throw new Error('BREVO_MAIL_API is not configured on Server.');
    }

    const parsed = parseMimeOrHtmlInput(input.rawContent);
    const baseSubject = (input.subject || parsed.subject || '').trim();
    if (!baseSubject) {
      throw new Error('Email subject is required (enter a subject or include Subject: header in MIME input).');
    }

    const baseHtml = parsed.htmlContent;
    if (!baseHtml) {
      throw new Error('Email HTML body is empty.');
    }

    const baseText = (input.textContent || '').trim() || parsed.textContent || htmlToPlainText(baseHtml);

    // Deduplicate valid email addresses preserving order
    const seen = new Set<string>();
    const normalizedRecipients: EmailRecipientInput[] = [];
    for (const r of input.recipients) {
      const cleanEmail = String(r.email || '').trim().toLowerCase();
      if (!EMAIL_REGEX.test(cleanEmail) || seen.has(cleanEmail)) continue;
      seen.add(cleanEmail);
      normalizedRecipients.push({ ...r, email: cleanEmail });
    }

    if (normalizedRecipients.length === 0) {
      throw new Error('No valid unique recipient email addresses provided.');
    }

    const sender = {
      name: (input.senderName || config.brevoSenderName || 'AWS re:Invent Dhule 2026').trim(),
      email: config.brevoSenderEmail || 'noreply@reinvent.awssbgdhule.in',
    };

    const cleanReplyTo = (input.replyTo || '').trim();
    const replyToObj = EMAIL_REGEX.test(cleanReplyTo)
      ? { email: cleanReplyTo, name: sender.name }
      : undefined;

    const results: RecipientSendResult[] = [];
    let sentCount = 0;
    let failedCount = 0;

    for (let i = 0; i < normalizedRecipients.length; i++) {
      const recipient = normalizedRecipients[i];
      const ticketId = (recipient.ticketId || recipient.id || '').trim();
      const fullName = (recipient.fullName || 'Attendee').trim();

      const subject = applyRecipientPlaceholders(baseSubject, recipient);
      const htmlContent = applyRecipientPlaceholders(baseHtml, recipient);
      const textContent = applyRecipientPlaceholders(baseText, recipient);

      const body: Record<string, any> = {
        sender,
        to: [{ name: fullName, email: recipient.email }],
        subject,
        htmlContent,
        textContent,
      };
      if (replyToObj) {
        body.replyTo = replyToObj;
      }

      try {
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': config.brevoApiKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(body),
        });
        const data = (await res.json().catch(() => null)) as any;

        if (res.ok && data?.messageId) {
          sentCount++;
          results.push({
            email: recipient.email,
            fullName,
            ticketId,
            success: true,
            messageId: data.messageId,
          });
        } else {
          failedCount++;
          results.push({
            email: recipient.email,
            fullName,
            ticketId,
            success: false,
            error: data?.message || `HTTP ${res.status}`,
          });
        }
      } catch (err: any) {
        failedCount++;
        results.push({
          email: recipient.email,
          fullName,
          ticketId,
          success: false,
          error: err?.message || 'Network error',
        });
      }

      // Gentle spacing to avoid rate bursts on bulk campaigns
      if (i < normalizedRecipients.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 110));
      }
    }

    return {
      sentCount,
      failedCount,
      totalRequested: normalizedRecipients.length,
      results,
    };
  }
}

export const adminEmailService = new AdminEmailService();
