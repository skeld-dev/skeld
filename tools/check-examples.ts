// Does:  Runs every example and checks its output, that each service binds loopback, and the data example's refusals.
// Holds: Each server uses a free loopback port and is closed or killed before the check leaves it.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { CSRF_TOKEN_HEADER } from '@skeld/core/gate';

const root = join(import.meta.dirname, '..');
const loopback = '127.0.0.1';

async function checkExample(name: 'hello' | 'logging' | 'service'): Promise<void> {
  const cwd = join(root, 'examples', name);
  const server = spawn(process.execPath, ['--conditions=skeld-source', name === 'hello' ? 'hello.ts' : 'server.ts'], {
    cwd,
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = once(server, 'close');
  const deadline = setTimeout(() => server.kill('SIGKILL'), 30_000);
  const records: Record<string, unknown>[] = [];
  const parseErrors: unknown[] = [];
  let stderr = '';
  server.stderr.setEncoding('utf8').on('data', (chunk: string) => {
    stderr += chunk;
  });
  const output = createInterface({ input: server.stdout });
  const ready = new Promise<{ address: unknown; port: number }>((resolve, reject) => {
    server.once('error', reject);
    server.once('close', () => reject(new Error(`${name} exited before listening: ${stderr}`)));
    output.on('line', (line) => {
      try {
        const record: Record<string, unknown> = JSON.parse(line);
        assert.ok(record !== null && typeof record === 'object' && !Array.isArray(record));
        records.push(record);
        if (record.event_name === 'skeld.server.listening') {
          const port = record['server.port'];
          assert.ok(typeof port === 'number');
          resolve({ address: record['server.address'], port });
        }
      } catch (error) {
        parseErrors.push(error);
        reject(error);
      }
    });
  });
  try {
    const { address, port } = await ready;
    assert.equal(address, loopback, `${name} listens on ${String(address)}, not ${loopback}`);
    const baseUrl = `http://${loopback}:${port}`;
    const client = spawnSync(process.execPath, ['--conditions=skeld-source', 'client.ts'], {
      cwd,
      env: { ...process.env, BASE_URL: baseUrl },
      encoding: 'utf8',
      timeout: 10_000,
    });
    assert.equal(client.status, 0, `${name} client: ${client.stderr}`);
    const expected = {
      hello: ['Hello, Ada!', 'Olá, Ada'],
      logging: ['Accepted: true; request id:', 'Rejected: INVALID_DOCUMENT; request id:'],
      service: ['Created: Read the contract', 'Read: Read the contract; module: tasks', 'Missing: TASK_NOT_FOUND'],
    };
    for (const line of expected[name]) {
      assert.ok(client.stdout.includes(line), client.stdout);
    }

    const path = name === 'hello' ? '/hello' : name === 'logging' ? '/preview' : '/tasks';
    const invalid =
      name === 'hello'
        ? { name: 'Ada', language: 'xx' }
        : name === 'logging'
          ? { email: 'reader@example.test', apiKey: 'demo', document: '{}', extra: true }
          : { title: '' };
    const refused = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(invalid),
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(refused.status, 400);
    const error: unknown = await refused.json();
    assert.ok(typeof error === 'object' && error !== null && 'code' in error && error.code === 'VALIDATION');
    const refusedId = refused.headers.get('x-request-id');
    assert.ok(refusedId);

    if (name === 'service') {
      const statuses = await Promise.all(
        Array.from({ length: 100 }, async () => {
          const response = await fetch(`${baseUrl}/tasks`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ title: 'Capacity example' }),
            signal: AbortSignal.timeout(5000),
          });
          const body: unknown = await response.json();
          if (response.status === 409) {
            assert.ok(typeof body === 'object' && body !== null && 'code' in body && body.code === 'TASK_LIMIT');
          }
          return response.status;
        }),
      );
      assert.equal(statuses.filter((status) => status === 201).length, 99);
      assert.equal(statuses.filter((status) => status === 409).length, 1);
    }

    server.kill('SIGTERM');
    const [code, signal] = await closed;
    assert.equal(signal, null);
    assert.equal(code, 0, stderr);
    assert.equal(stderr, '');
    assert.deepEqual(parseErrors, []);
    assert.ok(records.some((record) => record.event_name === 'skeld.server.closed'));
    const access = records.filter((record) => record.event_name === 'skeld.request.closed');
    if (name === 'hello') {
      assert.equal(access.length, 0);
    } else {
      assert.equal(access.filter((record) => record['skeld.request_id'] === refusedId).length, 1);
      assert.equal(
        records.filter(
          (record) => record['skeld.request_id'] === refusedId && record.event_name === 'skeld.app.message',
        ).length,
        0,
      );
    }
    if (name === 'logging') {
      const text = JSON.stringify(records);
      for (const marker of ['reader@example.test', 'demo-key-only-not-a-credential', 'PRIVATE_DOCUMENT_NOT_JSON']) {
        assert.equal(text.includes(marker), false);
      }
      const previews = records.filter((record) => record.message === 'preview requested');
      assert.equal(previews.length, 2);
      for (const preview of previews) {
        assert.deepEqual(preview.fields, {
          email: '[personal]',
          apiKey: '[secret]',
          input: { email: '[personal]', apiKey: '[secret]', document: '[personal]' },
        });
        const id = preview['skeld.request_id'];
        assert.ok(typeof id === 'string');
        assert.ok(client.stdout.includes(id));
        assert.equal(access.filter((record) => record['skeld.request_id'] === id).length, 1);
      }
      const warning = records.find((record) => record.message === 'document rejected');
      assert.ok(warning);
      assert.deepEqual(warning.fields, { err: { type: 'SyntaxError' } });
    }
    if (name === 'service') {
      assert.deepEqual(records.find((record) => record.message === 'task store cleared')?.fields, { entries: 100 });
      assert.equal(records.filter((record) => record.message === 'task created').length, 100);
    }
    process.stdout.write(`ok ${name}: loopback bind, client, refusal, logs and graceful close\n`);
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill('SIGTERM');
    }
    await closed;
    clearTimeout(deadline);
    output.close();
  }
}

