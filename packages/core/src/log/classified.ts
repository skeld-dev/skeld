// Does:  Keeps the registries of classified values and of requests' validated parts, and reads a route's part schemas.
// Holds: A value is recognised as Classified or as a part only by identity in a registry, never by its shape or keys.

import type { RouteDefinition } from '../contract/types.ts';
import { isModelSchema } from '../schema/node.ts';
import type { Schema } from '../schema/types.ts';
import type { PartSchema, PartSchemas } from './shapes.ts';
import type { Classified, RequestPart } from './types.ts';

interface Pair {
  readonly schema: Schema | null;
  readonly value: unknown;
}

// Why: A WeakMap lookup is by identity and runs no trap, so a Proxy or a look-alike object is never mistaken for one.
const registry = new WeakMap<object, Pair>();

// Why: Keys are weak and values are the route's listen-time PartSchema, so an entry keeps no part or request alive.
const parts = new WeakMap<object, PartSchema>();

const PART_NAMES: readonly RequestPart[] = ['params', 'query', 'headers', 'cookies', 'body'];

export function makeClassified(schema: Schema | null, value: unknown): Classified {
  const token: Classified = Object.freeze({ '~classified': true });
  registry.set(token, Object.freeze({ schema, value }));
  return token;
}

export function classifiedPair(value: unknown): Pair | undefined {
  return typeof value === 'object' && value !== null ? registry.get(value) : undefined;
}

// Does:  Registers each validated part object that has a schema, so a log call given it whole projects it.
// Holds: Called only with parts that passed this route's validators, each an object made for this one request.
export function registerParts(schemas: PartSchemas, values: { readonly [P in RequestPart]: unknown }): void {
  for (const name of PART_NAMES) {
    const schema = schemas[name];
    const value = values[name];
    if (schema !== null && typeof value === 'object' && value !== null) {
      parts.set(value, schema);
    }
  }
}

export function registeredPart(value: object): PartSchema | undefined {
  return parts.get(value);
}

function partOf(name: RequestPart, schema: Schema | undefined): PartSchema | null {
  if (schema === undefined) {
    return null;
  }
  const keys = isModelSchema(schema) && schema.kind === 'object' ? new Map(Object.entries(schema.properties)) : null;
  return { name, whole: schema, keys };
}

// Does:  Reads the five part schemas of a route once, at listen; an undeclared part is null.
export function partSchemasOf(definition: RouteDefinition): PartSchemas {
  return {
    params: partOf('params', definition.params),
    query: partOf('query', definition.query),
    headers: partOf('headers', definition.headers),
    cookies: partOf('cookies', definition.cookies),
    body: partOf('body', definition.body),
  };
}
