# Logging

New to the framework? Start with [the documentation home](../README.md). To learn classification by running a request, use the [classification guide](../guides/classification.md) and [logging example](../../examples/logging/README.md).

A skeld server writes structured records as JSON lines to stdout, or hands them to a `sink` you give it. The engine writes its own records about the server and its requests, and handlers, hooks and plugins get a logger. Every request the engine answers carries a request id in its `x-request-id` response header.

- The line format and its OpenTelemetry mapping are in [record-format.md](record-format.md).
- Every event the engine writes is listed in [events.md](events.md).
- How errors are written, and the three error options, are in [errors.md](errors.md).

## With no options

`createServer()` or `createWorker()` with no `log` option writes:

- `skeld.server.listening` and `skeld.server.closed`, or on a worker `skeld.worker.started` and `skeld.worker.closed`;
- the engine's error records, `skeld.request.error` and `skeld.hook.error`;
- the `security` refusals at `warn`: bytes that do not parse as HTTP and `CONNECT`, framing, path, parameter length, body limit, body depth, forbidden key, cross-site and preflight;
- `skeld.log.dropped`, `skeld.log.suppressed` and `skeld.config.public_origin` when they occur;
- every author call at `info` and above.

It does not write the access record, the `info` refusals (request timeout, validation, not found, media type, invalid JSON), inbound correlation headers, the client's address, or any error text beyond a recognised class name and code.

`log: false` writes no record and makes no sink call; every logger method returns at once and `logStats()` returns zeros. Request ids and the `x-request-id` header stay.

## Options

The `log` option of `createServer` is a `LogOptions` object (from `@skeld/core/log`) or `false`. An unknown key, or a value of the wrong type, throws BootError `INVALID_OPTION` from `createServer`.

| Option                | Type                        | Default      | Effect                                                                                 |
| --------------------- | --------------------------- | ------------ | -------------------------------------------------------------------------------------- |
| `access`              | `boolean`                   | `false`      | one `skeld.request.closed` record per request when its response closes                 |
| `thresholds.boot`     | `Severity`                  | `'info'`     | lowest severity written for server records                                             |
| `thresholds.app`      | `Severity`                  | `'info'`     | lowest severity written for author records and the engine's error records              |
| `thresholds.security` | `Severity`                  | `'warn'`     | lowest severity written for refusals                                                   |
| `correlation`         | `boolean`                   | `false`      | reads `x-request-id` and `traceparent` from requests and writes them when well formed  |
| `clientAddress`       | `boolean`                   | `false`      | writes `client.address` on engine request records                                      |
| `errorIdentifiers`    | `boolean`                   | `false`      | writes an error's unlisted class name and code                                         |
| `errorText`           | `boolean`                   | `false`      | writes an error's message and its cause's message                                      |
| `errorFrames`         | `boolean`                   | `false`      | writes an error's stack frames; runs the process's stack formatter during the log call |
| `sink`                | `LogSink`                   | none: stdout | receives the records instead of stdout                                                 |
| `flushTimeoutMs`      | integer, 1 to 2,147,483,647 | `1000`       | how long `close()`, or a process that runs out of work, waits for queued records       |

`Severity` is `'debug' | 'info' | 'warn' | 'error' | 'fatal'`. `fatal` is a severity only: it does not stop the process.

```ts
import { createServer } from '@skeld/core/server';

const server = createServer({ log: { access: true, thresholds: { security: 'info' } } });
server.log.info('cache warmed', { entries: 1200 });
```

## Loggers

| Where                                                       | Logger                                                  | Request id                                                 |
| ----------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------- |
| `server.log`, and `log` on every plugin's scope             | the server's logger, usable from `createServer` on      | none                                                       |
| `request.log` in a handler, `log` on the five hook contexts | one logger per request, shared by its hooks and handler | the request's id and, with `correlation`, its trace fields |

`request.requestId` and `requestId` on the hook contexts hold the local id, a version 4 UUID. Application code cannot set the `x-request-id` header: it is reserved like the other headers the engine owns, so naming it in a reply is a compile error, and at run time the response is the fixed 500.

A logger has one method per severity, each `(message: string, fields?: LogFields) => void`. It never throws, before `listen` and after `close()` included. A call below the `app` threshold reads nothing of its fields. A call made before `listen` is written like any other, so `server.log` works from `createServer` on. After `close()` was called, a call's record is not written: it is counted as dropped with reason `shutdown`.

