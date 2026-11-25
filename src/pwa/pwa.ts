import './pwa.css';
// Installable-app plumbing: service worker (production only), rotate overlay, pause on hidden.
// Other code can listen for 'ohg:pause' and 'ohg:resume' on window (e.g. to suspend audio).

function registerWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
      // A new build installs, takes over, and the page picks it up on the next visit.
      setInterval(() => void reg.update().catch(() => undefined), 60 * 60 * 1000);
    }).catch(() => undefined);
  });
}

function addRotateOverlay(): void {
  const el = document.createElement('div');
  el.id = 'rotate-overlay';
  el.innerHTML = '<div class="rot-phone"></div><p>Turn your phone upright to play</p>';
  document.body.appendChild(el);
}

function watchVisibility(): void {
  document.addEventListener('visibilitychange', () => {
    window.dispatchEvent(new Event(document.hidden ? 'ohg:pause' : 'ohg:resume'));
  });
}

/** Block every zoom path: iOS pinch gestures, double-tap zoom, ctrl+wheel and ctrl +/- zoom. */
function blockZoom(): void {
  const stop = (e: Event): void => e.preventDefault();
  for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(t, stop, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault(); });
}

export function setupPwa(): void {
  blockZoom();
  addRotateOverlay();
  watchVisibility();
  registerWorker();
}
