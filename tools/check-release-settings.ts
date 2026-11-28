// Does:  Reads the GitHub and npm settings the release relies on and prints each against docs/maintainers/releasing.md.
// Holds: Only GET requests are made and only setting values are printed; no token, email or other secret is output.

import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

type Verdict = 'ok' | 'DIFFERS' | 'unread';

interface Row {
  readonly verdict: Verdict;
  readonly setting: string;
  readonly detail: string;
}

type Read = { readonly value: unknown } | { readonly unread: string };

const repository = 'skeld-dev/skeld';
const rulesetName = 'Protect main';
const requiredCheck = 'Checks';
const guidePattern = 'pnpm/action-setup';
const packages = ['@skeld/core', '@skeld/auth', '@skeld/openapi', '@skeld/data'];
const root = new URL('..', import.meta.url).pathname;
const byHand = [
  'npm: each package has a trusted publisher for skeld-dev/skeld, release.yml and the npm environment (npmjs.com, package settings)',
  'npm: no automation or granular token can publish, including one left from the 0.1.0 bootstrap (npmjs.com, Access Tokens)',
  'npm: each package is set to require two-factor authentication and disallow tokens (npmjs.com, package settings)',
  'npm: two-factor authentication is on for every account that maintains the packages',
  'GitHub: two-factor authentication is on for every account with write access to skeld-dev/skeld',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function field(value: unknown, ...path: readonly string[]): unknown {
  let current = value;
  for (const key of path) {
    current = isRecord(current) ? current[key] : undefined;
  }
  return current;
}

function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

function row(passed: boolean, setting: string, detail: string): Row {
  return { verdict: passed ? 'ok' : 'DIFFERS', setting, detail };
}

function gh(path: string): Read {
  const result = spawnSync('gh', ['api', '--method', 'GET', path], { encoding: 'utf8', maxBuffer: 16 * 2 ** 20 });
  if (result.error !== undefined) {
    return { unread: `gh did not start: ${result.error.message}` };
  }
  if (result.status !== 0) {
    return { unread: `gh api ${path}: ${result.stderr.trim().split('\n')[0] ?? `exit ${String(result.status)}`}` };
  }
  return { value: JSON.parse(result.stdout) };
}

async function registry(name: string): Promise<Read> {
  const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status !== 200) {
    return { unread: `registry answered ${String(response.status)} for ${name}` };
  }
  return { value: await response.json() };
}

// Does:  Runs one read and turns it into rows, or into one unread row naming what could not be read.
function check(setting: string, read: Read, compare: (value: unknown) => readonly Row[]): readonly Row[] {
  return 'unread' in read ? [{ verdict: 'unread', setting, detail: read.unread }] : compare(read.value);
}

function compareRuleset(ruleset: unknown): readonly Row[] {
  const setting = `ruleset "${rulesetName}"`;
  const include = list(field(ruleset, 'conditions', 'ref_name', 'include'));
  const covers = include.some((ref) => ref === '~DEFAULT_BRANCH' || ref === 'refs/heads/main' || ref === '~ALL');
  const bypass = field(ruleset, 'bypass_actors');
  const rules = list(field(ruleset, 'rules'));
  const rule = (type: string): unknown => rules.find((candidate) => field(candidate, 'type') === type);
  const pullRequest = rule('pull_request');
  const statusChecks = rule('required_status_checks');
  const contexts = list(field(statusChecks, 'parameters', 'required_status_checks')).map((c) => field(c, 'context'));
  const strict = field(statusChecks, 'parameters', 'strict_required_status_checks_policy');
  const resolved = field(pullRequest, 'parameters', 'required_review_thread_resolution');
  const forcePushBlocked = rule('non_fast_forward') !== undefined;
  return [
    row(field(ruleset, 'enforcement') === 'active', setting, `enforcement ${String(field(ruleset, 'enforcement'))}`),
    row(covers, setting, `applies to ${include.map(String).join(', ') || 'no branch'}; releasing.md: main`),
    Array.isArray(bypass)
      ? row(bypass.length === 0, setting, `${String(bypass.length)} bypass actors; releasing.md: none`)
      : { verdict: 'unread', setting, detail: 'bypass actors not returned; they need write access to the ruleset' },
    row(pullRequest !== undefined, setting, `pull request ${pullRequest === undefined ? 'not ' : ''}required`),
    row(resolved === true, setting, `resolved conversations required: ${String(resolved)}`),
    row(contexts.includes(requiredCheck), setting, `required status checks: ${contexts.map(String).join(', ')}`),
    row(strict === true, setting, `branch must be up to date: ${String(strict)}`),
    row(forcePushBlocked, setting, `force pushes blocked: ${String(forcePushBlocked)}`),
  ];
}

