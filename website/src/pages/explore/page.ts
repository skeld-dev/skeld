// Does:  Renders the scenario list and one scenario in full: its input, steps, result, code and limits.
// Holds: All scenario content is static data, and the first scenario reads in full with no script.
import { html } from '@lightstart/light/html/core';
import { signal } from '@lightstart/light/signals';
import { codeExample } from '../../components/code-example.ts';
import { siteFooter } from '../../components/site-footer.ts';
import { siteHeader } from '../../components/site-header.ts';
import { symbols } from '../../components/symbols.ts';
import { type Example, examples, groups } from './examples.ts';

export const activeExample = signal<Example>(
  examples[0] ??
    (() => {
      throw Error('Scenario library is empty');
    })(),
);

const marks = { passed: '✓', stopped: '×', skipped: '–' };
function stepState(example: Example, index: number) {
  if (index > example.stopAt) {
    return 'skipped';
  }
  return index === example.stopAt && index < 3 ? 'stopped' : 'passed';
}

function list() {
  return html`<nav class="explore-list" aria-label="Scenarios">
    ${groups.map(
      (
        group,
      ) => html`<details class="explore-group" name="explore-group" ?open=${() => activeExample.value.group === group}>
        <summary class="explore-group-title">${group}<span class="explore-group-count">${examples.filter((example) => example.group === group).length}</span></summary>
        ${examples
          .filter((example) => example.group === group)
          .map(
            (example) =>
              html`<button type="button" class="explore-item" data-example=${example.id} aria-pressed=${() => String(activeExample.value.id === example.id)}>${example.title}</button>`,
          )}
      </details>`,
    )}
  </nav>`;
}

function scene() {
  return html`<section class="explore-scene" id="scene" aria-labelledby="scene-title">
    <p class="explore-scene-group">${() => activeExample.value.group}</p>
    <h2 id="scene-title" tabindex="-1">${() => activeExample.value.question}</h2>
    <p class="explore-scene-note">${() => activeExample.value.note}</p>
    <div class="explore-flow">
      <div class="explore-io"><span>${() => activeExample.value.inputLabel}</span><pre><code>${() => activeExample.value.input}</code></pre></div>
      <ol class="explore-steps" role="list">${() =>
        activeExample.value.stages.map((stage, index) => {
          const state = stepState(activeExample.value, index + 1);
          return html`<li data-state=${state}><span class="explore-step-mark" aria-hidden="true">${marks[state]}</span><div><strong>${stage.title}</strong><code>${stage.code}</code><p>${stage.detail}</p></div></li>`;
        })}</ol>
      <div class="explore-io explore-result" data-tone=${() => activeExample.value.tone} role="status" aria-live="polite" aria-atomic="true"><span>${() => activeExample.value.outputLabel}</span><strong class="explore-outcome">${() => activeExample.value.outcome}</strong><pre><code>${() => activeExample.value.output}</code></pre><small>${() => activeExample.value.outputNote}</small></div>
    </div>
    <p class="explore-reason">${() => activeExample.value.reason}</p>
    <div class="docs-code"><div class="docs-code-bar"><span>The code that causes it</span></div><pre tabindex="0" aria-label="Code excerpt"><code>${() => codeExample(activeExample.value.code)}</code></pre></div>
    <div class="explore-why">
      <div><h3>Why this happens</h3><p>${() => activeExample.value.why}</p></div>
      <div><h3>What this does not guarantee</h3><p>${() => activeExample.value.limit}</p></div>
    </div>
    <div class="explore-links">
      <a class="text-link" href=${() => activeExample.value.docs}>Read the documentation <span aria-hidden="true">→</span></a>
      <button type="button" class="button" data-example=${() => activeExample.value.compare}>Compare: ${() => examples.find((example) => example.id === activeExample.value.compare)?.title}<span class="button-glyph" aria-hidden="true">→</span></button>
    </div>
  </section>`;
}

export function explorePage() {
  return html`<a class="skip" href="#main">Skip to content</a>${symbols()}${siteHeader('/explore/')}
  <main id="main" class="explore-page" tabindex="-1">
    <header class="page-hero section-shell"><div class="page-hero-copy">
      <p class="hero-kicker"><img src="/assets/skeld-icon.png" alt="" width="1254" height="1254" /><span>skeld in practice</span></p>
      <h1><span class="page-hero-line">Pick a case.</span> <span class="page-hero-line hero-title-accent">See what skeld does.</span></h1>
      <div class="hero-description page-hero-lead"><p>Each scenario shows an input, what skeld does with it, the code that causes it, and what it does not guarantee. They are illustrations checked against the documentation; nothing is sent anywhere.</p></div>
    </div></header>
    <noscript><p class="explore-nojs section-shell">Without JavaScript the first scenario is shown. Open “Read every scenario” below for the rest.</p></noscript>
    <div class="explore-workspace section-shell">${list()}${scene()}</div>
    <details class="explore-reference section-shell"><summary>Read every scenario · ${examples.length}</summary><div>${groups.map(
      (group) =>
        html`<section><h2>${group}</h2>${examples
          .filter((example) => example.group === group)
          .map(
            (example) =>
              html`<article><h3>${example.title}</h3><p><strong>${example.outcome}</strong> ${example.reason}</p><p>${example.limit}</p><a class="text-link" href=${example.docs}>Documentation <span aria-hidden="true">→</span></a></article>`,
          )}</section>`,
    )}</div></details>
  </main>${siteFooter()}`;
}
