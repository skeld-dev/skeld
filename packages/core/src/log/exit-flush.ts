// Does:  Starts the flush of every log that holds records when the process has run out of work.
// Holds: At most one beforeExit listener is registered, and only while some log holds records.

const holding = new Set<() => void>();

// Why: Node emits beforeExit once the event loop is empty, never for process.exit(), an uncaught exception or a signal.
function startAll(): void {
  const starts = [...holding];
  holding.clear();
  process.off('beforeExit', startAll);
  for (const start of starts) {
    start();
  }
}

// Does:  Has start called at the process's next beforeExit, once, unless released first.
export function holdAtExit(start: () => void): void {
  if (holding.size === 0) {
    process.on('beforeExit', startAll);
  }
  holding.add(start);
}

export function releaseAtExit(start: () => void): void {
  if (holding.delete(start) && holding.size === 0) {
    process.off('beforeExit', startAll);
  }
}
