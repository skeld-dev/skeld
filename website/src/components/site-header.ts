// Does:  Renders the site header: brand, destinations with their drawer, call to action and narrow-screen menu.
// Holds: Every destination is a plain link, so every page is reachable with no script.

import { html } from '@lightstart/light/html/core';
import { type SitePath, siteMenu, siteNavigation } from './site-drawer.ts';

export function siteHeader(current?: SitePath) {
  return html`
    <header class="header" id="top" tabindex="-1">
      <div class="drawer-scrim" aria-hidden="true"></div>
      <a class="brand" href="/" aria-label="skeld home" aria-current=${current === '/' ? 'page' : 'false'}>
        <img class="brand-mark" src="/assets/skeld-icon.png" alt="" width="1254" height="1254" />
        <span>skeld</span>
      </a>
      ${siteNavigation(current)}
      <a class="button header-cta" href="/docs/guides/install/">
        Get started
        <svg aria-hidden="true"><use href="#arrow"></use></svg>
      </a>
      <button type="button" class="button button-icon menu-toggle" aria-expanded="false" aria-controls="mobile-menu" aria-label="Open menu">
        <span></span>
        <span></span>
      </button>
      ${siteMenu(current)}
    </header>
  `;
}
