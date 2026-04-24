import { VIEW_W, VIEW_H, BUTTONS } from '../game/config/constants.js';

export function createInput(canvas, onButton, onTapStart, onTapRestart) {
  const joystick = { id: null, baseX: 85, baseY: VIEW_H - 110, x: 0, y: 0, active: false };

  function hitButton(x, y) {
    for (const [k, b] of Object.entries(BUTTONS)) {
      if (Math.hypot(x - b.x, y - b.y) <= b.r) return k;
    }
    return null;
  }

  function normalized() {
    const m = Math.hypot(joystick.x, joystick.y);
    if (m < 1) return { x: 0, y: 0, m: 0 };
    return { x: joystick.x / m, y: joystick.y / m, m: Math.min(m / 44, 1) };
  }

  function toGameCoords(touch) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((touch.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((touch.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  function onTouchStart(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const p = toGameCoords(t);

      if (onTapStart()) return;
      if (onTapRestart()) return;

      const key = hitButton(p.x, p.y);
      if (key) {
        onButton(key);
        continue;
      }

      if (p.x < VIEW_W * 0.45 && !joystick.active) {
        joystick.active = true;
        joystick.id = t.identifier;
        joystick.baseX = p.x;
        joystick.baseY = p.y;
        joystick.x = 0;
        joystick.y = 0;
      }
    }
  }

  function onTouchMove(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (!joystick.active || t.identifier !== joystick.id) continue;
      const p = toGameCoords(t);
      const dx = p.x - joystick.baseX;
      const dy = p.y - joystick.baseY;
      const m = Math.hypot(dx, dy);
      const lim = 44;
      joystick.x = m > lim ? (dx / m) * lim : dx;
      joystick.y = m > lim ? (dy / m) * lim : dy;
    }
  }

  function onTouchEnd(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (joystick.active && t.identifier === joystick.id) {
        joystick.active = false;
        joystick.id = null;
        joystick.x = 0;
        joystick.y = 0;
      }
    }
  }

  canvas.addEventListener('touchstart', onTouchStart, { passive: false });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });
  canvas.addEventListener('touchend', onTouchEnd, { passive: false });
  canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });

  return {
    joystick,
    normalized,
  };
}
