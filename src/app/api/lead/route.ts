import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Own lead intake — a redundant backup of the primary CRM path.
 *
 * Primary path: /sos-main.js (self-hosted) intercepts
 * .request-api forms and POSTs them to MoveBoard CRM at
 * api.sosmovingla.net/server/parser/get_lead_parsing — independent of
 * Webflow. custom-scripts.js additionally beacons every submission here
 * ("dual write") so an outage of the MoveBoard API leaves an e-mail/webhook
 * trail. LEAD_MODE='takeover' would BYPASS the CRM — only for emergencies.
 *
 * Env:
 *   RESEND_API_KEY   — Resend key; without it e-mail step is skipped
 *   LEAD_TO          — notification recipient (default info@sosmovingla.net)
 *   LEAD_FROM        — verified sender, e.g. "SOS Moving <leads@sosmovingla.net>"
 *   CRM_WEBHOOK_URL  — optional; every lead is POSTed there as JSON
 */

const MAX_FIELDS = 40;
const MAX_VALUE = 2000;

// Best-effort per-IP rate limit (in-memory, per serverless instance —
// enough to blunt bursts; not a substitute for a real WAF).
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 5;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 10_000) hits.clear(); // memory guard
  return list.length > RATE_MAX;
}

// Submissions that tripped the spam trap are mailed, not dropped (see
// POST). Cap them per instance, best effort like the limiter above.
const TRAP_MAIL_WINDOW_MS = 3_600_000;
const TRAP_MAIL_MAX = 20;
let trapMails: number[] = [];

function trapMailCapped(): boolean {
  const now = Date.now();
  trapMails = trapMails.filter((t) => now - t < TRAP_MAIL_WINDOW_MS);
  if (trapMails.length >= TRAP_MAIL_MAX) return true;
  trapMails.push(now);
  return false;
}

function esc(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Human labels for the known form fields; anything unknown falls back to
// a cleaned-up raw name ("some_field" → "Some Field") in labelFor().
const FIELD_LABELS: Record<string, string> = {
  field_first_name: 'Name',
  field_last_name: 'Last Name',
  field_e_mail: 'Email',
  field_phone: 'Phone',
  field_date: 'Moving Date',
  moving_from_zip: 'Moving From',
  moving_to_zip: 'Moving To',
  move_size: 'Move Size',
  company_name: 'Company',
  checkbox: 'Privacy Policy',
  calc_summary: 'Price calculator',
  promo_code: 'Promo code',
  page_path: 'Page URL',
};

// The form submits the <option> value — mirror the option labels from
// free-estimate.html so the e-mail shows what the visitor actually picked.
const MOVE_SIZES: Record<string, string> = {
  '0': 'Not specified',
  '1': 'Room or less',
  '2': 'Studio',
  '3': 'Small 1 Bedroom condo/aprt.',
  '4': 'Large 1 Bedroom condo/aprt.',
  '5': 'Small 2 Bedroom condo/aprt.',
  '6': 'Large 2 Bedroom condo/aprt.',
  '7': '3 Bedroom condo/aprt.',
  '8': '2 Bedroom house/townhouse',
  '9': '3 Bedroom house/townhouse',
  '10': '4 Bedroom house/townhouse',
  '11': 'Commercial Move',
};

// Contact info first, move details next, technical meta last;
// fields not listed here land between move details and meta.
const FIELD_ORDER = [
  'field_first_name',
  'field_last_name',
  'field_phone',
  'field_e_mail',
  'moving_from_zip',
  'moving_to_zip',
  'field_date',
  'move_size',
];
const FIELD_ORDER_TAIL = ['company_name', 'checkbox', 'page_path'];

// Attribution is collected client-side by custom-scripts.js
// (window.sosAttribution) and travels alongside `fields` rather than inside
// it — the MAX_FIELDS cap and the e-mail's field table both stay untouched.
// Insertion order here is the order shown in the e-mail.
const ATTR_LABELS: Record<string, string> = {
  channel: 'Channel (reported)',
  channel_first: 'Channel (first touch)',
  channel_last: 'Channel (last touch)',
  gclid: 'gclid',
  msclkid: 'msclkid',
  fbclid: 'fbclid',
  utm_source: 'utm_source',
  utm_medium: 'utm_medium',
  utm_campaign: 'utm_campaign',
  utm_term: 'utm_term',
  utm_content: 'utm_content',
  referrer: 'Referrer',
  landing_page: 'Landing page',
  submit_page: 'Submitted from',
  first_seen: 'First seen',
  last_seen: 'Last seen',
};

// Only known keys, trimmed and length-capped; empty values dropped.
function readAttribution(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null) return {};
  const src = value as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const key of Object.keys(ATTR_LABELS)) {
    const v = src[key];
    if (typeof v !== 'string') continue;
    const trimmed = v.trim().slice(0, MAX_VALUE);
    if (trimmed) out[key] = trimmed;
  }
  return out;
}

