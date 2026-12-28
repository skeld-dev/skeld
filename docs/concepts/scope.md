# What skeld does and does not do

skeld builds HTTP APIs that take and return JSON. This page lists what it leaves out, so you can decide before you start.

A route takes a JSON or `text/plain` body and returns one complete JSON body, or none. Every route comes from a contract, and the contract is what the validators, the serializer and the typed client are built from.

| Not included                                          | What happens                                                                        | What to use                                                           |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| HTML form posts (`application/x-www-form-urlencoded`) | 415 `UNSUPPORTED_MEDIA_TYPE` on a route with a body; a route without one ignores it | Send the form's values as JSON                                        |
| File uploads (`multipart/form-data`)                  | 415 `UNSUPPORTED_MEDIA_TYPE` on a route with a body; a route without one ignores it | Upload straight to object storage and send the API a reference        |
| Streamed responses and server-sent events             | A handler returns one complete body                                                 | Page the result, or run a separate service                            |
| WebSockets                                            | There is no WebSocket support                                                       | A separate service                                                    |
| Static files and a built frontend                     | There is no static file helper                                                      | A proxy or CDN: see [Serve a frontend](../guides/serve-a-frontend.md) |
| Pages rendered on the server                          | There is no template or HTML support                                                | A frontend framework that calls the API                               |
| HTTP/2 and TLS                                        | The server speaks plain HTTP/1.1                                                    | A proxy in front that terminates both                                 |

There is also no starter template, development command or migration runner. [Install skeld](../guides/install.md) starts from an empty project, and [Project structure](../guides/project-structure.md) says where things go as it grows.

[Security boundaries](security-boundaries.md) covers the other half: what skeld enforces and what your application must supply.
