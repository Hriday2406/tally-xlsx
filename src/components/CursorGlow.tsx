import { useEffect, useRef } from "react";

export function CursorGlow() {
  const blobRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Skip entirely on touch devices
    if (window.matchMedia("(pointer: coarse)").matches) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const blob = blobRef.current;
    const dot = dotRef.current;
    if (!blob || !dot) return;

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let blobX = mouseX;
    let blobY = mouseY;
    let rafId = 0;

    const onMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      dot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;

      const target = e.target as HTMLElement | null;
      const interactive =
        !!target &&
        !!target.closest(
          "a, button, input, textarea, select, [role='button'], [data-interactive]",
        );
      blob.classList.toggle("is-hovering", interactive);
    };

    const onLeave = () => {
      blob.style.opacity = "0";
      dot.style.opacity = "0";
    };
    const onEnter = () => {
      blob.style.opacity = "";
      dot.style.opacity = "";
    };

    const tick = () => {
      // Lerp blob toward mouse for a trailing effect
      blobX += (mouseX - blobX) * 0.14;
      blobY += (mouseY - blobY) * 0.14;
      blob.style.transform = `translate3d(${blobX}px, ${blobY}px, 0)`;
      rafId = requestAnimationFrame(tick);
    };

    // Initial placement
    dot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
    blob.style.transform = `translate3d(${blobX}px, ${blobY}px, 0)`;

    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    document.addEventListener("mouseenter", onEnter);

    if (reduced) {
      // In reduced-motion mode, snap blob to mouse on each move; skip rAF lerp.
      const onMoveReduced = () => {
        blob.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
      };
      window.addEventListener("mousemove", onMoveReduced, { passive: true });
      return () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mousemove", onMoveReduced);
        document.removeEventListener("mouseleave", onLeave);
        document.removeEventListener("mouseenter", onEnter);
      };
    }

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      document.removeEventListener("mouseenter", onEnter);
    };
  }, []);

  return (
    <>
      <div ref={blobRef} className="cursor-blob" aria-hidden="true" />
      <div ref={dotRef} className="cursor-dot" aria-hidden="true" />
    </>
  );
}
