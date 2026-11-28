# Modules

skeld is four packages. Start with core, and add the others when your service needs sign-in, a database or a published description of its API.

## The four packages

| Package                        | What it adds                                                                                  | Reach for it when                                         |
| ------------------------------ | --------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [`@skeld/core`](core.md)       | Contracts, the server, the typed client and logging.                                          | Always. Every skeld service starts here.                  |
| [`@skeld/auth`](auth.md)       | Who may call each route: sessions, API keys, tokens and sign-in through an identity provider. | A route should not be open to everyone.                   |
| [`@skeld/openapi`](openapi.md) | An OpenAPI document written from your contract.                                               | Someone outside your team needs to read or call your API. |
| [`@skeld/data`](data.md)       | PostgreSQL and SQLite through one query API.                                                  | Your service stores anything.                             |

## How they fit together

Core has no dependencies. Auth and data depend on core alone, and openapi needs only core beside it. All four share one version number and are released together, so you never have to work out which versions match.
