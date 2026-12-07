import type { NextConfig } from "next";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { createHash } from "crypto";

// Content version of the render-blocking stylesheets, baked into their
// <link> as ?v=… (SiteShell, preview layout). A versioned URL is cached for
// a year; the plain URL keeps max-age=0, so nothing that links it without a
// version can go stale. A changed file gets a new ?v= on the next build.
function assetVersion(file: string): string {
  return createHash("sha256").update(readFileSync(join(__dirname, "public", file))).digest("hex").slice(0, 10);
}

// The same versions for the assets of the ad landings, as one JSON map
// ("/images/la-movers/hero-768.avif" -> "1a2b3c4d5e"). It is computed here
// and handed to src/lib/asset-version.ts through `env`, because that module
// is imported by server functions: when it read the files itself, its
// computed path made the tracer pack all of public/ (460+ MB) into every
// function and Vercel refused the deployment (250 MB limit).
function landingAssetVersions(): string {
  const versions: Record<string, string> = {};
  const add = (dir: string, test: RegExp) => {
    for (const entry of readdirSync(join(__dirname, "public", dir), { withFileTypes: true })) {
      if (!entry.isFile() || !test.test(entry.name)) continue;
      const file = dir ? `${dir}/${entry.name}` : entry.name;
      versions[`/${file}`] = assetVersion(file);
    }
  };
  for (const dir of ["images/landing", "images/la-movers", "images/seattle-ld"]) add(dir, /^[A-Za-z0-9._-]+$/);
  add("", /^ads-[a-z]+\.js$/);
  return JSON.stringify(versions);
}

// 301s for URLs the scraped pages used to link before the hrefs were fixed
// (blog posts without the /blog/ prefix, nested city pages by their flat
// slug — see scripts/fix-broken-links.mjs). The links themselves are fixed
// at the source; these redirects catch anything external that picked the
// wrong URLs up while they were live.
function brokenLinkRedirects() {
  return ["src/data/broken-links-map.csv", "src/data/broken-links-map-extra.csv"]
    .flatMap((f) =>
      readFileSync(join(__dirname, f), "utf8")
        .replace(/^﻿/, "")
        .split(/\r?\n/)
        .slice(1)
        .filter(Boolean),
    )
    .map((line) => line.split(","))
    .filter(([wrong, correct]) => wrong && correct)
    .map(([wrong, correct]) => ({
      source: wrong,
      destination: correct,
      permanent: true,
    }));
}

