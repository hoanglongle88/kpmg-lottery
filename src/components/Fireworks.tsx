import { useEffect, useRef, useState } from 'react';

export function Fireworks() {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<import('fireworks-js').Fireworks | null>(null);
  const stopTimerRef = useRef<number | undefined>(undefined);
  const colorTimerRef = useRef<number | undefined>(undefined);
  const [active, setActive] = useState(true);

  const stopEarly = () => {
    if (stopTimerRef.current !== undefined) window.clearTimeout(stopTimerRef.current);
    if (colorTimerRef.current !== undefined) window.clearInterval(colorTimerRef.current);
    engineRef.current?.stop(true);
    setActive(false);
  };

  useEffect(() => {
    let cancelled = false;
    let instance: import('fireworks-js').Fireworks | undefined;

    void import('fireworks-js').then(({ Fireworks: FireworksEngine }) => {
      if (cancelled || !containerRef.current) return;
      instance = new FireworksEngine(containerRef.current, {
        autoresize: true,
        opacity: 0.72,
        acceleration: 1.02,
        friction: 0.97,
        gravity: 1.35,
        particles: 30,
        explosion: 5,
        traceLength: 3,
        traceSpeed: 7,
        intensity: 22,
        flickering: 28,
        delay: { min: 16, max: 23 },
        hue: { min: 32, max: 54 },
        rocketsPoint: { min: 12, max: 88 },
        lineWidth: {
          explosion: { min: 1, max: 2 },
          trace: { min: 1, max: 2 },
        },
        sound: { enabled: false },
      });
      engineRef.current = instance;
      instance.start();
      let pink = false;
      colorTimerRef.current = window.setInterval(() => {
        pink = !pink;
        instance?.updateOptions({ hue: pink ? { min: 300, max: 345 } : { min: 32, max: 54 } });
      }, 1800);
      stopTimerRef.current = window.setTimeout(() => {
        void instance?.waitStop(true);
        if (colorTimerRef.current !== undefined) window.clearInterval(colorTimerRef.current);
        setActive(false);
      }, 10000);
    });

    return () => {
      cancelled = true;
      if (stopTimerRef.current !== undefined) window.clearTimeout(stopTimerRef.current);
      if (colorTimerRef.current !== undefined) window.clearInterval(colorTimerRef.current);
      instance?.stop(true);
      engineRef.current = null;
    };
  }, []);

  return <>
    <div ref={containerRef} className="fireworks-layer" aria-hidden="true" />
    {active && <button type="button" className="fireworks-stop" onClick={stopEarly}>Dừng pháo hoa</button>}
  </>;
}
