// Does:  Defines the shared interface symbols.
// Holds: Decorative symbols stay outside the accessibility tree.

import { html } from '@lightstart/light/html/core';

export function symbols() {
  return html`
    <svg class="svg-defs" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <symbol id="arrow" viewBox="0 0 24 24">
          <path
            d="M5 12h14M13 6l6 6-6 6"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="square"
          ></path>
        </symbol>
      </defs>
    </svg>
  `;
}
