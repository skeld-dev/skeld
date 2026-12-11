// Does:  Checks raw headers: Host missing or repeated, Authorization or Content-Type repeated, a coding not chunked.
// Holds: Only an exact 'chunked' Transfer-Encoding passes; any other coding, or a list of codings, is a fault.

import type { FramingFault } from './types.ts';

export function checkFraming(rawHeaders: readonly string[], requiresHost: boolean): FramingFault | null {
  // Why: rawHeaders keeps the repeats that Node's merged headers object drops.
  let hosts = 0;
  let authorizations = 0;
  let contentTypes = 0;
  for (let i = 0; i + 1 < rawHeaders.length; i += 2) {
    const name = rawHeaders[i]?.toLowerCase();
    if (name === 'host') {
      hosts += 1;
      if (hosts > 1) {
        return 'duplicate-host';
      }
    } else if (name === 'authorization') {
      authorizations += 1;
      if (authorizations > 1) {
        return 'duplicate-authorization';
      }
    } else if (name === 'content-type') {
      contentTypes += 1;
      if (contentTypes > 1) {
        return 'duplicate-content-type';
      }
    } else if (name === 'transfer-encoding' && rawHeaders[i + 1]?.trim().toLowerCase() !== 'chunked') {
      return 'transfer-encoding';
    }
  }
  // Why: An HTTP/1.1 request without Host is answered 400 (RFC 9112 section 3.2).
  return hosts === 0 && requiresHost ? 'missing-host' : null;
}
