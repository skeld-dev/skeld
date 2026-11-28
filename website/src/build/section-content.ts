// Does:  Compiles a site section's Markdown into pages: a title, a lead and a body of sections and groups.
// Holds: A link goes to a page of the same section, a published docs page or an https URL, or the build stops.

import { readFileSync } from 'node:fs';
import { Marked, Renderer } from 'marked';
import type { SitePath } from '../components/site-drawer.ts';
import { renderCode } from './docs-content.ts';
import { escapeHtml } from './docs-links.ts';
import { docDefinitions } from './docs-manifest.ts';

interface Definition {
  file: string;
  url: SitePath;
  label: string;
  open: 'all' | readonly string[];
  unit: string;
  uncounted?: readonly string[];
  headline?: readonly [string, string];
  caption?: string;
  mark?: 'letter' | 'number';
  picture?: 'threats' | 'answers' | 'packages';
  fills?: Readonly<Record<string, 'tinted' | 'outlined'>>;
}

const securityPages: readonly Definition[] = [
  {
    file: 'overview',
    url: '/security/',
    label: 'Overview',
    open: 'all',
    unit: '',
    headline: ['What skeld covers,', 'and what stays with you.'],
    picture: 'threats',
  },
  {
    file: 'threat-model',
    url: '/security/threat-model/',
    label: 'Threat model',
    open: ['Overview'],
    unit: 'threats',
    uncounted: ['How to read it'],
    headline: ['Where attacks enter,', "and skeld's answer."],
    caption: 'Six questions, asked at each place untrusted input enters.',
    mark: 'letter',
  },
  {
    file: 'who-owns-what',
    url: '/security/who-owns-what/',
    label: 'Who owns what',
    open: ['The four answers', 'Counts by area', 'Before you expose sensitive data'],
    unit: '',
    headline: ['Measured against', 'OWASP ASVS.'],
    picture: 'answers',
  },
  {
    file: 'known-limits',
    url: '/security/known-limits/',
    label: 'Known limits',
    open: [],
    unit: 'entries',
    headline: ['What skeld leaves open,', 'and what you can do.'],
    fills: { 'Switches that remove a protection': 'tinted', 'Not yet done': 'outlined' },
  },
  {
    file: 'report-a-weakness',
    url: '/security/report-a-weakness/',
    label: 'Report a weakness',
    open: 'all',
    unit: '',
    headline: ['Report it privately,', 'with steps to reproduce.'],
    caption: 'Leave out real credentials, tokens and personal data. A made-up value shows the problem as well.',
    mark: 'number',
  },
];

const module = (
  file: string,
  url: SitePath,
  label: string,
  headline: readonly [string, string],
  caption: string,
): Definition => ({
  file,
  url,
  label,
  open: 'all',
  unit: '',
  headline,
  caption,
});

const modulePages: readonly Definition[] = [
  {
    file: 'overview',
    url: '/modules/',
    label: 'Overview',
    open: 'all',
    unit: '',
    headline: ['Four packages,', 'one version.'],
    picture: 'packages',
  },
  module(
    'core',
    '/modules/core/',
    'Core',
    ['Declare a route once.', 'skeld enforces it.'],
    'Every skeld service starts here.',
  ),
  module(
    'auth',
    '/modules/auth/',
    'Auth',
    ['Say who may call it,', 'route by route.'],
    'A route with no access rule stops the service from starting.',
  ),
  module(
    'openapi',
    '/modules/openapi/',
    'OpenAPI',
    ['Your API, described', 'from the contract.'],
    'It refuses to write a document it cannot write accurately.',
  ),
  module(
    'data',
    '/modules/data/',
    'Data',
    ['PostgreSQL and SQLite,', 'through one query API.'],
    'No database driver is installed. skeld speaks to PostgreSQL itself.',
  ),
];

const sections = [
  { name: 'Security', folder: 'security', pages: securityPages },
  { name: 'Modules', folder: 'modules', pages: modulePages },
];

