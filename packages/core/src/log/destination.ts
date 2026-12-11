// Does:  Joins one server's queue to the process's stdout writer or to its sink, and flushes it under a deadline.
// Holds: The deadline cancels nothing: a batch already handed over stays in flight and settles once, after close too.

import { count } from '#diag';
import { holdAtExit, releaseAtExit } from './exit-flush.ts';
import { createQueue } from './queue.ts';
import type { Destination, ResolvedLog } from './shapes.ts';
import { createSinkRunner } from './sink-runner.ts';
import { askTurn, pendingMs, type WriterTurn } from './stdout-writer.ts';

// Holds: Every write or sink call starts from the trigger's task or a settled operation, never on a request's stack.
export function createDestination(resolved: ResolvedLog, onRecovered: () => void): Destination {
  let closing: Promise<void> | null = null;
  // Why: Once close() was called a late settle only moves counts; a summary record would be a shutdown drop anyway.
  const queue = createQueue(flush, () => {
    if (closing === null) {
      onRecovered();
    }
  });
  const runner = resolved.sink === null ? null : createSinkRunner(resolved.sink);
  let finished: (() => void) | null = null;
  let deadline: ReturnType<typeof setTimeout> | null = null;
  // Does:  True from a record queued at an idle queue until the queue is next idle; holds the exit flush at most once.
  let busy = false;

  const turn: WriterTurn = {
    take() {
      const lines = queue.take();
      return lines === null ? null : `${lines.join('\n')}\n`;
    },
    settled(ok) {
      queue.settle(ok ? null : 'write_failed');
      afterSettle();
    },
  };

  function flush(): void {
    if (runner === null) {
      askTurn(turn);
      return;
    }
    if (runner.busy()) {
      return;
    }
    const lines = queue.take();
    if (lines !== null) {
      runner.call(lines, (ok) => {
        queue.settle(ok ? null : 'sink_failed');
        afterSettle();
      });
    }
  }

  function afterSettle(): void {
    if (queue.queued() > 0) {
      // Why: The writer's turn is asked again at once, in turn order; the next sink call waits for its own task.
      if (runner === null) {
        askTurn(turn);
      } else {
        queue.schedule();
      }
    } else if (queue.idle()) {
      becameIdle();
    }
  }

  function becameIdle(): void {
    busy = false;
    releaseAtExit(waitAtExit);
    endWait();
  }

  function endWait(): void {
    if (deadline !== null) {
      clearTimeout(deadline);
      deadline = null;
    }
    finished?.();
    finished = null;
  }

  // Does:  Starts the flush deadline unless one runs; at it, what is still queued is dropped as shutdown.
  function wait(): void {
    // Why: The one referenced logger timer: it keeps a waiting close() or exit alive, and only for the deadline.
    deadline ??= setTimeout(() => {
      deadline = null;
      queue.dropQueued();
      // Why: A batch still in flight keeps the queue busy until it settles; only the wait ends here.
      if (queue.idle()) {
        becameIdle();
      } else {
        endWait();
      }
    }, resolved.flushTimeoutMs);
  }

  function waitAtExit(): void {
    count('log.exit_wait', runner === null ? 'stdout' : 'sink');
    wait();
  }

  return {
    enqueue(line, reserve) {
      const queued = queue.enqueue(line, reserve);
      if (queued && !busy) {
        busy = true;
        holdAtExit(waitAtExit);
      }
      return queued;
    },
    counts: () => queue.counts(runner === null ? pendingMs() : runner.pendingMs()),
    close() {
      if (closing !== null) {
        return closing;
      }
      queue.close();
      // Why: close() waits for the queue itself, under the deadline an exit flush may have started already.
      releaseAtExit(waitAtExit);
      closing = queue.idle()
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            finished = resolve;
            wait();
          });
      return closing;
    },
  };
}
