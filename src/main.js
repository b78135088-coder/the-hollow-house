// THE HOLLOW HOUSE — entry point.
import { Game } from './game.js';

window.__errors = [];
window.addEventListener('error', (e) => { window.__errors.push(String(e.message || e.error || e)); });
window.addEventListener('unhandledrejection', (e) => { window.__errors.push(String(e.reason || e)); });

const boot = async () => {
  let game = null;
  try {
    game = new Game();
    window.__game = game;
    game.installHostHooks();
    await game.init();
    window.__ready = true;
  } catch (err) {
    console.error(err);
    const f = document.getElementById('fatal');
    if (f) { f.textContent = 'THE HOLLOW HOUSE failed to start.\n\n' + ((err && err.stack) || String(err)); f.classList.remove('hidden'); }
    window.__bootError = String((err && err.stack) || err);
  }
};
boot();
