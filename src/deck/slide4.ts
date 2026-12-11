// Slide 4, "How we decide": one static page. The four steps Lookout takes to pick where to look first,
// with the real numbers, and where AI helps (and where it doesn't). Everything is on screen on arrival;
// the only motion is a short fade-in. The page is laid out at 1920 x 1080 and scaled to fit any 16:9-ish window.

import gsap from "gsap";
import "./slide4.css";

export const LIVE_URL = "lookout-311.vercel.app";

const W = 1920;
const H = 1080;

export function createSlide4() {
  const el = document.createElement("section");
  el.className = "slide s4";
  el.setAttribute("aria-label", "Slide 4 of 4: How we decide");
  el.innerHTML = `
    <div class="s4-fit">
      <div class="s4-canvas">
        <div class="s4-body">
          <h2 class="s4-title display">How we pick <span>where to look first.</span></h2>

          <div class="s4-steps">

            <article class="s4-card s4-c1">
              <header class="s4-head"><span class="s4-num display">1</span><h3>Count what's waiting</h3></header>
              <p class="s4-big display s4-rust">257</p>
              <p class="s4-say">of 8,000 requests have no closed date, so they are waiting.</p>
              <p class="s4-note">Data Check flags 95 rows that need a look. Fixed rules decide which of them count.</p>
            </article>

            <article class="s4-card s4-c2">
              <header class="s4-head"><span class="s4-num display">2</span><h3>Rank by how many are waiting</h3></header>
              <div class="s4-rank">
                <p class="s4-rank-row"><span class="s4-pos s4-rust">#1</span><span class="s4-dept display">Parks</span><span class="s4-count display s4-rust">94</span></p>
                <p class="s4-rank-say">34% of its 278 requests</p>
              </div>
              <div class="s4-rank">
                <p class="s4-rank-row"><span class="s4-pos">#2</span><span class="s4-dept display">Taxi &amp; Limousine</span><span class="s4-count display">50</span></p>
                <p class="s4-rank-say">77% of 65: the highest share, but fewer waiting</p>
              </div>
              <p class="s4-note">Ties go to the higher share, then the agency code. Share is named only for departments with 30+ requests.</p>
            </article>

            <article class="s4-card s4-c3">
              <header class="s4-head"><span class="s4-num display">3</span><h3>Score every lot <small>(borough × department)</small></h3></header>
              <p class="s4-eq display">health = 1 − ( ½ × share waiting + ½ × median age ÷ 365 )</p>
              <p class="s4-note">Nothing waiting means health = 1. The age part stops at 365 days.</p>
              <p class="s4-ex"><b>Example:</b> Parks in Queens, 48 of 95 waiting, median 122 days → <b class="s4-rust">0.58</b>, <b>Aging</b>.</p>
              <ul class="s4-tiers">
                <li><i style="--c:#c44536"></i>Escalate first <span>0.00–0.19</span></li>
                <li><i style="--c:#d9623b"></i>Backlogged <span>0.20–0.39</span></li>
                <li><i style="--c:#e0a020"></i>Aging <span>0.40–0.64</span></li>
                <li><i style="--c:#86b04e"></i>Steady <span>0.65–0.84</span></li>
                <li><i style="--c:#6cb350"></i>Caught up <span>0.85–1.00</span></li>
              </ul>
            </article>

            <article class="s4-card s4-c4">
              <header class="s4-head"><span class="s4-num display">4</span><h3>Decide</h3></header>
              <p class="s4-verdict display"><span class="s4-kick">Look here first:</span> Parks · 94 waiting · <span class="s4-rust">48 in Queens</span></p>
              <ul class="s4-points">
                <li><b>Traceable</b> every number opens its rows</li>
                <li><b>Fair</b> per 100,000 residents</li>
              </ul>
            </article>

          </div>

          <section class="s4-card s4-ai" aria-label="Where AI helps">
            <div class="s4-ai-top">
              <h3 class="display">Where AI helps <span>(and where it doesn't)</span></h3>
              <p>The rules compute every number. No AI decides the ranking.</p>
            </div>
            <div class="s4-ai-cols">
              <div class="s4-ai-col">
                <span class="s4-tag">Second opinion</span>
                <p>On the Look-here-first card, AI checks the rules' pick and says whether it agrees. The rule's pick stays the headline.</p>
              </div>
              <div class="s4-ai-col">
                <span class="s4-tag">Ask AI</span>
                <p>Answers an analyst's question in plain words, from the computed facts only, quoting the same numbers. If the file doesn't show it, it says so.</p>
              </div>
              <div class="s4-ai-col">
                <span class="s4-tag">Open CSV</span>
                <p>When column names or spellings are unfamiliar, AI suggests matches. The browser checks them on the real rows, and AI matches are labelled and can be undone. Rows never leave the browser.</p>
              </div>
            </div>
            <p class="s4-ai-foot">Gemini is called from our server, so the key never reaches the browser. Without AI, the rules still give every number.</p>
          </section>

          <p class="s4-thanks"><span>Thank you ·</span> <span class="s4-live">${LIVE_URL}</span></p>
        </div>
      </div>
    </div>
  `;

  const canvas = el.querySelector<HTMLElement>(".s4-canvas")!;

  /** Scale the 1920 x 1080 page to the window, centred, so nothing is clipped at any size. */
  const layout = () => {
    const k = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.transform = `scale(${k})`;
    canvas.style.left = `${(window.innerWidth - W * k) / 2}px`;
    canvas.style.top = `${(window.innerHeight - H * k) / 2}px`;
  };
  layout();
  window.addEventListener("resize", layout);

  // One beat: everything is visible at the end of the short fade-in. Going back lands on the same end state.
  const tl = gsap.timeline({paused: true, defaults: {ease: "power3.out"}});
  tl.from(".s4-title", {autoAlpha: 0, y: 24, duration: 0.7})
    .from(".s4-card", {autoAlpha: 0, y: 28, duration: 0.6, stagger: 0.1}, "-=0.3")
    .addLabel("L0");

  return {el, tl, beats: 1};
}
