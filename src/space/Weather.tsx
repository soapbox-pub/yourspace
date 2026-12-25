import { useEffect, useRef } from 'react';

interface Fall {
  draw: string;
  colors: string[];
  size: [number, number];
  /** Pixels a second, downwards. Negative floats up. */
  speed: number;
  sway: number;
  spin: number;
}

const HEART = 'M0 -3C0 -8 -9 -9 -9 -2 -9 4 -3 7 0 11 3 7 9 4 9 -2 9 -9 0 -8 0 -3Z';
const SPARK = 'M0 -10Q1.500 -1.500 10 0 1.500 1.500 0 10 -1.500 1.500 -10 0 -1.500 -1.500 0 -10Z';
const ROUND = 'M0 -10A10 10 0 1 0 0 10 10 10 0 1 0 0 -10Z';

const FALLS: Record<string, Fall> = {
  snow: { draw: ROUND, colors: ['#ffffff', '#e8f3ff'], size: [2, 5], speed: 42, sway: 26, spin: 0 },
  hearts: { draw: HEART, colors: ['#ff5fa8', '#ff9ccb', '#ff2d6f'], size: [6, 13], speed: 34, sway: 22, spin: 0.4 },
  stars: { draw: SPARK, colors: ['#ffffff', '#ff9bd2', '#ffe27a', '#9be8ff'], size: [4, 11], speed: 26, sway: 10, spin: 0.7 },
  petals: { draw: 'M0 -10C9 -7 9 6 0 10 -9 6 -9 -7 0 -10Z', colors: ['#ffc2d9', '#ff9fc4', '#ffe3ee'], size: [5, 10], speed: 36, sway: 44, spin: 1.2 },
  bubbles: { draw: ROUND, colors: ['#ffffff'], size: [6, 20], speed: -34, sway: 20, spin: 0 },
  bats: { draw: 'M0 -3 2 -7 3 -3C7 -8 14 -6 18 0 13 -2 11 2 9 5 7 1 4 2 0 7 -4 2 -7 1 -9 5 -11 2 -13 -2 -18 0 -14 -6 -7 -8 -3 -3L-2 -7Z', colors: ['#2c2140', '#42315f'], size: [9, 16], speed: 24, sway: 70, spin: 0.15 },
  confetti: { draw: 'M-6 -3H6V3H-6Z', colors: ['#ff2d9e', '#ffd400', '#8fe800', '#00d9ff', '#b14dff'], size: [5, 9], speed: 60, sway: 30, spin: 2.4 },
};

/** Things that fall down the page, and the sparkles that follow the pointer. */
export function Weather({ kind, trail, contained }: { kind: string; trail: boolean; contained?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const pen = canvas?.getContext('2d');
    const fall = FALLS[kind];
    if (!canvas || !pen || (!fall && !trail) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let width = 0;
    let height = 0;
    const density = Math.min(2, devicePixelRatio || 1);
    const fit = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * density;
      canvas.height = height * density;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(canvas);

    const shape = fall && new Path2D(fall.draw);
    const spark = new Path2D(SPARK);
    const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);
    const flakes = fall
      ? Array.from({ length: Math.round(Math.min(46, 12 + width / 26)) }, () => ({
          x: Math.random(), y: Math.random(), size: between(fall.size), phase: Math.random() * 7,
          color: fall.colors[Math.floor(Math.random() * fall.colors.length)], pace: 0.6 + Math.random() * 0.8,
        }))
      : [];
    const sparks: { x: number; y: number; life: number; color: string; size: number }[] = [];

    const move = (event: PointerEvent) => {
      if (!trail || sparks.length > 60) return;
      const box = canvas.getBoundingClientRect();
      const colors = ['#ffffff', '#ff9bd2', '#ffe27a', '#9be8ff'];
      sparks.push({
        x: event.clientX - box.left + (Math.random() - 0.5) * 16, y: event.clientY - box.top + (Math.random() - 0.5) * 16,
        life: 1, color: colors[Math.floor(Math.random() * colors.length)], size: 4 + Math.random() * 7,
      });
    };
    window.addEventListener('pointermove', move, { passive: true });

    let frame = 0;
    let before = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      pen.setTransform(density, 0, 0, density, 0, 0);
      pen.clearRect(0, 0, width, height);
      if (fall && shape) {
        for (const flake of flakes) {
          flake.y += (fall.speed * flake.pace * dt) / Math.max(height, 1);
          if (flake.y > 1.05) flake.y = -0.05;
          if (flake.y < -0.05) flake.y = 1.05;
          const t = now / 1000 + flake.phase;
          pen.save();
          pen.translate(flake.x * width + Math.sin(t * 0.8) * fall.sway, flake.y * height);
          pen.rotate(fall.spin * Math.sin(t) * 1.5);
          pen.scale(flake.size / 10, flake.size / 10);
          pen.globalAlpha = 0.85;
          if (kind === 'bubbles') {
            pen.strokeStyle = flake.color;
            pen.lineWidth = 1.2;
            pen.fillStyle = '#ffffff22';
            pen.fill(shape);
            pen.stroke(shape);
          } else {
            pen.fillStyle = flake.color;
            pen.fill(shape);
          }
          pen.restore();
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const one = sparks[i];
        one.life -= dt * 1.6;
        one.y += dt * 34;
        if (one.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        pen.save();
        pen.translate(one.x, one.y);
        pen.scale((one.size * one.life) / 10, (one.size * one.life) / 10);
        pen.globalAlpha = one.life;
        pen.fillStyle = one.color;
        pen.fill(spark);
        pen.restore();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener('pointermove', move);
    };
  }, [kind, trail]);

  if (!FALLS[kind] && !trail) return null;
  return <canvas ref={ref} className={contained ? 'y-weather y-weather-in' : 'y-weather'} style={{ width: '100%', height: '100%' }} aria-hidden="true" />;
}
