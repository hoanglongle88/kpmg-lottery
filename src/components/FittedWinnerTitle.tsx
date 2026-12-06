import { useLayoutEffect, useRef } from "react";

type Props = {
  text: string;
  font: string;
  size: number;
};

export function FittedWinnerTitle({ text, font, size }: Props) {
  const titleRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const title = titleRef.current;
    const space = title?.closest<HTMLElement>(".result-space");
    if (!title || !space) return;

    let frame = 0;
    let cancelled = false;
    const fit = () => {
      if (cancelled) return;
      title.style.fontSize = "";
      const requestedSize = parseFloat(getComputedStyle(title).fontSize);
      const availableWidth = Math.max(1, space.clientWidth - 32);
      const naturalWidth = title.scrollWidth;
      if (naturalWidth > availableWidth) {
        title.style.fontSize = `${requestedSize * availableWidth / naturalWidth}px`;
      }
    };
    const scheduleFit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };

    fit();
    const observer = new ResizeObserver(scheduleFit);
    observer.observe(space);
    document.fonts.addEventListener("loadingdone", scheduleFit);
    void document.fonts.ready.then(scheduleFit);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", scheduleFit);
    };
  }, [text, font, size]);

  return <strong ref={titleRef}>{text}</strong>;
}
