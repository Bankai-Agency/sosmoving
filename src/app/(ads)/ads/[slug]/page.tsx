import { notFound } from 'next/navigation';
import { preload } from 'react-dom';
import { readdirSync, existsSync } from 'fs';
import { join } from 'path';
import type { Metadata } from 'next';
import { renderPage } from '@/lib/render-page';
import { parsePageSections } from '@/lib/page-sections';
import { metaForPath } from '@/lib/seo-meta';
import { getAllCitySlugs } from '@/lib/data/cities';
import { SharedHtmlBlock, type NavbarPhone } from '@/components/shared/SharedHtmlBlock';

/**
 * Ad landing copies: /ads/<slug> -> public/pages/ads__<slug>.html.
 *
 * Duplicates of city pages that paid campaigns land on. They must never
 * reach the index or the site graph, so they are closed at every layer:
 * `<meta name="robots" content="noindex, nofollow">` here, the X-Robots-Tag
 * header in next.config.ts, `Disallow: /ads/` in robots.txt, no registry
 * entry (hence no sitemap), no JSON-LD, and no link from any other page -
 * the copies even keep their self-links pointing at the original page (see
 * planDuplicate). The admin edits them like any city page.
 */
export async function generateStaticParams() {
  const dir = join(process.cwd(), 'public/pages');
  return readdirSync(dir)
    .filter((f) => f.startsWith('ads__') && f.endsWith('.html'))
    .map((f) => ({ slug: f.replace(/^ads__/, '').replace(/\.html$/, '') }));
}

/**
 * Path of the page this copy was taken from. Five of the 44 originals live one
 * level down (/los-angeles-movers/burbank-movers and friends) while their copies
 * are flat, and the flat original is a 308 - so the parent has to come from the
 * registry, not from the slug.
 */
function originalPath(slug: string): string {
  if (OWN_LANDINGS[slug]) return `/ads/${slug}`;
  const entry = getAllCitySlugs().find((c) => c.slug === slug);
  return entry?.parentSlug ? `/${entry.parentSlug}/${slug}` : `/${slug}`;
}

/**
 * Landings that are pages of their own, not copies of a city page: there is
 * no original to point the canonical at, so it names the landing itself
 * (the page is noindex anyway), and the header can carry the landing's own
 * phone. /ads/long-distance-movers-seattle-portland is the client's
 * "Seattle LD" page (handoff of 03.12.2026): (206) 759-7101 is a dedicated
 * CallRail number for that campaign, it must not turn into the site's 909.
 */
type OwnLanding = {
  phone?: NavbarPhone;
};

const OWN_LANDINGS: Record<string, OwnLanding> = {
  'long-distance-movers-seattle-portland': {
    phone: { tel: '+12067597101', label: '(206) 759-7101' },
  },
};

/**
 * The first-screen photo of a full-page landing, read from the page itself:
 * src, srcset and sizes of its <img class="service-hero-image">, already
 * carrying the content version (page-sections.ts). Preloading with the very
 * same strings is what keeps the browser from fetching the photo twice.
 */
function heroImage(pageSlug: string): { src: string; srcSet?: string; sizes?: string } | null {
  for (const s of parsePageSections(pageSlug)) {
    const tag = s.innerHtml.match(/<img\b[^>]*class="service-hero-image"[^>]*>/)?.[0];
    if (!tag) continue;
    const attr = (name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
    const src = attr('src');
    return src ? { src, srcSet: attr('srcset'), sizes: attr('sizes') } : null;
  }
  return null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const noindex = { index: false, follow: false, nocache: true };
  // Canonical points at the original: metaForPath() builds it from the path it
  // is given, so a copy would otherwise self-canonicalise. A landing of its
  // own (OWN_LANDINGS) has no original and keeps itself.
  return metaForPath(`/ads/${slug}`, {
    robots: { ...noindex, googleBot: noindex },
    alternates: { canonical: originalPath(slug) },
  });
}

/**
 * A landing built as a full page (the v2 of /ads/la-movers, see
 * docs in the page file) carries its own <footer> and its own quote form:
 * the shared footer is skipped and the header button scrolls to #quote.
 * The 43 plain copies get the shared chrome exactly as the layout used to
 * render it.
 */
export default async function AdLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pageSlug = `ads__${slug}`;
  if (!existsSync(join(process.cwd(), 'public/pages', `${pageSlug}.html`))) notFound();
  const ownFooter = parsePageSections(pageSlug).some((s) => s.tag === 'footer');
  // Full-page landings only: the 43 plain copies keep their head as it was.
  const hero = ownFooter ? heroImage(pageSlug) : null;
  if (hero) {
    preload(hero.src, { as: 'image', fetchPriority: 'high', imageSrcSet: hero.srcSet, imageSizes: hero.sizes });
  }
  return (
    <>
      <SharedHtmlBlock
        name="navbar"
        variant="ads"
        quoteHref={ownFooter ? '#quote' : undefined}
        phone={OWN_LANDINGS[slug]?.phone}
      />
      {renderPage(pageSlug)}
      {!ownFooter && <SharedHtmlBlock name="footer" footerAreas={false} />}
    </>
  );
}
