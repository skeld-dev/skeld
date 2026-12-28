// Does:  Selects public documentation and its learning order from the canonical repository files.
// Holds: Maintainer guidance is deliberately absent; adding a public page requires an explicit entry.

import type { DocDefinition } from '../pages/docs/model.ts';

const groups = [
  [
    'Start here',
    [
      ['README', 'Overview'],
      ['guides/install', 'Install skeld'],
      ['guides/first-request', 'Your first request'],
    ],
  ],
  [
    'Build a service',
    [
      ['guides/contracts', 'Design a contract'],
      ['guides/client-and-errors', 'Clients and errors'],
      ['guides/plugins-and-lifecycle', 'Plugins and lifecycle'],
      ['guides/project-structure', 'Project structure'],
      ['guides/classification', 'Classify data'],
      ['guides/browser-security', 'Connect a browser'],
      ['guides/serve-a-frontend', 'Serve a frontend'],
      ['guides/running-a-service', 'Run a service'],
      ['guides/troubleshooting', 'Troubleshoot'],
      ['reference/core', 'Core behavior reference'],
    ],
  ],
  [
    'Logging',
    [
      ['logging/logging', 'Logging overview'],
      ['logging/record-format', 'Record format'],
      ['logging/events', 'Events'],
      ['logging/errors', 'Error disclosure'],
      ['logging/collector', 'Collector ingestion'],
    ],
  ],
  [
    'Authentication',
    [
      ['guides/auth', 'Add authentication'],
      ['guides/auth-obligations', "The application's obligations"],
      ['reference/auth', 'Auth behavior reference'],
    ],
  ],
  [
    'OpenAPI',
    [
      ['guides/openapi', 'Publish an OpenAPI document'],
      ['reference/openapi', 'OpenAPI behavior reference'],
    ],
  ],
  [
    'Data',
    [
      ['guides/data', 'Store data in PostgreSQL or SQLite'],
      ['reference/data', 'Data behavior reference'],
    ],
  ],
  [
    'Concepts',
    [
      ['concepts/scope', 'What skeld does and does not do'],
      ['concepts/request-lifecycle', 'Request lifecycle'],
      ['concepts/security-boundaries', 'Security boundaries'],
      ['security/threat-model', 'Threat model', 'concepts/threat-model'],
    ],
  ],
  [
    'API reference',
    [
      ['api/README', 'API overview'],
      ['api/core/contract', 'Contract'],
      ['api/core/schema', 'Schema'],
      ['api/core/server', 'Server'],
      ['api/core/worker', 'Worker'],
      ['api/core/client', 'Client'],
      ['api/core/http-error', 'HTTP errors'],
      ['api/core/boot-error', 'Boot errors'],
      ['api/core/gate', 'Gate'],
      ['api/core/secret', 'Secret'],
      ['api/core/redact', 'Redact'],
      ['api/core/log', 'Log'],
      ['api/core/redirect', 'Redirect'],
      ['api/core/json-schema', 'JSON Schema'],
      ['api/auth/server', 'Auth server'],
      ['api/auth/policy', 'Policies'],
      ['api/auth/routes', 'Auth routes'],
      ['api/auth/auth-error', 'Auth errors'],
      ['api/auth/store', 'Store'],
      ['api/auth/sqlite', 'SQLite store'],
      ['api/auth/postgres', 'PostgreSQL store'],
      ['api/auth/store-conformance', 'Store conformance'],
      ['api/auth/api-key', 'API keys'],
      ['api/auth/jwt', 'JWT'],
      ['api/auth/oidc', 'OpenID Connect'],
      ['api/auth/password', 'Passwords'],
      ['api/openapi/openapi', 'OpenAPI'],
      ['api/openapi/openapi-error', 'OpenAPI errors'],
      ['api/data/sql', 'SQL queries'],
      ['api/data/postgres', 'PostgreSQL database'],
      ['api/data/sqlite', 'SQLite database'],
      ['api/data/database', 'Database'],
      ['api/data/data-error', 'Data errors'],
      ['api/data/pg-pool', 'Auth pool'],
      ['api/data/limit', 'Rate limits'],
    ],
  ],
] as const;

export const docDefinitions: DocDefinition[] = groups.flatMap(([group, entries]) =>
  entries.map(([path, label, route = path]) => {
    const module = /^api\/(\w+)\//.exec(path)?.[1];
    return {
      source: `docs/${path}.md`,
      url: `/docs/${route.replace(/README$/, '').replace(/\/$/, '')}${route === 'README' ? '' : '/'}`,
      label,
      group,
      ...(module === undefined ? {} : { parent: '/docs/api/', branch: `@skeld/${module}` }),
    };
  }),
);
