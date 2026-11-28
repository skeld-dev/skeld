// Does:  Enables the shared navigation on a section's pages and opens the group a link's fragment names.
// Holds: The pages stay static HTML; every group can be opened by hand without this script.

import { mountNavigation } from './components/site-menu.ts';

function openTarget() {
  const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (target instanceof HTMLDetailsElement) {
    target.open = true;
  }
}

const cleanup = mountNavigation(document.body);
openTarget();
addEventListener('hashchange', openTarget);
document.documentElement.dataset.enhanced = 'true';
if (import.meta.hot !== undefined) {
  import.meta.hot.dispose(() => {
    cleanup();
    removeEventListener('hashchange', openTarget);
  });
}
