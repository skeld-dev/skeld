// Does:  Replaces the secret and personal parts of a value, and personal record keys, with markers, for logs.
// Holds: A value under a sensitive node is never returned, nor a key under a personal key schema; public is not hidden.

import { compileCheck } from './check.ts';
import { isModelSchema } from './node.ts';
import { type Hiding, hiding, keyText, reached } from './sensitivity.ts';
import type { ObjectSchema, RecordSchema, Schema } from './types.ts';

function marker(sensitivity: Hiding): string {
  return sensitivity === 'secret' ? '[secret]' : '[personal]';
}

function isObjectValue(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function redactRecord(schema: RecordSchema, value: Readonly<Record<string, unknown>>): unknown {
  const mark = hiding(schema.key.sensitivity);
  return Object.fromEntries(
    Object.entries(value).map(([key, item], index) => [
      keyText(mark, key, index + 1),
      item === undefined ? item : redact(schema.value, item),
    ]),
  );
}

function redactObject(schema: ObjectSchema, value: Readonly<Record<string, unknown>>): unknown {
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      // Why: An undeclared key is kept as it is; the schema says nothing about it.
      const property = Object.hasOwn(schema.properties, key) ? schema.properties[key] : undefined;
      return [key, property === undefined || item === undefined ? item : redact(property, item)];
    }),
  );
}

/**
 * Returns a copy of a value with each `secret` value as `[secret]`, each `personal` value as `[personal]`.
 * A marked container is replaced whole, a key under a `personal` key schema becomes `[personal]#n` (n its 1-based position), a value not of the schema's shape is kept unless marked; the input is never changed.
 * @example redact(t.object({ token: t.string({ maxLength: 64, sensitivity: 'secret' }) }), { token: 'abc' })
 */
export function redact(schema: Schema, value: unknown): unknown {
  if (!isModelSchema(schema)) {
    // Why: Without a schema to say what is safe, the whole value is treated as secret.
    return marker('secret');
  }
  const sensitivity = 'sensitivity' in schema ? hiding(schema.sensitivity) : undefined;
  if (sensitivity !== undefined) {
    return marker(sensitivity);
  }
  switch (schema.kind) {
    case 'string':
    case 'integer':
    case 'number':
    case 'boolean':
    case 'null':
    case 'literal':
      return value;
    case 'object':
      return isObjectValue(value) ? redactObject(schema, value) : value;
    case 'array':
      return Array.isArray(value) ? value.map((item: unknown) => redact(schema.items, item)) : value;
    case 'record':
      return isObjectValue(value) ? redactRecord(schema, value) : value;
    case 'union': {
      const member = schema.members.find((candidate) => compileCheck(candidate)(value));
      if (member !== undefined) {
        return redact(member, value);
      }
      const mark = reached(schema);
      return mark === undefined ? value : marker(mark);
    }
    case 'optional':
    case 'exposed':
      return redact(schema.inner, value);
  }
}
