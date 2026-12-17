/**
 * True when the primary input is touch (phones, tablets).
 * Windows touch laptops with a mouse report pointer: fine, so they keep
 * keyboard hints. Keyboard controls still work on every device.
 */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    if (window.matchMedia('(pointer: coarse)').matches) return true;
    return window.matchMedia('(hover: none)').matches && (navigator.maxTouchPoints ?? 0) > 0;
  } catch {
    return false;
  }
}
