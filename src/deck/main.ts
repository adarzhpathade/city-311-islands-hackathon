// Pitch deck. Each slide is its own section with its own GSAP timeline (see slide1.ts, slide2.ts).
// This file holds the markup shell, the dock, the keys and the change between slides.
// Keys: → / Space / PageDown / Enter / click = next beat (then next slide), ← / PageUp / Backspace = back, F = full screen.

import gsap from "gsap";
import "../design/tokens.css";
import "./deck.css";
import {loadSample} from "../data/load";
import {beatSlide, type SlideHandle} from "./beats";
import {SLIDE1_HTML, mountSlide1} from "./slide1";
import {SLIDE2_HTML, mountSlide2} from "./slide2";
import {createSlide4} from "./slide4";
import {createSlide0} from "./slide0";

const root = document.getElementById("deck")!;

const SLIDES = ["The city", "The analyst", "The starter kit", "How we decide"];

root.innerHTML = `
  <div class="deck-water" aria-hidden="true"></div>

  ${SLIDE1_HTML}
  ${SLIDE2_HTML}

  <p class="deck-hint"><kbd>→</kbd> next <kbd>←</kbd> back <kbd>1</kbd>–<kbd>4</kbd> slide <kbd>F</kbd> full screen</p>
`;

const slides: SlideHandle[] = [];
let cur = 0;

/** Name the current slide on the deck (read by screen readers and by our checks). */
function paint() {
  root.dataset.slide = SLIDES[cur];
  root.setAttribute("aria-label", `Slide ${cur + 1} of ${SLIDES.length}: ${SLIDES[cur]}`);
}

/** Change slide. The old one drifts off and fades; the new one glides in from the side it comes from. */
function go(to: number, dir: 1 | -1, atEnd: boolean) {
  if (to === cur || !slides[to]) return;
  const from = slides[cur]!;
  const next = slides[to]!;
  const w = window.innerWidth;
  from.leave();
  cur = to;
  gsap.killTweensOf([from.el, next.el]);
  gsap.to(from.el, {
    x: -dir * w * 0.06,
    autoAlpha: 0,
    duration: 0.45,
    ease: "power2.in",
    onComplete: () => {
      gsap.set(from.el, {x: 0});
    },
  });
  gsap.fromTo(next.el, {x: dir * w * 0.12, autoAlpha: 0}, {x: 0, autoAlpha: 1, duration: 0.7, delay: 0.15, ease: "power3.out"});
  next.enter(atEnd);
  paint();
}

let hintHidden = false;
function hideHint() {
  if (hintHidden) return;
  hintHidden = true;
  gsap.to(".deck-hint", {autoAlpha: 0, duration: 0.4});
}

function next() {
  if (slides[cur]!.next()) {
    hideHint();
    return;
  }
  if (cur + 1 < slides.length) go(cur + 1, 1, false);
}

function back() {
  if (slides[cur]!.back()) {
    hideHint();
    return;
  }
  if (cur > 0) go(cur - 1, -1, true);
}

function jump(i: number) {
  if (!slides[i]) return;
  if (i === cur) slides[i]!.restart();
  else go(i, i > cur ? 1 : -1, false);
}

function wire() {
  window.addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) {
      e.preventDefault();
      next();
    } else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) {
      e.preventDefault();
      back();
    } else if (/^[1-9]$/.test(e.key) && Number(e.key) <= slides.length) {
      // 1–4 jump straight to a slide (the dock is gone, so the slides use the whole screen).
      jump(Number(e.key) - 1);
    } else if (e.key === "f" || e.key === "F") {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen?.();
    }
  });
  for (const s of slides) s.el.addEventListener("click", next);
  // Coming back from the live app, the browser may restore this page as it was; follow the #N it was given.
  window.addEventListener("pageshow", e => {
    if (!e.persisted) return;
    const n = Number(location.hash.replace("#", "")) - 1;
    if (Number.isInteger(n) && n >= 0 && n < slides.length && n !== cur) go(n, 1, false);
  });
}

async function start() {
  const sample = await loadSample();
  const s0 = createSlide0(sample.requests.length);
  root.querySelector(".s1")!.before(s0.el);
  slides.push(
    beatSlide(s0.el, s0.tl, s0.beats - 1, {
      onSeek: beat => s0.setMode(beat),
      onRestart: () => s0.setMode(0),
      onLeave: () => s0.setMode(-1),
    }),
  );
  slides.push(mountSlide1(root.querySelector<HTMLElement>(".s1")!, sample));
  slides.push(mountSlide2(root.querySelector<HTMLElement>(".s2")!));

  const s4 = createSlide4();
  root.querySelector(".deck-hint")!.before(s4.el);
  slides.push(beatSlide(s4.el, s4.tl, s4.beats - 1));

  // Only the current slide is visible; the rest wait off to the side.
  // A #N in the address opens slide N (used when coming back from the live app).
  const fromHash = Number(location.hash.replace("#", "")) - 1;
  cur = Number.isInteger(fromHash) && fromHash >= 0 && fromHash < slides.length ? fromHash : 0;
  slides.forEach((s, i) => gsap.set(s.el, {autoAlpha: i === cur ? 1 : 0}));
  slides[cur]!.enter(false);
  paint();
  wire();
}

void start();
