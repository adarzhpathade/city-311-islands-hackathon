import gsap from "gsap";

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function animateStaggerReveal(container: HTMLElement | null, selector: string): () => void {
  if (!container || prefersReducedMotion()) return () => {};
  const nodes = container.querySelectorAll(selector);
  if (nodes.length === 0) return () => {};

  const ctx = gsap.context(() => {
    gsap.fromTo(
      nodes,
      {y: 16, opacity: 0},
      {
        y: 0,
        opacity: 1,
        duration: 0.48,
        stagger: 0.06,
        ease: "power3.out",
        clearProps: "transform,opacity",
      },
    );
  }, container);

  return () => ctx.revert();
}

export function animateStampIn(el: HTMLElement | null): () => void {
  if (!el || prefersReducedMotion()) return () => {};
  const ctx = gsap.context(() => {
    gsap.fromTo(
      el,
      {scale: 1.18, rotation: -1.6, opacity: 0},
      {
        scale: 1,
        rotation: 0,
        opacity: 1,
        duration: 0.55,
        ease: "back.out(1.4)",
        clearProps: "transform,opacity",
      },
    );
  }, el);

  return () => ctx.revert();
}

export function animateTimelineSteps(container: HTMLElement | null): () => void {
  if (!container || prefersReducedMotion()) return () => {};
  const steps = container.querySelectorAll("[data-tl-step]");
  if (steps.length === 0) return () => {};

  const ctx = gsap.context(() => {
    gsap.fromTo(
      steps,
      {y: 12, opacity: 0},
      {
        y: 0,
        opacity: 1,
        duration: 0.42,
        stagger: 0.1,
        ease: "power2.out",
        clearProps: "transform,opacity",
      },
    );
  }, container);

  return () => ctx.revert();
}
