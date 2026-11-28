// Does:  Holds the header's destinations and renders their drawer panels and the narrow-screen menu from them.
// Holds: Every link is a real page; a card's picture adds nothing to its link's name and no request before priming.

import { html, nothing } from '@lightstart/light/html/core';
import { codeExample } from './code-example.ts';

interface Feature {
  image: 'contract' | 'packages' | 'ownership';
  eyebrow: string;
  title: string;
  label: string;
  href: string;
}

interface DrawerLink {
  label: string;
  href: string;
  note: string;
  feature?: Feature;
}

interface Column {
  heading: string;
  links: readonly DrawerLink[];
  more?: { label: string; href: string };
}

interface Destination {
  key: string;
  label: string;
  href: string;
  panel?: { columns: readonly Column[]; feature: Feature };
}

const destinations = [
  {
    key: 'docs',
    label: 'Docs',
    href: '/docs/',
    panel: {
      columns: [
        {
          heading: 'Start here',
          links: [
            { label: 'Overview', href: '/docs/', note: 'The documentation home and where to begin.' },
            {
              label: 'Install skeld',
              href: '/docs/guides/install/',
              note: 'Add @skeld/core and run a one-route service.',
            },
            {
              label: 'Your first request',
              href: '/docs/guides/first-request/',
              note: 'Send input the contract refuses.',
            },
          ],
        },
        {
          heading: 'Guides',
          links: [
            { label: 'Design a contract', href: '/docs/guides/contracts/', note: 'The public shape of a service.' },
            {
              label: 'Clients and errors',
              href: '/docs/guides/client-and-errors/',
              note: 'Handle responses and failures separately.',
            },
            {
              label: 'Plugins and lifecycle',
              href: '/docs/guides/plugins-and-lifecycle/',
              note: 'Routes, hooks and resources per feature.',
            },
            {
              label: 'Run a service',
              href: '/docs/guides/running-a-service/',
              note: 'Node 26.12 or later, on node:http.',
            },
          ],
        },
        {
          heading: 'Concepts and reference',
          links: [
            {
              label: 'Request lifecycle',
              href: '/docs/concepts/request-lifecycle/',
              note: 'Where each check belongs.',
            },
            {
              label: 'Security boundaries',
              href: '/docs/concepts/security-boundaries/',
              note: 'Named mechanisms with defined limits.',
            },
            { label: 'Logging', href: '/docs/logging/logging/', note: 'Structured JSON records with request ids.' },
            { label: 'API reference', href: '/docs/api/', note: 'Every public entry point, by package.' },
          ],
        },
      ],
      feature: {
        image: 'contract',
        eyebrow: 'Documentation',
        title: 'Build a service around one contract.',
        label: 'Read the overview',
        href: '/docs/',
      },
    },
  },
  {
    key: 'modules',
    label: 'Modules',
    href: '/modules/',
    panel: {
      columns: [
        {
          heading: 'Packages',
          links: [
            {
              label: '@skeld/core',
              href: '/modules/core/',
              note: 'Contracts, schemas, the server, the typed client and logging.',
            },
            { label: '@skeld/auth', href: '/modules/auth/', note: 'Decides who may call each route.' },
            {
              label: '@skeld/openapi',
              href: '/modules/openapi/',
              note: 'Writes an OpenAPI 3.1.2 document from a contract.',
            },
            {
              label: '@skeld/data',
              href: '/modules/data/',
              note: 'Queries PostgreSQL and SQLite through tagged SQL.',
            },
          ],
          more: { label: 'All modules', href: '/modules/' },
        },
      ],
      feature: {
        image: 'packages',
        eyebrow: 'Modules',
        title: 'Four packages, one version, released together.',
        label: 'All modules',
        href: '/modules/',
      },
    },
  },
  {
    key: 'security',
    label: 'Security',
    href: '/security/',
    panel: {
      columns: [
        {
          heading: 'Security',
          links: [
            { label: 'Overview', href: '/security/', note: 'Boundaries, framework controls and the threat model.' },
            {
              label: 'Threat model',
              href: '/security/threat-model/',
              note: 'STRIDE applied to each trust boundary.',
            },
            {
              label: 'Who owns what',
              href: '/security/who-owns-what/',
              note: 'What skeld provides and what stays with you.',
            },
            { label: 'Known limits', href: '/security/known-limits/', note: "What skeld's controls do not cover." },
            {
              label: 'Report a weakness',
              href: '/security/report-a-weakness/',
              note: 'Report a security weakness privately.',
            },
          ],
        },
      ],
      feature: {
        image: 'ownership',
        eyebrow: 'Security',
        title: 'What skeld covers, and what stays with you.',
        label: 'Security overview',
        href: '/security/',
      },
    },
  },
  { key: 'explore', label: 'Explore', href: '/explore/' },
] as const satisfies readonly Destination[];

type Panelled = Extract<(typeof destinations)[number], { panel: unknown }>;

export type SitePath =
  | '/'
  | (typeof destinations)[number]['href']
  | Panelled['panel']['columns'][number]['links'][number]['href'];

function currentState(href: string, current?: SitePath) {
  if (current === href) {
    return 'page';
  }
  return current?.startsWith(href) === true ? 'true' : 'false';
}

// Why: The install guide's contract, word for word, so the card shows code the reader meets on the next page.
const contractLines = [
  'export const contract = defineContract({',
  '  greet: {',
  "    method: 'GET',",
  "    path: '/hello/:name',",
  '    params: t.object({',
  '      name: t.string({ maxLength: 64 }),',
  '    }),',
  '    responses: {',
  '      200: t.object({',
  '        message: t.string({ maxLength: 72 }),',
  '      }),',
  '    },',
  '  },',
  '});',
];

