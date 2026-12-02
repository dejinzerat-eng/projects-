import type { SeasonEffect } from '@dej/shared';

/**
 * Částice pro sváteční animaci. Málo částic (v úvodním pásu ~10–22, přes celou obrazovku ~14–40), ~30 snímků za vteřinu,
 * pauza na skryté kartě. Vrací funkci, která animaci zastaví a plátno vyčistí.
 */
interface P { x: number; y: number; r: number; vx: number; vy: number; rot: number; vr: number; phase: number; color: string }

const COLORS: Record<Exclude<SeasonEffect, 'zadna'>, string[]> = {
  snih: ['#a5c8e4', '#bcd6ea', '#8fb8d8', '#d0e3f1'],
  konfety: ['#e0a100', '#1e3a5f', '#0e9f6e', '#e03131', '#adb5bd'],
  srdicka: ['#e03131', '#f06595', '#f783ac', '#c2255c'],
  listi: ['#e8590c', '#f08c00', '#c2410c', '#a16207'],
};

export function runParticles(canvas: HTMLCanvasElement, effect: SeasonEffect, onDarkBg?: boolean): () => void {
  if (effect === 'zadna') return () => undefined;
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => undefined;
  const onDark = onDarkBg ?? document.documentElement.dataset.theme === 'dark';
  // Na tmavém pozadí (tmavý režim) bílý sníh a světlejší konfety
  const colors = onDark && effect === 'snih' ? ['#ffffff', '#f1f5f9', '#e2ecf5'] : onDark && effect === 'konfety' ? ['#f2d16b', '#ffffff', '#e0a100', '#a9c6f0'] : COLORS[effect];
  let w = 0, h = 0, raf = 0, last = 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => {
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  // Decentně: v úvodním pásu málo částic (telefon ~10, počítač ~22), přes celou obrazovku víc
  const count = Math.round(h < 500 ? Math.min(22, Math.max(10, w / 60)) : Math.min(40, Math.max(14, w / 32)));
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const make = (initial: boolean): P => {
    const big = effect === 'snih' ? rand(2, 4.2) : effect === 'konfety' ? rand(3, 5) : rand(4.5, 7.5);
    return {
      x: rand(0, w), y: initial ? rand(-h, h) : rand(-40, -10), r: big,
      vx: rand(-0.25, 0.25), vy: effect === 'snih' ? rand(0.35, 0.9) : rand(0.5, 1.1),
      rot: rand(0, Math.PI * 2), vr: rand(-0.04, 0.04), phase: rand(0, Math.PI * 2),
      color: colors[Math.floor(Math.random() * colors.length)],
    };
  };
  const ps = Array.from({ length: count }, () => make(true));

  const heart = (r: number) => {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.35);
    ctx.bezierCurveTo(-r * 1.1, -r * 0.35, -r * 0.55, -r * 1.15, 0, -r * 0.45);
    ctx.bezierCurveTo(r * 0.55, -r * 1.15, r * 1.1, -r * 0.35, 0, r * 0.35);
    ctx.fill();
  };
  const leaf = (r: number) => {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.9, 0, 0, r);
    ctx.quadraticCurveTo(-r * 0.9, 0, 0, -r);
    ctx.fill();
  };

  const frame = (t: number) => {
    raf = requestAnimationFrame(frame);
    if (t - last < 32) return; // ~30 snímků/s stačí a šetří baterii
    const dt = Math.min(3, (t - last) / 16.7 || 1);
    last = t;
    ctx.clearRect(0, 0, w, h);
    for (const p of ps) {
      p.phase += 0.02 * dt;
      p.x += (p.vx + Math.sin(p.phase) * 0.3) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.y > h + 20 || p.x < -30 || p.x > w + 30) Object.assign(p, make(false));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = effect === 'snih' ? (onDark ? 0.3 + (p.r / 4.2) * 0.45 : 0.7) : 0.7;
      if (effect === 'snih') { ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill(); }
      else if (effect === 'konfety') { ctx.scale(1, Math.cos(p.phase * 2)); ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); }
      else if (effect === 'srdicka') heart(p.r);
      else leaf(p.r);
      ctx.restore();
    }
  };
  const vis = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) { last = 0; raf = requestAnimationFrame(frame); }
  };
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', vis);
  vis();
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', vis);
    ctx.clearRect(0, 0, w, h);
  };
}