// Does:  Reads one of an example's scripts from its manifest, so the check runs the example's own command.
function scriptArgs(cwd: string, name: string, script: string): string[] {
  const manifest: unknown = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'));
  assert.ok(typeof manifest === 'object' && manifest !== null && 'scripts' in manifest);
  const { scripts } = manifest;
  assert.ok(typeof scripts === 'object' && scripts !== null);
  const command: unknown = Reflect.get(scripts, script);
  assert.ok(typeof command === 'string', `${name}: the manifest has no ${script} script`);
  const [program, ...args] = command.split(' ');
  assert.equal(program, 'node', `${name}: the ${script} script is not a node command: ${command}`);
  return args;
}

// Does:  Runs the auth example's own walkthrough script, which picks its port before start since auth needs its origin.
function checkAuthWalkthrough(): void {
  const cwd = join(root, 'examples', 'auth');
  const openssl = spawnSync('openssl', ['version'], { encoding: 'utf8', timeout: 10_000 });
  assert.equal(openssl.status, 0, 'auth: the walkthrough needs openssl on the PATH for its local certificate');
  // Why: The walkthrough starts an HTTPS provider, two databases and about 90 checks; 120 s allows a loaded host.
  const run = spawnSync(process.execPath, scriptArgs(cwd, 'auth', 'walkthrough'), {
    cwd,
    encoding: 'utf8',
    timeout: 120_000,
  });
  assert.equal(run.signal, null, `auth walkthrough killed by ${run.signal}: ${run.stderr}`);
  assert.equal(run.status, 0, `auth walkthrough: ${run.stdout}${run.stderr}`);
  assert.ok(run.stdout.trimEnd().endsWith('walkthrough passed'), run.stdout);
  const checks = run.stdout.split('\n').filter((line) => line.startsWith('  ok  ')).length;
  process.stdout.write(`ok auth: walkthrough passed, ${checks} checks\n`);
}

