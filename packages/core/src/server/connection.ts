// Does:  Keeps one request in hand per connection: later ones wait, and a refusal's reply waits behind them.
// Holds: A request is dispatched only after the response before it has closed and while the connection can be written.

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { event } from '#diag';
import { closeInStages } from '../lifecycle/body-refusal.ts';
import { refuseFaulty } from '../lifecycle/error-path.ts';
import type { Exchange } from '../lifecycle/exchange.ts';
import type { ServerLog } from '../log/shapes.ts';
import { checkFraming } from '../request/framing.ts';
import {
  dropReply,
  type ParserKind,
  type ParserReply,
  type ParserTable,
  parserKind,
  recordReply,
  sendReply,
} from './parser-reply.ts';

export type Dispatch = (req: IncomingMessage, res: ServerResponse) => Exchange | null;
type Pending = readonly [IncomingMessage, ServerResponse];
type InHand = readonly [IncomingMessage, ServerResponse, Exchange | null];

// Does:  What every connection of one server shares: the dispatch, the head clock, the reply table and the log.
export interface ConnectionServer {
  readonly dispatch: Dispatch;
  readonly headersTimeout: number;
  readonly table: ParserTable;
  readonly log: ServerLog;
}

interface ConnectionRecord {
  readonly server: ConnectionServer;
  inHand: InHand | null;
  readonly waiting: Pending[];
  // Does:  How the connection ends once every response owed before the fault has closed: a refusal's reply, or none.
  reply: ParserReply | null;
  paused: boolean;
  // Does:  The message whose request clock Node ran out while reading was stopped: its request, or true for a head.
  cut: IncomingMessage | boolean;
  headTimer: ReturnType<typeof setTimeout> | null;
}

const records = new WeakMap<Duplex, ConnectionRecord>();

function pauseReading(record: ConnectionRecord, socket: Duplex): void {
  record.paused = true;
  socket.pause();
}

function resumeReading(record: ConnectionRecord, socket: Duplex): void {
  if (record.paused && record.reply === null) {
    record.paused = false;
    socket.resume();
    if (record.cut === true) {
      // Why: Node's sweep reports a message's expiry once, so the head it cut gets its clock again from here.
      record.headTimer = setTimeout(headExpired, record.server.headersTimeout, record, socket).unref();
    }
  }
}

// Does:  Answers 408 for a head cut while reading was stopped that is still incomplete a headersTimeout after resuming.
function headExpired(record: ConnectionRecord, socket: Duplex): void {
  record.headTimer = null;
  if (record.cut === true && socket.writable) {
    record.cut = false;
    const timeout = Object.assign(new Error('Request timeout'), { code: 'ERR_HTTP_REQUEST_TIMEOUT' });
    answerParserFault(timeout, socket, record.server);
  }
}

function stopHeadTimer(record: ConnectionRecord): void {
  if (record.headTimer !== null) {
    clearTimeout(record.headTimer);
    record.headTimer = null;
  }
}

function run(record: ConnectionRecord, req: IncomingMessage, res: ServerResponse): void {
  res.once('close', () => next(record, req));
  record.inHand = [req, res, record.server.dispatch(req, res)];
}

// Does:  Moves the connection on once the response in hand has closed: next request, held reply, reading or a close.
function next(record: ConnectionRecord, answered: IncomingMessage): void {
  const { socket } = answered;
  record.inHand = null;
  // Why: After a close response no further request on the connection is processed (RFC 9112 section 9.6).
  if (!socket.writable) {
    if (record.waiting.length > 0) {
      event('refuse.unserved', record.waiting.length);
      record.waiting.length = 0;
    }
    if (record.reply !== null) {
      dropReply(record.server.log, record.reply);
    }
    return;
  }
  if (record.cut === answered) {
    record.cut = false;
    // Why: Node's clock for this message ran out while reading was stopped, so the rest of its body has no bound left.
    if (!answered.complete) {
      closeInStages(socket);
      return;
    }
  }
  const following = record.waiting.shift();
  if (following !== undefined) {
    run(record, following[0], following[1]);
    if (record.waiting.length === 0) {
      resumeReading(record, socket);
    }
    return;
  }
  if (record.reply !== null) {
    sendReply(socket, record.server.log, record.reply);
    closeInStages(socket);
    return;
  }
  resumeReading(record, socket);
}

