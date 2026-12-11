// Does:  Keeps one request in hand per connection: later ones wait, and a parser fault's reply waits behind them.
// Holds: A request is dispatched only after the response before it has closed and while the connection can be written.

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { event } from '#diag';
import { closeInStages } from '../lifecycle/body-refusal.ts';

type Dispatch = (req: IncomingMessage, res: ServerResponse) => void;
type Pending = readonly [IncomingMessage, ServerResponse];

interface ConnectionRecord {
  inHand: Pending | null;
  readonly waiting: Pending[];
  // Does:  The parser fault's reply, sent once every response owed before the fault has closed.
  reply: string | null;
  paused: boolean;
  // Does:  The message whose request clock Node ran out while reading was stopped: its request, or true for a head.
  cut: IncomingMessage | boolean;
  headTimer: ReturnType<typeof setTimeout> | null;
  readonly headersTimeout: number;
}

const records = new WeakMap<Duplex, ConnectionRecord>();

// Does:  Returns Node's own reply to a parser fault, byte for byte.
function replyFor(code: string): string {
  switch (code) {
    case 'HPE_HEADER_OVERFLOW':
      return 'HTTP/1.1 431 Request Header Fields Too Large\r\nConnection: close\r\n\r\n';
    case 'HPE_CHUNK_EXTENSIONS_OVERFLOW':
      return 'HTTP/1.1 413 Payload Too Large\r\nConnection: close\r\n\r\n';
    case 'ERR_HTTP_REQUEST_TIMEOUT':
      return 'HTTP/1.1 408 Request Timeout\r\nConnection: close\r\n\r\n';
    default:
      return 'HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n';
  }
}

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
      record.headTimer = setTimeout(headExpired, record.headersTimeout, record, socket).unref();
    }
  }
}

// Does:  Answers 408 for a head cut while reading was stopped that is still incomplete a headersTimeout after resuming.
function headExpired(record: ConnectionRecord, socket: Duplex): void {
  record.headTimer = null;
  if (record.cut === true && socket.writable) {
    record.cut = false;
    answerParserFault(Object.assign(new Error('Request timeout'), { code: 'ERR_HTTP_REQUEST_TIMEOUT' }), socket);
  }
}

function stopHeadTimer(record: ConnectionRecord): void {
  if (record.headTimer !== null) {
    clearTimeout(record.headTimer);
    record.headTimer = null;
  }
}

function run(record: ConnectionRecord, req: IncomingMessage, res: ServerResponse, dispatch: Dispatch): void {
  record.inHand = [req, res];
  res.once('close', () => next(record, req, dispatch));
  dispatch(req, res);
}

// Does:  Moves the connection on once the response in hand has closed: next request, held reply, reading or a close.
function next(record: ConnectionRecord, answered: IncomingMessage, dispatch: Dispatch): void {
  const { socket } = answered;
  record.inHand = null;
  // Why: After a close response no further request on the connection is processed (RFC 9112 section 9.6).
  if (!socket.writable) {
    if (record.waiting.length > 0) {
      event('refuse.unserved', record.waiting.length);
      record.waiting.length = 0;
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
    run(record, following[0], following[1], dispatch);
    if (record.waiting.length === 0) {
      resumeReading(record, socket);
    }
    return;
  }
  if (record.reply !== null) {
    socket.write(record.reply);
    closeInStages(socket);
    return;
  }
  resumeReading(record, socket);
}

// Does:  Takes a request Node has parsed: dispatches it, queues it behind the one in hand, or drops it after a close.
export function admitRequest(
  req: IncomingMessage,
  res: ServerResponse,
  dispatch: Dispatch,
  headersTimeout: number,
): void {
  const { socket } = req;
  let record = records.get(socket);
  if (record === undefined) {
    const created: ConnectionRecord = {
      inHand: null,
      waiting: [],
      reply: null,
      paused: false,
      cut: false,
      headTimer: null,
      headersTimeout,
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
  run(record, req, res, dispatch);
}

// Does:  Answers a parser fault: Node's reply at once when nothing is in hand, else after the responses owed before it.
// Holds: A reply is never written ahead of a response owed to a request received before the fault.
export function answerParserFault(error: Error, socket: Duplex): void {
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
  event('refuse.parser', code);
  const reply = replyFor(code);
  if (record === undefined || record.inHand === null) {
    socket.write(reply);
    socket.destroy(error);
    return;
  }
  const { inHand, waiting } = record;
  const newest = waiting.at(-1) ?? inHand;
  // Why: A request still incomplete when the fault came is the faulty message itself.
  if (!newest[0].complete) {
    if (newest === inHand) {
      if (!inHand[1].headersSent) {
        socket.write(reply);
      }
      socket.destroy(error);
      return;
    }
    waiting.pop();
    event('refuse.unserved', 1);
  }
  record.reply = reply;
  // Why: A parse error is answered 400 and the connection closed (RFC 9112 section 2.2), once owed responses are out.
  pauseReading(record, socket);
}
