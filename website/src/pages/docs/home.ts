// Does:  Lays out the documentation home: the install action, first steps, modules, the model and look-up links.
// Holds: Every link to a documentation page names a page in the manifest, or the build stops.

import { html, unsafeHTML } from '@lightstart/light/html/core';
import { renderCode } from '../../build/docs-content.ts';
import type { DocDefinition, DocHeading, DocPage } from './model.ts';

export const homeHeadings: DocHeading[] = [
  { id: 'start-here', label: 'Start here', depth: 2 },
  { id: 'modules', label: 'Modules', depth: 2 },
  { id: 'the-model', label: 'The model', depth: 2 },
  { id: 'guides', label: 'Guides', depth: 2 },
  { id: 'look-up', label: 'Look up a detail', depth: 2 },
];

const steps = [
  ['/docs/guides/install/', 'Add the package to a new project, run one route, and call it through its contract.'],
  ['/docs/guides/first-request/', 'Run the hello service and distinguish validation from application behavior.'],
  ['/docs/guides/contracts/', 'Choose bounds, response fields, and explicit application outcomes.'],
] as const;

const modules = [
  {
    name: '@skeld/core',
    note: 'Contracts, schemas, the server, the typed client and logging.',
    guide: '/docs/guides/install/',
    reference: '/docs/reference/core/',
    api: 'core-api',
  },
  {
    name: '@skeld/auth',
    note: 'Decides who may call each route.',
    guide: '/docs/guides/auth/',
    reference: '/docs/reference/auth/',
    api: 'auth-api',
  },
  {
    name: '@skeld/openapi',
    note: 'Writes an OpenAPI 3.1.2 document from a contract.',
    guide: '/docs/guides/openapi/',
    reference: '/docs/reference/openapi/',
    api: 'openapi-api',
  },
  {
    name: '@skeld/data',
    note: 'Queries PostgreSQL and SQLite through tagged SQL.',
    guide: '/docs/guides/data/',
    reference: '/docs/reference/data/',
    api: 'data-api',
  },
] as const;

const guides = [
  ['/docs/guides/client-and-errors/', 'Narrow responses by status and separate HTTP outcomes from failed calls.'],
  ['/docs/guides/plugins-and-lifecycle/', 'Give a feature its own routes, hooks, state, and cleanup.'],
  [
    '/docs/guides/classification/',
    'Keep secret and personal values out of schema-aware logs and control response exposure.',
  ],
  ['/docs/guides/browser-security/', 'Configure CORS, cross-site checks, cookies, and redirects together.'],
  ['/docs/guides/running-a-service/', 'Set the public origin, proxy trust, timeouts, logging, and shutdown behavior.'],
  [
    '/docs/guides/troubleshooting/',
    'Diagnose startup failures, refused requests, missing logs, and invalid responses.',
  ],
] as const;

const lookups = [
  ['/docs/api/', 'Signatures and rules generated from the public source documentation.'],
  ['/docs/logging/logging/', 'Options, delivery behavior, and limits.'],
  ['/docs/concepts/request-lifecycle/', 'When each stage of a request runs.'],
] as const;

function linkList(entries: readonly (readonly [string, string])[], label: (url: string) => string) {
  return html`<ul class="docs-landing-list" role="list">
    ${entries.map(([url, note]) => html`<li><a href=${url}>${label(url)}</a><span>${note}</span></li>`)}
  </ul>`;
}

export function docsHome(page: DocPage, definitions: DocDefinition[]) {
  const diagram = page.diagrams[0];
  if (diagram === undefined) {
    throw new Error('The documentation home requires the model diagram in docs/README.md');
  }
  const label = (url: string) => {
    const definition = definitions.find((entry) => entry.url === url);
    if (definition === undefined) {
      throw new Error(`The documentation home links to a page outside the manifest: ${url}`);
    }
    return definition.label;
  };
  return html`
    <article class="docs-landing" aria-labelledby=${page.titleId}>
      <p class="docs-landing-lead">Build a service around one contract. Use it to validate incoming data, constrain outgoing data, and type the client that calls it.</p>
      <div class="docs-landing-start">
        ${unsafeHTML(renderCode('npm install @skeld/core', 'sh'))}
        <a class="button primary" href="/docs/guides/install/">${label('/docs/guides/install/')}<svg aria-hidden="true"><use href="#arrow"></use></svg></a>
      </div>
      <section aria-labelledby="start-here">
        <h2 id="start-here">Start here</h2>
        <ol class="docs-landing-steps" role="list">
          ${steps.map(
            ([url, note], index) =>
              html`<li><a href=${url}><span class="docs-landing-number">0${index + 1}</span><strong>${label(url)}</strong><span>${note}</span></a></li>`,
          )}
        </ol>
      </section>
      <section aria-labelledby="modules">
        <h2 id="modules">Modules</h2>
        <ul class="docs-landing-modules" role="list">
          ${modules.map(
            (module) => html`<li>
              <code>${module.name}</code>
              <p>${module.note}</p>
              <p class="docs-landing-links">
                <a href=${module.guide} aria-label=${`${module.name} guide: ${label(module.guide)}`}>Guide</a>
                <a href=${module.reference} aria-label=${label(module.reference)}>Reference</a>
                <a href=${`/docs/api/#${module.api}`} aria-label=${`${module.name} API`}>API</a>
              </p>
            </li>`,
          )}
        </ul>
      </section>
      <section aria-labelledby="the-model">
        <h2 id="the-model">The model</h2>
        ${unsafeHTML(diagram)}
        <p class="docs-landing-text">The contract supplies both sides. HTTP still crosses a trust boundary: server validation protects the handler, and client validation checks responses for declared statuses. Sharing TypeScript types alone would establish neither property.</p>
      </section>
      <section aria-labelledby="guides">
        <h2 id="guides">Guides</h2>
        ${linkList(guides, label)}
      </section>
      <section aria-labelledby="look-up">
        <h2 id="look-up">Look up a detail</h2>
        ${linkList(lookups, label)}
      </section>
    </article>
  `;
}
