// Does:  Registers auth's ten security events at boot, each under its contracted name and severity.
// Holds: Each name is registered once per boot; every change to who holds access is warn, so it is written by default.

import type { GateBoot } from '@skeld/core/gate';
import type { AuthEvents } from './internal-types.ts';

export function registerEvents(boot: GateBoot): AuthEvents {
  return Object.freeze({
    signinSucceeded: boot.event('auth.signin.succeeded', 'warn'),
    signinFailed: boot.event('auth.signin.failed', 'warn'),
    limitRefused: boot.event('auth.limit.refused', 'warn'),
    sessionRevoked: boot.event('auth.session.revoked', 'warn'),
    credentialChanged: boot.event('auth.credential.changed', 'warn'),
    subjectChanged: boot.event('auth.subject.changed', 'warn'),
    callbackFailed: boot.event('auth.callback.failed', 'error'),
    oidcProviderRefused: boot.event('auth.oidc.provider_refused', 'error'),
    keysUnavailable: boot.event('auth.keys.unavailable', 'error'),
    storeFailed: boot.event('auth.store.failed', 'error'),
  });
}
