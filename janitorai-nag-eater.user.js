// ==UserScript==
// @name         JanitorAI Nag Eater
// @namespace    https://github.com/transientclover-ui/janitorai-nag-eater
// @version      0.2.6
// @description  Hides JanitorAI Plus upsells (popups, banners, cards, nudges, menu entry) and confirmed app-promotion banners.
// @author       JanitorAI Nag Eater contributors
// @license      MIT
// @match        https://janitorai.com/*
// @run-at       document-start
// @grant        GM_registerMenuCommand
// ==/UserScript==

(() => {
  'use strict';

  const PLUS_SURFACE_SELECTOR =
    '[data-modal-open="true"][class*="_plusSurface_"]';
  // The supplied redacted DOM capture marked this semantic selector unique
  // and stable for the Plus memory-upgrade banner.
  const PLUS_MEMORY_BANNER_SELECTOR = 'div.hp-plus-banner';
  const MODAL_OVERLAY_SELECTOR = '[class*="_modalOverlay_"]';
  // Other Plus upsell surfaces, each confirmed against JanitorAI's production
  // bundle on 2026-12-03 (component names in comments). Plain selectors are
  // grouped; every :has() selector gets its own rule so a browser that cannot
  // parse one does not drop the others.
  const PLUS_UPSELL_SELECTORS = [
    // Home feed: Plus card in the character grid and the banner's wrapper.
    '.hp-plus-grid-card',
    '.hp-plus-card-wrapper',
    // ProfileCustomizationPanel: "customize your profile with Plus" card.
    'section[class*="_upsellCard_"]',
    // ProfileSettings: gold-username preview with "Subscribe now".
    'section[class*="_goldNudge_"]',
    // Account menu: "Plus" entry linking to the subscription page.
    '[class*="_plusItem_"]',
  ];
  const PLUS_UPSELL_HAS_SELECTORS = [
    // SlowChatPriorityUpsell: slow-chat / long-chat inline Plus card. The
    // CTA check keeps the unrelated preference-chooser nudge visible.
    'aside[class*="_nudge_"][aria-labelledby]:has(button[class*="_cta_"])',
    // PremiumPitchModal: Plus pitch dialog/sheet (onboarding auto-popup,
    // profile and chat triggers). The /plus page renders the same pitch
    // inline, outside a dialog, so it stays visible there.
    '[role="dialog"][aria-modal="true"]:has([class*="_pitch_"])',
  ];
  const APP_BANNER_CONTAINER_SELECTOR =
    '[class*="_appPromotionContainer_"]' +
    ', [class*="bentoAppPromotionBanner_"]' +
    ', [class*="bentoAppBanner_"]';
  const APP_BANNER_TEXT_SELECTOR =
    'h1, h2, h3, p, div, span, a, button, li';
  const SUPPRESSED_ATTRIBUTE = 'data-jne-plus-promotion';
  const APP_PROMOTION_SUPPRESSED_ATTRIBUTE =
    'data-jne-app-promotion-banner';
  const suppressedSurfaces = new WeakSet();
  const suppressedAppBanners = new WeakSet();
  let suppressedCount = 0;
  let suppressedAppBannerCount = 0;

  const style = document.createElement('style');
  style.textContent = `
    ${PLUS_SURFACE_SELECTOR},
    ${PLUS_MEMORY_BANNER_SELECTOR},
    [${SUPPRESSED_ATTRIBUTE}],
    [${APP_PROMOTION_SUPPRESSED_ATTRIBUTE}] {
      display: none !important;
    }

    ${MODAL_OVERLAY_SELECTOR}:has(${PLUS_SURFACE_SELECTOR}) {
      display: none !important;
    }

    ${PLUS_UPSELL_SELECTORS.join(',\n    ')} {
      display: none !important;
    }
  ` + PLUS_UPSELL_HAS_SELECTORS
    .map(selector => `\n    ${selector} {\n      display: none !important;\n    }\n`)
    .join('');
  (document.head || document.documentElement).append(style);

  function suppressSurface(surface) {
    if (!suppressedSurfaces.has(surface)) {
      suppressedSurfaces.add(surface);
      suppressedCount += 1;
    }

    const overlay = surface.closest(MODAL_OVERLAY_SELECTOR);
    if (!overlay) {
      return;
    }

    overlay.setAttribute(SUPPRESSED_ATTRIBUTE, '');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.inert = true;
  }

  function isAppPromotionBanner(container) {
    if (!(container instanceof Element)) {
      return false;
    }

    const textNodes = [];
    const walker = document.createTreeWalker(
      container,
      NodeFilter.SHOW_TEXT,
      null,
      false,
    );
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement && node.parentElement.matches(APP_BANNER_TEXT_SELECTOR)) {
        textNodes.push(node);
      }
    }

    if (textNodes.length === 0) {
      return false;
    }

    const text = textNodes
      .map((n) => n.textContent.trim())
      .filter((s) => s.length > 0)
      .join(' ');

    if (text.length === 0) {
      return false;
    }

    const lowered = text.toLowerCase();
    const hasApplicationCta = lowered.includes('get the app') ||
      lowered.includes('download the app') ||
      lowered.includes('open in app') ||
      lowered.includes('continue in the app') ||
      lowered.includes('pick up right where you are') ||
      lowered.includes('continue this chat in the app');

    if (!hasApplicationCta) {
      return false;
    }

    const hasAppStoreLanguage = lowered.includes('app store') ||
      lowered.includes('google play') ||
      lowered.includes('ios') ||
      lowered.includes('android');

    const buttons = container.querySelectorAll(
      APP_BANNER_TEXT_SELECTOR + ':is([aria-label*="app" i], [role="button"])',
    );

    return hasApplicationCta && (
      hasAppStoreLanguage ||
      buttons.length > 0 ||
      textNodes.length <= 3
    );
  }

  function suppressAppBanner(container) {
    if (suppressedAppBanners.has(container)) {
      return;
    }

    suppressedAppBanners.add(container);
    suppressedAppBannerCount += 1;
    container.setAttribute(APP_PROMOTION_SUPPRESSED_ATTRIBUTE, '');
    container.inert = true;
  }

  function scan(root) {
    if (!(root instanceof Element)) {
      return;
    }

    if (root.matches(APP_BANNER_CONTAINER_SELECTOR) && isAppPromotionBanner(root)) {
      suppressAppBanner(root);
    }

    for (const container of root.querySelectorAll(APP_BANNER_CONTAINER_SELECTOR)) {
      if (isAppPromotionBanner(container)) {
        suppressAppBanner(container);
      }
    }

    if (root.matches(PLUS_SURFACE_SELECTOR)) {
      suppressSurface(root);
    }

    for (const surface of root.querySelectorAll(PLUS_SURFACE_SELECTOR)) {
      suppressSurface(surface);
    }

    // CSS already hides these; this only feeds the menu count.
    for (const selector of upsellSelectors) {
      if (root.matches(selector)) {
        countUpsell(root);
      }
      for (const upsell of root.querySelectorAll(selector)) {
        countUpsell(upsell);
      }
    }
  }

  function countUpsell(element) {
    if (!suppressedSurfaces.has(element)) {
      suppressedSurfaces.add(element);
      suppressedCount += 1;
    }
  }

  // Drop selectors this browser cannot parse instead of throwing in scan().
  const upsellSelectors = [
    ...PLUS_UPSELL_SELECTORS,
    ...PLUS_UPSELL_HAS_SELECTORS,
  ].filter(selector => {
    try {
      document.documentElement.matches(selector);
      return true;
    } catch {
      return false;
    }
  });

  GM_registerMenuCommand('Show suppressed promotion count', () => {
    const surfaceNoun = suppressedCount === 1 ? 'element' : 'elements';
    const bannerNoun = suppressedAppBannerCount === 1 ? 'element' : 'elements';
    alert(
      `JanitorAI Nag Eater suppressed ${suppressedCount} promotional Plus ${surfaceNoun} and ${suppressedAppBannerCount} app-promotion banner ${bannerNoun} on this page.`,
    );
  });

  scan(document.documentElement);

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        scan(node);
      }
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
})();
