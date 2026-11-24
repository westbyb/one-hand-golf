// Wiring only. New code goes in its own file with one import and one call here.

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const MAX_DPR = 2; // cap device pixel ratio to keep fill cost down

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw(w, h);
}

function draw(w: number, h: number): void {
  ctx.fillStyle = '#5d7a4a';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f2efe4';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('One Hand Golf', w / 2, h / 2);
}

window.addEventListener('resize', resize);
resize();
