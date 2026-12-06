import { useEffect, useRef } from "react";

const GOLD_COLORS = ["#fff8d6", "#ffe5a0", "#ffd16e", "#f6b743", "#ffffff"];

export function JackpotStars() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    let timers: number[] = [];
    let reset: (() => void) | undefined;

    void import("canvas-confetti").then(({ default: confetti }) => {
      if (cancelled || !canvasRef.current) return;

      const fire = confetti.create(canvasRef.current, {
        resize: true,
        disableForReducedMotion: false,
      });
      const sparkle = confetti.shapeFromPath(
        "M50 0 L57 43 L100 50 L57 57 L50 100 L43 57 L0 50 L43 43 Z",
      );
      reset = fire.reset;

      frame = window.requestAnimationFrame(() => {
        const reels = document.querySelector<HTMLElement>(".show-reels");
        if (!reels || cancelled) return;

        const rect = reels.getBoundingClientRect();
        const origin = (x: number, y: number) => ({
          x: Math.min(1, Math.max(0, x / window.innerWidth)),
          y: Math.min(1, Math.max(0, y / window.innerHeight)),
        });
        const sources = [
          { point: origin(rect.left - 12, rect.top + rect.height * 0.5), angle: 155 },
          { point: origin(rect.right + 12, rect.top + rect.height * 0.5), angle: 25 },
          { point: origin(rect.left + rect.width * 0.28, rect.top - 12), angle: 105 },
          { point: origin(rect.left + rect.width * 0.72, rect.top - 12), angle: 75 },
        ];

        [0, 280, 620, 1040, 1550, 2200].forEach((delay, index) => {
          timers.push(window.setTimeout(() => {
            if (cancelled) return;
            const pair = index % 2 === 0 ? [sources[0], sources[1]] : [sources[2], sources[3]];
            pair.forEach(({ point, angle }) => {
              void fire({
                particleCount: 18,
                angle,
                spread: 78,
                startVelocity: 15,
                decay: 0.94,
                gravity: 0.42,
                drift: 0,
                ticks: 125,
                scalar: 1.25,
                shapes: ["star", sparkle],
                colors: GOLD_COLORS,
                origin: point,
              });
            });
          }, delay));
        });
      });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      timers.forEach(window.clearTimeout);
      reset?.();
      timers = [];
    };
  }, []);

  return <canvas ref={canvasRef} className="jackpot-stars-layer" aria-hidden="true" />;
}
