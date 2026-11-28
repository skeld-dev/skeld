// Does:  Opens the header's drawer panels on hover, keyboard focus or tap, and the menu on narrow screens.
// Holds: At most one panel shows at a time, and every listener and timer ends when the returned cleanup runs.

// Why: The grace period forgives a pointer that slips just outside the header or the panel.
const CLOSE_GRACE = 140;
// Why: A pointer heading down to the open panel crosses other destinations; only one resting there acts.
const SWITCH_INTENT = 120;
// Why: The shallowest path from a destination to a panel link falls about 1 px in 7; flatter movement follows the bar.
const DESCENT_SLOPE = 0.1;

function isPlainClick(event: MouseEvent) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function mountNavigation(root: HTMLElement): () => void {
  const header = root.querySelector<HTMLElement>('.header');
  const shell = root.querySelector<HTMLElement>('#drawer-shell');
  const toggle = root.querySelector<HTMLButtonElement>('.menu-toggle');
  const menu = root.querySelector<HTMLElement>('#mobile-menu');
  if (header === null || shell === null || toggle === null || menu === null) {
    throw new Error('Site navigation requires its header, drawer shell, menu button and menu');
  }
  return mountParts(header, shell, toggle, menu);
}

function mountParts(header: HTMLElement, shell: HTMLElement, toggle: HTMLButtonElement, menu: HTMLElement) {
  const triggers = [...header.querySelectorAll<HTMLAnchorElement>('a[data-drawer-trigger]')];
  const panels = new Map(
    [...shell.querySelectorAll<HTMLElement>('[data-drawer-content]')].map((panel) => [
      panel.dataset.drawerContent,
      panel,
    ]),
  );
  const lifetime = new AbortController();
  const signal = lifetime.signal;
  let active: HTMLAnchorElement | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let switchTimer: ReturnType<typeof setTimeout> | undefined;
  let pointerX = 0;
  let pointerY = 0;
  let quietFocus = false;
  const narrow = matchMedia('(max-width: 760px)');
  const heights = new Map<HTMLElement, number>();

  const panelOf = (trigger: HTMLAnchorElement) => panels.get(trigger.dataset.drawerTrigger);
  const focusables = (panel: HTMLElement) =>
    [...panel.querySelectorAll<HTMLAnchorElement>('a[href]')].filter((link) => link.checkVisibility());

  function prime() {
    if (shell.classList.contains('is-primed') || narrow.matches) {
      return;
    }
    shell.classList.add('is-primed');
    // Why: Measuring commits the shell's exit from display none, so the first opening animates and no switch reads it.
    measure();
  }

  function measure() {
    for (const panel of panels.values()) {
      heights.set(panel, panel.offsetHeight);
    }
  }

  function showFeature(panel: HTMLElement, key: string) {
    for (const card of panel.querySelectorAll<HTMLElement>('.drawer-feature')) {
      card.classList.toggle('is-shown', card.dataset.feature === key);
    }
  }

  function open(trigger: HTMLAnchorElement) {
    clearTimeout(closeTimer);
    const panel = panelOf(trigger);
    if (trigger === active || panel === undefined) {
      return;
    }
    prime();
    const first = active === null;
    active?.setAttribute('aria-expanded', 'false');
    active = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    for (const each of panels.values()) {
      each.classList.toggle('is-active', each === panel);
    }
    showFeature(panel, 'default');
    shell.style.height = `${heights.get(panel) ?? panel.offsetHeight}px`;
    if (first) {
      shell.classList.add('is-open');
      header.classList.add('drawer-active');
      document.documentElement.classList.add('drawer-open');
    }
  }

  function close() {
    clearTimeout(closeTimer);
    clearTimeout(switchTimer);
    if (active === null) {
      return;
    }
    active.setAttribute('aria-expanded', 'false');
    active = null;
    shell.classList.remove('is-open');
    shell.style.height = '';
    for (const panel of panels.values()) {
      panel.classList.remove('is-active');
    }
    header.classList.remove('drawer-active');
    document.documentElement.classList.remove('drawer-open');
  }

  // Does:  Runs an action once the pointer rests on a destination or follows the bar; waits again while it descends.
  function whenResting(action: () => void) {
    clearTimeout(switchTimer);
    const startX = pointerX;
    const startY = pointerY;
    switchTimer = setTimeout(() => {
      const fall = pointerY - startY;
      if (fall > Math.max(1, DESCENT_SLOPE * Math.abs(pointerX - startX))) {
        whenResting(action);
      } else {
        action();
      }
    }, SWITCH_INTENT);
  }

  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(close, CLOSE_GRACE);
  }

  function focusQuietly(element: HTMLElement) {
    quietFocus = true;
    element.focus();
    quietFocus = false;
  }

  function setMenu(shown: boolean) {
    menu.classList.toggle('is-open', shown);
    toggle.setAttribute('aria-expanded', String(shown));
    toggle.setAttribute('aria-label', shown ? 'Close menu' : 'Open menu');
    header.classList.toggle('drawer-active', shown);
  }

  for (const trigger of triggers) {
    const panel = panelOf(trigger);
    if (panel === undefined) {
      continue;
    }
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', panel.id);
    trigger.addEventListener(
      'pointerenter',
      (event) => {
        if (event.pointerType !== 'mouse') {
          return;
        }
        clearTimeout(switchTimer);
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (active === null || active === trigger) {
          open(trigger);
        } else {
          whenResting(() => open(trigger));
        }
      },
      { signal },
    );
    trigger.addEventListener('pointerleave', () => clearTimeout(switchTimer), { signal });
    // Why: Only keyboard focus opens a panel; focus from a tap or click would open it just before the click closes it.
    trigger.addEventListener(
      'focus',
      () => {
        if (!quietFocus && trigger.matches(':focus-visible')) {
          open(trigger);
        }
      },
      { signal },
    );
    trigger.addEventListener(
      'click',
      (event) => {
        // Why: Hover or keyboard focus has opened the panel already, so a click follows the link; a first tap opens it.
        if (!isPlainClick(event) || trigger === active) {
          return;
        }
        event.preventDefault();
        open(trigger);
      },
      { signal },
    );
    trigger.addEventListener(
      'keydown',
      (event) => {
        if ((event.key === 'Tab' && !event.shiftKey && trigger === active) || event.key === 'ArrowDown') {
          event.preventDefault();
          open(trigger);
          focusables(panel)[0]?.focus();
        }
      },
      { signal },
    );
  }

  shell.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Tab' || active === null) {
        return;
      }
      const links = focusables(panelOf(active) ?? shell);
      if (event.shiftKey && event.target === links[0]) {
        event.preventDefault();
        focusQuietly(active);
      } else if (!event.shiftKey && event.target === links.at(-1)) {
        const order = [...header.querySelectorAll<HTMLElement>('a[href], button')].filter(
          (element) => !shell.contains(element) && !menu.contains(element) && element.checkVisibility(),
        );
        const next = order[order.indexOf(active) + 1];
        if (next !== undefined) {
          event.preventDefault();
          next.focus();
        }
      }
    },
    { signal },
  );
  for (const type of ['pointerover', 'focusin'] as const) {
    shell.addEventListener(
      type,
      (event) => {
        const link = event.target instanceof Element ? event.target.closest<HTMLElement>('.drawer-link') : null;
        const panel = active === null ? undefined : panelOf(active);
        if (link !== null && panel !== undefined) {
          showFeature(panel, link.dataset.feature ?? 'default');
        }
      },
      { signal },
    );
  }
  // Why: The header and its panel are one region, so a diagonal path from a destination to a link never leaves it.
  header.addEventListener(
    'pointerenter',
    () => {
      prime();
      clearTimeout(closeTimer);
    },
    { signal },
  );
  header.addEventListener(
    'pointerleave',
    (event) => {
      if (event.pointerType === 'mouse') {
        scheduleClose();
      }
    },
    { signal },
  );
  header.addEventListener(
    'pointermove',
    (event) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
    },
    { passive: true, signal },
  );
  for (const link of header.querySelectorAll<HTMLAnchorElement>('.navigation > a:not([data-drawer-trigger])')) {
    link.addEventListener(
      'pointerenter',
      (event) => {
        if (event.pointerType === 'mouse' && active !== null) {
          pointerX = event.clientX;
          pointerY = event.clientY;
          whenResting(close);
        }
      },
      { signal },
    );
    link.addEventListener('pointerleave', () => clearTimeout(switchTimer), { signal });
  }
  header.addEventListener(
    'focusin',
    (event) => {
      prime();
      const target = event.target instanceof Element ? event.target : null;
      // Why: Safari does not focus a link on a mouse press; focus lands on the header itself, no reason to close.
      const elsewhere = target !== null && target !== header && !shell.contains(target);
      if (active !== null && elsewhere && !triggers.some((trigger) => trigger === target)) {
        close();
      }
    },
    { signal },
  );
  header.addEventListener(
    'focusout',
    (event) => {
      if (!(event.relatedTarget instanceof Node && header.contains(event.relatedTarget))) {
        scheduleClose();
      }
    },
    { signal },
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (event.target instanceof Node && header.contains(event.target)) {
        return;
      }
      close();
      if (menu.classList.contains('is-open')) {
        setMenu(false);
      }
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (active !== null) {
        const trigger = active;
        close();
        focusQuietly(trigger);
      }
      if (menu.classList.contains('is-open')) {
        setMenu(false);
        toggle.focus();
      }
    },
    { signal },
  );
  toggle.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')), { signal });
  menu.addEventListener(
    'click',
    (event) => {
      if (event.target instanceof Element && event.target.closest('a') !== null) {
        setMenu(false);
      }
    },
    { signal },
  );
  window.addEventListener(
    'resize',
    () => {
      if (!shell.classList.contains('is-primed')) {
        return;
      }
      measure();
      const panel = active === null ? undefined : panelOf(active);
      if (panel !== undefined) {
        shell.style.height = `${heights.get(panel)}px`;
      }
    },
    { passive: true, signal },
  );
  narrow.addEventListener(
    'change',
    () => {
      close();
      setMenu(false);
    },
    { signal },
  );
  return () => {
    lifetime.abort();
    close();
  };
}
