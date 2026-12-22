'use client';

import { useEffect } from 'react';

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // Skip if already loaded
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load: ${src}`));
    document.body.appendChild(script);
  });
}

const MAPS_SRC =
  'https://maps.googleapis.com/maps/api/js?key=AIzaSyBpG6g21XCE6Kd9cDh6Fb433XaoQVGZP_s&libraries=places&loading=async';

type MapsWindow = {
  google?: { maps?: { places?: unknown } };
  __sosMapsReady?: () => void;
  __sosMapsPromise?: Promise<void>;
  __sosLoadMaps?: () => Promise<void>;
};

/**
 * Google Maps with loading=async: resolves from the API's own callback.
 * One shared promise, so the idle load below and an early keystroke in a
 * ZIP field (sos-main.js calls window.__sosLoadMaps) never load it twice.
 */
function loadMaps(src: string): Promise<void> {
  const mw = window as unknown as MapsWindow;
  if (mw.__sosMapsPromise) return mw.__sosMapsPromise;
  mw.__sosMapsPromise = new Promise<void>((resolve, reject) => {
    const w = mw;
    if (w.google?.maps?.places) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => reject(new Error('Maps callback timed out')), 15000);
    w.__sosMapsReady = () => {
      window.clearTimeout(timer);
      resolve();
    };
    const script = document.createElement('script');
    script.src = `${src}&callback=__sosMapsReady`;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error(`Failed to load: ${src}`));
    };
    document.body.appendChild(script);
  });
  return mw.__sosMapsPromise;
}

/**
 * Starts the downloads of the whole chain at once. The scripts still RUN
 * strictly in order (loadScript below finds each one already fetched);
 * before this every file waited for the previous one to finish, and the
 * first of them, a 6 KB file, sat 2-4 s behind the page's images because
 * script-inserted scripts are fetched at low priority.
 */
function preloadScripts(srcs: string[]): void {
  for (const src of srcs) {
    if (document.querySelector(`link[rel="preload"][href="${src}"]`)) continue;
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'script';
    link.href = src;
    document.head.appendChild(link);
  }
}

function loadStyle(href: string): void {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

export default function ScriptLoader() {
  useEffect(() => {
    let bundleMapForPath: string | undefined;
    async function init() {
      try {
        // Default: html.sos-native (rendered by the layout) - the Webflow
        // runtime is not loaded at all: no page/bundle maps, no chunks, no
        // IX2. sos-native.js + sos-native.css provide the dropdowns, mobile
        // menu, hovers, anchors and multistep forms. The class is removed
        // only by the ?sosnative=0 kill switch, which brings the runtime
        // back for that browser. jQuery and the plugins still load either
        // way: sos-main.js (forms -> CRM), slick, select2, inputmask and
        // the datepicker sit on them.
        const native = document.documentElement.classList.contains('sos-native');

        // A landing with its own carousels (the sliders carry
        // data-own-carousel: /ads/la-movers v3, Seattle LD) also has native
        // date and plain ZIP fields, its own header logic and no scroll
        // animations. There each library is loaded only if the page has
        // markup for it; sos-main.js and custom-scripts.js guard every call.
        // Every other page gets the full set, exactly as before.
        const has = (sel: string) => !!document.querySelector(sel);
        const lean = has('.slider[data-own-carousel]');
        const need = {
          gsap: !lean || has('.steps-line-fill, .step-item, .touchbar, .about-c-images-center'),
          slick: !lean || has('.is-have-slider .slider:not([data-own-carousel])'),
          masonry: !lean || has('.reviews-collection-grid'),
          datepicker: !lean || has('.is-date'),
          select2: !lean || has('.is-select, .is-address-autocomplate'),
        };

        // Holiday offers (popup texts, bottom bar, promo code in the lead):
        // the main site only, the ad landings stay as they are.
        const offers = !document.documentElement.classList.contains('sos-ads');

        if (native) {
          preloadScripts(
            [
              '/sos-native.js',
              need.gsap && '/vendor/gsap.min.js',
              need.gsap && '/vendor/ScrollTrigger.min.js',
              need.gsap && '/vendor/ScrollToPlugin.min.js',
              need.slick && '/vendor/slick.min.js',
              need.masonry && '/vendor/masonry.pkgd.min.js',
              '/vendor/jquery.inputmask.min.js',
              need.datepicker && '/vendor/datepicker.min.js',
              need.select2 && '/vendor/select2.min.js',
              '/sos-main.js',
              offers && '/sos-offers.js',
              '/custom-scripts.js',
            ].filter((s): s is string => !!s),
          );
          await loadScript('/sos-native.js');
        } else {
          // ── Step 0: Load page config (wf-page ID + correct bundle) ──
          const [pageRes, bundleRes] = await Promise.all([
            fetch('/wf-page-map.json'),
            fetch('/wf-bundle-map.json'),
          ]);
          const pageMap: Record<string, string> = await pageRes.json();
          const path = window.location.pathname.replace(/\/$/, '') || '/';
          bundleMapForPath = (await bundleRes.json())[path];

          // Set data-wf-page BEFORE loading Webflow JS (IX2 reads it on init)
          const wfPageId = pageMap[path];
          if (wfPageId) {
            document.documentElement.setAttribute('data-wf-page', wfPageId);
          }
        }

        // ── Step 1: jQuery (everything depends on it) ──
        // Pinned to 3.5.1 to match original Webflow site — 3.7.1 breaks IX2
        // with "t is not a function" error in the animation engine.
        // All third-party libs live in /vendor (self-hosted): ad-blockers
        // routinely block cdnjs/jsdelivr, and one blocked script used to
        // kill this whole chain — no TOC, dead forms for that visitor.
        await loadScript('/vendor/jquery-3.5.1.min.js');

        if (!native) {
          // ── Step 2: Webflow chunk files (must load before main bundle) ──
          // Common chunks used by all pages (b2a9fed1 replaced 81d31091
          // after the live-site services redesign; hashes match live).
          await loadScript('/webflow.schunk.f2efb3c5440a81cf.js');
          await loadScript('/webflow.schunk.b2a9fed12100bec1.js');

          // ── Step 3: Page-specific Webflow main bundle ──
          const bundle = bundleMapForPath || 'webflow.8ef64be1.fc9d6e2e8b58a7f8.js';
          // Extra chunks each main bundle needs BEFORE it runs — taken from
          // the live site's <script> lists per page type. Missing chunks fail
          // silently but break bundle modules (e.g. navbar hover dropdowns
          // were dead on /free-estimate while 9dfb9666 wasn't loaded).
          const extraChunks: Record<string, string[]> = {
            'webflow.987c289e.df925483dbcdb1a9.js': ['/webflow.schunk.f919141e3448519b.js'],
            'webflow.4c1b5164.e6782c011d2684fd.js': ['/webflow.schunk.9dfb96661114d3db.js'],
            'webflow.cf90aa9a.d07593ecc8d89ceb.js': [
              '/webflow.schunk.9dfb96661114d3db.js',
              '/webflow.schunk.f919141e3448519b.js',
            ],
          };
          for (const chunk of extraChunks[bundle] ?? []) {
            await loadScript(chunk);
          }
          await loadScript('/' + bundle);
        }

        // ── Step 4: GSAP + plugins ──
        if (need.gsap) {
          await loadScript('/vendor/gsap.min.js');
          await Promise.all([
            loadScript('/vendor/ScrollTrigger.min.js'),
            loadScript('/vendor/ScrollToPlugin.min.js'),
          ]);
        }

        // Register GSAP plugins
        if (window.gsap && window.ScrollTrigger && window.ScrollToPlugin) {
          window.gsap.registerPlugin(window.ScrollTrigger, window.ScrollToPlugin);
        }

        // ── Step 5: Extra CSS ──
        if (need.slick) {
          loadStyle('/vendor/slick.css');
          loadStyle('/vendor/slick-theme.css');
        }
        if (need.datepicker) loadStyle('/vendor/datepicker.min.css');
        if (need.select2) loadStyle('/vendor/select2.min.css');
        loadStyle('/sos-main.css');

        // ── Step 6: jQuery plugins (parallel, jQuery already loaded) ──
        // No Finsweet scrolldisable any more: it only locked body scroll under
        // the open mobile menu, which both the native navbar (sos-native.js)
        // and the Webflow fallback do themselves. Its iOS branch read the
        // non-existent window.top.body and threw on every menu open on iPhones
        // (Clarity's top mobile error), and on other browsers it raced our lock
        // and left body overflow:hidden after the menu closed.
        await Promise.all(
          [
            need.slick && '/vendor/slick.min.js',
            need.masonry && '/vendor/masonry.pkgd.min.js',
            '/vendor/jquery.inputmask.min.js',
            need.datepicker && '/vendor/datepicker.min.js',
            need.select2 && '/vendor/select2.min.js',
          ]
            .filter((s): s is string => !!s)
            .map((s) => loadScript(s)),
        );

        // ── Step 6.5: Google Maps Places is NOT part of the chain any more.
        // It is 390 KB that only the ZIP/address dropdown of the quote form
        // needs, and it used to hold sos-main.js (sliders, forms) back by
        // 0.7-5 s. sos-main.js asks for it through window.__sosLoadMaps the
        // moment someone types in a ZIP field; otherwise it loads when the
        // page is done and idle (see below). Same key the old Webflow site
        // shipped in its <head>; cannot be self-hosted (Google TOS). If a
        // blocker kills it only the address dropdown degrades.
        (window as unknown as MapsWindow).__sosLoadMaps = () => loadMaps(MAPS_SRC);

        // ── Step 7: Main custom script (self-hosted) ──
        // Handles .request-api form submission → MoveBoard CRM
        // (POST api.sosmovingla.net/server/parser/get_lead_parsing), phone
        // validation, privacy-policy checkbox check. Vendored from the
        // public gh/Evgeny2723/sos-moving repo (@adaf8ac) so the site no
        // longer depends on it.
        await loadScript('/sos-main.js');

        // ── Step 7.5: Holiday offers ──
        // Before custom-scripts.js, which asks window.sosOffer how to run the
        // popup and what to add to the lead. A blocked or failed load must
        // not stop the chain: the site then simply runs without the offer.
        if (offers) {
          await loadScript('/sos-offers.js').catch((e) => console.warn('[ScriptLoader] offers unavailable:', e));
        }

        // ── Step 8: Custom scripts (exit popup, touchbar, form validation) ──
        await loadScript('/custom-scripts.js');

        // Maps: after the page has finished loading, when the browser is idle -
        // and only on pages that have an address field the autocomplete can
        // serve. The v2/v3 ad landings and Seattle LD use plain ZIP inputs,
        // so 390 KB of Maps would load there for nothing.
        const needsMaps = !!document.querySelector('.is-address-autocomplate');
        const warmMaps = () => {
          const go = () => {
            loadMaps(MAPS_SRC).catch((e) => console.warn('[ScriptLoader] Maps blocked/unavailable:', e));
          };
          if ('requestIdleCallback' in window) {
            window.requestIdleCallback(go, { timeout: 4000 });
          } else {
            setTimeout(go, 1500);
          }
        };
        if (needsMaps) {
          if (document.readyState === 'complete') warmMaps();
          else window.addEventListener('load', warmMaps, { once: true });
        }
      } catch (error) {
        console.error('[ScriptLoader] Error loading scripts:', error);
      }
    }

    init();
  }, []);

  return null;
}