function compareRulesets(rulesets: unknown): readonly Row[] {
  const found = list(rulesets).find((ruleset) => field(ruleset, 'name') === rulesetName);
  const id = field(found, 'id');
  if (typeof id !== 'number') {
    return [row(false, `ruleset "${rulesetName}"`, 'no repository ruleset has this name')];
  }
  return check(`ruleset "${rulesetName}"`, gh(`repos/${repository}/rulesets/${String(id)}`), compareRuleset);
}

function compareMainRules(rules: unknown): readonly Row[] {
  const types = list(rules).map((rule) => field(rule, 'type'));
  const contexts = list(rules)
    .filter((rule) => field(rule, 'type') === 'required_status_checks')
    .flatMap((rule) => list(field(rule, 'parameters', 'required_status_checks')).map((c) => field(c, 'context')));
  const passed = types.includes('pull_request') && contexts.includes(requiredCheck);
  return [
    row(passed, 'rules active on main', `the release workflow's validate job ${passed ? 'accepts' : 'refuses'} them`),
  ];
}

function compareEnvironment(environment: unknown): readonly Row[] {
  const policy = field(environment, 'deployment_branch_policy');
  const custom = field(policy, 'custom_branch_policies') === true && field(policy, 'protected_branches') === false;
  if (!custom) {
    return [row(false, 'environment npm', `branch policy ${JSON.stringify(policy)}; releasing.md: main only`)];
  }
  return check(
    'environment npm',
    gh(`repos/${repository}/environments/npm/deployment-branch-policies?per_page=100`),
    (policies) => {
      const names = list(field(policies, 'branch_policies')).map(
        (p) => `${String(field(p, 'type'))}:${String(field(p, 'name'))}`,
      );
      return [
        row(
          names.length === 1 && names[0] === 'branch:main',
          'environment npm',
          `deploys from ${names.join(', ') || 'nothing'}; releasing.md: branch:main`,
        ),
      ];
    },
  );
}

function usedActions(): readonly string[] {
  const folder = join(root, '.github/workflows');
  const used = new Set<string>();
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.yml'))) {
    for (const match of readFileSync(join(folder, file), 'utf8').matchAll(/^\s*-?\s*uses:\s*([^@\s]+)@/gm)) {
      if (match[1] !== undefined && !match[1].startsWith('./')) {
        used.add(match[1]);
      }
    }
  }
  return [...used].sort();
}

function matches(pattern: string, action: string): boolean {
  const name = pattern.split('@')[0] ?? pattern;
  const expression = name.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*');
  return new RegExp(`^${expression}$`).test(action);
}