A field value is a string, number, boolean, `bigint`, `null`, `undefined`, a `Secret`, a `Classified` or an `Error`. Any other object, or an array, does not compile; at run time it is written `[unclassified]`. How each value is written is in [record-format.md](record-format.md#field-values).

## The redaction boundary

The logger writes what you pass it. A field value is written as given unless it is a `Secret` or a `Classified`, and the fields object is written as given unless it is one of the request's validated parts. The schema's `secret` and `personal` marks apply only to a value the logger can see a schema for; `public`, like no class, writes the value in full.

```ts
import { defineContract } from '@skeld/core/contract';
import * as t from '@skeld/core/schema';
import { createServer } from '@skeld/core/server';

const contract = defineContract({
  signup: {
    method: 'POST',
    path: '/signup',
    body: t.object({
      email: t.string({ maxLength: 254, sensitivity: 'personal' }),
      plan: t.union([t.literal('free'), t.literal('pro')]),
    }),
    responses: { 200: t.object({ ok: t.boolean() }) },
  },
});

const server = createServer();
server.routes(contract, {
  signup: (request) => {
    request.log.info('signup', { email: request.classified('body', 'email'), plan: request.body.plan });
    request.log.info('signup', { email: request.body.email });
    request.log.info('signup', request.body);
    request.log.info('signup', { ...request.body });
    return { status: 200, body: { ok: true } };
  },
});
```

For a body of `{"email":"ada@example.com","plan":"pro"}`:

| Call                                         | `fields` written                                                |
| -------------------------------------------- | --------------------------------------------------------------- |
| `email: request.classified('body', 'email')` | `{"email":"[personal]","plan":"pro"}`                           |
| `email: request.body.email`                  | `{"email":"ada@example.com"}`: the address in full              |
| `request.body`                               | `{"email":"[personal]","plan":"pro"}`                           |
| `{ ...request.body }`                        | `{"email":"ada@example.com","plan":"pro"}`: the address in full |

The second and fourth calls are disclosure paths. Passing a request value directly as a field writes it as it is; the route's schema is not consulted.

The third call passes a whole validated part as the fields: `request.params`, `request.query`, `request.headers`, `request.cookies` or `request.body`, exactly as the request holds it. The logger recognises that object and writes it under the route's schema, as `request.classified('body')` would: declared keys only, `personal` values as `[personal]`, `secret` values as `[secret]`. Each key of an object or record part becomes one field, at most 32 of them. A part whose schema is not a plain object or record, such as a union or a part marked as a whole, is written as one field named after the part, for example `{"body":"[personal]"}`.

The logger recognises the part object itself, not its contents. Anything made from it is written as given, with no schema:

- a copy, such as `{ ...request.body }` or `Object.assign({}, request.body)`;
- a nested object or an array taken from a part, such as `request.body.address`;
- a part of a route that declares no schema for it (`request.headers` without a `headers` schema is the raw headers);
- the handler's reply body, or any object your own code builds.

For these, pass the value through `request.classified(part, key)` or `classified(schema, value)`.

A record's keys are written in full unless its key schema is `personal`: `t.record(t.string({ maxLength: 254, sensitivity: 'personal' }), t.integer(), { maxProperties: 50 })`. Each key is then written as `[personal]` followed by its position among the record's keys, `{"[personal]#1":3,"[personal]#2":5}`, so the count and shape of the record survive and no part of a key's text is written. The same holds for a whole record part, for `redact` and for the `details` of a 400. A personal key counts as a class of everything above it: a union holding such a record, given a value that matches no member, is written `[personal]`, as it would be for a personal value. A record marked `personal` or `secret` as a whole is still written as one marker.

A string marked `sensitivity: 'public'` is written in full, exactly as one with no class. The class says that this was decided rather than forgotten, and the server option `requireSensitivity: true` makes `listen` refuse every string in a route's parts and responses that states none; see [classify data](../guides/classification.md#require-a-class-on-every-string).

`request.classified(part, key)` pairs a part of the request (`'params'`, `'query'`, `'headers'`, `'cookies'` or `'body'`), or one key of it, with the route's own schema. For a value that is not part of a request, `classified` from `@skeld/core/log` pairs any value with a schema you give:

```ts
import { classified } from '@skeld/core/log';
import * as t from '@skeld/core/schema';
import { createServer } from '@skeld/core/server';

const User = t.object({
  id: t.string({ maxLength: 36 }),
  email: t.string({ maxLength: 254, sensitivity: 'personal' }),
});

const server = createServer();
server.log.warn('quota', { user: classified(User, { id: 'u-17', email: 'ada@example.com' }) });
```

The projection is taken inside the log call, so a call below its threshold walks nothing.

## Errors as fields

A caught value is `unknown`. Narrow it with `instanceof Error` before passing it as a field:

```ts
import { createServer } from '@skeld/core/server';

const server = createServer();

async function charge(): Promise<void> {
  throw new RangeError('amount out of range');
}

try {
  await charge();
} catch (err) {
  if (err instanceof Error) {
    server.log.warn('charge failed', { err, attempt: 2 });
  }
}
```

With no option, the field is written `{"type":"RangeError"}`: the nearest listed class and, when it has one, a listed code. [errors.md](errors.md) gives the lists and what each error option adds.

`instanceof Error` misses an error from another realm, such as one made in a `node:vm` context: that value is not narrowed, and the example above does not log it. For such errors, use `Error.isError`, which needs its TypeScript library declaration and a runtime that supports it. Do not cast an unchecked value to `Error`: the compiler accepts any object with a `name` and a `message` as an `Error`, while at run time only `Error.isError` decides how a field is read.

## Where records go

Records go to fd 1, written directly; the logger never reads `process.stdout` or `process.stderr`. With `sink`, each server's records go to its sink instead.

A `LogSink` receives a frozen array of finished lines, each without its newline, at most 65,536 bytes per call. It is called from its own task, never on a request's stack, and the next call waits for the last to settle. A sink that throws or rejects loses that batch, counted as `sink_failed`; the next batch is tried. A sink has no timeout.

```ts
import { appendFile } from 'node:fs/promises';
import { createServer } from '@skeld/core/server';

const server = createServer({
  log: {
    sink: async (records) => {
      await appendFile('app.log', `${records.join('\n')}\n`);
    },
  },
});
server.log.info('started');
```

A log call made inside the sink only queues its record.

## Isolation from requests

On Linux, writing records never blocks the event loop and a failing destination does not change any response: while stdout's reader is stalled or has exited, or a sink throws, rejects, never settles or logs, requests are answered with their normal status, and records past the queue are dropped and counted. On Linux this holds with fd 1 a file, a pipe (read, stalled or closed) or a terminal, blocking or not. It is not stated for other platforms.

Two exceptions:

- **A synchronous sink.** A sink runs on the event loop. Synchronous work inside it blocks every request for as long as it runs; neither a promise nor a `try`/`catch` can isolate it. Keep a sink's work asynchronous and short.
- **`errorFrames`.** Enabling errorFrames permits application stack-formatting code to execute synchronously during logging. skeld catches formatter exceptions and omits frames for non-string results, but cannot bound execution time or undo side effects. Frame limits bound the output, not the work required to obtain it.

## Queue, flush and shutdown

- Each server, and each worker, has a queue of at most 1 MiB, counting both waiting bytes and bytes handed to a write or sink call. A record that would pass the cap is dropped as `queue_full`. Once 768 KiB are held, a record below `warn` is dropped as `reserve`. The one exception is `skeld.server.closed`, or `skeld.worker.closed` on a worker, written at `info`, which may use the reserve so its drop totals survive an overload; the 1 MiB cap still applies to it, and when the queue is full or the write or sink fails it is lost like any other record.
- Queued records are written in batches of whole lines, at most 64 KiB. A queued record never waits for a later request: a timer starts the next batch, 5 ms after a record is queued in this release; that delay is an implementation value, not a guarantee.
- One write to fd 1 is active per process, not per server. Servers in one process take turns, one batch each. A write that fails with any error but `EAGAIN` loses its batch, counted as `write_failed`; the next batch is tried. On `EAGAIN` the same batch is tried again after 10 ms, without limit.
- `close()` closes connections, runs disposers, writes `skeld.server.closed` (a worker's `close()` has no connections and writes `skeld.worker.closed`) and pending suppression summaries, then waits for the queue to empty, for at most `flushTimeoutMs`. At the deadline, records still queued are dropped as `shutdown` and `close()` resolves. A batch already handed over stays in flight: the deadline cancels nothing and bounds what `close()` waits for, not the write or the process's exit. `close()` never rejects for a log reason.
- A process that ends without `close()` still writes the records it queued. When the event loop has nothing left to run, each log holding records waits for them as `close()` does, for at most `flushTimeoutMs`, and the process then ends by itself. The process can therefore end up to `flushTimeoutMs` later than it would without queued records. A failed write or sink call is counted as it is under `close()`, and records still queued at the deadline are dropped as `shutdown`. The log keeps accepting records while it waits, but records that keep arriving, such as from a sink that logs on every call, do not extend the wait. Node.js emits `beforeExit` again after the wait, so a `beforeExit` listener of your own runs a second time when records were queued. A record that listener writes is written when the log already held records or when the listener also starts asynchronous work; otherwise the process ends before it is written. If stdout is a pipe that is full because its reader has stopped reading, a process that never calls `close()` does not end until the reader reads or closes the pipe, as after `close()`.
- Nothing is written when the process ends through `process.exit()`, an uncaught exception or a signal it does not handle. Node.js runs no asynchronous work on those paths, so queued records are lost and no count records them. Call `close()` before you end the process.
- While one write is still active, no other server of the process writes to stdout. Its records wait in its own queue, under its own cap, until that write settles.

## Stats

`server.logStats()` returns this server's counts as a `LogStats`. It never throws, works before and after `close()`, and returns zeros under `log: false`.

| Field                       | Counts                                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `created`                   | records past their threshold and suppression                                                                   |
| `written`                   | records whose write or sink call completed without error; nothing is known of a reader                         |
| `queued`, `queuedBytes`     | records and bytes waiting in the queue                                                                         |
| `inFlight`, `inFlightBytes` | records and bytes handed to a write or sink call that has not settled                                          |
| `pendingMs`                 | age of the process's active stdout write, whichever server owns it, or of this server's sink call; 0 when none |
| `suppressed`                | records refused by suppression; they were never created                                                        |
| `dropped`                   | records dropped, by reason: `queue_full`, `reserve`, `write_failed`, `sink_failed`, `shutdown`                 |

At every call, `created` equals `written + queued + inFlight` plus every dropped count. A batch that settles after `close()` resolved moves once, to `written`, `write_failed` or `sink_failed`, never to `shutdown`.

```ts
import { createServer } from '@skeld/core/server';

const server = createServer();
await server.listen({ port: 0, host: '127.0.0.1' });
await server.close();

const stats = server.logStats();
process.stderr.write(`dropped at shutdown: ${stats.dropped.shutdown}, in flight: ${stats.inFlight}\n`);
```

## Limits

| Limit                                                                                    | Value                              |
| ---------------------------------------------------------------------------------------- | ---------------------------------- |
| one record                                                                               | 8,192 bytes of UTF-8               |
| message, a string field, an error's message or cause                                     | 1,024 UTF-16 units                 |
| a field name                                                                             | 64 units                           |
| fields per call                                                                          | 32                                 |
| nodes of one `Classified` value                                                          | 256                                |
| errors read per record                                                                   | 2                                  |
| stack frames per error, and units per frame                                              | 10, 256                            |
| an unlisted class name or code                                                           | 128 units                          |
| prototypes walked per error                                                              | 16                                 |
| queue per server or worker; the part reserved for `warn` and above and the closed record | 1 MiB; the last 256 KiB            |
| one batch                                                                                | 64 KiB                             |
| records per event and route in one suppression window                                    | 20 per 10 s                        |
| retry after `EAGAIN`                                                                     | 10 ms                              |
| `close()` flush deadline, and the wait when a process runs out of work                   | `flushTimeoutMs`, default 1,000 ms |

## Accepted risks

- **Shared stdout.** Valid JSON serialization does not guarantee intact lines when uncoordinated writers share the pipe. Reserve stdout for structured logs and send incidental output to stderr. skeld's writer coordination covers its own writes.
- **Hung sink.** Delivery stops for that server's sink until the pending call settles; a permanently pending call requires a restart under this design. Queue limits and drop accounting remain active. `logStats()` needs an independent monitoring path: the broken sink cannot report its own failure reliably.
- **Final record.** `skeld.server.closed`, and a worker's `skeld.worker.closed`, contain a snapshot before flushing, not final delivery totals. Post-close statistics distinguish known discarded records (`dropped.shutdown`) from still-uncertain in-flight delivery (`inFlight`).
