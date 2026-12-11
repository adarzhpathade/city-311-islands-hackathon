// Pitch deck, slide 3: "The starter kit" (the organisers' starter kit).
// The screenshot is src/deck/assets/starter.png, taken at 1600 x 1000 from the starter in the backup repo.
// Rings and labels are positioned in % of that image, so they stay on target at any screen size.

import gsap from "gsap";
import starterUrl from "./assets/starter.png";
import {beatSlide, type SlideHandle} from "./beats";

// Boxes in % of the screenshot, measured on the starter page at 1600 x 1000.
const RINGS = [
  {name: "days", x0: 58.8, y0: 40.8, x1: 80.3, y1: 63.6, side: "right", pillY: 50, text: "Day and month swapped"},
  {name: "axis", x0: 22.2, y0: 69.3, x1: 46.6, y1: 72.7, side: "left", pillY: 80, text: "Chart starts at 3, not 0"},
  {name: "unspecified", x0: 16.6, y0: 63.8, x1: 25.0, y1: 68.2, side: "left", pillY: 56, text: "“Unspecified” shown as a borough"},
] as const;

const SAY = "Brooklyn has the most complaints.";

const CHIPS = ["Filters", "Charts", "Request list"];

/** The dataset that came with the kit (data/requests.csv): checked against the file. */
const DATA = ["8,000 requests", "4 days in August 2026", "5 boroughs", "14 departments"];

function esc(text: string): string {
  return text.replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]!);
}

// Viewbox units are 1600 x 1000, the same shape as the screenshot, so strokes and dots stay round.
function svgRing(i: number, r: (typeof RINGS)[number]): string {
  const x = r.x0 * 16, y = r.y0 * 10, w = (r.x1 - r.x0) * 16, h = (r.y1 - r.y0) * 10;
  return `
    <mask id="s2-m${i}" maskUnits="userSpaceOnUse" x="-400" y="-300" width="2400" height="1600">
      <rect class="s2-reveal" data-n="${i}" x="${x}" y="${y}" width="${w}" height="${h}" rx="22" ry="22"/>
    </mask>
    <g mask="url(#s2-m${i})">
      <rect class="s2-dots" x="${x}" y="${y}" width="${w}" height="${h}" rx="22" ry="22"/>
    </g>`;
}

function leader(i: number, r: (typeof RINGS)[number]): string {
  const midY = ((r.y0 + r.y1) / 2) * 10;
  const startX = r.side === "left" ? r.x0 * 16 - 6 : r.x1 * 16 + 6;
  const endX = r.side === "left" ? -64 : 1664;
  const endY = r.pillY * 10;
  return `<line class="s2-lead" data-n="${i}" x1="${startX}" y1="${midY}" x2="${endX}" y2="${endY}"/>`;
}

function pill(i: number, r: (typeof RINGS)[number]): string {
  return `<span class="s2-note ${r.side}" data-n="${i}" style="top:${r.pillY}%">${esc(r.text)}</span>`;
}

export const SLIDE2_HTML = `
  <section class="slide s2" aria-label="Slide 3: The starter kit" style="visibility:hidden">
    <div class="s2-stack">
      <div class="s2-head">
        <h2 class="s2-title display">The starter kit</h2>
        <div class="s2-row s2-row-data">
          <span class="s2-chip s2-chip-ink"><small>Data</small>NYC 311 Open Data</span>
          ${DATA.map(c => `<span class="s2-chip">${c}</span>`).join("")}
        </div>
        <div class="s2-row s2-row-kit">
          <span class="s2-chip s2-chip-ink"><small>Kit</small>Dashboard</span>
          ${CHIPS.map(c => `<span class="s2-chip">${c}</span>`).join("")}
          <span class="s2-count">9 bugs found</span>
        </div>
      </div>
      <figure class="s2-card">
        <div class="s2-img">
          <img src="${starterUrl}" width="1600" height="1000" alt="Screenshot of the organisers’ starter dashboard: a borough bar chart, a requests-by-day chart and a request log">
          <svg class="s2-svg" viewBox="0 0 1600 1000" aria-hidden="true">
            ${RINGS.map((r, i) => svgRing(i, r)).join("")}
            ${RINGS.map((r, i) => leader(i, r)).join("")}
          </svg>
          ${RINGS.map((r, i) => pill(i, r)).join("")}
        </div>
      </figure>
    </div>
    <div class="s2-answer">
      <p class="s2-say display">${SAY.split(" ").map(w => `<span class="w">${esc(w)}</span>`).join(" ")}</p>
      <p class="s2-after">True. But what should the analyst do first?</p>
    </div>
  </section>`;

