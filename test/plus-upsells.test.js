const { readFileSync } = require('node:fs');
const { test, expect } = require('@playwright/test');

const source = readFileSync(process.env.USERSCRIPT_PATH || 'janitorai-nag-eater.user.js', 'utf8');

// Markup mirrors the production components found on 2026-12-03 (hashes vary).
const upsells = `
<div class="_discoverStage_x hp-plus-card-wrapper" id="home-wrapper"><div class="_b_x hp-plus-banner">Plus</div></div>
<div class="_grid_x _withPromoCard_x"><div class="_c_x hp-plus-grid-card" id="grid-card">Plus card</div><div id="character">Character</div></div>
<aside class="_nudge_c4gzv_2" aria-labelledby="n1" id="slow-nudge"><button class="_dismiss_c4gzv_59">x</button><div class="_layout_c4gzv_18"><h3 id="n1">Skip the line</h3><button class="_cta_c4gzv_58">Get Plus</button></div></aside>
<section class="_upsellCard_wav9e_4" aria-label="Janitor Plus" id="custom-card">Customize<button>Upgrade</button></section>
<section class="_goldNudge_2ct5f_49" id="gold">Gold username<button>Subscribe now</button></section>
<a class="_plusItem_1g0km_20" href="/plus" id="menu-plus">Plus</a>
<div class="_overlay_1ic3v_5" role="dialog" aria-modal="true" aria-label="Janitor Plus" id="pitch-modal"><div class="_content_1ic3v_18"><div class="_pitch_7reo8_1">Pitch</div></div></div>`;

const keep = `
<main id="chat"><textarea aria-label="Message"></textarea><button onclick="this.textContent='Sent'">Send</button></main>
<aside class="_nudge_gnvwa_1 _chooserNudge_gnvwa_14" aria-labelledby="c1" id="chooser"><h3 id="c1">Pick a style</h3><button class="_choice_gnvwa_65">A</button><button class="_dismiss_gnvwa_116">x</button></aside>
<div class="_plansPage_x" id="plus-page"><div class="_pitch_7reo8_1">Pitch on /plus page</div><button>Subscribe</button></div>
<div role="dialog" aria-modal="true" id="ordinary-dialog"><p>Delete chat?</p></div>
<span class="_plusBadge_1g0km_9" id="badge">+</span>
<span class="plus-shiny-username" id="shiny">name</span>
<div class="_wrapper_1tafp_1" id="model-badge">Model</div>`;

const hiddenIds = ['home-wrapper', 'grid-card', 'slow-nudge', 'custom-card', 'gold', 'menu-plus', 'pitch-modal'];
const keptIds = ['chat', 'chooser', 'plus-page', 'ordinary-dialog', 'badge', 'shiny', 'model-badge'];

async function install(page) {
  await page.evaluate(() => {
    window.alerts = [];
    window.alert = message => window.alerts.push(message);
    window.GM_registerMenuCommand = (name, callback) => { window.menu = { name, callback }; };
  });
  await page.addScriptTag({ content: source });
}

test('hides every confirmed Plus upsell and keeps look-alikes', async ({ page }) => {
  await page.setContent(upsells + keep);
  await install(page);
  for (const id of hiddenIds) await expect(page.locator(`#${id}`)).toBeHidden();
  for (const id of keptIds) await expect(page.locator(`#${id}`)).toBeVisible();
  await page.getByRole('textbox', { name: 'Message' }).fill('hello');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sent', exact: true })).toBeVisible();
});

test('hides upsells rendered after load and counts each once', async ({ page }) => {
  await page.setContent(keep);
  await install(page);
  await page.evaluate(html => {
    document.body.insertAdjacentHTML('beforeend', html);
  }, upsells);
  for (const id of hiddenIds) await expect(page.locator(`#${id}`)).toBeHidden();
  // Re-append the same nodes (client navigation keeps them) — no double count.
  await page.evaluate(ids => { for (const id of ids) document.body.append(document.getElementById(id)); }, hiddenIds);
  await page.evaluate(() => window.menu.callback());
  // 7 upsells + the hp-plus-banner inside the wrapper is CSS-only (not counted).
  expect(await page.evaluate(() => window.alerts.at(-1))).toContain('suppressed 7 promotional Plus elements');
  for (const id of keptIds) await expect(page.locator(`#${id}`)).toBeVisible();
});

test('pitch nudge without a CTA and dialogs without the pitch stay visible', async ({ page }) => {
  await page.setContent(`
    <aside class="_nudge_x_1" aria-labelledby="t" id="no-cta"><h3 id="t">Tip</h3><button class="_dismiss_x_2">x</button></aside>
    <div role="dialog" aria-modal="true" id="settings"><div class="_content_x">Settings</div></div>`);
  await install(page);
  await expect(page.locator('#no-cta')).toBeVisible();
  await expect(page.locator('#settings')).toBeVisible();
});
