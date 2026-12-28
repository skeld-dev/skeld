# Serve a frontend

skeld serves the API and something else serves the page: your frontend's development server while you work, and a proxy or CDN in production. Both arrangements below put the page and the API on one origin, so you need no CORS settings.

## Choose the paths

Give the API its own prefixes and keep the page out of them. This guide uses `/api/` for your routes and `/auth/` for the routes of `@skeld/auth`.

The client needs an absolute URL. In a page on the same origin, use the page's own:

```ts
const client = createClient(contract, { baseUrl: location.origin });
```

If people sign in with sessions, add the session credential described in [Connect a browser](browser-security.md#let-the-browser-manage-cookies).

## In development, behind Vite

Let Vite serve the page and forward the API's paths:

```ts
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '^/api/': 'http://localhost:3000',
      '^/auth/': 'http://localhost:3000',
    },
  },
});
```

Keep the slash at the end of each rule. A bare `/api` also matches a source file such as `/api.ts`, so Vite would send that file's request to the API and the page would not load.

Start the API with the address in the browser's address bar as its public origin:

```ts
const server = createServer({ publicOrigin: 'http://localhost:5173' });
```

Give `createAuth` the same address as its `origin`. The browser sends that address as `Origin` on every unsafe request, and the cross-site check compares it with `publicOrigin`.

Session cookies are `Secure`. Chromium keeps them on `http://localhost`, but a page opened over plain HTTP at a network address does not get a working session. Check any other browser you develop with.

## In production, behind a proxy or CDN

1. Build the frontend and let the proxy or CDN serve the built files.
2. Forward `/api/` and `/auth/` to the skeld service.
3. Set `publicOrigin`, and the `origin` of `createAuth`, to the public `https` address.
4. Set `trustProxy` to the proxy's address, so `request.clientAddress` is the client and not the proxy.

Set the page's own headers, such as its caching and its Content-Security-Policy, where the page is served. skeld's defaults are for API responses. [Run a service](running-a-service.md) covers the proxy settings and timeouts.

## When the page has another origin

If the page is at `https://app.example.com` and the API at `https://api.example.com`, the browser needs CORS and the cross-site check needs to trust the page. [Connect a browser](browser-security.md) covers both.

skeld has no helper for serving the built files from the API's own process. See [what skeld does and does not do](../concepts/scope.md).
