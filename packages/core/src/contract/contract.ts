// Does:  Defines defineContract and the schema of the one error body.
// Holds: A contract returned by defineContract has passed every contract check.

import { array, integer, object, optional, string } from '../schema/schema.ts';
import { checkContract } from './checks.ts';
import type { ContractRoutes } from './types.ts';

export type {
  ContractRoutes,
  Empty,
  EngineErrorCode,
  ErrorBody,
  ErrorDetail,
  HttpMethod,
  ResponseSchemas,
  RouteDefinition,
} from './types.ts';

// Why: The error body's strings come from the service itself, so they are declared unbounded with this reason.
const WRITTEN_BY_SERVICE = 'written by the service, not by a client';

/**
 * The schema of the error body every skeld server writes: `{ status, code, message, details? }`.
 * Its strings and its `details` are `unbounded`, so a client accepts a server's error message of any length.
 * `code` is `public`; `message` and each detail's `path` and `message` are `personal`, as they can quote what a request sent.
 */
export const errorBodySchema = object({
  status: integer({ minimum: 400, maximum: 599 }),
  code: string({ unbounded: WRITTEN_BY_SERVICE, sensitivity: 'public' }),
  // Why: A 404 quotes the request path, and an HttpError's message and details are the author's free text.
  message: string({ unbounded: WRITTEN_BY_SERVICE, sensitivity: 'personal' }),
  details: optional(
    array(
      object({
        // Why: A validation pointer names an undeclared key or an unclassified record key as the client sent it.
        path: string({ unbounded: WRITTEN_BY_SERVICE, sensitivity: 'personal' }),
        message: string({ unbounded: WRITTEN_BY_SERVICE, sensitivity: 'personal' }),
      }),
      { unbounded: WRITTEN_BY_SERVICE },
    ),
  ),
});

/**
 * Declares a service's routes, checks each one and returns the contract with its literal types kept.
 * Throws `TypeError` `Route <name> (<METHOD> <path>): <reason>` for a bad path, part schema, parameter, body, status or header key.
 * @example defineContract({ health: { method: 'GET', path: '/health', responses: { 204: null } } })
 */
export function defineContract<const C extends ContractRoutes>(routes: C): C {
  checkContract(routes);
  return routes;
}
