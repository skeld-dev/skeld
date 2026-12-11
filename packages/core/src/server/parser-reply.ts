// Does:  Builds a server's replies to what its parser refuses and to a CONNECT, and writes one with its records.
// Holds: A reply carries only the engine's constants, a request id it mints and the date; no byte the client sent.

import { randomUUID } from 'node:crypto';
import { STATUS_CODES } from 'node:http';
import { Socket } from 'node:net';
import type { Duplex } from 'node:stream';
import type { ErrorBody } from '../contract/types.ts';
import { SECURITY_HEADERS } from '../lifecycle/head.ts';
import { pointRefused } from '../lifecycle/points.ts';
import { JSON_CONTENT_TYPE } from '../lifecycle/wire.ts';
import type { RefusalEvent } from '../log/events.ts';
import { OTHER } from '../log/limits.ts';
import type { RequestLog, ServerLog } from '../log/shapes.ts';

export type ParserKind = 'malformed' | 'header_overflow' | 'chunk_extensions_overflow' | 'timeout' | 'connect' | 'eof';
type ReplyKind = Exclude<ParserKind, 'eof'>;

interface RowSpec {
  readonly event: RefusalEvent;
  readonly reason: ParserKind | null;
  readonly body: ErrorBody;
}

export interface ParserRow extends RowSpec {
  // Does:  The status line and every fixed field, each ending in CRLF; the request id and date follow per reply.
  readonly head: string;
  readonly text: string;
}

export type ParserTable = { readonly [K in ParserKind]: K extends ReplyKind ? ParserRow : null };

// Does:  What a connection ends with: a recorded refusal and its row, or the peer's end of input, which gets neither.
export type ParserReply = { readonly row: ParserRow; readonly request: RequestLog } | 'end-of-input';

const ROWS: { readonly [K in ReplyKind]: RowSpec } = Object.freeze({
  malformed: {
    event: 'skeld.refuse.parse',
    reason: 'malformed',
    body: { status: 400, code: 'BAD_REQUEST', message: 'Malformed request' },
  },
  header_overflow: {
    event: 'skeld.refuse.parse',
    reason: 'header_overflow',
    body: { status: 431, code: 'HEADERS_TOO_LARGE', message: 'Request headers too large' },
  },
  chunk_extensions_overflow: {
    event: 'skeld.refuse.parse',
    reason: 'chunk_extensions_overflow',
    body: { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Chunk extensions too large' },
  },
  timeout: {
    event: 'skeld.refuse.request_timeout',
    reason: null,
    body: { status: 408, code: 'REQUEST_TIMEOUT', message: 'Request not received in time' },
  },
  connect: {
    event: 'skeld.refuse.parse',
    reason: 'connect',
    body: { status: 501, code: 'NOT_IMPLEMENTED', message: 'CONNECT is not supported' },
  },
});

function buildRow(spec: RowSpec, securityHeaders: boolean): ParserRow {
  const { status } = spec.body;
  const text = JSON.stringify(spec.body);
  // Why: The reason phrase is optional in a status line (RFC 9112 section 4).
  let head = `HTTP/1.1 ${status} ${STATUS_CODES[status] ?? ''}\r\ncontent-type: ${JSON_CONTENT_TYPE}\r\n`;
  head += `content-length: ${Buffer.byteLength(text)}\r\nconnection: close\r\n`;
  if (securityHeaders) {
    for (const [name, value] of SECURITY_HEADERS) {
      head += `${name}: ${value}\r\n`;
    }
  }
  return Object.freeze({ ...spec, head, text });
}

// Does:  Builds the table at listen; securityHeaders false leaves the security fields out of every row.
export function buildParserTable(securityHeaders: boolean): ParserTable {
  return Object.freeze({
    malformed: buildRow(ROWS.malformed, securityHeaders),
    header_overflow: buildRow(ROWS.header_overflow, securityHeaders),
    chunk_extensions_overflow: buildRow(ROWS.chunk_extensions_overflow, securityHeaders),
    timeout: buildRow(ROWS.timeout, securityHeaders),
    connect: buildRow(ROWS.connect, securityHeaders),
    // Why: An error response to an incomplete request is optional (RFC 9112 section 8), and its peer ended its input.
    eof: null,
  });
}

// Does:  Names a parser fault's kind from Node's error code; every code not named here is malformed.
export function parserKind(code: string): ParserKind {
  switch (code) {
    case 'HPE_HEADER_OVERFLOW':
      return 'header_overflow';
    case 'HPE_CHUNK_EXTENSIONS_OVERFLOW':
      return 'chunk_extensions_overflow';
    case 'ERR_HTTP_REQUEST_TIMEOUT':
      return 'timeout';
    // Why: Node's parser raises this when the peer ends its input inside a message, head or body.
    case 'HPE_INVALID_EOF_STATE':
      return 'eof';
    default:
      return 'malformed';
  }
}

// Does:  Records a refusal no exchange answers under a request id it mints; a kind with no row records nothing.
export function recordReply(row: ParserRow | null, log: ServerLog, socket: Duplex): ParserReply {
  if (row === null) {
    return 'end-of-input';
  }
  const request: RequestLog = {
    id: randomUUID(),
    startedAt: performance.now(),
    method: OTHER,
    traceId: null,
    traceFlags: null,
    inboundId: null,
    route: null,
    address: log.clientAddress && socket instanceof Socket ? (socket.remoteAddress ?? null) : null,
  };
  pointRefused(log, request, row.event, row.body.status, row.body.code, row.reason);
  return { row, request };
}

// Does:  Writes a recorded refusal's reply with its request id and the date, then its access record.
export function sendReply(socket: Duplex, log: ServerLog, reply: ParserReply): void {
  if (reply === 'end-of-input') {
    return;
  }
  const { row, request } = reply;
  socket.write(`${row.head}x-request-id: ${request.id}\r\ndate: ${new Date().toUTCString()}\r\n\r\n${row.text}`);
  if (log.access) {
    log.ended(request, 'completed', row.body.status, performance.now() - request.startedAt);
  }
}

// Does:  Writes the access record of a refusal whose connection closed before its reply could be written.
export function dropReply(log: ServerLog, reply: ParserReply): void {
  if (reply !== 'end-of-input' && log.access) {
    log.ended(reply.request, 'aborted', null, performance.now() - reply.request.startedAt);
  }
}
