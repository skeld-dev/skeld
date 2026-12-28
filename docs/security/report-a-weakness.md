# Reporting a weakness

Report suspected security problems privately. Include steps the maintainers can reproduce. They fix confirmed weaknesses in a new release and credit you if you wish.

| Part       | What to send                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------- |
| Version    | Give the package name, package version and Node version.                                      |
| Steps      | Send the smallest contract, request or program that shows the problem. A raw request is best. |
| Expected   | Describe what you expected and what happened.                                                 |
| Impact     | What an attacker can read, change or stop.                                                    |
| Disclosure | Whether it is public anywhere, and whether you plan to publish.                               |

## How to report

Do not open a public issue, discussion or pull request. Public reports can expose users before a fix is available.

[Report a vulnerability](https://github.com/skeld-dev/skeld/security/advisories/new) privately on GitHub. You can also select **Security** in [skeld-dev/skeld](https://github.com/skeld-dev/skeld), then **Report a vulnerability**.

## What happens next

| Step      | What happens                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------ |
| Reproduce | The maintainers try to reproduce the report and tell you what was found, including when skeld behaves as designed. |
| Fix       | A confirmed weakness is fixed in a new release of all four packages. Older versions are not patched.               |
| Credit    | The release notes describe the fix and name you, if you want to be named.                                          |

The maintainers do not promise a response time or offer rewards.

## In scope

Reports cover the latest release of `@skeld/core`, `@skeld/auth`, `@skeld/openapi` and `@skeld/data`.

Report a failure of a documented protection. Examples include an accepted request that should fail, an exposed secret or a bypassed limit. If you found the issue in an older release, say whether it affects the latest release.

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

Test only on a service you own. Use a local service to reproduce the problem.
