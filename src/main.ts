// Wiring only. New code goes in its own file with one import and one call here.
import { startGame } from './ui/app';

startGame(document.getElementById('game') as HTMLCanvasElement, document.getElementById('hud') as HTMLElement);
import { setupPwa } from './pwa/pwa';
setupPwa();
