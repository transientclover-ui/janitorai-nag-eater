# JanitorAI Nag Eater

JanitorAI Nag Eater is a small userscript that hides JanitorAI Plus subscription upsells (popups, banners, cards, nudges and the account-menu Plus entry) and JanitorAI's "get the app" banners. It does not target adblock warnings, change subscription or account state, or simulate clicks.

Current version: **v0.2.6**.

## Install

1. Install [Violentmonkey](https://violentmonkey.github.io/) or [Tampermonkey](https://www.tampermonkey.net/).
2. Open `janitorai-nag-eater.user.js` from this repository's raw file view.
3. Confirm the userscript manager's installation prompt.

The script runs only on `https://janitorai.com/*`.

## What it hides

Each target below was confirmed in JanitorAI's production JavaScript/CSS bundle on December 3, 2026 (component names from the bundle):

| Where | What | Selector |
| --- | --- | --- |
| Any page | Plus launch / upgrade popup (PlusUpsellModal) and its overlay | `[data-modal-open="true"][class*="_plusSurface_"]`, overlay `[class*="_modalOverlay_"]` |
| Any page | Plus pitch dialog or bottom sheet (PremiumPitchModal), including the onboarding popup that opens after a few messages | `[role="dialog"][aria-modal="true"]:has([class*="_pitch_"])` |
| Home | Plus banner, its wrapper, and the Plus card in the character grid | `div.hp-plus-banner`, `.hp-plus-card-wrapper`, `.hp-plus-grid-card` |
| Chat | Slow-chat / long-chat "priority" Plus card (SlowChatPriorityUpsell) | `aside[class*="_nudge_"][aria-labelledby]:has(button[class*="_cta_"])` |
| Profile settings | Gold-username preview with "Subscribe now" | `section[class*="_goldNudge_"]` |
| Profile customization | "Customize your profile with Plus" card | `section[class*="_upsellCard_"]` |
| Account menu | "Plus" entry linking to the subscription page | `[class*="_plusItem_"]` |
| Chat | "Continue this chat in the app / Get the app" banners | text check inside `_appPromotionContainer_`, `bentoAppPromotionBanner_` or `bentoAppBanner_` containers |

JanitorAI's CSS-module class names end in a build hash (for example `_nudge_c4gzv_2`), so the selectors match only the stable semantic part.

### What stays visible on purpose

- The `/plus` subscription page itself, including the same pitch rendered inline there (only the dialog version is hidden).
- Plus badges, shiny Plus usernames and the Plus mark in the model picker. These label features or subscribers; they are not ads.
- The "this model needs a subscription" notice in chat. It explains why a message was not sent.
- Look-alikes: ordinary dialogs, the chat-style preference nudge (also an `_nudge_` card, but without a Plus CTA), and text that merely mentions "Plus".

Anything a Plus-only feature opens when you click it uses the same popup components, so it is hidden too.

## How it works

The script injects one `<style>` element at `document-start` with `display: none !important` rules for the selectors above. Every `:has()` selector gets its own rule, so a browser that cannot parse one rule still applies the others.

A `MutationObserver` watches for added elements and:

- marks the overlay around an open Plus launch popup with `data-jne-plus-promotion` and sets `aria-hidden="true"` and `inert` on it, so focus and screen readers skip the hidden popup;
- marks app-promotion containers with `data-jne-app-promotion-banner` and `inert` when their text contains an "open/get the app" phrase together with app-store wording, an app button, or very little other text;
- counts each hidden upsell once for the menu command.

It never deletes, replaces or reparents JanitorAI's elements.

Use the userscript manager's **Show suppressed promotion count** menu command to see how many Plus elements and app-promotion banners were hidden during the current page session. The same element is counted only once.

The script does not:

- hide elements merely because they contain the word "Plus"
- target generic dialogs or notifications
- click dismiss buttons
- alter JanitorAI's localStorage promotion counters
- modify network requests, subscription state, or account functionality
- interact with adblockers

## Experimental diagnostic (optional, GitHub only)

To help investigate unwanted UI that Nag Eater does not hide yet, use the separate [EXPERIMENTAL DIAGNOSTIC userscript](https://raw.githubusercontent.com/transientclover-ui/janitorai-nag-eater/main/experimental/nag-eater-diagnostic.user.js). It provides a manual element picker and a redacted structural report for local review/copying. It does not suppress UI, upload anything, or replace stable Nag Eater. No Greasy Fork publication is involved.

See [install, capture, privacy and limitations](docs/experimental-diagnostic.md). Review every report before sharing it through the [diagnostic issue form](https://github.com/transientclover-ui/janitorai-nag-eater/issues/new?template=diagnostic.yml). Participation is optional.

## Verification and limitations

`test/plus-upsells.test.js` (3 tests) passes in Chromium and Firefox. It covers every v0.2.6 upsell selector on markup modeled on the production components, upsells added after page load, unique counts, chat input still working, and the look-alikes listed above staying visible.

`test/userscript.test.js` has 10 tests that fail against v0.2.5 and v0.2.6. They were written for v0.2.2, which never set `aria-hidden`/`inert` on overlays, removed its marker again when a popup closed, and left app banners visible. Those tests have not been updated to the current behavior.

Known limitations:

- The Plus popup's overlay keeps `aria-hidden` and `inert` once marked. If JanitorAI reused that same overlay element for an ordinary dialog, the dialog would stay hidden; v0.2.2 handled this case and v0.2.5 dropped it.
- Hiding a popup with CSS does not undo its side effects. A focus trap or body scroll lock started by the hidden dialog cannot be ruled out by these fixtures.
- Selectors are based on the bundle as of December 3, 2026. A JanitorAI refactor that renames the semantic class names will let upsells through again.
- The tests use browser DOM fixtures, not a logged-in JanitorAI session. Differences between free and paid accounts have not been tested.

If JanitorAI changes its markup, please include the affected page and current DOM structure in a bug report.

## Development model

This project is “2D-printed”: I specify the behavior, AI workers fabricate the implementation, and I test, inspect, refine, and iterate the result.

Install development dependencies with `npm ci`, install the test browsers with `npx playwright install chromium firefox`, then run the browser suite with `npm test` (Chromium by default; add `-- --browser=firefox` for Firefox). The userscript itself has no runtime dependencies.

## License

[MIT](LICENSE)
