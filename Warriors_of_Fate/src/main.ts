import { Game } from './core/Game';

const container = document.getElementById('game-container');
if (container) {
  Game.create(container).catch((err) => {
    console.error('Failed to start Warriors of Fate:', err);
  });
}
