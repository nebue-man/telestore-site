/* Footer cards on every page: "Wholesale & bulk orders" and "Pay in 3 with KOKO".
   Each page's footer holds an empty <div class="fc" data-foot-cards data-dc-keep data-ac-skip></div> between
   its link columns and the copyright bar; this script fills it. data-dc-keep makes the page's
   re-renders leave the filled cards alone, and data-ac-skip keeps the scroll-in animation
   (assets/animated-content.js) off it, since it would catch the slot while still empty. Styles: assets/foot-cards.css. */
(function () {
  'use strict';

  // WhatsApp, hotline and KOKO logo: Store details (content/store.json). Until kokoLogo is set
  // (e.g. '/assets/brands/koko.svg') the badge shows the word KOKO.
  var WA = window.TS.view.wa;
  var HOTLINE = { label: window.TS.store.phone.display, tel: window.TS.store.phone.tel };
  var KOKO_LOGO = window.TS.store.kokoLogo || '';

  // the words: page text (content/pages.json footCards)
  var T = window.TS.pages.footCards;
  var WHOLESALE_MSG = T.wholesaleMessage;
  // every value from content is escaped, in text and in attributes alike (the content rules also
  // keep the Store details to plain numbers and a picture path: api/_lib/content-rules.js)
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

  var ICON_WA = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.4-4A8 8 0 1 1 8 18.6z"></path></svg>';
  var ICON_PHONE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"></path></svg>';
  var ICON_BOX = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8M7.5 5.5l9 5"></path></svg>';

  function html() {
    var koko = KOKO_LOGO
      ? '<img src="' + esc(KOKO_LOGO) + '" alt="KOKO" height="28">'
      : '<span class="fc-koko-word">KOKO</span>';
    return '' +
      '<section class="fc-card" aria-labelledby="fc-wholesale">' +
        '<span class="fc-icon" aria-hidden="true">' + ICON_BOX + '</span>' +
        '<div class="fc-body">' +
          '<h2 class="fc-title" id="fc-wholesale">' + esc(T.wholesaleTitle) + '</h2>' +
          '<p class="fc-text">' + esc(T.wholesaleText) + '</p>' +
          '<div class="fc-actions">' +
            '<a class="fc-wa" href="' + esc(WA + '?text=' + encodeURIComponent(WHOLESALE_MSG)) + '">' + ICON_WA + 'Wholesale inquiry on WhatsApp</a>' +
            '<a class="fc-hot" href="tel:' + esc(HOTLINE.tel) + '">' + ICON_PHONE + 'Hotline ' + esc(HOTLINE.label) + '</a>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section class="fc-card" aria-labelledby="fc-koko">' +
        '<span class="fc-koko">' + koko + '</span>' +
        '<div class="fc-body">' +
          '<h2 class="fc-title" id="fc-koko">' + esc(T.kokoTitle) + '</h2>' +
          '<p class="fc-text">' + esc(T.kokoText) + '</p>' +
          '<ul class="fc-tags">' + T.kokoTags.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
        '</div>' +
      '</section>';
  }

  function fill() {
    var slots = document.querySelectorAll('[data-foot-cards]');
    for (var i = 0; i < slots.length; i++) {
      if (!slots[i].firstChild) slots[i].innerHTML = html();
    }
  }

  // The footer is drawn by the page runtime (support.js) on DOMContentLoaded, which comes after
  // this deferred script runs; the observer fills the slot as soon as the footer appears.
  // MutationObserver callbacks run before the browser paints, so the cards are in place on first
  // paint. It stops watching once a slot is filled (data-dc-keep keeps it filled after that).
  var watch = new MutationObserver(function () {
    if (document.querySelector('[data-foot-cards]:empty')) fill();
    if (document.querySelector('[data-foot-cards]') && !document.querySelector('[data-foot-cards]:empty')) watch.disconnect();
  });
  watch.observe(document.documentElement, { childList: true, subtree: true });
  fill();
  document.addEventListener('DOMContentLoaded', fill);
})();
