// Does:  Introduces skeld with its headline and a summary of what one contract governs.
// Holds: Copy and the summary remain readable without motion or JavaScript.

import { html } from '@lightstart/light/html/core';

export function hero() {
  return html`
    <section class="hero" id="top" aria-labelledby="hero-title">
      <div class="hero-art" aria-hidden="true">
        <img src="/assets/glacier-monolith.png" alt="" width="1672" height="941" fetchpriority="high" />
      </div>
      <div class="hero-shade" aria-hidden="true"></div>
      <div class="hero-stage">
        <div class="hero-content">
          <p class="hero-kicker">
            <img src="/assets/skeld-icon.png" alt="" width="1254" height="1254" />
            <span>A TypeScript backend framework for sensitive data.</span>
          </p>
          <h1 id="hero-title">
            <span class="hero-title-line">Your API.</span>
            <span class="hero-title-line hero-title-accent">Under contract.</span>
          </h1>
          <p class="hero-description">
            Declare each route's data limits, sensitive fields and who may call it.
            skeld enforces them on requests, responses and logs.
          </p>
          <div class="hero-actions">
            <a class="button button-large primary" href="#contract">
              See the contract
              <svg aria-hidden="true"><use href="#arrow"></use></svg>
            </a>
            <a class="text-link" href="#principles">
              Why skeld
              <span aria-hidden="true">↘</span>
            </a>
          </div>
        </div>
        <figure class="hero-summary" aria-labelledby="hero-summary-title">
          <figcaption id="hero-summary-title">One contract</figcaption>
          <dl>
            <div><dt>Access</dt><dd>Decided before your handler</dd></div>
            <div><dt>Requests</dt><dd>Checked before your handler</dd></div>
            <div><dt>Responses</dt><dd>Only declared fields leave</dd></div>
            <div><dt>Logs</dt><dd>Secret fields masked</dd></div>
            <div><dt>Client</dt><dd>Replies checked against the contract</dd></div>
          </dl>
        </figure>
      </div>
      <div class="hero-bottom">
        <a href="#contract" class="scroll-cue">
          <svg class="scroll-arrow" viewBox="0 0 24 24" aria-hidden="true"><use href="#arrow" transform="rotate(90 12 12)"></use></svg>
          Follow a request
        </a>
      </div>
    </section>
  `;
}
