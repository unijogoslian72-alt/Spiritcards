export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, mn, mx) => Math.max(mn, Math.min(mx, v));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function worldToScreen(x, y, cam) {
  return { x: x - cam.x, y: y - cam.y };
}
