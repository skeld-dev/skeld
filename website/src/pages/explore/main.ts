// Does:  Shows the scenario a click or the address fragment names, and enables the shared navigation.
// Holds: No fetch, file import, code evaluation or framework runtime; every listener ends on disposal.

import { configure, disposeTree, render } from '@lightstart/light/html';
import { effect } from '@lightstart/light/signals';
import { mountNavigation } from '../../components/site-menu.ts';
import { examples } from './examples.ts';
import { activeExample, explorePage } from './page.ts';

const root = document.getElementById('app');
if (!root) {
  throw Error('Missing page root');
}
configure({ effect });
render(explorePage(), root, { adopt: true });
const cleanupNavigation = mountNavigation(root);
const lifetime = new AbortController();
const narrow = matchMedia('(max-width: 900px)');

function show(id: string | undefined) {
  const example = examples.find((entry) => entry.id === id);
  if (example === undefined) {
    return false;
  }
  activeExample.value = example;
  return true;
}

root.addEventListener(
  'click',
  (event) => {
    const control = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-example]') : null;
    if (control === null || !show(control.dataset.example)) {
      return;
    }
    history.replaceState(null, '', `#${activeExample.value.id}`);
    // Why: On a narrow screen the scenario sits below the list, so the choice has to bring it into view.
    if (narrow.matches) {
      document.getElementById('scene')?.scrollIntoView({ block: 'start' });
    }
    document.getElementById('scene-title')?.focus({ preventScroll: true });
  },
  { signal: lifetime.signal },
);
const fromAddress = () => show(decodeURIComponent(location.hash.slice(1)));
addEventListener('hashchange', fromAddress, { signal: lifetime.signal });
fromAddress();
document.documentElement.dataset.enhanced = 'true';
if (import.meta.hot !== undefined) {
  import.meta.hot.dispose(() => {
    lifetime.abort();
    cleanupNavigation();
    disposeTree(root);
  });
}