export function mountSlide2(el: HTMLElement): SlideHandle {
  const q = <T extends Element>(sel: string) => el.querySelector(sel) as T;
  const qa = <T extends Element>(sel: string) => [...el.querySelectorAll<T>(sel)];

  const card = q<HTMLElement>(".s2-card");
  const title = q<HTMLElement>(".s2-title");
  const dataRow = qa<HTMLElement>(".s2-row-data > *");
  const kitRow = qa<HTMLElement>(".s2-row-kit > :not(.s2-count)");
  const count = q<HTMLElement>(".s2-count");
  const notes = qa<HTMLElement>(".s2-note");
  const reveals = qa<SVGRectElement>(".s2-reveal").sort((a, b) => +a.dataset.n! - +b.dataset.n!);
  const leads = qa<SVGLineElement>(".s2-lead").sort((a, b) => +a.dataset.n! - +b.dataset.n!);
  const svg = q<SVGSVGElement>(".s2-svg");
  const words = qa<HTMLElement>(".s2-say .w");
  const after = q<HTMLElement>(".s2-after");
  const head = q<HTMLElement>(".s2-head");

  // Set each drawn line to be fully hidden, ready to draw in.
  for (const r of reveals) {
    const L = r.getTotalLength();
    gsap.set(r, {strokeDasharray: `${L} ${L}`, strokeDashoffset: L, fill: "none", stroke: "#fff", strokeWidth: 30});
  }
  for (const l of leads) {
    const L = l.getTotalLength();
    gsap.set(l, {strokeDasharray: `${L} ${L}`, strokeDashoffset: L});
  }

  gsap.set(card, {autoAlpha: 0, x: 90, scale: 0.97, filter: "blur(0px)"});
  gsap.set([title, ...dataRow, ...kitRow], {autoAlpha: 0, y: 24});
  gsap.set(count, {autoAlpha: 0, scale: 0.8});
  gsap.set(notes, {autoAlpha: 0, yPercent: -50, y: 10});
  gsap.set(words, {autoAlpha: 0, y: 44});
  gsap.set(after, {autoAlpha: 0, y: 16});

  const tl = gsap.timeline({paused: true, defaults: {ease: "power3.out"}});

  // Beat 0 (plays on arrival, no clicks): the kit, the NYC data it came with, and its three bugs.
  tl.to(title, {autoAlpha: 1, y: 0, duration: 0.7})
    .to(dataRow, {autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.07}, "<0.15")
    .to(kitRow, {autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.07}, "<0.25")
    .to(card, {autoAlpha: 1, x: 0, scale: 1, duration: 1.0}, "<0.1");
  RINGS.forEach((_, i) => {
    const at = i === 0 ? "-=0.2" : "<0.35";
    tl.to(reveals[i]!, {strokeDashoffset: 0, duration: 1.0, ease: "power2.inOut"}, at)
      .to(leads[i]!, {strokeDashoffset: 0, duration: 0.45, ease: "power2.out"}, "<0.4")
      .to(notes[i]!, {autoAlpha: 1, y: 0, duration: 0.45}, "<0.15");
  });
  tl.to(count, {autoAlpha: 1, scale: 1, duration: 0.6, ease: "back.out(2)"}, "<0.2").addLabel("L0");

  // Beat 1: the screenshot dims back, the starter's answer lands
  tl.to(card, {autoAlpha: 0.16, filter: "blur(9px)", scale: 0.97, duration: 1.0, ease: "power2.inOut"})
    .to([svg, head], {autoAlpha: 0, duration: 0.5}, "<")
    .to(words, {autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.08}, "<0.25")
    .to(after, {autoAlpha: 1, y: 0, duration: 0.6}, "-=0.2")
    .addLabel("L1");

  return beatSlide(el, tl, 1, {});
}
