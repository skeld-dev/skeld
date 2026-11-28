// Does:  Describes prepared, source-backed scenarios for the static walkthrough library.
// Holds: Content is illustrative data; adding a scenario cannot enable runtime execution.
export const groups = [
  'Requests',
  'Access',
  'Responses',
  'Logging',
  'Database',
  'Startup',
  'Errors',
  'Request lifetime',
  'Browser policies',
  'Typed client',
  'API document',
] as const;
export interface Stage {
  title: string;
  code: string;
  detail: string;
}
export interface Example {
  id: string;
  group: (typeof groups)[number];
  title: string;
  note: string;
  question: string;
  inputLabel: string;
  input: string;
  stages: readonly [Stage, Stage, Stage];
  stopAt: 2 | 3;
  tone: 'positive' | 'warning';
  outcome: string;
  reason: string;
  outputLabel: string;
  output: string;
  outputNote: string;
  code: string;
  why: string;
  limit: string;
  docs: string;
  compare: string;
}
const stage = (title: string, code: string, detail: string): Stage => ({ title, code, detail });
const validation = '{ "status": 400,\n  "code": "VALIDATION",\n  "message": "Request validation failed" }';
const internal = '{ "status": 500,\n  "code": "INTERNAL",\n  "message": "Internal Server Error" }';
const inputCode = 'body: t.object({\n  name: t.string({ maxLength: 24 })\n})';
const inputStages = (valid: boolean, detail: string): Example['stages'] => [
  stage('Request arrives', 'POST /projects', 'A JSON body enters the route.'),
  stage('Validate input', 'string · maxLength: 24', detail),
  stage(
    'Route handler',
    'createProject(name)',
    valid ? 'Called with the validated name.' : 'Not called. No project created.',
  ),
];
function inputExample(id: string, title: string, note: string, input: string, detail: string, valid = false): Example {
  return {
    id,
    group: 'Requests',
    title,
    note,
    question: 'Will this request reach your handler?',
    inputLabel: 'Incoming JSON',
    input,
    stages: inputStages(valid, detail),
    stopAt: valid ? 3 : 2,
    tone: valid ? 'positive' : 'warning',
    outcome: valid ? '201 · The handler runs.' : '400 · Rejected before the handler.',
    reason: detail,
    outputLabel: 'Response body',
    output: valid ? '{ "name": "polar" }' : validation,
    outputNote: valid ? '201 Created · application/json' : 'Error envelope excerpt; field details omitted.',
    code: inputCode,
    why: 'The body schema is checked before the normal route handler receives it. A required string must be present, have the right type and satisfy its declared bounds.',
    limit:
      'Validation checks data, not identity or permission. Early onRequest hooks run before body validation and must treat input as untrusted.',
    docs: '/docs/concepts/request-lifecycle/',
    compare: valid ? 'long' : 'valid',
  };
}
const responseStages = (passed: boolean, detail: string): Example['stages'] => [
  stage('Handler returns', 'return { status, body }', 'Your application constructs a response.'),
  stage('Serialize response', 'Declared response schema', detail),
  stage(
    'Success body',
    'application/json',
    passed ? 'The declared response reaches the client.' : 'Not sent. A fixed error replaces it.',
  ),
];
const loggingStages = (detail: string): Example['stages'] => [
  stage('Application value', 'Synthetic example data', 'The handler has a value to log.'),
  stage('Log field handling', 'Classified or ordinary field', detail),
  stage('Log destination', 'Structured record', 'Inspect the field excerpt below.'),
];
const startupStages = (detail: string): Example['stages'] => [
  stage('Declare a route', 'Contract + handler', 'The application supplies its schemas.'),
  stage('Inspect at startup', 'await server.listen(…)', detail),
  stage('Accept requests', 'Listening socket', 'Not reached. Startup is refused.'),
];
export const examples: readonly Example[] = [
  inputExample(
    'valid',
    'Within the limit',
    'A short string reaches the handler.',
    '{ "name": "polar" }',
    '“polar” is a string with 5 characters, within the 24-character limit.',
    true,
  ),
  inputExample(
    'long',
    'Too long',
    'An overlong string stops at validation.',
    '{ "name": "a-project-name-that-is-too-long" }',
    'The name has 31 characters. The contract permits at most 24.',
  ),
  inputExample(
    'type',
    'Wrong type',
    'A number cannot stand in for a string.',
    '{ "name": 42 }',
    'The name is a number. skeld rejects it instead of coercing it into a string.',
  ),
  inputExample(
    'missing',
    'Missing required field',
    'A required field must be present.',
    '{}',
    'The required name field is missing. An optional field would need an explicit optional schema.',
  ),
  {
    id: 'omit',
    group: 'Responses',
    title: 'Extra field returned',
    note: 'Only declared fields go onto the wire.',
    question: 'Does everything you return leave the service?',
    inputLabel: 'Handler body',
    input: '{ "name": "polar",\n  "internalId": "prj_01" }',
    stages: responseStages(true, 'name is declared. internalId is omitted.'),
    stopAt: 3,
    tone: 'positive',
    outcome: '200 · The extra field is omitted.',
    reason:
      'The handler returned two fields. The response contract declares only name, so internalId is absent from the serialized body.',
    outputLabel: 'Response body',
    output: '{ "name": "polar" }',
    outputNote: '200 OK · application/json',
    code: `responses: {
  200: t.object({
    name: t.string({ maxLength: 24 })
  })
}`,
    why: 'Normal object responses are serialized through their declared schema. The handler can use richer internal objects without automatically sending every property.',
    limit:
      'This applies to declared normal responses. Early raw hook replies and errors you write have different disclosure rules.',
    docs: '/docs/concepts/request-lifecycle/',
    compare: 'mismatch',
  },
  {
    id: 'mismatch',
    group: 'Responses',
    title: 'Response has the wrong type',
    note: 'A broken response contract becomes 500.',
    question: 'What if your handler breaks its promise?',
    inputLabel: 'Handler body',
    input: '{ "name": 42 }',
    stages: responseStages(false, 'The declared name must be a string.'),
    stopAt: 2,
    tone: 'warning',
    outcome: '500 · The invalid body is not sent.',
    reason:
      'The handler already ran, but its result violates the response contract. skeld sends the fixed internal error instead of that body.',
    outputLabel: 'Response body',
    output: internal,
    outputNote: 'Fixed error envelope; the invalid value is absent.',
    code: `responses: {
  200: t.object({
    name: t.string({ maxLength: 24 })
  })
}
// Handler returns: { name: 42 }`,
    why: 'Response checks defend the outgoing boundary even when a cast, JavaScript caller or application bug bypasses TypeScript.',
    limit: 'A serialization failure cannot undo side effects the handler already performed.',
    docs: '/docs/guides/client-and-errors/',
    compare: 'omit',
  },
  {
    id: 'expose',
    group: 'Responses',
    title: 'Explicit secret exposure',
    note: 'An explicit opt-in permits disclosure.',
    question: 'Can a secret intentionally leave the service?',
    inputLabel: 'Handler body',
    input: '{ "token": "demo_token" }',
    stages: responseStages(true, 'This secret response field explicitly allows exposure.'),
    stopAt: 3,
    tone: 'warning',
    outcome: '200 · The secret value is sent.',
    reason:
      't.exposed(schema, reason) records an explicit disclosure decision. This response is allowed to contain the synthetic token.',
    outputLabel: 'Response body',
    output: '{ "token": "demo_token" }',
    outputNote: 'Synthetic token only. Explicit exposure permits the raw value.',
    code: `responses: {
  200: t.object({
    token: t.exposed(
      t.string({
        maxLength: 64, sensitivity: 'secret'
      }),
      'returned once at creation'
    )
  })
}`,
    why: 'A secret response field is refused unless its schema deliberately opts into exposure. The opt-in makes that decision visible in the contract.',
    limit: 'Exposure does not authorize the recipient. The application must decide who may receive this value.',
    docs: '/docs/guides/classification/',
    compare: 'secret-startup',
  },
  {
    id: 'secret-log',
    group: 'Logging',
    title: 'Secret in a classified log',
    note: 'The declared secret becomes [secret].',
    question: 'What reaches the log destination?',
    inputLabel: 'Submitted body',
    input: '{ "token": "demo_token" }',
    stages: loggingStages('The schema marks token as secret.'),
    stopAt: 3,
    tone: 'positive',
    outcome: 'The log contains a marker, not the token.',
    reason:
      "Passing the body through request.classified('body') carries its schema classification into the log projection.",
    outputLabel: 'Log field excerpt',
    output: '{ "input": { "token": "[secret]" } }',
    outputNote: 'Metadata and unrelated log fields omitted.',
    code: `token: t.string({
  maxLength: 64, sensitivity: 'secret'
})

request.log.info('received', {
  input: request.classified('body')
});`,
    why: 'The classified log field is projected using its declared schema. Secret nodes are replaced with the secret marker.',
    limit: 'This does not scan arbitrary messages for secrets. Raw strings and exposed values need separate care.',
    docs: '/docs/logging/logging/',
    compare: 'raw-log',
  },
  {
    id: 'personal-log',
    group: 'Logging',
    title: 'Personal data in a classified log',
    note: 'The email becomes [personal].',
    question: 'Does personal classification change log output?',
    inputLabel: 'Submitted body',
    input: '{ "email": "ada@example.test" }',
    stages: loggingStages('The schema marks email as personal.'),
    stopAt: 3,
    tone: 'positive',
    outcome: 'The email is masked in this log field.',
    reason:
      'The classified body carries the personal label to the logger, which writes [personal] in place of the email.',
    outputLabel: 'Log field excerpt',
    output: '{ "input": { "email": "[personal]" } }',
    outputNote: 'Metadata and unrelated log fields omitted.',
    code: `email: t.string({
  maxLength: 128, sensitivity: 'personal'
})

request.log.info('received', {
  input: request.classified('body')
});`,
    why: 'Personal values remain ordinary values for application code. Schema-aware logging supplies the classification needed to mask them.',
    limit:
      'Personal classification does not automatically hide a value in an HTTP response or a directly logged scalar.',
    docs: '/docs/guides/classification/',
    compare: 'raw-log',
  },
  {
    id: 'raw-log',
    group: 'Logging',
    title: 'Personal data logged directly',
    note: 'An ordinary scalar can disclose the value.',
    question: 'What if you leave the classification behind?',
    inputLabel: 'Application value',
    input: 'email = "ada@example.test"',
    stages: loggingStages('This call passes an ordinary string, without its schema.'),
    stopAt: 3,
    tone: 'warning',
    outcome: 'The email appears in the log.',
    reason:
      'The logger does not infer that an arbitrary string is personal data. The direct scalar field keeps its value.',
    outputLabel: 'Log field excerpt',
    output: '{ "email": "ada@example.test" }',
    outputNote: 'Synthetic email. This example intentionally shows disclosure.',
    code: `request.log.info('received', {
  email: request.body.email
});

// Compare with:
// input: request.classified('body')`,
    why: 'Classification is attached to a schema-aware log field, not to every future use of an ordinary string.',
    limit:
      'Secret wrappers have their own masking behavior. This example concerns an ordinary personal string, not a Secret object.',
    docs: '/docs/logging/logging/',
    compare: 'personal-log',
  },
  {
    id: 'secret-startup',
    group: 'Startup',
    title: 'Secret response without exposure',
    note: 'The route is refused before listening.',
    question: 'Can an unsafe declaration start serving?',
    inputLabel: 'Response field declaration',
    input: "token: t.string({\n  maxLength: 64, sensitivity: 'secret'\n})",
    stages: startupStages('A secret response field lacks explicit exposure.'),
    stopAt: 2,
    tone: 'warning',
    outcome: 'Startup refused · SECRET_IN_RESPONSE',
    reason:
      'skeld refuses the declaration when listen inspects the routes. No request is needed to discover this problem.',
    outputLabel: 'Startup error code',
    output: 'SECRET_IN_RESPONSE',
    outputNote: 'BootError excerpt. This is not an HTTP status.',
    code: `responses: {
  200: t.object({
    token: t.string({
      maxLength: 64, sensitivity: 'secret'
    })
  })
}`,
    why: 'A secret field in a response must explicitly declare exposure. The startup check makes accidental disclosure a configuration error.',
    limit:
      'Wrapping the field in t.exposed permits disclosure; it does not establish that disclosure is appropriate for a caller.',
    docs: '/docs/guides/classification/',
    compare: 'expose',
  },
  {
    id: 'unbounded',
    group: 'Startup',
    title: 'String without a bound',
    note: 'A missing maximum is a startup error.',
    question: 'What happens when you forget a bound?',
    inputLabel: 'Request field declaration',
    input: 'name: t.string({})',
    stages: startupStages('The string has no maximum or documented unbounded reason.'),
    stopAt: 2,
    tone: 'warning',
    outcome: 'Startup refused · UNBOUNDED_FIELD',
    reason: 'The route cannot start with this string declaration. Supply maxLength or an explicit unbounded reason.',
    outputLabel: 'Startup error code',
    output: 'UNBOUNDED_FIELD',
    outputNote: 'BootError excerpt. No request handler is running.',
    code: `// Invalid in TypeScript; also refused at runtime:
name: t.string({})

// Bounded declaration:
name: t.string({ maxLength: 24 })`,
    why: 'TypeScript requires bounds or a documented escape hatch. If JavaScript or a cast bypasses that check, startup inspection still refuses the unbounded declaration.',
    limit:
      'A field bound is one control. Body limits, aggregate traffic and downstream resource use still need their own limits.',
    docs: '/docs/api/core/schema/',
    compare: 'long',
  },
  {
    id: 'throw',
    group: 'Errors',
    title: 'Unexpected exception',
    note: 'An internal message stays out of the response.',
    question: 'Does a thrown error reveal its message?',
    inputLabel: 'Handler throws',
    input: 'throw new Error("database detail");',
    stages: [
      stage('Handler throws', 'Error', 'The application encounters an unexpected failure.'),
      stage('Default error path', 'Fixed internal error', 'The arbitrary message is not used as response content.'),
      stage('Client receives', '500 INTERNAL', 'The fixed envelope goes to the caller.'),
    ],
    stopAt: 3,
    tone: 'warning',
    outcome: '500 · A fixed error reaches the caller.',
    reason: 'The default response does not repeat the arbitrary exception message.',
    outputLabel: 'Response body',
    output: internal,
    outputNote: 'The string “database detail” is absent from this response.',
    code: `throw new Error('database detail');

// Default response code: INTERNAL`,
    why: 'An unexpected exception is not treated as a message you approved for the client.',
    limit:
      'Logs and diagnostics are separate outputs. A custom error handler or deliberate HttpError can change what the caller receives.',
    docs: '/docs/guides/client-and-errors/',
    compare: 'http-error',
  },
  {
    id: 'http-error',
    group: 'Errors',
    title: 'Intentional HTTP error',
    note: 'Your code and message are response content.',
    question: 'When does an error message reach the caller?',
    inputLabel: 'Handler throws',
    input: 'new HttpError(409, "NAME_TAKEN",\n  "Choose another name")',
    stages: [
      stage('Handler throws', 'HttpError', 'The application chooses an HTTP error.'),
      stage('Error response', '409 · NAME_TAKEN', 'The message you wrote is response content.'),
      stage('Client receives', 'Choose another name', 'The caller can read that message.'),
    ],
    stopAt: 3,
    tone: 'positive',
    outcome: '409 · The intended message is sent.',
    reason:
      'An HttpError deliberately supplies a status, code and caller-facing message. Write that message for the recipient.',
    outputLabel: 'Response body',
    output: '{ "status": 409,\n  "code": "NAME_TAKEN",\n  "message": "Choose another name" }',
    outputNote: 'An intentional application error.',
    code: `throw new HttpError(
  409, 'NAME_TAKEN',
  'Choose another name'
);`,
    why: 'Known application failures can communicate a useful, deliberate error without exposing an unexpected exception.',
    limit:
      'Do not put private values in this message. Response-schema classification does not automatically redact the text of an HttpError you write.',
    docs: '/docs/guides/client-and-errors/',
    compare: 'throw',
  },
  {
    id: 'deadline',
    group: 'Request lifetime',
    title: 'Async work exceeds its deadline',
    note: 'The response times out; late work needs care.',
    question: 'What does a request deadline actually stop?',
    inputLabel: 'Configured behavior',
    input: 'handlerTimeoutMs: 20\nhandler awaits work lasting 100 ms',
    stages: [
      stage('Handler waits', 'Pending promise', 'The request is waiting on asynchronous work.'),
      stage('Deadline expires', 'Request signal aborts', 'skeld finishes the request with a timeout.'),
      stage('Success result', 'Late return value', 'Not used. The late success result is discarded.'),
    ],
    stopAt: 2,
    tone: 'warning',
    outcome: '503 · The request times out.',
    reason:
      'The request signal aborts and the late result is discarded. Work that ignores cancellation can still continue.',
    outputLabel: 'Response body',
    output: '{ "status": 503,\n  "code": "TIMEOUT",\n  "message": "Request timed out" }',
    outputNote: 'Illustrated order only; animation is not a timing measurement.',
    code: `createServer({ handlerTimeoutMs: 20 });

// Handler:
await workThatTakes100ms();
return { status: 200, body: { ok: true } };`,
    why: 'The request deadline starts at the first body or application promise wait and persists across later waits. It bounds asynchronous request waiting.',
    limit:
      'It cannot preempt synchronous JavaScript or undo side effects. Timer delivery can be late if the event loop is blocked.',
    docs: '/docs/concepts/request-lifecycle/',
    compare: 'cancel',
  },
  {
    id: 'cancel',
    group: 'Request lifetime',
    title: 'The caller disconnects',
    note: 'Cooperative work can observe cancellation.',
    question: 'Does the handler know the caller has gone?',
    inputLabel: 'Prepared event sequence',
    input: 'Handler awaits work.\nThe client closes its connection.',
    stages: [
      stage('Handler waits', 'request.signal', 'Work has already started.'),
      stage('Client disconnects', 'Signal aborts', 'Cooperative work observes cancellation.'),
      stage('Normal response', 'Closed connection', 'No response delivery can be assumed.'),
    ],
    stopAt: 2,
    tone: 'warning',
    outcome: 'Disconnected · No guaranteed response.',
    reason:
      'The request signal lets your work react to the lost caller. In this example, the work checks that signal and stops.',
    outputLabel: 'Application observation',
    output: 'request.signal.aborted === true',
    outputNote: 'This is a signal observation, not an HTTP response body.',
    code: `// Pass the request signal to cooperative work:
await doWork({ signal: request.signal });`,
    why: 'Cancellation is communicated through the request signal. Code and downstream libraries have to honor it to stop their own work.',
    limit: 'Disconnecting does not roll back a write or forcibly terminate arbitrary application code.',
    docs: '/docs/concepts/request-lifecycle/',
    compare: 'deadline',
  },
  {
    id: 'cors',
    group: 'Browser policies',
    title: 'Origin outside the CORS list',
    note: 'No read grant does not mean no handler.',
    question: 'Does CORS prevent a request from executing?',
    inputLabel: 'Request headers',
    input: 'Origin: https://other.example.test',
    stages: [
      stage('GET arrives', 'An unlisted origin', 'This is an actual request, not a preflight.'),
      stage('Route executes', 'Handler runs', 'CORS alone does not reject the GET.'),
      stage('Response headers', 'No CORS grant', 'The browser does not grant cross-origin script access.'),
    ],
    stopAt: 3,
    tone: 'warning',
    outcome: 'The handler runs; no CORS read grant is sent.',
    reason:
      'An unlisted origin receives no Access-Control-Allow-Origin header. That controls browser reading, not application authorization.',
    outputLabel: 'Response excerpt',
    output: 'HTTP 200\nAccess-Control-Allow-Origin: (absent)',
    outputNote: 'Header behavior is prepared. This page is not performing a cross-origin browser test.',
    code: `createServer({
  cors: {
    origins: ['https://app.example.test']
  }
});`,
    why: 'CORS governs whether browser code can read a cross-origin response. Preflight requests have a separate decision path.',
    limit:
      'CORS does not authenticate callers. POST, PUT, PATCH and DELETE also face the separate cross-site mutation policy.',
    docs: '/docs/guides/browser-security/',
    compare: 'csrf',
  },
  {
    id: 'csrf',
    group: 'Browser policies',
    title: 'Untrusted cross-site mutation',
    note: 'A foreign POST is refused before hooks.',
    question: 'Where is an untrusted cross-site write stopped?',
    inputLabel: 'Request headers',
    input: 'Origin: https://other.example.test\nSec-Fetch-Site: cross-site',
    stages: [
      stage('POST is routed', 'Mutation request', 'The target route exists.'),
      stage('Cross-site check', 'Origin is not trusted', 'The request is refused before onRequest.'),
      stage('Hooks and handler', 'Application code', 'Not reached for this refusal.'),
    ],
    stopAt: 2,
    tone: 'warning',
    outcome: '403 · The mutation is refused.',
    reason: 'A foreign origin with cross-site evidence does not pass the configured mutation policy.',
    outputLabel: 'Response code',
    output: '403 · CROSS_ORIGIN',
    outputNote: 'Prepared core policy decision under these exact headers.',
    code: `createServer({
  publicOrigin: 'https://api.example.test',
  csrf: { trustedOrigins: [] }
});`,
    why: 'The cross-site check runs after routing and before onRequest for mutation methods. Its trusted origins are separate from the CORS read list.',
    limit:
      'Non-browser callers can forge these headers. Passing this policy is not authentication, and GET/HEAD do not undergo this check.',
    docs: '/docs/guides/browser-security/',
    compare: 'cors',
  },
  {
    id: 'client-shape',
    group: 'Typed client',
    title: 'Server reply breaks the contract',
    note: 'The client rejects unexpected response data.',
    question: 'Can a typed client trust any successful response?',
    inputLabel: 'Remote response body',
    input: '{ "name": 42 }',
    stages: [
      stage('Read response', 'HTTP 200', 'A success status arrives from the remote service.'),
      stage('Validate declared body', 'name must be a string', 'The payload violates the client contract.'),
      stage('Typed success value', 'Client call resolves', 'Not reached. The client promise rejects.'),
    ],
    stopAt: 2,
    tone: 'warning',
    outcome: 'Client rejects · INVALID_RESPONSE',
    reason: 'A success status alone does not establish that the response matches the declared body schema.',
    outputLabel: 'Client error code',
    output: 'INVALID_RESPONSE',
    outputNote: 'HttpError with status: null; the remote server still sent HTTP 200.',
    code: `responses: {
  200: t.object({
    name: t.string({ maxLength: 24 })
  })
}

await client.readProject();`,
    why: 'The client validates declared JSON responses at runtime before returning their typed value.',
    limit:
      'An undeclared response status has an unknown body. Contract validation does not establish the remote service’s identity or business correctness.',
    docs: '/docs/guides/client-and-errors/',
    compare: 'client-size',
  },
  {
    id: 'client-size',
    group: 'Typed client',
    title: 'Remote response is too large',
    note: 'The client stops reading at its byte limit.',
    question: 'What if a remote response keeps growing?',
    inputLabel: 'Prepared response',
    input: 'maxResponseBytes: 128\nRemote body: 512 bytes',
    stages: [
      stage('Read response', 'Bounded body reader', 'Bytes arrive from a remote service.'),
      stage('Check byte limit', 'More than 128 bytes', 'The client refuses the oversized body.'),
      stage('Typed success value', 'Client call resolves', 'Not reached. The client promise rejects.'),
    ],
    stopAt: 2,
    tone: 'warning',
    outcome: 'Client rejects · RESPONSE_TOO_LARGE',
    reason: 'The configured response byte limit is exceeded. The client stops reading and rejects the call.',
    outputLabel: 'Client error code',
    output: 'RESPONSE_TOO_LARGE',
    outputNote: 'Client-side error, not a status sent by the remote service.',
    code: `const client = createClient(contract, {
  baseUrl: 'https://api.example.test',
  maxResponseBytes: 128
});`,
    why: 'The typed client bounds response bytes as well as validating declared JSON shapes. maxResponseBytes overrides the derived byte limit.',
    limit: 'A byte limit does not replace a request deadline or validate the business meaning of the response.',
    docs: '/docs/guides/client-and-errors/',
    compare: 'client-shape',
  },
  {
    id: 'access-undeclared',
    group: 'Access',
    title: 'Route with no access rule',
    note: 'With auth installed, a route must say who may call it.',
    question: 'What if a route forgets to say who may call it?',
    inputLabel: 'Route declaration',
    input: "readNote: {\n  method: 'GET',\n  path: '/notes/:id',\n  responses: { 200: note }\n}",
    stages: startupStages('The route declares no access on a server with a gate.'),
    stopAt: 2,
    tone: 'warning',
    outcome: 'Startup refused · ACCESS_UNDECLARED',
    reason: 'The server uses @skeld/auth and this route declares no access, so listen rejects and names the route.',
    outputLabel: 'Startup error',
    output: 'ACCESS_UNDECLARED\nRoute readNote (GET /notes/:id):\ndeclares no access on a server with a gate',
    outputNote: 'Rejected by listen. The server does not start.',
    code: `readNote: {
  method: 'GET',
  path: '/notes/:id',
  access: { policy: 'notes', action: 'read' },
  responses: { 200: note }
}`,
    why: "On a server that uses @skeld/auth, every route declares access: 'public', 'optional', or a policy and an action. A missing declaration is found at startup, not at the first request.",
    limit:
      'The check shows that a rule was declared, not that it is the right rule. Deciding who may read which record is yours.',
    docs: '/docs/guides/auth/',
    compare: 'access-missing',
  },
  {
    id: 'access-missing',
    group: 'Access',
    title: 'No credential',
    note: 'A protected route answers 401 before the handler.',
    question: 'What does a caller with no credential get?',
    inputLabel: 'Incoming request',
    input: 'GET /notes/n_1\n(no cookie, no Authorization header)',
    stages: [
      stage('Request arrives', 'GET /notes/:id', 'The route names a policy.'),
      stage('Check the credential', 'policy: notes', 'None was sent.'),
      stage('Route handler', 'readNote(id)', 'Not called.'),
    ],
    stopAt: 2,
    tone: 'warning',
    outcome: '401 · CREDENTIAL_MISSING',
    reason:
      'The route is protected by a policy and the request carries no credential, so the gate answers before the handler runs.',
    outputLabel: 'Response body',
    output: '{ "status": 401,\n  "code": "CREDENTIAL_MISSING",\n  "message": "Credential required" }',
    outputNote: '401 Unauthorized · application/json',
    code: "access: { policy: 'notes', action: 'read' }",
    why: 'Identity is checked before the body is read, and only an explicit admit runs the handler.',
    limit:
      'This shows that a credential is required, not that any credential is enough. The policy still decides each request.',
    docs: '/docs/guides/auth/',
    compare: 'access-denied',
  },
  {
    id: 'access-denied',
    group: 'Access',
    title: 'Signed in, not allowed',
    note: "A policy's action answers false.",
    question: 'What if the caller is signed in but may not do this?',
    inputLabel: 'Incoming request',
    input: 'GET /notes/n_1\nCookie: a live session of user u_2',
    stages: [
      stage('Check the credential', 'session cookie', 'A live session is found.'),
      stage('Decide the action', 'notes · read', 'The policy answers false.'),
      stage('Route handler', 'readNote(id)', 'Not called.'),
    ],
    stopAt: 2,
    tone: 'warning',
    outcome: '403 · ACCESS_DENIED',
    reason: "The session is valid, and the policy's action refuses this caller. The handler does not run.",
    outputLabel: 'Response body',
    output: '{ "status": 403,\n  "code": "ACCESS_DENIED",\n  "message": "Access denied" }',
    outputNote: '403 Forbidden · application/json',
    code: "access: { policy: 'notes', action: 'read' }",
    why: 'Only an explicit admit runs the handler. A false answer, a throw, a timeout or a malformed answer never admits.',
    limit:
      'skeld enforces the rule you wrote. Whether user u_2 should be able to read this note is your rule to get right.',
    docs: '/docs/guides/auth/',
    compare: 'access-hidden',
  },
  {
    id: 'access-hidden',
    group: 'Access',
    title: 'Not a member of the tenant',
    note: 'A non-member gets 404, not 403.',
    question: 'Should a stranger learn that a record exists?',
    inputLabel: 'Incoming request',
    input: 'GET /projects/p_9\nCookie: a live session of user u_2',
    stages: [
      stage('Check the credential', 'session cookie', 'A live session is found.'),
      stage('Check membership', 'tenant.member', 'The caller is not a member of this tenant.'),
      stage('Route handler', 'readProject(id)', 'Not called.'),
    ],
    stopAt: 2,
    tone: 'warning',
    outcome: '404 · NOT_FOUND',
    reason: "The policy's tenant rule answers false, so the reply is the same as for a project that does not exist.",
    outputLabel: 'Response body',
    output: '{ "status": 404,\n  "code": "NOT_FOUND",\n  "message": "Not found" }',
    outputNote: '404 Not Found · application/json',
    code: "access: { policy: 'projects', action: 'read' }",
    why: 'A tenant rule is tested before any action and answers a non-member 404, so the response does not confirm that the record exists.',
    limit: 'skeld applies the tenant rule you wrote. Which users belong to which tenant is yours to get right.',
    docs: '/docs/guides/auth/',
    compare: 'access-denied',
  },
  {
    id: 'sql-value',
    group: 'Database',
    title: 'A value that looks like SQL',
    note: 'An interpolated value travels as a parameter.',
    question: 'Can request text become part of a query?',
    inputLabel: 'Path parameter',
    input: 'id = "1; drop table tasks"',
    stages: [
      stage('Request value', 'request.params.id', 'A validated string from the path.'),
      stage('Build the query', `sql\`… where id = \${id}\``, 'The value is sent as a parameter.'),
      stage('Database', 'one select statement', 'Runs the statement that was written.'),
    ],
    stopAt: 3,
    tone: 'positive',
    outcome: 'The query text is unchanged.',
    reason:
      'Query text comes only from the literal parts of the sql tag. The value reaches the database as a parameter and is compared, not executed.',
    outputLabel: 'Sent to PostgreSQL',
    output: 'select id, title from tasks where id = $1\n$1 = "1; drop table tasks"',
    outputNote: 'No row matches, so the handler gets an empty result.',
    code: `const [task] = await db.for(request).query(
  sql\`select id, title from tasks where id = \${request.params.id}\`,
  Task
);`,
    why: 'Queries are written only with the sql tagged template, so every interpolated value is sent as a parameter and never as query text.',
    limit:
      'Two calls take SQL as a string: script(text) and query(text) through toPgPool. A request value joined into those is still injection.',
    docs: '/docs/guides/data/',
    compare: 'sql-row',
  },
  {
    id: 'sql-row',
    group: 'Database',
    title: 'A row with an extra column',
    note: 'Rows are cut to the columns the schema declares.',
    question: 'Does every column a query returns reach your handler?',
    inputLabel: 'Row from the database',
    input: '{ "id": "t_1", "title": "Ship",\n  "internal_note": "do not show" }',
    stages: [
      stage('Query runs', 'select * from tasks', 'The database returns three columns.'),
      stage('Apply the row schema', 'Task: id, title', 'internal_note is not declared and is dropped.'),
      stage('Handler', 'task', 'Receives the checked row.'),
    ],
    stopAt: 3,
    tone: 'positive',
    outcome: 'The undeclared column is dropped.',
    reason: 'The query names a row schema. Each row keeps only the declared columns, and each kept value is checked.',
    outputLabel: 'Row the handler receives',
    output: '{ "id": "t_1", "title": "Ship" }',
    outputNote: 'A declared column that is missing fails with ROW_INVALID and returns no rows.',
    code: `const Task = t.object({
  id: t.string({ maxLength: 36 }),
  title: t.string({ maxLength: 200 })
});`,
    why: 'A stored value is input too. A query that names a schema returns rows cut to their declared columns and checked.',
    limit: 'The check applies where a query names a row schema.',
    docs: '/docs/guides/data/',
    compare: 'sql-value',
  },
  {
    id: 'sql-pool',
    group: 'Database',
    title: 'The pool is full',
    note: 'A saturated pool answers 503 with no database text.',
    question: 'What does a client see when the database cannot keep up?',
    inputLabel: 'Pool state',
    input: 'connections: 10 of 10 in use\nwaiters: 50 of 50',
    stages: [
      stage('Handler queries', 'db.for(request).query(…)', 'It asks the pool for a connection.'),
      stage('Wait for a connection', 'maxWaiters: 50', 'The queue is already full.'),
      stage('Run the statement', 'PostgreSQL', 'Not reached.'),
    ],
    stopAt: 2,
    tone: 'warning',
    outcome: '503 · Service unavailable',
    reason:
      'The pool has no free connection and its queue of waiters is full, so the call fails at once with POOL_FULL.',
    outputLabel: 'What the client sees',
    output: 'HTTP 503\nmessage: "Service unavailable"',
    outputNote: 'What the database said is held in a private field that printing and serialising do not show.',
    code: `// The pool's defaults
maxConnections: 10,
maxWaiters: 50,
acquireTimeoutMs: 5000`,
    why: 'A pool has 10 connections and 50 waiters by default, and a wait ends after 5 s. Past that, a call fails at once instead of queueing without limit.',
    limit:
      'The pool bounds waiting, not the work. A slow statement still holds its connection until it ends or its request is aborted.',
    docs: '/docs/reference/data/',
    compare: 'sql-value',
  },
  {
    id: 'openapi-secret',
    group: 'API document',
    title: 'A secret field in a response',
    note: 'Generation refuses to publish it.',
    question: 'Can a secret end up in the published API document?',
    inputLabel: 'Response schema',
    input: "200: t.object({\n  token: t.string({\n    maxLength: 64,\n    sensitivity: 'secret'\n  })\n})",
    stages: [
      stage('Read the contract', 'createOpenApi(contract)', 'Each route is checked alone.'),
      stage('Check its schemas', "sensitivity: 'secret'", 'A secret in a response is not marked exposed.'),
      stage('Return a document', '{ document, diagnostics }', 'Not reached. No partial document.'),
    ],
    stopAt: 2,
    tone: 'warning',
    outcome: 'Generation refused · INVALID_SCHEMA',
    reason:
      'The response would send a field declared secret, and nothing marks it as exposed. The call throws and its location names the route.',
    outputLabel: 'Thrown error',
    output: 'OpenApiError\ncode: INVALID_SCHEMA\nmessage: Invalid documentation schema',
    outputNote: 'No document is returned.',
    code: `token: t.exposed(
  t.string({
    maxLength: 64, sensitivity: 'secret'
  }),
  'returned once at creation'
)`,
    why: 'The document is generated from the same contract the server enforces, under the same rule: a secret leaves only where it is marked exposed.',
    limit:
      'The document describes the contract, not the running service, and it publishes the data class of each field.',
    docs: '/docs/guides/openapi/',
    compare: 'openapi-extension',
  },
  {
    id: 'openapi-extension',
    group: 'API document',
    title: 'A rule OpenAPI cannot express',
    note: 'A stricter rule is carried as an extension.',
    question: 'What if OpenAPI has no keyword for a rule?',
    inputLabel: 'Schema',
    input: 'name: t.string({ maxLength: 24 })',
    stages: [
      stage('Read the contract', 'createOpenApi(contract)', 'Each schema is mapped from a fixed list of fields.'),
      stage('Map the bound', 'maxLength: 24', 'skeld counts UTF-16 code units; JSON Schema counts characters.'),
      stage('Return a document', '{ document, diagnostics }', 'The bound is written as an extension.'),
    ],
    stopAt: 3,
    tone: 'positive',
    outcome: 'Document returned, with a diagnostic.',
    reason:
      'The bound is written as x-skeld-maxLengthUtf16 and never as maxLength, and a UTF16_LENGTH diagnostic gives its location.',
    outputLabel: 'Generated schema, as YAML',
    output: 'name:\n  type: string\n  x-skeld-maxLengthUtf16: 24',
    outputNote: 'diagnostics: [{ code: "UTF16_LENGTH", location, message }]',
    code: 'const { document, diagnostics } = createOpenApi(contract, options);',
    why: 'Where OpenAPI has no keyword for a rule core enforces, generation writes an x-skeld- extension and adds a diagnostic with the location.',
    limit: 'A tool that ignores the extensions validates less than core does. It never validates more.',
    docs: '/docs/guides/openapi/',
    compare: 'openapi-secret',
  },
];
