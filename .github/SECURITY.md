# Security policy

Report a security problem in skeld privately, with enough detail for the maintainers to reproduce it. The same policy, with the threat model and the known limits, is at <https://skeld.dev/security/>.

## Reporting a vulnerability

Open a private advisory: this repository's **Security** tab, then **Report a vulnerability**, or go straight to <https://github.com/skeld-dev/skeld/security/advisories/new>. Only you and the maintainer can read it.

Do not open a public issue or pull request for a suspected weakness. That hands the problem to everyone before a fix exists.

## What to send

| Part       | What to send                                                                    |
| ---------- | ------------------------------------------------------------------------------- |
| Version    | The package, its version and your Node version.                                 |
| Steps      | The smallest contract, request or program that shows it; a raw request is best. |
| Expected   | What skeld should have done, and what it did.                                   |
| Impact     | What an attacker can read, change or stop.                                      |
| Disclosure | Whether it is public anywhere, and whether you plan to publish.                 |

Leave out real credentials, tokens and personal data. A made-up value shows the problem as well.

## What happens next

| Step      | What happens                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------- |
| Reproduce | The maintainer tries to reproduce the report and tells you what was found, including when skeld behaves as designed. |
| Fix       | A confirmed weakness is fixed in a new release of all four packages.                                                 |
| Credit    | The release notes describe the fix and name you, if you want to be named.                                            |

No response time is promised, and there is no reward programme.

## Supported versions

`@skeld/core`, `@skeld/auth`, `@skeld/openapi` and `@skeld/data` share one version and are released together. Only the latest release is supported: a fix ships as a new release, and older versions are not patched.

## Scope

In scope: the four packages, where one fails to do something its documentation says it does.

Out of scope:

- A weakness in an application built with skeld. Report it to whoever runs that application.
- Anything the [known limits](https://skeld.dev/security/known-limits/) already list, unless a limit is worse than described.
- Node, PostgreSQL, SQLite, a proxy or an identity provider. Report it to that project.
- The example programs, the development tools and the website in this repository. Open an ordinary issue.
- Results that need an attacker who already runs code in your process or already controls your database.

Please do not test against a service you do not own.
