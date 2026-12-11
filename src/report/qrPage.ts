import "./qr.css";
import {AREAS} from "./areas";
import {qrSvg} from "./qrEncode";

/* QR page: one code per area for judges to scan from the screen.
   Codes always point at the live site, so a phone can open them even when this page runs locally. */

const LIVE = "https://lookout-311.vercel.app";
const origin = /^(localhost|127\.|192\.168\.)/.test(location.hostname) ? LIVE : location.origin;
const linkFor = (slug: string) => `${origin}/report.html?area=${slug}`;

const grid = document.querySelector<HTMLElement>("[data-grid]")!;
const big = document.querySelector<HTMLDialogElement>("[data-big]")!;
const bigCode = big.querySelector<HTMLElement>("[data-big-code]")!;
const bigName = big.querySelector<HTMLElement>("[data-big-name]")!;
const bigBoro = big.querySelector<HTMLElement>("[data-big-boro]")!;
const bigUrl = big.querySelector<HTMLElement>("[data-big-url]")!;
let current = 0;

AREAS.forEach((a, i) => {
  const card = document.createElement("button");
  card.className = "q-card";
  card.style.setProperty("--c", a.accent);
  card.setAttribute("aria-label", `Show the ${a.name} code full screen`);
  card.innerHTML = `
    <span class="q-code">${qrSvg(linkFor(a.slug), "#2b2a27", `QR code for ${a.name}, ${a.boroughLabel}`)}</span>
    <span class="q-name">${a.name}</span>
    <span class="q-boro"><i></i>${a.boroughLabel}</span>`;
  card.addEventListener("click", () => open(i));
  grid.append(card);
});

function show(i: number) {
  current = (i + AREAS.length) % AREAS.length;
  const a = AREAS[current];
  big.style.setProperty("--c", a.accent);
  bigCode.innerHTML = qrSvg(linkFor(a.slug), "#2b2a27", `QR code for ${a.name}, ${a.boroughLabel}`);
  bigName.textContent = a.name;
  bigBoro.textContent = a.boroughLabel;
  bigUrl.textContent = linkFor(a.slug).replace(/^https?:\/\//, "");
}

function open(i: number) {
  show(i);
  if (!big.open) big.showModal();
}

big.querySelector("[data-prev]")!.addEventListener("click", () => show(current - 1));
big.querySelector("[data-next]")!.addEventListener("click", () => show(current + 1));
big.querySelector("[data-close]")!.addEventListener("click", () => big.close());
big.addEventListener("click", e => e.target === big && big.close());
document.addEventListener("keydown", e => {
  if (!big.open) return;
  if (e.key === "ArrowRight" || e.key === " ") {
    e.preventDefault();
    show(current + 1);
  } else if (e.key === "ArrowLeft") show(current - 1);
});