function sectionOf(url: SitePath) {
  const section = sections.find((entry) => entry.pages.some((page) => page.url === url));
  if (section === undefined) {
    throw new Error(`No section page is published at ${url}`);
  }
  return section;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

// Does:  Counts the body rows of the tables in a section, for the number shown beside a closed group.
function rowCount(markdown: string): number {
  const lines = markdown.split('\n').filter((line) => line.startsWith('|'));
  return lines.length - 2 * lines.filter((line) => /^\|\s*-/.test(line)).length;
}

const kinds = ['S', 'T', 'R', 'I', 'D', 'E'];
const answers = ['Covered', 'Partly', 'Yours', 'None found'];

// Does:  Reads the threat model's summary table: each place an attack enters and its six STRIDE answers.
// Holds: A row with a missing or unknown answer stops the build, so the hero never draws a cell the page does not state.
export function threatSummary() {
  const source = new URL('../pages/security/content/threat-model.md', import.meta.url);
  const section = readFileSync(source, 'utf8')
    .split(/^## /m)
    .find((part) => part.startsWith('Overview\n'));
  const rows = (section ?? '')
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .slice(2)
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
  const places = rows.map(([name = '', ...given]) => {
    if (given.length !== kinds.length || given.some((answer) => !answers.includes(answer))) {
      throw new Error(`The threat model's summary row "${name}" does not hold six known answers`);
    }
    return { name, answers: given };
  });
  if (places.length === 0) {
    throw new Error('The threat model has no summary table under "Overview"');
  }
  return { kinds, places };
}

// Does:  Reads the totals of the ASVS answers from the counts table: one label and number per answer, and the sum.
// Holds: The four counts add up to the table's own total, or the build stops.
export function answerTotals() {
  const source = new URL('../pages/security/content/who-owns-what.md', import.meta.url);
  const rows = readFileSync(source, 'utf8')
    .split('\n')
    .filter((line) => /^\| (ASVS chapter|Total) /.test(line))
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
  const [labels = [], counts = []] = rows;
  const total = Number(counts.at(-1));
  const segments = labels.slice(1, -1).map((label, index) => ({ label, count: Number(counts[index + 1]) }));
  if (segments.length !== 4 || segments.reduce((sum, segment) => sum + segment.count, 0) !== total) {
    throw new Error('The counts table of who-owns-what.md needs four answers that add up to its total');
  }
  return { segments, total };
}

export function buildSectionPage(url: SitePath) {
  const section = sectionOf(url);
  const definition = section.pages.find((page) => page.url === url);
  if (definition === undefined) {
    throw new Error(`No section page is published at ${url}`);
  }
  const source = new URL(`../pages/${section.folder}/content/${definition.file}.md`, import.meta.url);
  const [head = '', ...parts] = readFileSync(source, 'utf8').split(/^## /m);
  const title = /^# (.+)$/m.exec(head)?.[1];
  if (title === undefined) {
    throw new Error(`Page ${definition.file}.md has no title`);
  }
  const renderer = new Renderer();
  renderer.html = ({ text }) => escapeHtml(text);
  renderer.code = ({ text, lang }) => renderCode(text, lang?.split(/\s/)[0] ?? '');
  renderer.link = function ({ href, tokens }) {
    const target = section.pages.find((page) => `${page.file}.md` === href)?.url;
    const published = docDefinitions.some((page) => page.url === href.split('#')[0]);
    if (target === undefined && !published && !href.startsWith('https://')) {
      throw new Error(`Page ${definition.file}.md links to neither its section, the docs nor an https URL: ${href}`);
    }
    return `<a href="${escapeHtml(target ?? href)}">${this.parser.parseInline(tokens)}</a>`;
  };
  renderer.table = function (table) {
    return `<div class="docs-table" tabindex="0" role="region" aria-label="Table">${Renderer.prototype.table.call(this, table)}</div>`;
  };
  const parser = new Marked({ renderer, gfm: true });
  const render = (markdown: string) => parser.parse(markdown, { async: false });
  // Does:  Renders a part of a page; its third-level headings, when it has any, become columns set side by side.
  const columns = (markdown: string) => {
    const [opening = '', ...rest] = markdown.split(/^### /m);
    if (rest.length === 0) {
      return render(markdown);
    }
    const cells = rest.map((column) => {
      const [name = '', ...lines] = column.split('\n');
      const label = escapeHtml(name.trim());
      const mark = ['By default', 'Provided', 'Yours'].includes(label)
        ? `<span class="section-column-mark" data-answer="${label}"></span>`
        : '';
      return `<div class="section-column"><h3 class="section-column-title">${mark}${label}</h3>${render(lines.join('\n'))}</div>`;
    });
    return `${render(opening)}<div class="section-columns">${cells.join('')}</div>`;
  };
  const body = parts.map((part) => {
    const [heading = '', ...rest] = part.split('\n');
    const markdown = rest.join('\n');
    const id = slug(heading);
    if (definition.open === 'all' || definition.open.includes(heading)) {
      return `<h2 id="${id}">${escapeHtml(heading)}</h2>${columns(markdown)}`;
    }
    const count =
      definition.unit === '' || definition.uncounted?.includes(heading) === true
        ? ''
        : `<span class="section-group-count">${rowCount(markdown)} ${definition.unit}</span>`;
    return `<details class="section-group" name="section-group" id="${id}"><summary><span class="section-group-title">${escapeHtml(heading)}</span>${count}<svg class="section-group-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"></path></svg></summary><div class="section-group-body">${columns(markdown)}</div></details>`;
  });
  // Why: A table in a page's opening is the hero's picture; the rest of the opening is its lead.
  const intro = head.replace(/^# .+$/m, '').split('\n');
  const questions = intro
    .filter((line) => line.startsWith('|'))
    .slice(2)
    .map((line) => {
      const [kind = '', question = ''] = line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim());
      return { kind, question };
    });
  const prose = intro.filter((line) => !line.startsWith('|')).join('\n');
  // Why: A hero's lead is held to three lines, about 200 characters at its width, so the tabs stay uniform.
  if (definition.headline !== undefined && prose.trim().length > 200) {
    throw new Error(`Page ${definition.file}.md opens with ${prose.trim().length} characters; a hero holds 200`);
  }
  const lead = render(prose);
  const headings = parts.map((part) => part.split('\n')[0] ?? '');
  const unknown = Object.keys(definition.fills ?? {}).find((name) => !headings.includes(name));
  if (unknown !== undefined) {
    throw new Error(`Page ${definition.file}.md has no group named "${unknown}"`);
  }
  const groups = parts.map((part, index) => ({
    name: headings[index] ?? '',
    count: rowCount(part),
    fill: definition.fills?.[headings[index] ?? ''] ?? 'solid',
  }));
  return {
    ...definition,
    section: section.name,
    tabs: section.pages,
    title,
    lead,
    questions,
    groups,
    body: body.join(''),
  };
}
