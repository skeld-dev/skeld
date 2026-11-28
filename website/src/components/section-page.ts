// Does:  Renders one page of a site section: a hero, the section's tabs and the compiled Markdown.
// Holds: Each tab is a real page reachable with no script; a hero's picture is drawn from the page's own tables.

import { html, unsafeHTML } from '@lightstart/light/html/core';
import { answerTotals, buildSectionPage, threatSummary } from '../build/section-content.ts';
import { packagesPicture, type SitePath } from './site-drawer.ts';
import { siteFooter } from './site-footer.ts';
import { siteHeader } from './site-header.ts';
import { symbols } from './symbols.ts';

const answers = ['Covered', 'Partly', 'Yours', 'None found'];

function summaryGrid() {
  const { kinds, places } = threatSummary();
  return html`<figure class="section-summary">
    <div class="section-summary-grid" aria-hidden="true">
      <span></span>${kinds.map((kind) => html`<span class="section-summary-kind">${kind}</span>`)}
      ${places.map(
        (place) =>
          html`<span class="section-summary-place">${place.name}</span>${place.answers.map((answer) => html`<span class="section-summary-cell" data-answer=${answer}></span>`)}`,
      )}
    </div>
    <figcaption>
      <span class="section-summary-legend" aria-hidden="true">${answers.map((answer) => html`<span><span class="section-summary-cell" data-answer=${answer}></span>${answer}</span>`)}</span>
      <a class="section-summary-link" href="/security/threat-model/">Read the threat model<span aria-hidden="true"> →</span></a>
    </figcaption>
  </figure>`;
}

function questionList(page: ReturnType<typeof buildSectionPage>) {
  return html`<figure class="section-summary">
    <dl class="section-questions">
      ${page.questions.map(
        (entry, index) =>
          html`<div><dt>${page.mark === undefined ? '' : html`<span class="section-question-letter" aria-hidden="true">${page.mark === 'number' ? index + 1 : entry.kind.slice(0, 1)}</span>`}${entry.kind}</dt><dd>${entry.question}</dd></div>`,
      )}
    </dl>
    <figcaption>${page.caption}</figcaption>
  </figure>`;
}

function answerBar() {
  const { segments, total } = answerTotals();
  let start = 0;
  const bars = segments.map((segment) => {
    const x = start;
    start += segment.count;
    return html`<rect x=${x} y="0" width=${segment.count} height="1" data-answer=${segment.label}></rect>`;
  });
  return html`<figure class="section-summary">
    <div class="section-answers">
    <svg class="section-bar" viewBox=${`0 0 ${total} 1`} preserveAspectRatio="none" aria-hidden="true">${bars}</svg>
    <dl class="section-totals">
      ${segments.map(
        (segment) =>
          html`<div><dd>${segment.count}</dd><dt><span class="section-summary-cell" data-answer=${segment.label} aria-hidden="true"></span>${segment.label}</dt></div>`,
      )}
    </dl>
    </div>
    <figcaption>${total} requirements of OWASP ASVS 5.0.0, one answer each.</figcaption>
  </figure>`;
}

const fills = [
  ['solid', 'Accepted limit'],
  ['tinted', 'Switch you write'],
  ['outlined', 'Not yet done'],
];

function groupBars(groups: { name: string; count: number; fill: string }[]) {
  const longest = Math.max(...groups.map((group) => group.count));
  return html`<figure class="section-summary">
    <dl class="section-bars">
      ${groups.map(
        (group) =>
          html`<div><dt>${group.name}</dt><dd><svg class="section-bar" viewBox=${`0 0 ${longest} 1`} preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width=${group.count} height="1" data-fill=${group.fill}></rect></svg>${group.count}</dd></div>`,
      )}
    </dl>
    <figcaption>
      <span class="section-summary-legend" aria-hidden="true">${fills.map(([fill, label]) => html`<span><span class="section-summary-cell" data-fill=${fill}></span>${label}</span>`)}</span>
    </figcaption>
  </figure>`;
}

function picture(page: ReturnType<typeof buildSectionPage>) {
  if (page.picture === 'threats') {
    return summaryGrid();
  }
  if (page.picture === 'answers') {
    return answerBar();
  }
  if (page.picture === 'packages') {
    return html`<figure class="section-summary"><div class="section-answers">${packagesPicture()}</div><figcaption>Auth, openapi and data each need core, and nothing else.</figcaption></figure>`;
  }
  if (page.fills !== undefined) {
    return groupBars(page.groups);
  }
  return page.questions.length > 0 ? questionList(page) : null;
}

export function sectionPage(url: SitePath) {
  const page = buildSectionPage(url);
  const figure = picture(page);
  return html`
    <a class="skip" href="#main">Skip to content</a>${symbols()}${siteHeader(url)}
    <main class="section-page" id="main" tabindex="-1">
      <header class=${figure === null ? 'page-hero section-shell' : 'page-hero section-shell has-picture'}>
        <div class="page-hero-copy">
          <p class="hero-kicker"><img src="/assets/skeld-icon.png" alt="" width="1254" height="1254" /><span>${page.section}</span></p>
          <h1 id="section-title">${
            page.headline === undefined
              ? page.title
              : html`<span class="page-hero-line">${page.headline[0]}</span> <span class="page-hero-line hero-title-accent">${page.headline[1]}</span>`
          }</h1>
          <div class="hero-description page-hero-lead">${unsafeHTML(page.lead)}</div>
        </div>
        ${figure ?? ''}
      </header>
      <nav class="section-tabs section-shell" aria-label=${`${page.section} pages`}>
        ${page.tabs.map(
          (entry) => html`<a href=${entry.url} aria-current=${entry.url === url ? 'page' : 'false'}>${entry.label}</a>`,
        )}
      </nav>
      <div class="section-body section-shell">
        <article class="docs-prose" aria-labelledby="section-title">${unsafeHTML(page.body)}</article>
      </div>
    </main>${siteFooter()}
  `;
}