// Does:  Takes a request Node has parsed: dispatches it, queues it behind the one in hand, or drops it after a close.
export function admitRequest(req: IncomingMessage, res: ServerResponse, server: ConnectionServer): void {
  const { socket } = req;
  let record = records.get(socket);
  if (record === undefined) {
    const created: ConnectionRecord = {
      server,
      inHand: null,
      waiting: [],
      reply: null,
      paused: false,
      cut: false,
      headTimer: null,
    };
    // Why: Node resumes a socket by itself when a body is read, so reading stopped here is stopped again.
    socket.on('resume', () => {
      if (created.paused) {
        socket.pause();
      }
    });
    socket.on('close', () => stopHeadTimer(created));
    records.set(socket, created);
    record = created;
  }
  if (record.cut === true) {
    stopHeadTimer(record);
    record.cut = req;
  }
  if (!socket.writable) {
    event('refuse.unserved', 1);
    // Why: A closing connection processes no later request, so reading more of them only spends parser work.
    pauseReading(record, socket);
    return;
  }
  if (record.inHand !== null) {
    // Why: Responses go out in the order the requests came (RFC 9112 section 9.3.2); one handler runs at a time.
    record.waiting.push([req, res]);
    pauseReading(record, socket);
    return;
  }
  run(record, req, res);
}

// Does:  Holds a refusal's reply until the responses owed before it have closed, and stops reading meanwhile.
function holdReply(record: ConnectionRecord, socket: Duplex, kind: ParserKind): void {
  const { table, log } = record.server;
  record.reply = recordReply(table[kind], log, socket);
  pauseReading(record, socket);
}

// Does:  Answers the faulty request in hand through its exchange while its kind has a row and no head is sent.
function refuseInHand(record: ConnectionRecord, inHand: InHand, kind: ParserKind, error: Error): void {
  const [req, res, exchange] = inHand;
  const row = record.server.table[kind];
  if (row === null || exchange === null || exchange.state !== 'running' || res.headersSent) {
    req.socket.destroy(error);
    return;
  }
  // Why: The connection ends with this refusal, so a byte read now would only reach a parser no one answers.
  pauseReading(record, req.socket);
  refuseFaulty(exchange, row.event, row.body, row.reason);
  closeInStages(req.socket);
}

// Does:  Answers a parser fault: its reply at once when nothing is in hand, else after the responses owed before it.
// Holds: A reply is never written ahead of a response owed to a request received before the fault.
export function answerParserFault(error: Error, socket: Duplex, server: ConnectionServer): void {
  const code = 'code' in error && typeof error.code === 'string' ? error.code : '';
  if (!(code.startsWith('HPE_') || code === 'ERR_HTTP_REQUEST_TIMEOUT') || !socket.writable) {
    socket.destroy(error);
    return;
  }
  const record = records.get(socket);
  // Why: Node's parser reports the same fault again on every later read, and the held reply already answers it.
  if (record !== undefined && record.reply !== null) {
    return;
  }
  // Why: Node times a message from its first byte even while reading is stopped, so this expiry is the wait's.
  if (record?.paused === true && code === 'ERR_HTTP_REQUEST_TIMEOUT') {
    const newest = record.waiting.at(-1) ?? record.inHand;
    record.cut = newest !== null && !newest[0].complete ? newest[0] : true;
    return;
  }
  const kind = parserKind(code);
  event('refuse.parser', kind);
  if (record === undefined || record.inHand === null) {
    sendReply(socket, server.log, recordReply(server.table[kind], server.log, socket));
    socket.destroy(error);
    return;
  }
  const { inHand, waiting } = record;
  const newest = waiting.at(-1) ?? inHand;
  // Why: A request still incomplete when the fault came is the faulty message itself.
  if (!newest[0].complete) {
    if (newest === inHand) {
      refuseInHand(record, inHand, kind, error);
      return;
    }
    waiting.pop();
    event('refuse.unserved', 1);
  }
  // Why: A parse error is answered 400 and the connection closed (RFC 9112 section 2.2), once owed responses are out.
  holdReply(record, socket, kind);
}

// Does:  Answers a CONNECT, which core never tunnels: 501, or 400 for a framing fault, in turn like a parser fault.
// Holds: Of the request only its raw headers and version are read, and only to name the kind.
export function refuseConnect(request: IncomingMessage, server: ConnectionServer): void {
  const { socket } = request;
  // Why: After a close response no further request on the connection is processed (RFC 9112 section 9.6).
  if (!socket.writable) {
    event('refuse.unserved', 1);
    return;
  }
  const fault = checkFraming(request.rawHeaders, request.httpVersion === '1.1');
  const kind: ParserKind = fault === null || fault === 'expect' ? 'connect' : 'malformed';
  event('refuse.parser', kind);
  const record = records.get(socket);
  if (record === undefined || record.inHand === null) {
    sendReply(socket, server.log, recordReply(server.table[kind], server.log, socket));
    closeInStages(socket);
    return;
  }
  holdReply(record, socket, kind);
}