function labelFor(key: string): string {
  return (
    FIELD_LABELS[key] ??
    key
      .replace(/^field_/, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function displayValue(key: string, value: string): string {
  if (key === 'move_size') return MOVE_SIZES[value] ?? value;
  if (key === 'checkbox') return value === 'on' ? 'Agreed' : value;
  return value;
}

function sortFields(entries: [string, string][]): [string, string][] {
  const rank = (k: string) => {
    const head = FIELD_ORDER.indexOf(k);
    if (head !== -1) return head;
    const tail = FIELD_ORDER_TAIL.indexOf(k);
    if (tail !== -1) return FIELD_ORDER.length + 100 + tail;
    return FIELD_ORDER.length + 50;
  };
  return [...entries].sort((a, b) => rank(a[0]) - rank(b[0]));
}

// Webflow auto-names forms from the page heading, markup included
// ("Form in <strong>…</strong> Page.") — strip tags for subject/body.
function cleanFormName(value: unknown): string {
  return (
    (typeof value === 'string' ? value.slice(0, 200) : 'Unknown form')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'Unknown form'
  );
}

export async function POST(request: Request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (rateLimited(ip)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (typeof raw !== 'object' || raw === null) {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  const body = raw as Record<string, unknown>;
  const formName = cleanFormName(body.formName);
  const page = typeof body.page === 'string' ? body.page.slice(0, 300) : '';
  const fieldsRaw =
    typeof body.fields === 'object' && body.fields !== null
      ? (body.fields as Record<string, unknown>)
      : {};

  const attribution = readAttribution(body.attribution);

  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(fieldsRaw).slice(0, MAX_FIELDS)) {
    if (typeof v !== 'string' || !v.trim()) continue;
    fields[k.slice(0, 100)] = v.trim().slice(0, MAX_VALUE);
  }
  if (Object.keys(fields).length === 0) {
    return NextResponse.json({ error: 'Empty lead' }, { status: 400 });
  }

  // The invisible trap field (custom-scripts.js) came back filled. Mostly
  // bots, but browser autofill and form-filler extensions fill hidden
  // fields for real visitors as well, and the browser has already shown
  // that visitor the thank-you page without sending anything to MoveBoard.
  // So the submission is not dropped: it is mailed to the office marked as
  // possible spam and stays out of the CRM webhook.
  const trapped = formName === 'HONEYPOT' || Boolean(fields.contact_preference);
  let trapValue = '';
  let leadName = formName;
  if (trapped) {
    trapValue = (fields.trap ?? fields.contact_preference ?? '').slice(0, 200);
    delete fields.trap;
    delete fields.contact_preference;
    if (formName === 'HONEYPOT') leadName = cleanFormName(body.sourceForm);
    console.warn('[api/lead] HONEYPOT hit:', ip, page, trapValue);
    // A copy of custom-scripts.js cached from before this change sends the
    // trap value alone: nothing to mail.
    if (Object.keys(fields).length === 0) {
      return NextResponse.json({ ok: true, skipped: 'honeypot' });
    }
    // A bot wave must not flood the office inbox or burn the mail quota
    // that ordinary backups and CRM FAILED notices depend on.
    if (trapMailCapped()) {
      console.warn('[api/lead] HONEYPOT mail cap reached, not mailed:', page);
      return NextResponse.json({ ok: true, skipped: 'honeypot-cap' });
    }
  }

  const results: Record<string, string> = {};

  // 1. CRM webhook (if configured)
  const webhook = process.env.CRM_WEBHOOK_URL;
  if (webhook && !trapped) {
    try {
      const res = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'sosmovingla.net', formName, page, fields, attribution }),
      });
      results.crm = res.ok ? 'ok' : `http ${res.status}`;
    } catch (e) {
      results.crm = `error: ${e instanceof Error ? e.message : 'unknown'}`;
    }
  }

  // 2. E-mail notification via Resend
  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey) {
    // Comma-separated list supported. NOTE: extra recipients beyond the
    // Resend account owner only work once the domain is verified in
    // Resend and LEAD_FROM uses it.
    const to = (process.env.LEAD_TO ?? 'info@sosmovingla.net')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const from = process.env.LEAD_FROM ?? 'SOS Moving Leads <onboarding@resend.dev>';
    const rows = sortFields(Object.entries(fields))
      .map(
        ([k, v]) =>
          `<tr><td style="padding:6px 16px 6px 0;color:#6b7280;white-space:nowrap;vertical-align:top">${esc(labelFor(k))}</td>` +
          `<td style="padding:6px 0;color:#111827">${esc(displayValue(k, v))}</td></tr>`,
      )
      .join('');
    // The form name already lives in the subject — the body keeps only
    // the page and the fields.
    const attrRows = Object.entries(attribution)
      .map(
        ([k, v]) =>
          `<tr><td style="padding:4px 16px 4px 0;color:#9ca3af;white-space:nowrap;vertical-align:top">${esc(ATTR_LABELS[k] ?? k)}</td>` +
          `<td style="padding:4px 0;color:#6b7280;word-break:break-all">${esc(v)}</td></tr>`,
      )
      .join('');
    const html =
      `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#111827;max-width:560px">` +
      (trapped
        ? `<p style="margin:0 0 16px;padding:12px 14px;background:#fef3c7;border-radius:6px;color:#78350f">` +
          `The&nbsp;hidden anti-bot field of&nbsp;this form was filled in, so the&nbsp;site did not send ` +
          `the&nbsp;request to&nbsp;MoveBoard. Bots do that, but browser autofill can do it for&nbsp;a&nbsp;real ` +
          `visitor too. If&nbsp;this looks like a&nbsp;real customer, add the&nbsp;lead to&nbsp;MoveBoard manually.` +
          `<br><span style="font-size:13px">Hidden field value: ${esc(trapValue)}</span></p>`
        : '') +
      (page ? `<p style="margin:0 0 16px;color:#6b7280">Page: ${esc(page)}</p>` : '') +
      `<table style="border-collapse:collapse">${rows}</table>` +
      (attrRows
        ? `<p style="margin:24px 0 8px;font-size:13px;color:#9ca3af;text-transform:uppercase;letter-spacing:.04em">Attribution</p>` +
          `<table style="border-collapse:collapse;font-size:13px">${attrRows}</table>`
        : '') +
      `</div>`;
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to,
          // Same "New lead …: MARK: form" shape as the CRM FAILED mails
          // sos-main.js produces, so mailbox rules keep matching.
          subject: `New lead${attribution.channel ? ` [${attribution.channel}]` : ''}: ${trapped ? 'SPAM CHECK, NOT IN CRM: ' : ''}${leadName}${page ? ` (${page})` : ''}`,
          html,
        }),
      });
      results.email = res.ok ? 'ok' : `http ${res.status}`;
    } catch (e) {
      results.email = `error: ${e instanceof Error ? e.message : 'unknown'}`;
    }
  }

  if (!webhook && !apiKey) {
    // Nothing configured yet — accept silently so dual-write beacons don't
    // error in the browser console, but make the gap visible in logs.
    console.warn('[api/lead] neither CRM_WEBHOOK_URL nor RESEND_API_KEY configured — lead dropped:', formName);
    return NextResponse.json({ ok: false, reason: 'not configured' }, { status: 202 });
  }

  console.log('[api/lead]', trapped ? `HONEYPOT ${leadName}` : formName, page, attribution.channel ?? '-', results);
  return NextResponse.json(trapped ? { ok: true, flagged: 'honeypot', results } : { ok: true, results });
}
