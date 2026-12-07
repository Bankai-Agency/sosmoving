// Content-versioned URLs for the assets of the ad landings.
//
// The landing pages are static HTML in public/pages; their images and
// scripts sit in public/ under plain names, which Vercel serves with
// max-age=0. Here every reference to such a file gets ?v=<sha256-10> of the
// file's bytes; next.config.ts gives any /images/ or /ads-*.js URL that
// carries ?v= a one-year immutable cache. Replace a file in place and its
// URL changes on the next build - nothing can go stale.
//
// The versions themselves are computed by next.config.ts at build time
// (landingAssetVersions) and arrive here as an inlined JSON map. This module
// must NOT read the files itself: it is imported by server functions, and a
// computed fs path makes the tracer pack the whole public/ directory into
// each of them (the deployment of 07.12.2026 failed on exactly that).

const VERSIONS: Record<string, string> = JSON.parse(process.env.LANDING_ASSET_V || '{}');
const VERSIONED = /\/(?:images\/(?:landing|la-movers|seattle-ld)\/[A-Za-z0-9._-]+|ads-[a-z]+\.js)(?![A-Za-z0-9._?-])/g;

/** "/images/la-movers/hero-768.avif" -> "/images/la-movers/hero-768.avif?v=1a2b3c4d5e" */
export function versionedAsset(path: string): string {
  const version = VERSIONS[path];
  return version ? `${path}?v=${version}` : path;
}

/** Versions every landing asset reference in a chunk of HTML (src, srcset, data-*, script src). */
export function versionAssetUrls(html: string): string {
  return html.replace(VERSIONED, (m) => versionedAsset(m));
}
