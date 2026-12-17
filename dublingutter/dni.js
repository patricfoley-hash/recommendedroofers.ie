/**
 * Call Tracker — DNI snippet (self-hosted, sendBeacon variant).
 *
 * Same behaviour as the tracker's /static/dni.js, but the two beacons use
 * navigator.sendBeacon (text/plain, a "simple" cross-origin request) instead of
 * an application/json XHR. The JSON XHR triggers a CORS preflight the tracker
 * doesn't answer, so it was silently blocked; sendBeacon reaches the tracker
 * with no preflight (endpoint accepts text/plain — verified). Fire-and-forget,
 * so we never need to read the response.
 *
 * 2026-07-25: AI answer engines (ChatGPT / Perplexity / Claude / Gemini /
 * Copilot / Grok) are classified as their own medium ('ai') whether they arrive
 * via utm_source (ChatGPT appends ?utm_source=chatgpt.com) or referrer only.
 * The stored attribution is also appended as utm params to the GHL quote-form
 * iframes, so form leads carry the same source the call tracker sees.
 *
 * Usage (self-hosted, same-origin):
 *   <script src="/dni.js" data-tracking="+35315682771" async></script>
 */
(function() {
  'use strict';

  var TRACKER_URL = 'https://call-tracker-app-production.up.railway.app';

  var scripts = document.getElementsByTagName('script');
  var currentScript = document.currentScript || scripts[scripts.length - 1];
  var trackingNumber = currentScript.getAttribute('data-tracking') || '';
  if (!trackingNumber) return;

  function getParam(name) {
    var match = location.search.match(new RegExp('[?&]' + name + '=([^&]+)'));
    return match ? decodeURIComponent(match[1]) : '';
  }

  function send(path, payload) {
    var body = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(TRACKER_URL + path, body)) return;
    } catch (e) {}
    // Fallback: no-cors fetch (also a simple request, no preflight).
    try {
      fetch(TRACKER_URL + path, { method: 'POST', mode: 'no-cors', keepalive: true,
        headers: { 'Content-Type': 'text/plain' }, body: body });
    } catch (e) {}
  }

  // AI answer engines — matched against utm_source and referrer host. The
  // gemini/copilot checks must run BEFORE the generic google/bing branches
  // below (gemini.google.com would otherwise classify as google/organic).
  var AI_ENGINES = [
    ['chatgpt', 'chatgpt.com'], ['openai', 'chatgpt.com'],
    ['perplexity', 'perplexity.ai'], ['claude', 'claude.ai'],
    ['gemini', 'gemini.google.com'], ['bard', 'gemini.google.com'],
    ['copilot', 'copilot.microsoft.com'], ['grok', 'grok.com']
  ];
  function aiEngine(str) {
    if (!str) return '';
    str = String(str).toLowerCase();
    for (var i = 0; i < AI_ENGINES.length; i++) {
      if (str.indexOf(AI_ENGINES[i][0]) !== -1) return AI_ENGINES[i][1];
    }
    return '';
  }

  function detectSource() {
    var source = getParam('utm_source');
    var medium = getParam('utm_medium');
    var campaign = getParam('utm_campaign');
    var gclid = getParam('gclid');
    var fbclid = getParam('fbclid');
    var msclkid = getParam('msclkid');
    var ref = document.referrer || '';
    var ai;

    if (gclid) { source = source || 'google'; medium = medium || 'paid'; }
    else if (fbclid) { source = source || 'facebook'; medium = medium || 'paid'; }
    else if (msclkid) { source = source || 'bing'; medium = medium || 'paid'; }
    else if (source) {
      ai = aiEngine(source);
      if (ai) { source = ai; medium = medium || 'ai'; }
      else { medium = medium || 'organic'; }
    }
    else if (ref) {
      var refHost = '';
      try { refHost = new URL(ref).hostname.toLowerCase(); } catch(e) {}
      ai = aiEngine(refHost);
      if (ai) { source = ai; medium = 'ai'; }
      else if (refHost.indexOf('google') !== -1) { source = 'google'; medium = 'organic'; }
      else if (refHost.indexOf('bing') !== -1) { source = 'bing'; medium = 'organic'; }
      else if (refHost.indexOf('facebook') !== -1 || refHost.indexOf('fb.com') !== -1) { source = 'facebook'; medium = 'social'; }
      else if (refHost.indexOf('instagram') !== -1) { source = 'instagram'; medium = 'social'; }
      else if (refHost.indexOf('twitter') !== -1 || refHost.indexOf('x.com') !== -1) { source = 'twitter'; medium = 'social'; }
      else if (refHost.indexOf('linkedin') !== -1) { source = 'linkedin'; medium = 'social'; }
      else if (refHost.indexOf('youtube') !== -1) { source = 'youtube'; medium = 'social'; }
      else if (refHost.indexOf('tiktok') !== -1) { source = 'tiktok'; medium = 'social'; }
      else if (refHost.indexOf('yell') !== -1 || refHost.indexOf('goldenpages') !== -1 || refHost.indexOf('yelp') !== -1) { source = refHost.split('.')[0]; medium = 'directory'; }
      else if (refHost) { source = refHost; medium = 'referral'; }
      else { source = 'direct'; medium = 'none'; }
    }
    else { source = 'direct'; medium = 'none'; }

    return { source: source, medium: medium, campaign: campaign || '', gclid: gclid || '',
      landing_page: location.pathname, referrer: ref };
  }

  function setCookie(name, value, days) {
    var d = new Date(); d.setTime(d.getTime() + (days * 864e5));
    document.cookie = name + '=' + encodeURIComponent(value) + ';expires=' + d.toUTCString() + ';path=/;SameSite=Lax';
  }
  function getCookie(name) {
    var match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
    return match ? decodeURIComponent(match[2]) : '';
  }

  var attribution = detectSource();
  var existingSource = getCookie('ct_source');
  if (!existingSource || getParam('utm_source') || getParam('gclid') || getParam('fbclid')) {
    setCookie('ct_source', attribution.source, 30);
    setCookie('ct_medium', attribution.medium, 30);
    setCookie('ct_campaign', attribution.campaign, 30);
    setCookie('ct_landing', attribution.landing_page, 30);
  } else {
    attribution.source = getCookie('ct_source') || attribution.source;
    attribution.medium = getCookie('ct_medium') || attribution.medium;
  }

  var sessionId = getCookie('ct_session');
  if (!sessionId) {
    sessionId = 'dni_' + Date.now() + '_' + Math.random().toString(36).substr(2, 8);
    setCookie('ct_session', sessionId, 1);
  }

  send('/webhook/dni', {
    tracking_number: trackingNumber, session_id: sessionId, source: attribution.source,
    medium: attribution.medium, campaign: attribution.campaign, gclid: attribution.gclid,
    landing_page: attribution.landing_page, referrer: attribution.referrer,
    page_url: location.href, timestamp: new Date().toISOString()
  });

  document.addEventListener('click', function(e) {
    var link = e.target.closest('a[href^="tel:"]');
    if (link) {
      send('/webhook/dni-click', {
        tracking_number: trackingNumber, session_id: sessionId,
        source: getCookie('ct_source') || 'direct', medium: getCookie('ct_medium') || 'none',
        clicked_number: link.href.replace('tel:', ''), timestamp: new Date().toISOString()
      });
    }
  });

  // ── Pass attribution into the GHL quote forms ─────────────────────────────
  // The form iframes live on api.twolabsleadgen.com, so the ct_* cookies never
  // reach them — a ChatGPT/Google visitor who fills the form instead of calling
  // was landing in GHL with no source. Append the stored attribution as utm
  // params on the iframe URL; GHL records them on the contact at submission.
  // MutationObserver catches lazily-injected iframes (the RR footer CTA sets
  // its src on scroll). data-ct-attr guards against re-processing.
  function decorateForm(frame) {
    var src = frame.getAttribute('src') || '';
    if (src.indexOf('twolabsleadgen.com/widget/form') === -1) return;
    if (frame.getAttribute('data-ct-attr')) return;
    frame.setAttribute('data-ct-attr', '1');
    if (src.indexOf('utm_source=') !== -1) return; // already tagged
    // 2026-09-02: this used to bail out whenever the source was 'direct', which
    // threw away the landing page along with it — and the landing page is the
    // only thing telling GHL WHICH of the 194 location pages a form lead came
    // from. Direct is a truthful source, so send it rather than sending nothing.
    // utm_content = where the visit STARTED, utm_term = the page the form was
    // actually submitted on. They differ whenever someone browses before
    // enquiring, and it is the second one that names the location.
    var source = getCookie('ct_source') || 'direct';
    var landing = getCookie('ct_landing');
    var formPage = location.pathname || '';
    if (source === 'direct' && !landing && !formPage) return;
    var extra = 'utm_source=' + encodeURIComponent(source) +
      '&utm_medium=' + encodeURIComponent(getCookie('ct_medium') || 'none');
    if (getCookie('ct_campaign')) extra += '&utm_campaign=' + encodeURIComponent(getCookie('ct_campaign'));
    if (landing) extra += '&utm_content=' + encodeURIComponent(landing);
    if (formPage) extra += '&utm_term=' + encodeURIComponent(formPage);
    frame.setAttribute('src', src + (src.indexOf('?') === -1 ? '?' : '&') + extra);
  }
  function decorateForms() {
    var frames = document.getElementsByTagName('iframe');
    for (var i = 0; i < frames.length; i++) decorateForm(frames[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decorateForms);
  else decorateForms();
  if (window.MutationObserver) {
    new MutationObserver(decorateForms).observe(document.documentElement, { childList: true, subtree: true });
  }

  // ── Form submissions: make them visible to GA4 and Google Ads ─────────────
  // 2026-09-02. The quote form is a cross-origin GHL iframe, so nothing on this
  // page can see a submit, and /thank-you/ is never reached — its Ads conversion
  // recorded 0 in 12 months. Rather than add a redirect, listen for the message
  // the embed already sends up to us and fire the conversion from here.
  //
  // The embed's own parent-side handler (form_embed.js) treats iframe→parent
  // messages as arrays keyed on data[0], and on 'set-sticky-contacts' carrying
  // an iframe id it marks the stored record leadCollected:true and hides the
  // form. That is the submit signal. The other variant of the same message
  // carries a cookie payload (a JSON blob) instead of an id, and must NOT count
  // — hence the check that data[2] is a plain id.
  //
  // ⚠️ Read from their minified bundle, not observed against a real submission
  // (that would mean putting a junk lead into the live CRM). Reconcile GA4's
  // generate_lead count against GHL's new contacts before trusting it.
  //
  // No tracker beacon here on purpose: the tracker's /api/form-submit answers
  // 401 to an unauthenticated caller, so a browser beacon to it would be
  // silently dropped — a dead beacon that looks like it works. GA4 is the count.
  var leadFired = false;
  function isOurFormFrame(win) {
    var frames = document.getElementsByTagName('iframe');
    for (var i = 0; i < frames.length; i++) {
      var s = frames[i].getAttribute('src') || '';
      if (s.indexOf('twolabsleadgen.com/widget/form') !== -1 && frames[i].contentWindow === win) return true;
    }
    return false;
  }
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || Object.prototype.toString.call(d) !== '[object Array]') return;
    if (d[0] !== 'set-sticky-contacts') return;
    var id = d[2];
    if (typeof id !== 'string' || !id || id.indexOf('{') !== -1) return; // cookie payload, not a submit
    if (!isOurFormFrame(e.source)) return;
    if (leadFired) return;
    leadFired = true;

    var payload = {
      page: location.pathname,
      landing: getCookie('ct_landing') || location.pathname,
      source: getCookie('ct_source') || 'direct',
      medium: getCookie('ct_medium') || 'none'
    };

    if (typeof window.gtag === 'function') {
      // GA4 — its own standard lead event, with the page that produced it.
      window.gtag('event', 'generate_lead', {
        form_location: payload.page,
        landing_page: payload.landing,
        lead_source: payload.source
      });
      // Google Ads — reuses the label that has been sitting unused on
      // /thank-you/, so the existing conversion action starts recording.
      window.gtag('event', 'conversion', { send_to: 'AW-18003690322/yYMuCKTQusgcENKG6ohD' });
    }
  });
})();