function compareSelectedActions(selected: unknown): readonly Row[] {
  const used = usedActions();
  const patterns = list(field(selected, 'patterns_allowed')).map(String);
  const uncovered = used.filter(
    (action) => !/^(actions|github)\//.test(action) && !patterns.some((pattern) => matches(pattern, action)),
  );
  const extra = patterns.filter((pattern) => !used.some((action) => matches(pattern, action)));
  return [
    row(
      field(selected, 'github_owned_allowed') === true,
      'Actions policy',
      `all GitHub-owned actions allowed: ${String(field(selected, 'github_owned_allowed'))}`,
    ),
    row(
      field(selected, 'verified_allowed') === false,
      'Actions policy',
      `all verified-creator actions allowed: ${String(field(selected, 'verified_allowed'))}`,
    ),
    row(
      uncovered.length === 0,
      'Actions policy',
      `used in workflows but not allowed: ${uncovered.join(', ') || 'none'}`,
    ),
    row(extra.length === 0, 'Actions policy', `allowed but used by no workflow: ${extra.join(', ') || 'none'}`),
    row(
      patterns.length === 1 && patterns[0]?.split('@')[0] === guidePattern,
      'Actions policy',
      `patterns allowed: ${patterns.join(', ') || 'none'}; releasing.md: only ${guidePattern}`,
    ),
  ];
}

function compareActions(permissions: unknown): readonly Row[] {
  const allowed = field(permissions, 'allowed_actions');
  const rows = [
    row(
      allowed === 'selected',
      'Actions policy',
      `allowed actions: ${String(allowed)}; releasing.md: GitHub-created actions plus ${guidePattern}`,
    ),
    row(
      field(permissions, 'sha_pinning_required') === true,
      'Actions policy',
      `full SHA pins required: ${String(field(permissions, 'sha_pinning_required'))}`,
    ),
  ];
  return allowed === 'selected'
    ? [
        ...rows,
        ...check(
          'Actions policy',
          gh(`repos/${repository}/actions/permissions/selected-actions`),
          compareSelectedActions,
        ),
      ]
    : rows;
}

function compareWorkflowPermissions(permissions: unknown): readonly Row[] {
  const level = field(permissions, 'default_workflow_permissions');
  return [row(level === 'read', 'default workflow permissions', `${String(level)}; releasing.md: read`)];
}

function comparePackage(name: string, metadata: unknown): readonly Row[] {
  const latest = field(metadata, 'dist-tags', 'latest');
  const version = field(metadata, 'versions', String(latest));
  const predicate = field(version, 'dist', 'attestations', 'provenance', 'predicateType');
  const publisher = field(version, '_npmUser', 'trustedPublisher', 'id');
  return [
    row(typeof predicate === 'string', `npm ${name}@${String(latest)}`, `provenance: ${String(predicate ?? 'none')}`),
    row(
      publisher === 'github',
      `npm ${name}@${String(latest)}`,
      `published by trusted publisher: ${String(publisher ?? 'none')}`,
    ),
  ];
}

const rows: Row[] = [
  ...check('rulesets', gh(`repos/${repository}/rulesets?per_page=100`), compareRulesets),
  ...check('rules active on main', gh(`repos/${repository}/rules/branches/main?per_page=100`), compareMainRules),
  ...check('environment npm', gh(`repos/${repository}/environments/npm`), compareEnvironment),
  ...check('Actions policy', gh(`repos/${repository}/actions/permissions`), compareActions),
  ...check(
    'default workflow permissions',
    gh(`repos/${repository}/actions/permissions/workflow`),
    compareWorkflowPermissions,
  ),
];
for (const name of packages) {
  // biome-ignore lint/performance/noAwaitInLoops: four small registry reads, printed in package order.
  rows.push(...check(`npm ${name}`, await registry(name), (metadata) => comparePackage(name, metadata)));
}
for (const { verdict, setting, detail } of rows) {
  process.stdout.write(`${verdict.padEnd(8)}${setting}: ${detail}\n`);
}
for (const item of byHand) {
  process.stdout.write(`check by hand  ${item}\n`);
}
const failed = rows.filter((entry) => entry.verdict !== 'ok').length;
process.stdout.write(
  failed === 0
    ? 'Every readable setting matches releasing.md.\n'
    : `${String(failed)} settings differ or could not be read.\n`,
);
process.exitCode = failed === 0 ? 0 : 1;
