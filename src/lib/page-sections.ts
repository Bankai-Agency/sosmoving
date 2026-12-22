// Parses a page HTML file and returns an ordered array of top-level sections.
// Each section: { type, tag, className, innerHtml }
// `type` is the first CSS class token (e.g. "services-hero-section").
// `innerHtml` is everything inside the element — preserved verbatim for 1:1 render.
//
// This runs at build time (in Server Components). After build, rendering is
// instant — the parsed data is frozen into static HTML.

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import * as cheerio from 'cheerio';
import { versionAssetUrls } from './asset-version';
import type { ParsedSection } from '@/components/sections/types';

const PAGES_DIR = join(process.cwd(), 'public/pages');

// Standing early-booking offer, one line under the first step of every quote
// form. It is part of the page HTML (not added by a script) so the form does
// not jump after load. Set to '' to take the line off the site.
// The dated holiday offers live in public/sos-offers.js.
const EARLY_BOOKING_LINE =
  '<b>Booking 14+ days ahead?</b> We waive the $30 gas fee on moves with 3+ movers.';

// The gas fee is part of the hourly local rate: the ad landings keep their
// own layout, and the long-distance pages are priced differently.
const NO_EARLY_BOOKING = /^ads__|long-distance|interstate|cross-country|state-to-state/;

const cache = new Map<string, ParsedSection[]>();

export function parsePageSections(slug: string): ParsedSection[] {
  if (cache.has(slug)) return cache.get(slug)!;

  const filePath = join(PAGES_DIR, `${slug}.html`);
  if (!existsSync(filePath)) return [];

  // Landing assets (/images/landing|la-movers|seattle-ld, /ads-*.js) get
  // ?v=<content hash> here, at build: next.config.ts caches such URLs for a
  // year, and a changed file gets a new URL by itself.
  const html = versionAssetUrls(readFileSync(filePath, 'utf-8'));
  // Wrap in a fake body so cheerio treats the fragment as siblings of body
  const $ = cheerio.load(`<body>${html}</body>`, { decodeEntities: false });

  // Defer vidzflow hero iframes: replace with a <div class="vidzflow-facade">
  // that custom-scripts.js hydrates into a real <iframe> on window.load via
  // requestIdleCallback. The ~9MB 1080p video is the LCP blocker on mobile
  // (PSI showed LCP 10.2s, FCP 6.0s). After this change the iframe isn't in
  // the initial HTML at all — browser can't start the 9MB fetch until JS
  // decides to mount it, post-FCP. Visual parity preserved: facade is black
  // (hero is dark-themed), swapped for real iframe within ~1-2s.
  const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  $('iframe[src*="vidzflow.com"]').each((_i, el) => {
    const $el = $(el);
    const src = $el.attr('src') ?? '';
    const title = $el.attr('title') ?? '';
    $el.replaceWith(
      `<div class="vidzflow-facade" data-src="${escAttr(src)}" data-title="${escAttr(title)}" aria-label="${escAttr(title)}" style="width:100%;height:100%;background:#000;overflow:hidden"></div>`
    );
  });

  if (EARLY_BOOKING_LINE && !NO_EARLY_BOOKING.test(slug)) {
    $('form').each((_i, form) => {
      $(form)
        .find('.services-hero-form-submit-wrap')
        .first()
        .children('div')
        .first()
        .append(`<span class="sos-early-offer">${EARLY_BOOKING_LINE}</span>`);
    });
  }

  const sections: ParsedSection[] = [];
  $('body').children().each((_i, el) => {
    const $el = $(el);
    const tag = (el as cheerio.Element & { name?: string }).name ?? 'div';
    const className = $el.attr('class') ?? '';
    const type = className.split(/\s+/)[0] || '__noclass__';
    const innerHtml = $el.html() ?? '';
    sections.push({ type, tag, className, innerHtml });
  });

  cache.set(slug, sections);
  return sections;
}
