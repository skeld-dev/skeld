# @skeld/core

The framework itself. You describe each route once, and core checks what comes in, what goes out and what gets logged against that description.

| Part     | Detail                                                       |
| -------- | ------------------------------------------------------------ |
| Install  | npm install @skeld/core                                      |
| Needs    | Node 26.12 or later, and nothing else                        |
| Includes | Contracts, schemas, the server, the typed client and logging |

## What it is

The part of skeld every service uses. You write a contract: each route, what it accepts and what it returns. From that one description core builds the checks on incoming requests, the shape of outgoing responses, the types your handler sees, and a client that other code can call your service with.

## Should you use it

### What it is not

- A full application framework. It has no accounts and no database layer, which are separate modules, and it renders no pages.
- An HTTPS server. It serves plain HTTP and expects something in front of it to handle TLS.
- A permission system. It checks that a request is well formed, not that the caller is allowed to make it.

### When to reach for it

- You are building an HTTP service in TypeScript on Node.
- The service handles data you would not want in a log or sent to the wrong caller.
- You want mistakes found when the service starts, not in production.

### What good looks like

- Every text field, list and map has a stated maximum.
- Fields that hold secrets or personal data are marked, so logs mask them.
- Responses declare exactly the fields a caller should see.
- Other services call yours through the typed client, not hand-written requests.

## Where to go next

- [Install skeld](/docs/guides/install/)
- [Design a contract](/docs/guides/contracts/)
- [Core behavior reference](/docs/reference/core/)
- [Core API](/docs/api/#core-api)
