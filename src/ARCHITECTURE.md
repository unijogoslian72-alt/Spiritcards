# Forsaken Brawler — Organização de Pastas

## Estrutura atual

- `src/app/`
  - `main.js`: bootstrap da aplicação (canvas, carregamento de packs, loop principal).
- `src/core/`
  - `input.js`: joystick/botões touch.
  - `utils.js`: helpers matemáticos e utilitários de coordenadas.
  - `character-registry.js`: registro e carregamento de personagens plugáveis.
- `src/game/`
  - `forsaken-brawler-game.js`: estado principal do jogo, combate, IA, ondas e render.
  - `config/constants.js`: constantes globais de gameplay/UI/mapa.
- `src/characters/`
  - `pack-list.js`: lista dos packs ativos.
  - `<pack>/char.js` + `<pack>/char.css`: personagem plugável.
- `src/styles/`
  - `base.css` e `ui.css`: estilos globais da página.

## Recomendações

1. Mantenha **lógica de gameplay** dentro de `src/game/`.
2. Mantenha **infra/abstrações reutilizáveis** em `src/core/`.
3. Novos personagens devem ser adicionados como pasta própria em `src/characters/`.
4. Evite caminhos absolutos; prefira resolução por `import.meta.url` para compatibilidade de deploy.
