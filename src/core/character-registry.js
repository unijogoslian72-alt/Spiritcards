const registry = new Map();

export function registerCharacter(charDef) {
  registry.set(charDef.id, charDef);
}

export function getCharacter(id) {
  return registry.get(id) || null;
}

export function getAllCharacters() {
  return Array.from(registry.values());
}

export async function loadCharacterCss(cssPath, baseUrl = import.meta.url) {
  const href = new URL(cssPath, baseUrl).href;
  const exists = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).find((l) => l.href === href);
  if (exists) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
  await new Promise((resolve) => {
    link.onload = resolve;
    link.onerror = resolve;
  });
}
