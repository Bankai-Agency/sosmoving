// Content-versioned URLs for the assets of the ad landings.
//
// The landing pages are static HTML in public/pages; their images and
// scripts sit in public/ under plain names, which Vercel serves with
// max-age=0. Here every reference to such a file gets ?v=<sha256-10> of the
// file's bytes, at build time; next.config.ts gives any /images/ or /ads-*.js
// URL that carries ?v= a one-year immutable cache. Replace a file in place
// and its URL changes on the next build - nothing can go stale.
import { createHash } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

const PUBLIC_DIR = join(process.cwd(), 'public');
const VERSIONED = /\/(?:images\/(?:landing|la-movers|seattle-ld)\/[A-Za-z0-9._-]+|ads-[a-z]+\.js)(?![A-Za-z0-9._?-])/g;

const cache = new Map<string, string>();

/** "/images/la-movers/hero-768.avif" -> "/images/la-movers/hero-768.avif?v=1a2b3c4d5e" */
export function versionedAsset(path: string): string {
  const hit = cache.get(path);
  if (hit) return hit;
  const file = join(PUBLIC_DIR, path);
  const out = existsSync(file)
    ? `${path}?v=${createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10)}`
    : path;
  cache.set(path, out);
  return out;
}

/** Versions every landing asset reference in a chunk of HTML (src, srcset, data-*, script src). */
export function versionAssetUrls(html: string): string {
  return html.replace(VERSIONED, (m) => versionedAsset(m));
}
