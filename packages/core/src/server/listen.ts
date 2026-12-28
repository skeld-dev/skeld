// Does:  Creates the node:http server with every limit written out, and wraps its listen and close.
// Holds: Every node:http and socket bound is written here; close resolves after every accepted socket has closed.

import { createServer, type IncomingMessage, type RequestListener } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { getSystemErrorMessage } from 'node:util';
import { end, event, listening, start, track } from '#diag';
import type { ServerLog } from '../log/shapes.ts';
import { BootError } from './boot-error.ts';
import { admitRequest, answerParserFault, type ConnectionServer, type Dispatch, refuseConnect } from './connection.ts';
import { KEEP_ALIVE_TIMEOUT_BUFFER_MS } from './options.ts';
import { buildParserTable } from './parser-reply.ts';
import type { HttpServerHandle, ListeningAddress, ResolvedServerOptions } from './types.ts';

const CHECKS_PER_HEADERS_TIMEOUT = 10;
const MIN_CHECKING_INTERVAL_MS = 1_000;
const MAX_CHECKING_INTERVAL_MS = 30_000;
// Why: Node's defaults, written so an upgrade of Node cannot move them unseen.
const MAX_HEADERS_COUNT = 1000;

// Does:  Returns how often Node checks the request timeouts: a tenth of headersTimeout, from one to thirty seconds.
// Holds: A stalled request is answered within one interval of its timeout.
function connectionsCheckingInterval(headersTimeout: number): number {
  return Math.min(
    MAX_CHECKING_INTERVAL_MS,
    Math.max(MIN_CHECKING_INTERVAL_MS, Math.floor(headersTimeout / CHECKS_PER_HEADERS_TIMEOUT)),
  );
}

function hostPort(host: string, port: number): string {
  // Why: An IPv6 literal needs brackets before a port.
  return host.includes(':') ? `[${host}]:${port}` : `${host}:${port}`;
}

function listenFailure(host: string, port: number, error: NodeJS.ErrnoException): BootError {
  const reason =
    error.code !== undefined && error.errno !== undefined
      ? `${error.code} (${getSystemErrorMessage(error.errno)})`
      : error.message;
  return new BootError('LISTEN_FAILED', `Cannot listen on ${hostPort(host, port)}: ${reason}`, null, null, {
    cause: error,
  });
}

function toListeningAddress(address: AddressInfo): ListeningAddress {
  return {
    host: address.address,
    port: address.port,
    url: `http://${hostPort(address.address, address.port)}`,
  };
}

// Does:  Answers a socket timeout mid-response: closes the connection only if bytes wait that the peer is not taking.
// Holds: A socket with nothing left to write stays open, so a handler still working is cut only by its own deadline.
function closeIfStalled(socket: Socket): void {
  if (socket.writableLength > 0) {
    socket.destroy();
  }
}

