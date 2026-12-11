# Run a service

skeld's server runs on `node:http` and requires Node 26.12 or later. This repository pins its development version in [`.nvmrc`](../../.nvmrc). The server compiles validators and serializers at `listen()`, so a runtime that prohibits code generation from strings cannot start it.

A documentation website hosted on a Cloudflare Worker would be a separate application. It would not make the skeld server compatible with the Workers runtime.

## Set the network boundary deliberately

`listen()` defaults to loopback. Set an explicit host when a container network or another machine must reach the process, and configure the network so only intended callers or proxies can reach it.

Behind a reverse proxy, these settings answer different questions:

| Setting                  | Question it answers                                                |
| ------------------------ | ------------------------------------------------------------------ |
| `listen({ host, port })` | Where does this process accept connections?                        |
| `publicOrigin`           | Which public origin does the browser use for this service?         |
| `trustProxy`             | Which peer addresses may supply a forwarded client-address chain?  |
| `cors` and `csrf`        | Which browser origins receive grants or pass the cross-site check? |

Without `trustProxy`, `request.clientAddress` is the socket peer. With trusted peers, skeld walks `X-Forwarded-For` from right to left and stops at the first untrusted address. Trust only your actual proxy addresses or ranges and control direct access to the origin. A forwarded address is still not user identity. See [the exact walk and refusal rules](../../docs/reference/core.md#timeouts-client-address-and-headers).

## Budget time at each layer

| Option                 | Default    | Scope                                                            |
| ---------------------- | ---------- | ---------------------------------------------------------------- |
| `headersTimeout`       | 60,000 ms  | Node receiving request headers                                   |
| `requestTimeout`       | 300,000 ms | Node receiving the request                                       |
| `sendTimeoutMs`        | 60,000 ms  | A client that stops reading a response                           |
| `handlerTimeoutMs`     | 30,000 ms  | Route match through hooks, body read, handler, and response work |
| `pluginTimeoutMs`      | 10,000 ms  | A plugin's startup work                                          |
| `closeTimeoutMs`       | 10,000 ms  | HTTP shutdown/draining                                           |
| `pluginCloseTimeoutMs` | 10,000 ms  | Each registered resource disposer                                |
| `log.flushTimeoutMs`   | 1,000 ms   | Final log flush                                                  |

`requestTimeout` and `headersTimeout` take 1 to 2,147,483,647 ms, and `headersTimeout` may not exceed `requestTimeout`; `keepAliveTimeout` (default 72,000 ms) takes 1 to 2,147,482,647 ms. A value outside its range stops the start with `BootError` `INVALID_OPTION`.

`maxConnections` (default 10,000) caps the connections open at once; one more is closed on accept. A proxy in front needs at most its pool, so raise the cap only for a process that many clients reach directly.

These are distinct budgets, not interchangeable names for one deadline. A handler timeout returns HTTP 503 `TIMEOUT`, aborts the request signal, and discards a later result. Pass the signal to downstream work that supports cancellation. It cannot interrupt blocking JavaScript or roll back a completed side effect.

Choose downstream, service, and proxy timeouts together so the application has time to finish or report a failure before an outer layer gives up. Include cleanup callbacks when setting the process supervisor's termination grace period: each has its own deadline, so total cleanup can exceed one `pluginCloseTimeoutMs` interval.

## Expect one request at a time per connection

A client may send several requests on one keep-alive connection without waiting for each answer. skeld answers them in the order they arrived and starts each handler only after the response before it has finished, so one connection never runs two handlers at once. A client that sends requests this way waits for the sum of their handler times.

A response with `connection: close` is the last one on its connection, whether the client asked for it or the server sent it after a refusal, a handler timeout or during shutdown. Requests sent behind it are not processed and get no answer; the client resends them on a new connection.

When bytes behind a request cannot be read as HTTP, the requests received before them are still answered in order, up to any response with `connection: close`, after which nothing more is sent. If none of those responses closed the connection, the client then gets `HTTP/1.1 400 Bad Request` with `Connection: close` and no body, and the connection closes. Headers over `maxHeaderSize` get 431 and headers slower than `headersTimeout` get 408 the same way. A request is timed from its first byte, but when that time runs out while the rest of a pipelined request waits unread for earlier requests to finish, it is timed again from when skeld resumes reading it. An HTTP/1.1 request without a `Host` header gets the standard 400 `BAD_REQUEST` error body.

## Decide which records you need

Default logging writes boot, engine errors, and security refusals, plus author records at enabled levels. Enable `log: { access: true }` when each covered request needs a terminal access record. Keep incidental console output off the same stdout pipe if a collector expects intact JSON lines.

Monitor `server.logStats()` through a path that does not depend on a working log destination. The queue is bounded and records can be dropped. A sink that never settles stops its own delivery; a successful write says nothing about whether an external collector retained the data. See [logging guarantees and risks](../logging/logging.md).

Error text, stack frames, custom error identifiers, client addresses, and inbound correlation each have disclosure implications. Enable only the fields your operation needs; [the error reference](../logging/errors.md) explains the defaults and opt-ins.

## Shut down through the server

The runnable examples handle SIGINT and SIGTERM and await `server.close()`. Follow that lifecycle instead of calling `process.exit()` as the first step: the server needs an opportunity to drain HTTP work, release plugin resources, and flush logs. A response still being prepared when `close()` starts is sent with `connection: close`, so a request waiting behind it on the same connection is not started.

`close()` can reject when resource cleanup fails. Make that failure visible to the process supervisor. Do not assume the final `skeld.server.closed` record proves every log was delivered: it is a snapshot before the last flush. Post-close statistics distinguish queued drops from still-pending delivery.

## Run a process with no listener

A migration script, a queue consumer or a scheduled job can run the service's plugins and gate without serving requests: `createWorker` from `@skeld/core/worker` boots them and opens no listener. The [worker reference](../reference/core.md#workers-plugins-without-a-listener) gives its members, the order of `start` and its refusals.

Shut down through `worker.close()`. It aborts the worker's signal, runs every `onClose` callback, writes `skeld.worker.closed` and flushes the log. A script that finishes its work calls `close()` in a `finally` block. The framework adds no signal handler: a long-running worker wires SIGTERM and SIGINT to `worker.close()` itself, or a SIGTERM ends the process without running any `onClose` callback.

A script that ends without `close()` runs no `onClose` callback and writes no `skeld.worker.closed`, but the records it already queued, such as `skeld.worker.started`, are still written: when nothing is left to run, the log waits for them for at most `log.flushTimeoutMs`, then the process exits. That wait can end the process up to `log.flushTimeoutMs` later, and a `beforeExit` listener of your own runs a second time after it. A script that ends with `process.exit()`, an uncaught exception or an unhandled signal loses its queued records. See [queue, flush and shutdown](../logging/logging.md#queue-flush-and-shutdown).

The framework itself opens no listening socket for a worker. That promise covers only what the framework does:

- A plugin can open a socket of its own; read what each plugin you register does.
- Node's inspector starts listening on `127.0.0.1:9229` when the process receives SIGUSR1. Start the worker with `node --disable-sigusr1` to keep it closed.

Deny inbound traffic to a worker at the platform as well: publish no port from its container, and give it no inbound firewall or security-group rule.

## Keep application obligations visible

Before exposing a service, implement its authentication, authorization, durable storage rules, and any abuse controls it needs. [Add authentication](auth.md) covers what `@skeld/auth` supplies and what it leaves to the application. Verify origin and proxy behavior through the real deployment path, not only on loopback. Configure TLS and secret storage in that environment.

The hello, logging and service examples intentionally omit identity and persistent storage; `examples/auth` adds identity with temporary local stores. Passing their checks establishes that the examples work; it does not establish production readiness for your application. The [security boundary guide](../concepts/security-boundaries.md) separates framework behavior from those obligations.

**Next:** [troubleshoot a specific symptom](troubleshooting.md). Reference: [server options](../api/core/server.md).
