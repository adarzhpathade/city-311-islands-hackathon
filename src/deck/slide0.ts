// Pitch deck, opening slide: "Thousands of complaints."
// All five islands (captured from the app) sit in the water. Complaint bubbles pop up from them, faster and faster,
// while the count runs to 8,000. Then every bubble drops into one file, which is what the next slide opens.
// Beats: L0 the city, L1 the complaints, L2 one file for one analyst.

import gsap from "gsap";
import islandsUrl from "./assets/islands-all.webp";
import "./slide0.css";

/** Island centres and spread in islands-all.webp, as fractions of the image. */
const ISLANDS = [
  {x: 0.596, y: 0.15, rx: 0.12, ry: 0.07},
  {x: 0.266, y: 0.43, rx: 0.1, ry: 0.08},
  {x: 0.872, y: 0.53, rx: 0.1, ry: 0.08},
  {x: 0.59, y: 0.83, rx: 0.11, ry: 0.08},
  {x: 0.1, y: 0.88, rx: 0.06, ry: 0.05},
];

/** What people say, in their words. Each matches a common problem type in the sample. */
const SAYINGS: Array<[string, string]> = [
  ["😠", "Music next door at 2 am"],
  ["🚗", "Someone's blocking my driveway"],
  ["🅿️", "Car parked on the sidewalk"],
  ["🔊", "Street party, still going"],
  ["🌳", "Tree branch fell on the path"],
  ["🗑️", "Trash wasn't picked up"],
  ["💡", "Street light is out"],
  ["🕳️", "Pothole on my street"],
  ["💧", "Water leaking on the road"],
  ["🐀", "Rats in the building"],
  ["🚕", "Taxi driver refused my ride"],
  ["🧱", "Ceiling paint is peeling"],
  ["🥶", "No heat in my apartment"],
  ["🚧", "Sidewalk is broken"],
];
const QUICK = ["😠", "😡", "🔊", "🚗", "🗑️", "🕳️", "💡", "🐀", "😤", "🌳", "💧", "🥶"];

const nf = new Intl.NumberFormat("en-US");

export interface Slide0 {
  el: HTMLElement;
  tl: gsap.core.Timeline;
  beats: number;
  /** Stop and clear the bubbles (leaving the slide, or seeking). */
  setMode(beat: number): void;
}

