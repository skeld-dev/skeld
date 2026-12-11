// Does:  Delivers a connection's last response through a bounded half-close, then stops the connection.
// Holds: A grace ends on a deadline, a byte cap or the peer's EOF; past 256 at once the close is immediate.

import type { IncomingMessage } from 'node:http';
import type { Socket } from 'node:net';
import { end, event, limit, track } from '#diag';

// Why: The response gets a bounded grace to be read, even when the sender never stops sending.
const GRACE_MS = 500;
const DISCARD_BYTES = 256 * 1024;
const MAX_GRACES = 256;
const staged = new WeakSet<Socket>();
let graces = 0;

// Does:  Arms the socket so that ending it half-closes it and drains input within the bounds; input is the unread body.
// Holds: Idempotent per socket; the socket's own destroySoon is restored when it closes.
function stage(socket: Socket, input: IncomingMessage | null): void {
  if (staged.has(socket)) {
    return;
  }
  const original = socket.destroySoon;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let span: ReturnType<typeof track> | null = null;
  let received = 0;
  let paused = false;
  const onResume = (): void => {
    if (paused) {
      socket.pause();
    }
  };
  const onData = (chunk: Buffer): void => {
    received += chunk.length;
    limit('limit.refusal_bytes', received, DISCARD_BYTES);
    if (received >= DISCARD_BYTES) {
      paused = true;
      input?.pause();
      socket.pause();
      event('refuse.close', 'bytes');
    }
  };
  const onEnd = (): void => {
    // Why: The peer's EOF permits a full close, but outstanding writes must still be flushed first.
    original.call(socket);
  };
  const onClose = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      graces--;
      limit('limit.refusal_connections', graces, MAX_GRACES);
    }
    if (span !== null) {
      end(span);
    }
    socket.off('data', onData);
    socket.off('resume', onResume);
    socket.off('end', onEnd);
    staged.delete(socket);
    socket.destroySoon = original;
  };
  staged.add(socket);
  socket.once('close', onClose);
  socket.on('resume', onResume);
  // Why: Node calls destroySoon after the response finishes, so only this staged socket's teardown changes.
  socket.destroySoon = (): void => {
    if (timer !== null) {
      return;
    }
    if (graces >= MAX_GRACES || socket.destroyed) {
      event('refuse.close', 'capacity');
      original.call(socket);
      return;
    }
    graces++;
    limit('limit.refusal_connections', graces, MAX_GRACES);
    span = track('refuse.teardown');
    timer = setTimeout(() => {
      event('refuse.close', 'deadline');
      socket.destroy();
    }, GRACE_MS);
    timer.unref();
    socket.on('data', onData);
    socket.once('end', onEnd);
    socket.end();
    if (!paused) {
      input?.resume();
    }
  };
}

// Does:  Arms a refused request's socket so that ending its response half-closes it and drains the unread body.
export function stageBodyRefusal(req: IncomingMessage): void {
  stage(req.socket, req);
}

// Does:  Half-closes a socket whose last bytes are written and fully closes it when its grace ends.
export function closeInStages(socket: Socket): void {
  // Why: No input is resumed: the parser has failed, so every byte read would raise the same fault again.
  stage(socket, null);
  socket.destroySoon();
}
