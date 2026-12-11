// Pitch deck, slide 1: "Where do I look first?"
// Real rows from the bundled sample. Beats: the morning, the export, what is broken, the question.

import gsap from "gsap";
import {AGENCY_NAMES, type Request} from "../contract";
import type {Loaded} from "../data/load";
import {beatSlide, type SlideHandle} from "./beats";

const SHORT_ISSUE: Record<string, string> = {
  "Closed before it was created": "Closed before opened",
  "Closed in the same second it was created": "Closed same second",
  "Status and closed date disagree": "Status disagrees",
  "No borough given": "No borough",
};

const BOROUGH_VAR: Record<string, string> = {
  BRONX: "--boro-bronx",
  BROOKLYN: "--boro-brooklyn",
  MANHATTAN: "--boro-manhattan",
  QUEENS: "--boro-queens",
  "STATEN ISLAND": "--boro-staten",
};

const nf = new Intl.NumberFormat("en-US");

function titleCase(text: string): string {
  return text.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
}

function shortDate(stamp: number | null): string {
  if (stamp == null) return "";
  return new Date(stamp).toLocaleDateString("en-GB", {day: "numeric", month: "short", timeZone: "UTC"});
}

function esc(text: string): string {
  return text.replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]!);
}

export const SLIDE1_HTML = `
  <section class="slide s1" aria-label="Slide 2: Where do I look first?">
    <div class="s1-open">
      <p class="s1-kicker"><span class="s1-clock">9:00 AM</span> A city operations analyst opens the morning’s 311 export.</p>
      <h1 class="s1-title display">One analyst. One table.</h1>
    </div>

    <div class="sheet" aria-hidden="true">
      <div class="sheet-head">
        <div class="sheet-count">
          <span class="sheet-num">0</span>
          <span class="sheet-unit">complaints in one export</span>
        </div>
        <div class="sheet-flags">
          <span class="flag flag-open"><b class="flag-num" data-to="0">0</b> with no closed date</span>
          <span class="flag flag-bad"><b class="flag-num" data-to="0">0</b> rows that don’t add up</span>
        </div>
      </div>
      <div class="sheet-cols">
        <span>Request</span><span>Complaint</span><span>Department</span><span>Borough</span><span>Opened</span><span>Status</span>
      </div>
      <div class="sheet-window"><div class="sheet-rows"></div></div>
    </div>

    <div class="s1-ask">
      <h2 class="s1-question display" aria-label="Where do I look first?">
        <span class="w">Where</span> <span class="w">do</span> <span class="w">I</span> <span class="w">look</span>
        <span class="w w-first">first?<svg class="s1-underline" viewBox="0 0 300 30" preserveAspectRatio="none" aria-hidden="true"><path d="M6 20 C 70 8, 150 6, 294 14"/></svg></span>
      </h2>
      <p class="s1-brief">PS-06 · Help the morning operations team choose what to review.</p>
    </div>
  </section>`;

function rowHtml(r: Request, issue: string | null): string {
  const open = !r.closed;
  const boro = BOROUGH_VAR[r.borough] ?? "--field";
  const normal = open ? "Open" : "Closed";
  const kind = issue ? "is-bad" : open ? "is-open" : "";
  const issueText = issue ?? (open ? "No closed date" : "");
  return `<div class="row ${kind}">
    <span class="c-id">${esc(r.id)}</span>
    <span class="c-problem">${esc(r.problem || "—")}</span>
    <span class="c-agency">${esc(AGENCY_NAMES[r.agency] ?? r.agency)}</span>
    <span class="c-boro"><i style="background:var(${boro})"></i>${esc(r.borough ? titleCase(r.borough) : "—")}</span>
    <span class="c-date">${shortDate(r.createdStamp)}</span>
    <span class="c-status"><span class="st-normal">${normal}</span>${issueText ? `<span class="st-issue">${esc(issueText)}</span>` : ""}</span>
  </div>`;
}

function countTo(el: HTMLElement, to: number, duration: number) {
  const o = {v: 0};
  return gsap.to(o, {
    v: to,
    duration,
    ease: "power2.out",
    onUpdate: () => {
      el.textContent = nf.format(Math.round(o.v));
    },
  });
}

