import { useEffect } from 'react';
import './CozyCursor.css';

const INTERACTIVE_SELECTOR =
  'a, button, label, summary, [role="button"], [role="tab"], [role="switch"], .appearance-toggle, .admin-style-switch';
const NATIVE_CURSOR_SELECTOR =
  'iframe, input, select, textarea, [contenteditable]:not([contenteditable="false"]), [draggable="true"], .drag-handle';
const VISIBLE = 'data-cozy-cursor-visible';

/**
 * Use one app-wide decorative pointer (including the unprotected login route).
 * Fullscreen content is in the browser top layer: the pointer must be mounted
 * inside that element, not just above the normal application with a z-index.
 * Keep the OS pointer until the layer actually renders; never hide it in an
 * iframe, while the image cursor runtime owns the pointer, or when unavailable.
 */
export default function CozyCursor() {
  useEffect(() => {
    const root = document.documentElement;
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const layer = document.createElement('div');
    const ring = document.createElement('div');
    const dot = document.createElement('div');
    layer.className = 'cozy-cursor-layer';
    layer.setAttribute('aria-hidden', 'true');
    ring.className = 'cozy-cursor-ring';
    dot.className = 'cozy-cursor-dot';
    layer.append(ring, dot);
    document.body.append(layer);

    let visible = false;
    let target: Element | null = null;
    let nativeTarget = false;
    let x = 0, y = 0, ringX = 0, ringY = 0, rafId = 0;
    const position = (px: number, py: number) =>
      `translate3d(${px}px, ${py}px, 0) translate(-50%, -50%)`;

    const allowed = () =>
      pointer.matches && !document.hidden &&
      root.dataset.adminMode === 'cozy' &&
      !root.hasAttribute('data-admin-cursor-mode') &&
      !root.hasAttribute('data-chunyun-active');

    const stopAnimation = () => { if (rafId) cancelAnimationFrame(rafId); rafId = 0; };

    const suppressOverlay = () => {
      // Reset the CSS gate even if an HMR/remount or style transition occurred.
      root.removeAttribute(VISIBLE);
      layer.classList.remove('is-visible');
      ring.classList.remove('is-hover', 'is-down');
      dot.classList.remove('is-down');
      visible = false;
      stopAnimation();
    };
    const hide = () => { suppressOverlay(); target = null; nativeTarget = false; };

    const synchronizeHost = () => {
      hide();
      const host = document.fullscreenElement || document.body;
      // Reparent the actual layer into the fullscreen top layer, preserving the
      // controller and avoiding React reconciliation against a moved DOM node.
      if (layer.parentElement !== host) host.appendChild(layer);
    };
    synchronizeHost();

    const tick = () => {
      rafId = 0;
      if (!visible || !allowed()) { hide(); return; }
      ringX += (x - ringX) * 0.16;
      ringY += (y - ringY) * 0.16;
      const settled = Math.abs(x - ringX) + Math.abs(y - ringY) < 0.5;
      if (settled || reduceMotion.matches) { ringX = x; ringY = y; }
      ring.style.transform = position(ringX, ringY);
      if (!settled && !reduceMotion.matches) rafId = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (layer.parentElement !== (document.fullscreenElement || document.body)) synchronizeHost();
      if (e.pointerType === 'touch' || !allowed() || !(e.target instanceof Element)) {
        hide(); return;
      }
      const el = e.target;
      if (target !== el) {
        // Read the genuine computed cursor before our visible-only override.
        root.removeAttribute(VISIBLE);
        const computed = getComputedStyle(el).cursor.trim().split(',').at(-1)?.trim() || 'auto';
        nativeTarget = !!el.closest(NATIVE_CURSOR_SELECTOR) ||
          /(?:resize|scroll|grab|grabbing|move|text|not-allowed|wait|progress|crosshair|cell)$/.test(computed);
        target = el;
      }
      if (nativeTarget) { suppressOverlay(); return; }
      x = e.clientX; y = e.clientY;
      if (!visible) {
        ringX = x; ringY = y;
        ring.style.transform = position(x, y);
        layer.classList.add('is-visible');
        visible = true;
      }
      dot.style.transform = position(x, y);
      ring.classList.toggle('is-hover', !!el.closest(INTERACTIVE_SELECTOR));
      // The two position transforms and visible class are set *before* suppressing the OS cursor.
      root.setAttribute(VISIBLE, '');
      if (reduceMotion.matches) {
        stopAnimation(); ringX = x; ringY = y; ring.style.transform = position(x, y);
      } else if (!rafId) rafId = requestAnimationFrame(tick);
    };

    const onOut = (e: PointerEvent) => {
      if (e.relatedTarget === null || (e.relatedTarget instanceof Element && e.relatedTarget.closest('iframe'))) hide();
    };
    const onDown = () => { if (visible) { ring.classList.add('is-down'); dot.classList.add('is-down'); } };
    const onUp = () => { ring.classList.remove('is-down'); dot.classList.remove('is-down'); };

    // A theme/cursor change can happen without pointer motion; remove the overlay immediately.
    const observer = new MutationObserver(() => { if (!allowed()) hide(); });
    observer.observe(root, { attributes: true, attributeFilter: ['data-admin-mode', 'data-admin-cursor-mode', 'data-chunyun-active'] });
    const events = new AbortController();
    const passive = { capture: true, passive: true, signal: events.signal };
    document.addEventListener('pointerover', onMove, passive);
    document.addEventListener('pointermove', onMove, passive);
    document.addEventListener('pointerout', onOut, passive);
    document.addEventListener('mouseleave', hide, { signal: events.signal });
    document.addEventListener('pointerdown', onDown, passive);
    document.addEventListener('pointerup', onUp, passive);
    document.addEventListener('pointercancel', hide, passive);
    document.addEventListener('fullscreenchange', synchronizeHost, { signal: events.signal });
    document.addEventListener('visibilitychange', hide, { signal: events.signal });
    // Drag-and-drop and native selection can suppress pointer events until completion.
    document.addEventListener('dragstart', hide, passive);
    document.addEventListener('dragend', hide, passive);
    window.addEventListener('blur', hide, { signal: events.signal });
    pointer.addEventListener('change', hide);
    reduceMotion.addEventListener('change', hide);

    return () => {
      observer.disconnect();
      events.abort();
      pointer.removeEventListener('change', hide);
      reduceMotion.removeEventListener('change', hide);
      hide();
      layer.remove();
    };
  }, []);

  return null;
}
