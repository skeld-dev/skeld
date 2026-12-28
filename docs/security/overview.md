# Security in skeld

Use the threat model to see where attacks can enter your service, which safeguards skeld provides and which ones you need to add.

## Why skeld is built this way

skeld checks input before your handler runs and filters the response before it leaves. When you log a value with its schema, skeld masks classified fields.

| Decision                            | What it means                                                                                                                       | What it prevents                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| One route contract                  | skeld uses the same declaration for handler types, request validation, response serialization and the typed client.                 | Differences between separately maintained definitions.                  |
| Compile schemas at startup          | skeld generates validators and serializers from your declarations. It never compiles request data.                                  | Code injection through input and repeated compilation on each request.  |
| Parse requests as data              | A closed object schema rejects undeclared fields. The JSON parser rejects keys that could change built-in objects.                  | Mass assignment, prototype pollution and unsafe deserialisation.        |
| Set explicit limits                 | Text, lists and maps need a maximum or a written exception. Defaults limit body size, nesting, headers, connections and wait times. | Unbounded work or memory use from a single input.                       |
| One error format                    | skeld writes `{ status, code, message, details? }`. Engine faults use a fixed 500 response.                                         | Stack traces, SQL text and file paths leaking through engine errors.    |
| Mask classified fields              | When you log a value with its schema, skeld replaces secret and personal fields with `[secret]` and `[personal]`.                   | Passwords, tokens and personal data reaching logs through those fields. |
| No third-party code in the packages | `@skeld/core` has no dependencies, and the other three packages need only core. No package runs a script when it is installed.      | A compromised dependency of a dependency arriving with the framework.   |

These checks can interrupt service. An invalid contract can stop startup. A malformed request can fail before the handler runs. A response that fails validation gets a 500.

## What stays with you

Your service defines access rules and controls its deployment.

| Yours                 | Why                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------- |
| Access rules          | Validation checks the request shape. `@skeld/auth` enforces the permissions you define.                       |
| Encryption in transit | skeld serves plain HTTP. Put a TLS terminator in front of it.                                                 |
| The code you run      | Your code, plugins and dependencies run with the full privileges of the process. skeld does not sandbox them. |

[Who owns what](who-owns-what.md) shows which OWASP ASVS requirements apply and who meets them.

## How this was assessed

| Method              | How it is applied                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| STRIDE threat model | The maintainers examine each trust boundary across the four packages. They record threats, controls, available evidence and gaps. |
| OWASP ASVS 5.0.0    | The assessment groups requirements by who provides each protection and whether you need to enable it.                             |
