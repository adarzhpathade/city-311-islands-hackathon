import gsap from "gsap";

/* QR page: the heading rises in, then the four codes slide up one after another. */

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function play() {
  if (reduced) return;
  const tl = gsap.timeline({defaults: {ease: "power3.out"}});
  tl.fromTo(".reveal", {autoAlpha: 0, y: 28}, {autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.12})
    .fromTo(
      ".code",
      {autoAlpha: 0, y: 120, scale: 0.94},
      {autoAlpha: 1, y: 0, scale: 1, duration: 1.1, stagger: 0.14, ease: "power4.out", clearProps: "transform"},
      "-=0.45",
    );
}

// Start once the codes have loaded, so they slide in whole rather than popping in mid-slide.
const imgs = [...document.querySelectorAll<HTMLImageElement>(".code img")];
Promise.all(imgs.map(img => (img.complete ? Promise.resolve() : img.decode().catch(() => undefined)))).then(play);
