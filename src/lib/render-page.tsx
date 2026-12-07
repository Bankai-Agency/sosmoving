import { prefetchDNS } from 'react-dom';
import { parsePageSections } from './page-sections';
import { SectionRenderer } from '@/components/sections/registry';

/**
 * Reads `public/pages/{slug}.html`, parses its top-level sections, and
 * renders each through a specialized component from the section registry.
 *
 * Usage in a page.tsx:
 *   export default function Page() { return renderPage('beverly-hills-movers'); }
 */
export function renderPage(slug: string) {
  const sections = parsePageSections(slug);
  if (!sections.length) {
    return <div>Page not found: {slug}</div>;
  }
  // Vidzflow video: the hero of / (an iframe swapped for a facade in
  // page-sections.ts and mounted after first paint) and the clips of
  // /about-us/video-reviews. The DNS hint used to sit in the shared <head>
  // of every page; now only the pages that have such video carry it.
  if (sections.some((s) => s.innerHtml.includes('vidzflow'))) {
    prefetchDNS('https://app.vidzflow.com');
    prefetchDNS('https://r2.vidzflow.com');
  }
  return <SectionRenderer sections={sections} />;
}
