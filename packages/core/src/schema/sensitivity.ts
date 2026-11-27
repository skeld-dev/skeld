// Does:  Finds the class a node hides its value under, and the strongest one reachable from a schema.
// Holds: Only secret and personal hide a value; no child, wrapper or record key schema hides one from reached.

import { isModelSchema } from './node.ts';
import type { Schema, Sensitivity } from './types.ts';

export type Hiding = 'secret' | 'personal';

export function hiding(sensitivity: Sensitivity | undefined): Hiding | undefined {
  return sensitivity === 'public' ? undefined : sensitivity;
}

// Does:  The text a record key is written as outside the handler: itself, or its class and 1-based position if hidden.
export function keyText(mark: Hiding | undefined, key: string, position: number): string {
  return mark === undefined ? key : `[${mark}]#${position}`;
}

function strongest(marks: readonly (Sensitivity | undefined)[]): Hiding | undefined {
  if (marks.includes('secret')) {
    return 'secret';
  }
  return marks.includes('personal') ? 'personal' : undefined;
}

export function reached(schema: Schema): Hiding | undefined {
  if (!isModelSchema(schema)) {
    return undefined;
  }
  switch (schema.kind) {
    case 'string':
    case 'integer':
    case 'number':
    case 'boolean':
    case 'null':
      return hiding(schema.sensitivity);
    case 'literal':
      return undefined;
    case 'object':
      return strongest([schema.sensitivity, ...Object.values(schema.properties).map((property) => reached(property))]);
    case 'array':
      return strongest([schema.sensitivity, reached(schema.items)]);
    case 'record':
      return strongest([schema.sensitivity, schema.key.sensitivity, reached(schema.value)]);
    case 'union':
      return strongest([schema.sensitivity, ...schema.members.map((member) => reached(member))]);
    case 'optional':
    case 'exposed':
      return reached(schema.inner);
  }
}
