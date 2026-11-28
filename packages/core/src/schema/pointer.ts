// Does:  Renders a path of keys and indexes as a JSON Pointer.
// Holds: The pointer is well-formed text; inside a segment '~' becomes ~0 and '/' becomes ~1, in that order (RFC 6901).

export function toPointer(path: readonly (string | number)[]): string {
  let pointer = '';
  for (const segment of path) {
    // Why: A client's key can hold a lone surrogate, and the error body refuses text that is not well-formed.
    pointer += `/${`${segment}`.toWellFormed().replaceAll('~', '~0').replaceAll('/', '~1')}`;
  }
  return pointer;
}
