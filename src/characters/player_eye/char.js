import { registerCharacter } from '../../core/character-registry.js';

registerCharacter({
  id: 'forsaken-eye',
  name: 'Forsaken Eye',
  cssPath: '../characters/player_eye/char.css',
  draw(ctx) {
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--char-forsaken-eye-body') || '#111';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--char-forsaken-eye-eye-white') || '#fff';
    ctx.beginPath();
    ctx.ellipse(0, 1, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--char-forsaken-eye-eye-pupil') || '#111';
    ctx.beginPath();
    ctx.arc(2, 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
  },
});
