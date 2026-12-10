// Does:  Configures the assets-only Worker that `cf deploy ./dist` uploads the built site to.
// Holds: The Worker keeps the name skeld-website and answers a path with no file with 404.html.
export default {
  worker: {
    name: 'skeld-website',
    compatibilityDate: '2026-11-12',
    assets: { notFoundHandling: '404-page' },
  },
};