// Does:  Runs the data example's walkthrough on SQLite: the caller's PostgreSQL settings never reach it.
function checkDataWalkthrough(): void {
  const cwd = join(root, 'examples', 'data');
  const { DATABASE_URL: _url, DATABASE_CA_FILE: _ca, ...env } = process.env;
  // Why: The walkthrough takes about 1.4 s on the development host; 30 s allows a loaded runner.
  const run = spawnSync(process.execPath, scriptArgs(cwd, 'data', 'walkthrough'), {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 30_000,
  });
  assert.equal(run.signal, null, `data walkthrough killed by ${run.signal}: ${run.stderr}`);
  assert.equal(run.status, 0, `data walkthrough: ${run.stdout}${run.stderr}`);
  assert.ok(run.stdout.startsWith('data example on sqlite\n'), run.stdout);
  assert.ok(run.stdout.trimEnd().endsWith('walkthrough passed'), run.stdout);
  const checks = run.stdout.split('\n').filter((line) => line.startsWith('  ok  ')).length;
  process.stdout.write(`ok data: walkthrough passed on SQLite, ${checks} checks\n`);
}

// Does:  Starts the auth example with its own start script and checks that the service listens on loopback.
async function checkAuthHost(): Promise<void> {
  const cwd = join(root, 'examples', 'auth');
  const { PORT: _port, ...env } = process.env;
  // Why: The start script forks the service, so a stuck run is killed as a process group, not the launcher alone.
  const launcher = spawn(process.execPath, scriptArgs(cwd, 'auth', 'start'), {
    cwd,
    env,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = once(launcher, 'close');
  const killGroup = (): void => {
    try {
      process.kill(-(launcher.pid ?? 0), 'SIGKILL');
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ESRCH')) {
        throw error;
      }
    }
  };
  // Why: Start-up hashes the seeded passwords and starts the HTTPS provider; 60 s allows a loaded host.
  const deadline = setTimeout(killGroup, 60_000);
  let stderr = '';
  launcher.stderr.setEncoding('utf8').on('data', (chunk: string) => {
    stderr += chunk;
  });
  const output = createInterface({ input: launcher.stdout });
  const ready = new Promise<unknown>((resolve, reject) => {
    launcher.once('error', reject);
    launcher.once('close', () => reject(new Error(`auth exited before listening: ${stderr}`)));
    output.on('line', (line) => {
      const record: unknown = JSON.parse(line);
      if (
        typeof record === 'object' &&
        record !== null &&
        Reflect.get(record, 'event_name') === 'skeld.server.listening'
      ) {
        resolve(Reflect.get(record, 'server.address'));
      }
    });
  });
  try {
    const address = await ready;
    assert.equal(address, loopback, `auth listens on ${String(address)}, not ${loopback}`);
    launcher.kill('SIGTERM');
    const [code, signal] = await closed;
    assert.equal(signal, null);
    assert.equal(code, 0, 'auth: the start script did not close cleanly on SIGTERM');
    process.stdout.write('ok auth: the service listens on loopback and closes on SIGTERM\n');
  } finally {
    if (launcher.exitCode === null && launcher.signalCode === null) {
      killGroup();
    }
    await closed;
    clearTimeout(deadline);
    output.close();
  }
}

// Does:  Finds a loopback port with nothing listening on it, so a connection there is refused at once.
async function closedPort(): Promise<number> {
  const probe = createServer().listen(0, loopback);
  await once(probe, 'listening');
  const address = probe.address();
  assert.ok(address !== null && typeof address === 'object');
  probe.close();
  await once(probe, 'close');
  return address.port;
}

// Does:  Checks data: a failed migration prints codes alone, an unmigrated file stops the service, it binds loopback.
async function checkDataRefusals(): Promise<void> {
  const cwd = join(root, 'examples', 'data');
  const { DATABASE_URL: _url, DATABASE_CA_FILE: _ca, ...env } = process.env;
  const password = 'migrate-check-password-not-a-credential';
  const databaseUrl = `postgres://skeld:${password}@${loopback}:${await closedPort()}/bank`;
  const migrated = spawnSync(process.execPath, scriptArgs(cwd, 'data', 'migrate'), {
    cwd,
    env: { ...env, DATABASE_URL: databaseUrl },
    encoding: 'utf8',
    timeout: 30_000,
  });
  assert.equal(migrated.signal, null, `data migrate killed by ${migrated.signal}`);
  assert.equal(migrated.status, 1, `data migrate exited ${migrated.status} on an unreachable database`);
  // Why: Only letters, digits and underscores, so no URL, host, path or message can be in the line.
  assert.match(migrated.stderr, /^migrate failed:( [A-Za-z0-9_]+)+\n$/);
  assert.equal(migrated.stdout.includes(password), false, 'data migrate: the database password reached stdout');

  const dir = mkdtempSync(join(tmpdir(), 'skeld-data-check-'));
  const program = [
    "const { BootError } = await import('@skeld/core/boot-error');",
    "const { startExample } = await import('./app.ts');",
    "const { migrate } = await import('./migration.ts');",
    'const logSink = () => {};',
    'try {',
    `  await startExample({ port: 0, sqlitePath: ${JSON.stringify(join(dir, 'unmigrated.db'))}, logSink });`,
    "  process.stdout.write('unmigrated: listening\\n');",
    '} catch (error) {',
    "  process.stdout.write('unmigrated: ' + (error instanceof BootError ? error.code : 'not a BootError') + '\\n');",
    '}',
    `const sqlitePath = ${JSON.stringify(join(dir, 'bank.db'))};`,
    'await migrate({ sqlitePath, logSink });',
    'const example = await startExample({ port: 0, sqlitePath, logSink });',
    "process.stdout.write('host: ' + new URL(example.url).hostname + '\\n');",
    'await example.close();',
  ].join('\n');
  try {
    const run = spawnSync(process.execPath, ['--conditions=skeld-source', '--input-type=module', '--eval', program], {
      cwd,
      env,
      encoding: 'utf8',
      timeout: 30_000,
    });
    assert.equal(run.signal, null, `data service check killed by ${run.signal}: ${run.stderr}`);
    assert.equal(run.status, 0, `data service check: ${run.stderr}`);
    assert.deepEqual(run.stdout.split('\n'), ['unmigrated: PLUGIN_FAILED', `host: ${loopback}`, '']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  process.stdout.write('ok data: failed migration prints codes only, unmigrated file refused, loopback bind\n');
}

// Does:  Runs the OpenAPI example's generation script and checks its session, CSRF and API-key alternatives.
function checkOpenApi(): void {
  const cwd = join(root, 'examples', 'openapi');
  const run = spawnSync(process.execPath, ['--conditions=skeld-source', 'generate.ts'], {
    cwd,
    encoding: 'utf8',
    timeout: 10_000,
  });
  assert.equal(run.status, 0, `openapi: ${run.stderr}`);
  const document: unknown = JSON.parse(run.stdout);
  assert.ok(typeof document === 'object' && document !== null);
  assert.equal(Reflect.get(document, 'openapi'), '3.1.2');
  const components: unknown = Reflect.get(document, 'components');
  assert.ok(typeof components === 'object' && components !== null);
  assert.deepEqual(Reflect.get(components, 'securitySchemes'), {
    apiKey: { type: 'http', scheme: 'bearer', description: 'An API key issued by the service.' },
    csrf: { type: 'apiKey', in: 'header', name: CSRF_TOKEN_HEADER },
    session: { type: 'apiKey', in: 'cookie', name: '__Host-notes' },
  });
  const paths: unknown = Reflect.get(document, 'paths');
  assert.ok(typeof paths === 'object' && paths !== null);
  const note: unknown = Reflect.get(paths, '/notes/{id}');
  assert.ok(typeof note === 'object' && note !== null);
  const security = (method: string): unknown => {
    const operation: unknown = Reflect.get(note, method);
    assert.ok(typeof operation === 'object' && operation !== null);
    return Reflect.get(operation, 'security');
  };
  assert.deepEqual(security('get'), [{ session: [] }, { apiKey: [] }]);
  assert.deepEqual(security('put'), [{ csrf: [], session: [] }, { apiKey: [] }]);
  const diagnostics = run.stderr.split('\n').filter((line) => line !== '').length;
  process.stdout.write(`ok openapi: document generated, ${diagnostics} diagnostics\n`);
}

await checkExample('hello');
await checkExample('logging');
await checkExample('service');
checkAuthWalkthrough();
checkDataWalkthrough();
await checkAuthHost();
await checkDataRefusals();
checkOpenApi();
