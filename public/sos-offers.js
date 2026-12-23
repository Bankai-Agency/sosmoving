// ── Holiday offers of the main site ──
// A dated offer from the calendar below turns the callback popup
// (#exit-popup, src/data/shared/exit-popup.html) into the offer popup, leaves
// a slim bar at the bottom of the screen once it is closed and sends its code
// along with the lead. Outside the dates this file does nothing. The ad landings (/ads/*)
// do not load it at all (ScriptLoader.tsx).
//
// To run a new offer: add a line to OFFERS. To stop one early: delete its
// line. Nothing else has to change - texts are built from the line.
//
// Preview before the dates: add ?offer_preview=CODE to any page of the main
// site (e.g. /la-movers?offer_preview=NEWYEAR100). A preview never puts the
// code into a lead.
(function () {
  'use strict';

  // start / end: first and last day the offer is shown, Los Angeles time.
  var OFFERS = [
    { code: 'NEWYEAR100', holiday: 'New Year', amount: 100, start: '2026-12-26', end: '2027-01-04' },
    { code: 'MLK100', holiday: 'MLK Day', amount: 100, start: '2027-01-11', end: '2027-01-18' },
    { code: 'PRES100', holiday: "Presidents' Day", amount: 100, start: '2027-02-08', end: '2027-02-15' },
    { code: 'MEMORIAL50', holiday: 'Memorial Day', amount: 50, start: '2027-05-24', end: '2027-05-31' },
    { code: 'JULY50', holiday: '4th of July', amount: 50, start: '2027-06-28', end: '2027-07-05' },
    { code: 'LABOR50', holiday: 'Labor Day', amount: 50, start: '2027-08-30', end: '2027-09-06' },
    { code: 'VETS50', holiday: 'Veterans Day', amount: 50, start: '2027-11-04', end: '2027-11-11' },
    { code: 'THANKS100', holiday: 'Thanksgiving', amount: 100, start: '2027-11-19', end: '2027-11-29' },
    { code: 'XMAS100', holiday: 'Christmas', amount: 100, start: '2027-12-18', end: '2027-12-25' }
  ];

  // The condition every offer carries (shown in the popup, the bar and the
  // note the sales team gets).
  var MIN_MOVERS = 3;

  // Pages that stay as they are: the thank-you page, and the long-distance
  // pages - the offers are priced for hourly local crews.
  var SKIP_PATHS = [/^\/confirmation-page/, /long-distance|interstate|cross-country|state-to-state/];

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function laToday() {
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(new Date());
      var o = {};
      parts.forEach(function (p) { o[p.type] = p.value; });
      return o.year + '-' + o.month + '-' + o.day;
    } catch (e) {
      var d = new Date();
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
  }

  // '2027-01-04' -> 'January 4' / 'Jan 4'
  function dayLabel(iso, short) {
    var m = MONTHS[parseInt(iso.slice(5, 7), 10) - 1];
    return (short ? m.slice(0, 3) : m) + ' ' + parseInt(iso.slice(8, 10), 10);
  }

  function store(key, value) {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key) || 'null');
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
    return null;
  }

  var path = window.location.pathname;
  var skipped = SKIP_PATHS.some(function (re) { return re.test(path); });

  var previewCode = '';
  try { previewCode = (new URLSearchParams(window.location.search).get('offer_preview') || '').toUpperCase(); } catch (e) {}
  var preview = false;

  var active = null;
  if (!skipped) {
    var today = laToday();
    for (var i = 0; i < OFFERS.length; i++) {
      if (previewCode && OFFERS[i].code === previewCode) { active = OFFERS[i]; preview = true; break; }
      if (!active && today >= OFFERS[i].start && today <= OFFERS[i].end) active = OFFERS[i];
    }
  }

  var SEEN_KEY = 'sosOfferSeen';
  var BAR_CLOSED_KEY = 'sosOfferBarClosed';
  var DAY = 24 * 60 * 60 * 1000;

  var api = window.sosOffer = {
    active: active,
    preview: preview,
    // Set once the popup has been opened from the bar: custom-scripts.js
    // then does not push the same popup on its timer.
    popupOpened: false,
    // The code goes into a lead only if this visitor was actually shown the
    // offer (popup or bar) and it is still running.
    forLead: function () {
      if (!active || preview) return null;
      var seen = store(SEEN_KEY);
      if (!seen || seen.code !== active.code) return null;
      return {
        code: active.code,
        note: 'Website offer ' + active.code + ': $' + active.amount + ' off, moves with ' + MIN_MOVERS +
          '+ movers (shown ' + dayLabel(active.start, true) + ' - ' + dayLabel(active.end, true) + ')'
      };
    },
    // True while the visitor is typing or has started a form: the popup
    // must not open over it by itself.
    visitorBusy: function () {
      var a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
      var fields = document.querySelectorAll('.w-form input[name^="field_first_name"], .w-form input[name^="field_phone"], .w-form input[name^="field_e_mail"]');
      for (var k = 0; k < fields.length; k++) {
        if (fields[k].value && fields[k].value.trim()) return true;
      }
      return false;
    },
    onPopupShown: function () {},
    // The bar on its own, for the cases where a window over the page would
    // be in the way (custom-scripts.js decides): a form in progress, a
    // phone visitor from an ad.
    showBar: function () {}
  };

  if (!active) return;

  var popup = document.getElementById('exit-popup');
  if (!popup) return;

  var amount = '$' + active.amount;
  var title = active.holiday + ' Offer: ' + amount + ' Off';

  function track(event, surface) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: event, offer_code: active.code, offer_surface: surface, offer_preview: preview });
  }

  function markSeen() {
    if (!preview) store(SEEN_KEY, { code: active.code, ts: Date.now() });
  }

  // ── Styles (only while an offer runs) ──
  var css =
    // The offer popup is taller than the callback one: it scrolls on a short
    // screen instead of losing its top (and the close button) off-screen.
    '.popup.sos-offer-on{justify-content:flex-start;overflow-y:auto;padding-top:3.75rem;padding-bottom:1.25rem}' +
    '.popup.sos-offer-on .popup-content{margin:auto}' +
    '.popup.sos-offer-on .popup-content-close-btn{width:3rem;height:3rem}' +
    '.popup.sos-offer-on .section-head{gap:.9rem;margin-bottom:1.25rem}' +
    '.popup.sos-offer-on .popup-content-title{font-size:2.5rem}' +
    '.popup.sos-offer-on .popup-content-subtitle{font-size:1.1rem}' +
    '.popup.sos-offer-on .popup-form-input-wrap{margin-bottom:1rem}' +
    '.popup.sos-offer-on .services-hero-form-submit-wrap{gap:1rem}' +
    '.sos-offer-code{align-self:center;display:inline-flex;align-items:center;gap:.75rem;padding:.6rem 1.25rem;border:1px dashed #FFE533;border-radius:.75rem;color:#fff;font-size:1rem;line-height:1.2}' +
    '.sos-offer-code b{color:#FFE533;font-size:1.4rem;font-weight:700;letter-spacing:.06em}' +
    '.sos-offer-terms{max-width:45.25rem;margin-top:1rem;color:#ffffffb3;font-size:.8rem;line-height:1.4}' +
    '.sos-offer-bar{position:fixed;left:0;right:0;bottom:0;z-index:10004;display:flex;align-items:stretch;background:#FFE533;color:#111;font-family:inherit;font-size:15px;line-height:1.3;box-shadow:0 -6px 24px #00000066;transform:translateY(110%);transition:transform .45s cubic-bezier(.2,.8,.2,1)}' +
    '.sos-offer-bar.is-on{transform:none}' +
    // Not under the open popup: the overlay is translucent.
    'html.sos-offer-popup-open .sos-offer-bar{visibility:hidden}' +
    '.sos-offer-bar button{margin:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;-webkit-appearance:none;appearance:none}' +
    '.sos-offer-bar__main{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:14px;padding:11px 8px 11px 16px;text-align:left}' +
    '.sos-offer-bar__text b{font-weight:700}' +
    '.sos-offer-bar__text span{white-space:nowrap}' +
    '.sos-offer-bar__text i{font-style:normal}' +
    '.sos-offer-bar__sep:before{content:"\\00b7";margin:0 .5em}' +
    '.sos-offer-bar__cta{flex:none;padding:8px 16px;border-radius:999px;background:#111;color:#FFE533;font-size:14px;font-weight:700;white-space:nowrap}' +
    '.sos-offer-bar__close{flex:none;display:flex;align-items:center;justify-content:center;width:48px;padding:0;opacity:.65}' +
    '.sos-offer-bar__close:hover{opacity:1}' +
    '.sos-offer-bar button:focus-visible{outline:2px solid #111;outline-offset:-4px}' +
    'html.sos-offer-bar-on body{padding-bottom:var(--sos-offer-bar-h,60px)}' +
    // The chat widget (desktop) keeps its place in the corner, above the bar.
    'html.sos-offer-bar-on #chatbase-bubble-button{bottom:calc(16px + var(--sos-offer-bar-h,60px))!important}' +
    'html.sos-offer-bar-on #chatbase-message-bubbles,html.sos-offer-bar-on #chatbase-bubble-window{bottom:calc(85px + var(--sos-offer-bar-h,60px))!important}' +
    '@media screen and (max-width:767px){' +
      '.popup.sos-offer-on{padding-top:4rem}' +
      '.popup.sos-offer-on .popup-content-close-btn{width:1.88rem;height:1.88rem}' +
      '.popup.sos-offer-on .popup-content-title{font-size:1.6rem}' +
      '.popup.sos-offer-on .popup-content-subtitle{font-size:1.05rem}' +
      '.sos-offer-code{font-size:.9rem;padding:.5rem 1rem}' +
      '.sos-offer-code b{font-size:1.15rem}' +
      '.sos-offer-terms{font-size:.8rem;margin-top:1rem}' +
      '.sos-offer-bar{font-size:13.5px}' +
      '.sos-offer-bar__main{justify-content:space-between;gap:10px;padding:10px 4px 10px 14px}' +
      '.sos-offer-bar__text b{display:block;font-size:15px}' +
      '.sos-offer-bar__text i,.sos-offer-bar__code{display:none}' +
      '.sos-offer-bar__cta{padding:9px 14px;font-size:13.5px}' +
      '.sos-offer-bar__close{width:42px}' +
    '}' +
    '@media (prefers-reduced-motion:reduce){.sos-offer-bar{transition:none}}';
  var style = document.createElement('style');
  style.setAttribute('data-sos-offer', active.code);
  style.textContent = css;
  document.head.appendChild(style);

  // ── Popup: same window and form, offer texts ──
  (function dressPopup() {
    var h = popup.querySelector('.popup-content-title');
    var sub = popup.querySelector('.popup-content-subtitle');
    var form = popup.querySelector('form');
    if (!h || !sub || !form) return;

    popup.classList.add('sos-offer-on');
    h.textContent = title;
    sub.innerHTML = 'Book by ' + dayLabel(active.end) + ' and take <b>' + amount + ' off</b> any move with ' + MIN_MOVERS +
      ' or more movers. Leave your number and we will call you back within 5-10&nbsp;minutes with your quote.';

    var code = document.createElement('div');
    code.className = 'sos-offer-code';
    code.innerHTML = 'Promo code <b>' + active.code + '</b>';
    sub.parentNode.appendChild(code);

    var hint = form.querySelector('.services-hero-form-submit-wrap > div');
    if (hint) hint.textContent = 'The promo code is added to your request automatically. No obligation, the quote is free.';
    var submit = form.querySelector('[type="submit"]');
    if (submit) submit.value = 'Claim My ' + amount + ' Off';

    var terms = document.createElement('div');
    terms.className = 'sos-offer-terms';
    terms.textContent = 'Valid for moves with ' + MIN_MOVERS + ' or more movers booked ' + dayLabel(active.start) + ' - ' +
      dayLabel(active.end) + '. One offer per move, cannot be combined with other discounts.';
    var block = form.closest('.w-form') || form;
    block.parentNode.insertBefore(terms, block.nextSibling);
  })();

  // ── Bar ──
  var bar = null;
  var barOn = false;

  function buildBar() {
    bar = document.createElement('div');
    bar.className = 'sos-offer-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', active.holiday + ' offer');
    bar.innerHTML =
      '<button type="button" class="sos-offer-bar__main">' +
        '<span class="sos-offer-bar__text"><b>' + active.holiday + ' Offer: ' + amount + ' off</b> ' +
          '<span><i>moves with </i>' + MIN_MOVERS + '+ movers</span>' +
          '<span class="sos-offer-bar__sep">Book by ' + dayLabel(active.end, true) + '</span>' +
          '<span class="sos-offer-bar__sep sos-offer-bar__code">Code ' + active.code + '</span></span>' +
        '<span class="sos-offer-bar__cta">Get offer</span>' +
      '</button>' +
      '<button type="button" class="sos-offer-bar__close" aria-label="Hide offer">' +
        '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '</button>';
    document.body.appendChild(bar);

    bar.querySelector('.sos-offer-bar__main').addEventListener('click', function () {
      track('offer_click', 'bar');
      openPopup();
    });
    bar.querySelector('.sos-offer-bar__close').addEventListener('click', function () {
      hideBar();
      if (!preview) store(BAR_CLOSED_KEY, { code: active.code, ts: Date.now() });
    });
  }

  // The home page has its own bottom bar on phones (.touchbar, slides in
  // after the hero): the offer bar sits on top of it, not over it.
  var touchbar = document.querySelector('.touchbar');
  function syncOffset() {
    if (!bar) return;
    var lift = 0;
    if (touchbar && window.getComputedStyle(touchbar).display !== 'none') {
      lift = Math.max(0, Math.round(window.innerHeight - touchbar.getBoundingClientRect().top));
    }
    bar.style.bottom = lift + 'px';
    document.documentElement.style.setProperty('--sos-offer-bar-h', (bar.offsetHeight + lift) + 'px');
  }
  var followUntil = 0;
  function follow() {
    syncOffset();
    if (Date.now() < followUntil) requestAnimationFrame(follow);
  }
  // Keeps the bar on the touchbar's edge for a moment after anything that
  // can move it: a scroll (the touchbar slides for 0.5 s), a resize, and the
  // start, when custom-scripts.js has not tucked the touchbar away yet.
  function followFor(ms) {
    if (!barOn) return;
    var running = Date.now() < followUntil;
    followUntil = Math.max(followUntil, Date.now() + ms);
    if (!running) requestAnimationFrame(follow);
  }
  function onScrollOrResize() { followFor(700); }

  function showBar() {
    if (barOn) return;
    var closed = store(BAR_CLOSED_KEY);
    if (!preview && closed && closed.code === active.code && Date.now() - closed.ts < DAY) return;
    if (!bar) buildBar();
    barOn = true;
    syncOffset();
    followFor(1500);
    document.documentElement.classList.add('sos-offer-bar-on');
    requestAnimationFrame(function () { bar.classList.add('is-on'); });
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize);
    markSeen();
    track('offer_view', 'bar');
  }

  api.showBar = showBar;

  function hideBar() {
    if (!bar) return;
    barOn = false;
    bar.classList.remove('is-on');
    document.documentElement.classList.remove('sos-offer-bar-on');
    window.removeEventListener('scroll', onScrollOrResize);
    window.removeEventListener('resize', onScrollOrResize);
  }

  function openPopup() {
    api.popupOpened = true;
    popup.style.display = 'flex';
    markSeen();
    track('offer_view', 'popup');
  }

  // custom-scripts.js opens the popup on its own schedule (exit intent,
  // timers) and reports it here.
  api.onPopupShown = function () {
    markSeen();
    track('offer_view', 'popup');
  };

  // Closing the popup leaves the bar as the way back to the offer.
  var closeBtn = document.getElementById('close-popup');
  if (closeBtn) closeBtn.addEventListener('click', function () { showBar(); });

  // The popup is opened and closed through its inline display, from here
  // and from custom-scripts.js: mirror that state in a class for the styles.
  if (window.MutationObserver) {
    new MutationObserver(function () {
      document.documentElement.classList.toggle('sos-offer-popup-open', popup.style.display === 'flex');
    }).observe(popup, { attributes: true, attributeFilter: ['style'] });
  }

  // A first-time visitor gets the popup from custom-scripts.js (after 20 s,
  // or on exit intent on desktop), and the bar once it is closed.
  var seenBefore = store(SEEN_KEY);

  if (preview) {
    showBar();
    setTimeout(openPopup, 1200);
  } else if (seenBefore && seenBefore.code === active.code) {
    // Came back after having seen the offer: keep it in sight.
    setTimeout(showBar, 1500);
  }
})();