export function mountSlide1(el: HTMLElement, {requests, summary}: Loaded): SlideHandle {
  const $ = <T extends Element = HTMLElement>(sel: string) => el.querySelector(sel) as T;

  const issueOf = new Map<string, string>();
  for (const t of summary.trust) {
    for (const id of t.requestIds) if (!issueOf.has(id)) issueOf.set(id, SHORT_ISSUE[t.label] ?? t.label);
  }
  const openCount = requests.filter(r => !r.closed).length;
  const badCount = issueOf.size;

  // A strip of real rows. Open and flagged rows are mixed in more often than in the file so they can be seen;
  // the counts on the chips are the true totals.
  const plain = requests.filter(r => r.closed && !issueOf.has(r.id));
  const open = requests.filter(r => !r.closed && !issueOf.has(r.id));
  const bad = requests.filter(r => issueOf.has(r.id));
  const strip: Request[] = [];
  for (let i = 0; i < 64; i++) {
    if (i % 7 === 3) strip.push(open[(i * 5) % open.length]!);
    else if (i % 9 === 6) strip.push(bad[(i * 3) % bad.length]!);
    else strip.push(plain[(i * 97) % plain.length]!);
  }
  const html = strip.map(r => rowHtml(r, issueOf.get(r.id) ?? null)).join("");
  $(".sheet-rows").innerHTML = html + html; // doubled for a seamless loop

  const flagNums = el.querySelectorAll<HTMLElement>(".flag-num");
  flagNums[0]!.dataset.to = String(openCount);
  flagNums[1]!.dataset.to = String(badCount);

  return build(el, requests.length);
}

function build(el: HTMLElement, total: number): SlideHandle {
  const $ = <T extends Element = HTMLElement>(sel: string) => el.querySelector(sel) as T;
  const sheet = $(".sheet");
  const rows = $(".sheet-rows");

  // Rows stream up forever; the beat only changes how fast.
  const loop = gsap.to(rows, {yPercent: -50, duration: 60, ease: "none", repeat: -1});
  loop.timeScale(0);

  gsap.set(".s1-kicker, .s1-title", {autoAlpha: 0, y: 24});
  gsap.set(sheet, {autoAlpha: 0, y: 120, scale: 0.96, filter: "blur(0px)", "--issue": 0});
  gsap.set(".sheet-flags .flag", {autoAlpha: 0, y: 10});
  gsap.set(".s1-question .w", {autoAlpha: 0, yPercent: 60});
  gsap.set(".s1-underline path", {strokeDasharray: 320, strokeDashoffset: 320});
  gsap.set(".s1-brief", {autoAlpha: 0, y: 10});

  const tl = gsap.timeline({paused: true, defaults: {ease: "power3.out"}});
  const flagNums = el.querySelectorAll<HTMLElement>(".flag-num");

  // Beat 0: the morning
  tl.to(".s1-kicker", {autoAlpha: 1, y: 0, duration: 0.7})
    .to(".s1-title", {autoAlpha: 1, y: 0, duration: 0.9}, "<0.15")
    .addLabel("L0");

  // Beat 1: the export arrives, 8,000 rows
  tl.to(".s1-open", {y: () => -(window.innerHeight * 0.3), scale: 0.62, transformOrigin: "50% 0%", duration: 0.9, ease: "power3.inOut"})
    .to(sheet, {autoAlpha: 1, y: 0, scale: 1, duration: 1.0}, "<0.25")
    .call(() => {
      gsap.to(loop, {timeScale: 9, duration: 0.2});
      gsap.to(loop, {timeScale: 1, duration: 2.6, delay: 0.3, ease: "power2.out"});
    }, undefined, "<")
    .add(countTo($(".sheet-num"), total, 1.8), "<0.2")
    .addLabel("L1");

  // Beat 2: some are broken, some still open
  tl.to(sheet, {"--issue": 1, duration: 0.8, ease: "power2.inOut"})
    .to(".sheet-flags .flag", {autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.15}, "<0.1")
    .add(countTo(flagNums[0]!, Number(flagNums[0]!.dataset.to), 1.1), "<")
    .add(countTo(flagNums[1]!, Number(flagNums[1]!.dataset.to), 1.1), "<0.15")
    .addLabel("L2");

  // Beat 3: the question
  tl.to(sheet, {scale: 0.9, y: 40, autoAlpha: 0.28, filter: "blur(7px)", duration: 1.0, ease: "power2.inOut"})
    .to(".s1-open", {autoAlpha: 0, duration: 0.5}, "<")
    .to(".s1-question .w", {autoAlpha: 1, yPercent: 0, duration: 0.8, stagger: 0.08}, "<0.45")
    .to(".s1-underline path", {strokeDashoffset: 0, duration: 0.7, ease: "power2.inOut"}, "-=0.2")
    .to(".s1-brief", {autoAlpha: 1, y: 0, duration: 0.6}, "<0.2")
    .addLabel("L3");

  return beatSlide(el, tl, 3, {
    onRestart: () => loop.timeScale(0),
    onSeek: beat => loop.timeScale(beat >= 1 ? 1 : 0),
    onLeave: () => loop.timeScale(0),
  });
}
