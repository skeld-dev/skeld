# Reporting a weakness

Report a security problem in skeld through a private GitHub advisory, with enough detail for the maintainers to reproduce it. A confirmed weakness is fixed in a new release, and you are credited.

| Part       | What to send                                                                    |
| ---------- | ------------------------------------------------------------------------------- |
| Version    | The package, its version and your Node version.                                 |
| Steps      | The smallest contract, request or program that shows it; a raw request is best. |
| Expected   | What skeld should have done, and what it did.                                   |
| Impact     | What an attacker can read, change or stop.                                      |
| Disclosure | Whether it is public anywhere, and whether you plan to publish.                 |

## How to report

Open a private advisory on GitHub: the **Security** tab of [`skeld-dev/skeld`](https://github.com/skeld-dev/skeld), then **Report a vulnerability**, or go straight to <https://github.com/skeld-dev/skeld/security/advisories/new>. Only you and the maintainer can read it.

Do not open a public issue, discussion or pull request for a suspected weakness. That hands the problem to everyone before a fix exists.

## What happens next

| Step      | What happens                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------- |
| Reproduce | The maintainer tries to reproduce the report and tells you what was found, including when skeld behaves as designed. |
| Fix       | A confirmed weakness is fixed in a new release of all four packages. Older versions are not patched.                 |
| Credit    | The release notes describe the fix and name you, if you want to be named.                                            |

No response time is promised, and there is no reward programme.

## In scope

The four published packages at their latest release: `@skeld/core`, `@skeld/auth`, `@skeld/openapi` and `@skeld/data`.

A report is in scope when skeld fails to do something these pages or the documentation say it does: a request that should be refused and is served, a value that should be masked and is written, a limit that does not hold, a check that can be bypassed. If you found it in an older version, say whether the latest still has it.

## Out of scope

| Not in scope                                                                                                                                               | Instead                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| A weakness in your own application, or in a service someone else built with skeld                                                                          | Report it to whoever runs that service.              |
| What [Known limits](known-limits.md) already lists                                                                                                         | Report it only if the limit is worse than described. |
| What [Who owns what](who-owns-what.md) names as the application's or the deployment's job, such as TLS in front of the service or your authorization rules | Yours to supply.                                     |
| Node, PostgreSQL, SQLite, a proxy or an identity provider                                                                                                  | Report it to that project.                           |
| The example programs and development tools in the repository                                                                                               | Open an ordinary issue.                              |
| This website                                                                                                                                               | Not part of a published package.                     |
| Results that need an attacker who already runs code in your process or already controls your database                                                      | Outside what skeld defends against.                  |

Please do not test against a service you do not own. Everything skeld does can be reproduced on your own machine.