const nextConfig: NextConfig = {
  env: {
    WEBFLOW_CSS_V: assetVersion("webflow.css"),
    SOS_NATIVE_CSS_V: assetVersion("sos-native.css"),
    LANDING_ASSET_V: landingAssetVersions(),
  },
  // Next's own "/x/ → /x" redirect is matched before every rule below, so an
  // old "/x/" took two hops (slash, then the CSV rule). Without it the CSV
  // rules, which accept the path with or without the slash, win first, and
  // the same slash rule runs last for everything else.
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      ...brokenLinkRedirects(),
      // /k7rq/ is the Google tag gateway path (app/k7rq): Google's snippet
      // requests "/k7rq/?id=…" with the slash, a redirect there would add a
      // hop to every tag load and break its health check.
      { source: "/:path((?!k7rq(?:/|$)).+)/", destination: "/:path", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        // The prod aliases (sosmoving.vercel.app) and the stray duplicate
        // project (sosmoving-2.vercel.app, built from this same repo) serve
        // the full site — keep every *.vercel.app host out of the index.
        // Canonical already points to www; this closes the loop without
        // breaking preview deployments the way a redirect would.
        source: "/:path*",
        has: [{ type: "host", value: "(?<host>.*\\.vercel\\.app)" }],
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        // Ad landing copies (app/(ads)/ads): closed to indexing at every
        // layer - this header, the meta robots tag and robots.txt. AdsBot
        // ignores the `*` robots.txt rule, so campaigns still get audited.
        source: "/ads/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        // Content-hashed Webflow bundles — safe to cache forever. Default
        // Vercel policy for public/ is max-age=0 + revalidate on every load.
        source: "/webflow.:hash*.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/fonts/:file*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=2592000" },
        ],
      },
      {
        // The two head stylesheets, only when the URL carries the content
        // version (?v=, see assetVersion). Before this webflow.css (157 KB)
        // was revalidated on every page view.
        source: "/:file(webflow\\.css|sos-native\\.css)",
        has: [{ type: "query", key: "v" }],
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        // The two SVG icons every page links: a day in the browser instead of
        // a revalidation on each page view.
        source: "/:file(favicon\\.svg|apple-touch-icon\\.svg)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
      {
        // Landing images and scripts referenced with ?v=<content hash>
        // (src/lib/asset-version.ts adds it at build). Without the version
        // these URLs keep the default policy.
        source: "/images/:dir(landing|la-movers|seattle-ld)/:file*",
        has: [{ type: "query", key: "v" }],
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/:file(ads-[a-z]+\\.js)",
        has: [{ type: "query", key: "v" }],
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        // Review videos of the ad landings, named after the source clip
        // (re-encoded or remuxed with fast start, 04.12.2026). A new clip
        // gets a new name.
        source: "/videos/reviews/:file*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=2592000" },
        ],
      },
      {
        // Images whose file names never take new content: the admin saves
        // uploads as <sha256-12>.<ext> (image-store.ts), the Webflow export
        // named them by asset id, reviews by hash. Up to now every file was
        // served max-age=0 and revalidated on each page view. A new image
        // here must get a new name - replacing one under the same name would
        // stay stale in returning browsers for up to 30 days. Folders with
        // plain names (cities, seattle-ld) keep the default on purpose.
        source: "/images/:dir(blog|pages|general|og|services|team|reviews)/:file*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=2592000" },
        ],
      },
      {
        // Pinned third-party library versions (vendored) — content never
        // changes for a given filename.
        source: "/vendor/:file*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=2592000" },
        ],
      },
    ];
  },
  images: {
    unoptimized: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  // Keep admin-only heavy deps + static-asset folders out of serverless function
  // bundles. /api/upload was tracing `public/images/blog/` (262 MB of static
  // blog images) because image-store.ts calls join(process.cwd(), "public/...")
  // with existsSync — Next treats the referenced folder as a runtime dependency
  // and bundles the whole thing, blowing past the 250 MB Hobby function limit.
  // Public routes also previously dragged in @blocknote / drizzle / @octokit /
  // next-auth via transitive traces.
  outputFileTracingExcludes: {
    // The repo (with its 500+ MB .git pack) lives in the build cwd on
    // Vercel; one dynamically-computed fs path is enough for the tracer to
    // glob it into a function bundle. Never ship it.
    "*": [".git/**"],
    // NOT ".next/**": the function's own code lives in .next/server/chunks
    // (its route chunk, the Turbopack runtime, the [externals] shim). Excluding
    // the whole directory left both routes with zero chunks in their trace,
    // and on Vercel every call died at module load with ChunkLoadError -
    // uploads from the blog editor and the scheduled-publish cron were dead.
    // Only the client assets and the build cache are dead weight here.
    "/api/upload": [
      "public/**",
      ".next/cache/**",
      ".next/static/**",
      "src/data/blog/**",
    ],
    "/api/cron/publish-scheduled": [
      "public/**",
      ".next/cache/**",
      ".next/static/**",
    ],
    "/": [
      "node_modules/@blocknote/**",
      "node_modules/@emotion/**",
      "node_modules/@mantine/**",
      "node_modules/@octokit/**",
      "node_modules/drizzle-orm/**",
      "node_modules/drizzle-kit/**",
      "node_modules/@neondatabase/**",
      "node_modules/bcryptjs/**",
      "node_modules/next-auth/**",
      "node_modules/cheerio/**",
    ],
    "/blog/[slug]": [
      "node_modules/@blocknote/**",
      "node_modules/@emotion/**",
      "node_modules/@mantine/**",
      "node_modules/@octokit/**",
      "node_modules/drizzle-orm/**",
      "node_modules/drizzle-kit/**",
      "node_modules/@neondatabase/**",
      "node_modules/bcryptjs/**",
      "node_modules/cheerio/**",
    ],
    "/services/[slug]": [
      "node_modules/@blocknote/**",
      "node_modules/@emotion/**",
      "node_modules/@mantine/**",
      "node_modules/@octokit/**",
      "node_modules/drizzle-orm/**",
      "node_modules/drizzle-kit/**",
      "node_modules/@neondatabase/**",
      "node_modules/bcryptjs/**",
      "node_modules/cheerio/**",
    ],
    "/[citySlug]": [
      "node_modules/@blocknote/**",
      "node_modules/@emotion/**",
      "node_modules/@mantine/**",
      "node_modules/@octokit/**",
      "node_modules/drizzle-orm/**",
      "node_modules/drizzle-kit/**",
      "node_modules/@neondatabase/**",
      "node_modules/bcryptjs/**",
      "node_modules/cheerio/**",
    ],
    "/category/[slug]": [
      "node_modules/@blocknote/**",
      "node_modules/@emotion/**",
      "node_modules/@mantine/**",
      "node_modules/@octokit/**",
      "node_modules/drizzle-orm/**",
      "node_modules/drizzle-kit/**",
      "node_modules/@neondatabase/**",
      "node_modules/bcryptjs/**",
      "node_modules/cheerio/**",
    ],
  },
};

export default nextConfig;