export function createSlide0(total: number): Slide0 {
  const el = document.createElement("section");
  el.className = "slide s0";
  el.setAttribute("aria-label", "Slide 1: Thousands of complaints");
  el.innerHTML = `
    <h1 class="s0-title display">
      <span class="s0-line">Every day, New Yorkers call 311.</span>
      <span class="s0-line s0-line-2"><em>Thousands of complaints.</em></span>
    </h1>

    <div class="s0-count" aria-live="polite">
      <span class="s0-num display">0</span>
      <span class="s0-unit">complaints in our sample<br>from just 4 days</span>
    </div>

    <div class="s0-stage">
      <img src="${islandsUrl}" alt="The five borough islands from the app" draggable="false">
      <div class="s0-bubbles" aria-hidden="true"></div>
    </div>

    <div class="s0-file">
      <span class="s0-file-icon" aria-hidden="true"><i></i><i></i><i></i></span>
      <span><b>All of it lands in one file.</b><br>8,000 rows · one analyst · one morning</span>
    </div>
  `;

  const q = <T extends Element = HTMLElement>(sel: string) => el.querySelector(sel) as T;
  const layer = q(".s0-bubbles");
  const num = q(".s0-num");

  gsap.set(el.querySelectorAll(".s0-line"), {autoAlpha: 0, yPercent: 70});
  gsap.set(q(".s0-stage"), {autoAlpha: 0, y: 80, scale: 0.95});
  gsap.set(q(".s0-count"), {autoAlpha: 0, y: 16});
  gsap.set(q(".s0-file"), {autoAlpha: 0, y: 30, scale: 0.9});

  // ---- Bubble spawner. rate = ms between bubbles; 0 = stopped.
  let rate = 0;
  let pending: gsap.core.Tween | null = null;
  let spawned = 0;

  function spawn() {
    const isl = ISLANDS[Math.floor(Math.random() * ISLANDS.length)]!;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random());
    const x = isl.x + Math.cos(a) * isl.rx * r;
    const y = isl.y + Math.sin(a) * isl.ry * r;
    const talking = layer.querySelectorAll(".s0-b:not(.is-quick)").length;
    const quick = (rate < 200 && Math.random() < 0.7) || talking >= 6;
    const b = document.createElement("div");
    b.className = quick ? "s0-b is-quick" : "s0-b";
    b.style.left = `${x * 100}%`;
    b.style.top = `${y * 100}%`;
    if (quick) {
      b.innerHTML = `<span class="s0-emoji">${QUICK[spawned % QUICK.length]}</span>`;
    } else {
      const [emoji, text] = SAYINGS[spawned % SAYINGS.length]!;
      b.innerHTML = `<span class="s0-emoji">${emoji}</span><span class="s0-say">${text}</span>`;
    }
    spawned++;
    layer.append(b);
    const life = quick ? 1.1 + Math.random() * 0.6 : 2.0 + Math.random() * 0.8;
    gsap
      .timeline({onComplete: () => b.remove()})
      .fromTo(b, {autoAlpha: 0, scale: 0.4, y: 12}, {autoAlpha: 1, scale: 1, y: 0, duration: 0.35, ease: "back.out(2)"})
      .to(b, {autoAlpha: 0, y: -18, duration: 0.45, ease: "power1.in"}, `+=${life}`);
  }

  function loop() {
    if (!rate) return;
    spawn();
    pending = gsap.delayedCall(rate / 1000, loop);
  }

  function start() {
    stop();
    rate = 520;
    loop();
    // Faster and faster: calm voices first, then a flood.
    gsap.to(ramp, {v: 70, duration: 4.2, delay: 1.2, ease: "power2.in", onUpdate: () => rate && (rate = ramp.v)});
  }
  const ramp = {v: 520};

  function stop() {
    rate = 0;
    pending?.kill();
    pending = null;
    gsap.killTweensOf(ramp);
    ramp.v = 520;
  }

  function clear() {
    layer.querySelectorAll(".s0-b").forEach(b => {
      gsap.killTweensOf(b);
      b.remove();
    });
  }

  /** Every live bubble drops toward the file card. */
  function collapse() {
    stop();
    const bubbles = [...layer.querySelectorAll<HTMLElement>(".s0-b")];
    bubbles.forEach(b => gsap.killTweensOf(b));
    gsap.to(bubbles, {
      left: "50%",
      top: "112%",
      scale: 0.15,
      autoAlpha: 0,
      duration: 0.7,
      ease: "power2.in",
      stagger: {each: 0.012, from: "random"},
      onComplete: () => bubbles.forEach(b => b.remove()),
    });
  }

  const counter = {v: 0};
  const tl = gsap.timeline({paused: true, defaults: {ease: "power3.out"}});

  // Beat 0: the city
  tl.to(q(".s0-line"), {autoAlpha: 1, yPercent: 0, duration: 0.8})
    .to(q(".s0-stage"), {autoAlpha: 1, y: 0, scale: 1, duration: 1.3, ease: "power2.out"}, "<0.1")
    .addLabel("L0");

  // Beat 1: the complaints pour in
  tl.call(start, undefined, "L0+=0.05")
    .to(el.querySelectorAll(".s0-line")[1]!, {autoAlpha: 1, yPercent: 0, duration: 0.8}, "<")
    .to(q(".s0-count"), {autoAlpha: 1, y: 0, duration: 0.6}, "<0.2")
    .to(counter, {
      v: total,
      duration: 5,
      ease: "power2.in",
      onUpdate: () => {
        num.textContent = nf.format(Math.round(counter.v));
      },
    }, "<")
    .addLabel("L1");

  // Beat 2: it all lands in one file
  tl.call(collapse, undefined, "L1+=0.05")
    .to(q(".s0-stage"), {autoAlpha: 0.35, scale: 0.97, filter: "blur(3px)", duration: 0.9, ease: "power2.inOut"}, "<0.2")
    .to(q(".s0-file"), {autoAlpha: 1, y: 0, scale: 1, duration: 0.7, ease: "back.out(1.6)"}, "<0.5")
    .addLabel("L2");

  function setMode(beat: number) {
    stop();
    clear();
    if (beat === 1) {
      // Arriving straight on the complaints beat (going back): keep them coming, but calm.
      rate = 420;
      loop();
    }
    if (beat !== 2) gsap.set(q(".s0-stage"), {filter: "blur(0px)"});
  }

  return {el, tl, beats: 3, setMode};
}