export function createHttpServer(
  options: ResolvedServerOptions,
  log: ServerLog,
  onRequest: Dispatch,
): HttpServerHandle {
  const { sendTimeoutMs } = options;
  const connections: ConnectionServer = {
    dispatch: (request, response) => {
      // Why: Node refreshes this timer on every read and on every write that progresses, so only a stall expires it.
      request.socket.setTimeout(sendTimeoutMs);
      // Why: A response listener replaces Node's destroy on timeout, which would cut a handler that outlasts the timer.
      response.on('timeout', closeIfStalled);
      return onRequest(request, response);
    },
    headersTimeout: options.headersTimeout,
    table: buildParserTable(options.securityHeaders),
    log,
  };
  const admit: RequestListener = (request, response) => admitRequest(request, response, connections);
  const server = createServer(
    {
      requestTimeout: options.requestTimeout,
      headersTimeout: options.headersTimeout,
      connectionsCheckingInterval: connectionsCheckingInterval(options.headersTimeout),
      keepAliveTimeout: options.keepAliveTimeout,
      keepAliveTimeoutBuffer: KEEP_ALIVE_TIMEOUT_BUFFER_MS,
      maxHeaderSize: options.maxHeaderSize,
      insecureHTTPParser: false,
      // Why: Node would answer a missing Host ahead of responses still owed; the framing check answers it in turn.
      requireHostHeader: false,
    },
    admit,
  );
  // Why: Node answers an unmet expectation with a bare 417, and 100-continue with a 100 before the request is weighed.
  server.on('checkExpectation', admit);
  server.on('checkContinue', admit);
  // Why: Node's own reply to a parser fault would go out ahead of a response still owed (RFC 9112 section 9.3.2).
  server.on('clientError', (error, socket) => answerParserFault(error, socket, connections));
  // Why: closeAllConnections skips a CONNECT socket, whose parser Node freed, and does not tell when sockets close.
  const sockets = new Set<Socket>();
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  server.on('connect', (request: IncomingMessage) => {
    const { socket } = request;
    // Why: Node takes its own error and timeout listeners off a CONNECT socket, so a reset would go uncaught.
    socket.on('error', () => socket.destroy());
    socket.on('timeout', () => closeIfStalled(socket));
    refuseConnect(request, connections);
  });
  // Why: The socket timer is armed per request, so a connection awaiting its headers is left to headersTimeout.
  server.timeout = 0;
  server.maxConnections = options.maxConnections;
  server.maxHeadersCount = MAX_HEADERS_COUNT;
  // Why: A request count bounds nothing the timeouts do not, and Node answers a request past the cap with its own 503.
  server.maxRequestsPerSocket = 0;
  return {
    listen(host, port, signal) {
      const { promise, resolve, reject } = Promise.withResolvers<ListeningAddress>();
      const span = start('boot.listen');
      let settled = false;
      const finish = (): boolean => {
        if (settled) {
          return false;
        }
        settled = true;
        end(span);
        server.off('error', onError);
        signal.removeEventListener('abort', onAbort);
        return true;
      };
      const onError = (error: NodeJS.ErrnoException): void => {
        if (finish()) {
          reject(listenFailure(host, port, error));
        }
      };
      const onAbort = (): void => {
        if (finish()) {
          reject(new BootError('SERVER_CLOSED', 'Server closed while binding', null, null));
        }
      };
      signal.addEventListener('abort', onAbort, { once: true });
      if (signal.aborted) {
        onAbort();
        return promise;
      }
      server.once('error', onError);
      try {
        server.listen({ host, port, signal }, () => {
          if (!finish()) {
            return;
          }
          const address = server.address();
          if (address === null || typeof address === 'string') {
            reject(
              new BootError('LISTEN_FAILED', `Cannot listen on ${hostPort(host, port)}: no TCP address`, null, null),
            );
            return;
          }
          listening(server);
          resolve(toListeningAddress(address));
        });
      } catch (cause) {
        if (finish()) {
          reject(new BootError('LISTEN_FAILED', `Cannot listen on ${hostPort(host, port)}`, null, null, { cause }));
        }
      }
      return promise;
    },
    close(timeoutMs) {
      const { promise, resolve } = Promise.withResolvers<void>();
      const span = track('close.total');
      // Why: In-flight requests get closeTimeoutMs to finish before every remaining connection is cut.
      const timer = setTimeout(() => {
        event('close.forced');
        for (const socket of sockets) {
          socket.destroy();
        }
      }, timeoutMs);
      server.close(() => {
        clearTimeout(timer);
        // Why: Node calls this before a destroyed socket emits close, which is what records its unfinished response.
        const closing = Array.from(sockets, (socket) => new Promise((done) => socket.once('close', done)));
        void Promise.all(closing).then(() => {
          end(span);
          resolve();
        });
      });
      // Why: server.close stops accepting but leaves idle keep-alive sockets open, so they are closed at once.
      server.closeIdleConnections();
      return promise;
    },
  };
}
