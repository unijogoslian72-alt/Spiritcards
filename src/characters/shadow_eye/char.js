import { registerCharacter } from '../../core/character-registry.js';

registerCharacter({
  id: 'shadow-eye',
  name: 'Shadow Eye',
  cssPath: '../characters/shadow_eye/char.css',
  draw(ctx) {
    const styles = getComputedStyle(document.documentElement);

    ctx.fillStyle = styles.getPropertyValue('--char-shadow-eye-body') || '#2a0b33';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = styles.getPropertyValue('--char-shadow-eye-eye-white') || '#f8d4ff';
    ctx.beginPath();
    ctx.ellipse(0, 1, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = styles.getPropertyValue('--char-shadow-eye-eye-pupil') || '#7a12a8';
    ctx.beginPath();
    ctx.arc(2, 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
  },
});
