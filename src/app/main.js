import { VIEW_H, VIEW_W } from '../game/config/constants.js';
import { createInput } from '../core/input.js';
import { ForsakenBrawlerGame } from '../game/forsaken-brawler-game.js';
import { DEFAULT_PLAYER_CHARACTER, PLAYER_CHARACTER_PACKS } from '../characters/pack-list.js';
import { getAllCharacters, getCharacter, loadCharacterCss } from '../core/character-registry.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

async function boot() {
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  for (const path of PLAYER_CHARACTER_PACKS) {
    await import(new URL(path, import.meta.url).href);
  }

  const chosenId = localStorage.getItem('forsaken_character') || DEFAULT_PLAYER_CHARACTER;
  const chosenChar = getCharacter(chosenId) || getAllCharacters()[0];
  if (!chosenChar) throw new Error('No character packs loaded.');

  if (chosenChar.cssPath) {
    await loadCharacterCss(chosenChar.cssPath, import.meta.url);
  }

  const game = new ForsakenBrawlerGame(ctx, null, chosenChar);

  const input = createInput(
    canvas,
    (buttonKey) => game.onButton(buttonKey),
    () => game.canTapStart(),
    () => game.canTapRestart(),
  );

  game.input = input;

  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - prev) / 1000);
    prev = now;

    game.update(dt);
    game.render();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#fff';
  ctx.font = '16px Arial';
  ctx.fillText('Erro ao iniciar o jogo.', 24, 80);
});
