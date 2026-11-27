// Does:  Compiles the emitted check and serializer source into functions, at the one code-generation site.
// Holds: Only source emitted from the declaration is compiled here; nothing from a request ever reaches it.

import type { Check, Schema } from '../schema/types.ts';
import { emitCheck } from './emit.ts';
import { emitSerializer } from './emit-serializer.ts';
import { escaped } from './escape.ts';
import type { Serializer } from './types.ts';

function isCheck(value: unknown): value is Check {
  return typeof value === 'function';
}

type MakeWrite = (escaper: typeof escaped) => Serializer['write'];

function isMakeWrite(value: unknown): value is MakeWrite {
  return typeof value === 'function';
}

function compile<F>(source: string, isMade: (made: unknown) => made is F): F {
  // Why: Declared numbers pass Number.isFinite and strings and keys pass JSON.stringify before they enter the source.
  // biome-ignore lint/nursery/noImpliedEval: ADR-019 declared-source compile site; codeql[js/unsafe-code-construction]
  const made: unknown = new Function(`return ${source}`)();
  if (!isMade(made)) {
    throw new TypeError('the emitted source is not a function expression');
  }
  return made;
}

// Does:  Compiles a schema's check; with wellFormed, as request validation runs it, a string must be well-formed too.
export function generateCheck(schema: Schema, wellFormed = false): Check {
  return compile(emitCheck(schema, wellFormed), isCheck);
}

export function generateSerializer(schema: Schema): Serializer {
  const { source, refusals } = emitSerializer(schema);
  // Why: The emitted source is a factory that takes the escaper, so the serializer closes over it and needs no global.
  return Object.freeze({ write: compile(source, isMakeWrite)(escaped), refusals: Object.freeze([...refusals]) });
}

// Does:  Tells whether code generation is allowed: the EvalError when the runtime forbids it, null when it works.
export function probeCodegen(): EvalError | null {
  try {
    compile('function probe() {\nreturn true;\n}', isCheck);
    return null;
  } catch (error) {
    if (error instanceof EvalError) {
      return error;
    }
    throw error;
  }
}
