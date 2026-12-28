// Does:  Derives the copy of a schema in which closed objects are open, except inside an ambiguous union.
// Holds: A value only the copy accepts keeps every declared field; a schema that cannot promise that gets no copy.

import { createNode } from './create.ts';
import { isModelSchema, type ModelSchema } from './node.ts';
import type { ObjectSchema, Schema, UnionSchema } from './types.ts';

// Why: Schemas shared between routes keep one copy, so each copy's check and finish are compiled once.
const copies = new WeakMap<Schema, Schema>();

function childrenOf(schema: ModelSchema): readonly Schema[] {
  switch (schema.kind) {
    case 'object':
      return Object.values(schema.properties);
    case 'union':
      return schema.members;
    case 'array':
      return [schema.items];
    case 'record':
      return [schema.value];
    case 'optional':
    case 'exposed':
      return [schema.inner];
    case 'string':
    case 'integer':
    case 'number':
    case 'boolean':
    case 'null':
    case 'literal':
      return [];
  }
}

function contains(schema: Schema, test: (node: ModelSchema) => boolean): boolean {
  return isModelSchema(schema) && (test(schema) || childrenOf(schema).some((child) => contains(child, test)));
}

function isContainer(node: ModelSchema): boolean {
  return node.kind === 'object' || node.kind === 'array' || node.kind === 'record';
}

// Does:  Tells whether two or more members can hold an object or array, so a dropped field could change the match.
function isAmbiguous(schema: UnionSchema): boolean {
  let found = false;
  for (const member of schema.members) {
    if (contains(member, isContainer)) {
      if (found) {
        return true;
      }
      found = true;
    }
  }
  return false;
}

function isOpenObject(node: ModelSchema): boolean {
  return node.kind === 'object' && node.open !== undefined;
}

function openedObject(schema: ObjectSchema): Schema {
  const properties = Object.entries(schema.properties).map(([key, child]) => [key, copyOf(child)] as const);
  if (schema.open !== undefined && properties.every(([key, child]) => child === schema.properties[key])) {
    return schema;
  }
  return createNode({
    ...schema,
    properties: Object.fromEntries(properties),
    open: schema.open ?? 'undeclared fields are dropped',
  });
}

function openedUnion(schema: UnionSchema): Schema {
  if (isAmbiguous(schema)) {
    return schema;
  }
  const members = schema.members.map(copyOf);
  return members.every((member, index) => member === schema.members[index])
    ? schema
    : createNode({ ...schema, members });
}

function buildCopy(schema: ModelSchema): Schema {
  switch (schema.kind) {
    case 'object':
      return openedObject(schema);
    case 'union':
      return openedUnion(schema);
    case 'array': {
      const items = copyOf(schema.items);
      return items === schema.items ? schema : createNode({ ...schema, items });
    }
    case 'record': {
      const value = copyOf(schema.value);
      return value === schema.value ? schema : createNode({ ...schema, value });
    }
    case 'optional':
    case 'exposed': {
      const inner = copyOf(schema.inner);
      return inner === schema.inner ? schema : createNode({ ...schema, inner });
    }
    case 'string':
    case 'integer':
    case 'number':
    case 'boolean':
    case 'null':
    case 'literal':
      return schema;
  }
}

function copyOf(schema: Schema): Schema {
  if (!isModelSchema(schema)) {
    return schema;
  }
  const cached = copies.get(schema);
  if (cached !== undefined) {
    return cached;
  }
  const copy = buildCopy(schema);
  copies.set(schema, copy);
  return copy;
}

export function opened(schema: Schema): Schema {
  // Why: An open member drops a field its sibling declares, so relaxing anything around it could hide that loss.
  const losesFields = contains(
    schema,
    (node) => node.kind === 'union' && isAmbiguous(node) && contains(node, isOpenObject),
  );
  return losesFields ? schema : copyOf(schema);
}