function contractPicture() {
  return html`<div class="drawer-editor" aria-hidden="true">
    <div class="drawer-editor-bar">contract.ts</div>
    <pre>${contractLines.map(
      (line) =>
        html`<span class=${line.includes('maxLength: 64') ? 'drawer-editor-line is-current' : 'drawer-editor-line'}>${codeExample(line)}</span>`,
    )}</pre>
  </div>`;
}

// Holds: Each module joins core and nothing else, as each package's manifest declares.
export function packagesPicture() {
  return html`<span class="drawer-packages" aria-hidden="true">
    ${['auth', 'openapi', 'data', 'core'].map(
      (name) =>
        html`<span class=${name === 'core' ? 'drawer-package is-core' : 'drawer-package'}><span class="drawer-package-scope">@skeld/</span>${name}</span>`,
    )}
  </span>`;
}

const owners = [
  { name: 'skeld', holds: ['Request shape', 'Size limits', 'Error responses', 'Log redaction'] },
  { name: 'You', holds: ['Authorization rules', 'TLS termination', 'Keys and secrets', 'Deployment'] },
];

// Holds: Nothing listed under skeld is work a service's author must still do.
function ownershipPicture() {
  return html`<span class="drawer-ownership" aria-hidden="true">
    ${owners.map(
      (owner) =>
        html`<span class=${owner.name === 'skeld' ? 'drawer-owner is-skeld' : 'drawer-owner'}>
          <span class="drawer-owner-name">${owner.name}</span>
          ${owner.holds.map((held) => html`<span>${held}</span>`)}
        </span>`,
    )}
  </span>`;
}

function picture(image: Feature['image']) {
  if (image === 'contract') {
    return contractPicture();
  }
  if (image === 'packages') {
    return packagesPicture();
  }
  return ownershipPicture();
}

function featureCard(feature: Feature, key: string, shown: boolean) {
  return html`<a class=${shown ? 'drawer-feature is-shown' : 'drawer-feature'} href=${feature.href} data-feature=${key}>
    ${picture(feature.image)}
    <span class="drawer-feature-text">
      <span class="drawer-eyebrow">${feature.eyebrow}</span>
      <span class="drawer-feature-title">${feature.title}</span>
      <span class="drawer-feature-cta">${feature.label}<span aria-hidden="true">→</span></span>
    </span>
  </a>`;
}

function panel(destination: Panelled, current?: SitePath) {
  const columns: readonly Column[] = destination.panel.columns;
  const feature: Feature = destination.panel.feature;
  const links = columns.flatMap((column) => column.links);
  return html`<div class="drawer-content" id=${`drawer-${destination.key}`} data-drawer-content=${destination.key} role="group" aria-label=${destination.label}>
    <div class="drawer-grid">
      <div class="drawer-columns">
        ${columns.map(
          (column: Column, index) => html`<div>
            <p class="drawer-heading" id=${`drawer-${destination.key}-${index}`}>${column.heading}</p>
            <ul role="list" aria-labelledby=${`drawer-${destination.key}-${index}`}>
              ${column.links.map(
                (
                  link: DrawerLink,
                ) => html`<li><a class="drawer-link" href=${link.href} data-feature=${link.feature === undefined ? 'default' : link.href} aria-current=${current === link.href ? 'page' : 'false'}>
                  <span class="drawer-label">${link.label}</span><span class="drawer-note">${link.note}</span>
                </a></li>`,
              )}
            </ul>
            ${column.more === undefined ? nothing : html`<a class="drawer-more" href=${column.more.href}>${column.more.label}<span aria-hidden="true">→</span></a>`}
          </div>`,
        )}
      </div>
      <div class="drawer-features">
        ${featureCard(feature, 'default', true)}
        ${links.flatMap((link) => (link.feature === undefined ? [] : [featureCard(link.feature, link.href, false)]))}
      </div>
    </div>
  </div>`;
}

function hasPanel(destination: (typeof destinations)[number]): destination is Panelled {
  return 'panel' in destination;
}

export function siteNavigation(current?: SitePath) {
  return html`<nav id="navigation" class="navigation" aria-label="Main navigation">
    ${destinations.map(
      (destination) =>
        html`<a href=${destination.href} aria-current=${currentState(destination.href, current)} data-drawer-trigger=${hasPanel(destination) ? destination.key : nothing}>${destination.label}</a>`,
    )}
    <div id="drawer-shell" class="drawer-shell">${destinations.filter(hasPanel).map((destination) => panel(destination, current))}</div>
  </nav>`;
}

export function siteMenu(current?: SitePath) {
  return html`<nav id="mobile-menu" class="mobile-menu" aria-label="Site pages">
    <ul role="list">
      ${destinations.map((destination) =>
        hasPanel(destination)
          ? html`<li>
              <p class="drawer-heading" id=${`menu-${destination.key}`}>${destination.label}</p>
              <ul role="list" aria-labelledby=${`menu-${destination.key}`}>
                ${destination.panel.columns.map((column: Column) =>
                  [...column.links, ...(column.more === undefined ? [] : [column.more])].map(
                    (link) =>
                      html`<li><a href=${link.href} aria-current=${current === link.href ? 'page' : 'false'}>${link.label}</a></li>`,
                  ),
                )}
              </ul>
            </li>`
          : html`<li><a href=${destination.href} aria-current=${currentState(destination.href, current)}>${destination.label}</a></li>`,
      )}
    </ul>
  </nav>`;
}
