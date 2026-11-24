// Wiring only. New code goes in its own file with one import and one call here.
import { startViewer } from './render/viewer';

startViewer(document.getElementById('game') as HTMLCanvasElement);
