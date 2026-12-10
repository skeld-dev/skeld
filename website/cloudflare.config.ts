// Does:  Configures the assets-only Worker that `cf deploy ./dist` uploads the built site to.
// Holds: Deploys go to the Worker named skeld, which Workers Builds builds, and a path with no file gets 404.html.
export default {
  worker: {
    name: 'skeld',
    compatibilityDate: '2026-11-12',
    assets: { notFoundHandling: '404-page' },
  },
};
