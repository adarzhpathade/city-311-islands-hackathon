import mockSummary from "../fixtures/summary.sample.json";
import {AGENCY_NAMES, type Cell, type Summary} from "./contract";
import {BOROUGH_COLORS} from "./design/palette";
import {loadSample} from "./data/load";
import {
  GouacheIslandsScene,
  type IslandTagAnchor,
  type PlotHit,
  type SizeMode,
} from "./islands/gouacheScene";

const summary = mockSummary as unknown as Summary;
const canvas = document.getElementById("island-canvas") as HTMLCanvasElement;
const tagsHost = document.getElementById("island-tags") as HTMLElement;
const tooltip = document.getElementById("plot-tooltip") as HTMLElement;
const drawer = document.getElementById("proof-drawer") as HTMLElement;
const drawerTitle = document.getElementById("drawer-title") as HTMLElement;
const drawerBadge = document.getElementById("drawer-badge") as HTMLElement;
const drawerRows = document.getElementById("drawer-rows") as HTMLElement;
const sideSheet = document.getElementById("side-trust") as HTMLElement;
const toast = document.getElementById("toast") as HTMLElement;
const boroughBar = document.getElementById("borough-switcher") as HTMLElement;

const tagButtons = new Map<string, HTMLButtonElement>();
const loadedRequestsById = new Map<
  string,
  {
    id: string;
    created: string;
    closed: string;
    problem: string;
    borough: string;
    agency: string;
    status: string;
  }
>();

loadSample()
  .then(({requests}) => {
    for (const r of requests) {
      loadedRequestsById.set(r.id, r);
    }
  })
  .catch(() => {});

function formatTitle(name: string): string {
  return name.toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase());
}

function clearDomTags(): void {
  tagsHost.replaceChildren();
  tagButtons.clear();
}

function syncTags(anchors: IslandTagAnchor[]): void {
  const activeIds = new Set(anchors.map(a => a.id));
  for (const [id, el] of tagButtons) {
    if (!activeIds.has(id)) {
      el.remove();
      tagButtons.delete(id);
    }
  }

  for (const a of anchors) {
    let btn = tagButtons.get(a.id);
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.style.position = "fixed";
      btn.style.left = "0";
      btn.style.top = "0";
      btn.style.pointerEvents = "auto";
      btn.style.willChange = "transform";

      if (a.kind === "borough") {
        btn.className = "tag isle";
        btn.style.setProperty("--c", a.color);
        btn.innerHTML = `
          <span class="swatch" style="--c: ${a.color}"></span>
          <span class="tag-name">${formatTitle(a.title)} Island</span>
          <span class="tag-count"></span>
        `;
        btn.addEventListener("click", () => scene.fitAll(true));
      } else {
        btn.className = "tag plot-tag";
        btn.style.setProperty("--c", a.color);
        const code = a.code ?? "";
        btn.innerHTML = `
          <span class="av-code" style="--c: ${a.color}">${code}</span>
          <span class="plot-nm">${a.title}</span>
          <span class="tag-count ${a.urgent ? "urgent" : ""}"></span>
        `;
        btn.addEventListener("click", () => {
          if (a.cell) {
            scene.focusAgencyLot(a.cell.agency, true);
            handleSelectPlot(a.cell);
          }
        });
      }
      tagsHost.appendChild(btn);
      tagButtons.set(a.id, btn);
    }

    const countSpan = btn.querySelector(".tag-count") as HTMLElement;
    countSpan.textContent = a.subtitle;
    btn.style.transform = `translate3d(${Math.round(a.x)}px, ${Math.round(a.y)}px, 0) translate(-50%, -100%)`;
    btn.style.opacity = a.visible ? "1" : "0";
    btn.style.pointerEvents = a.visible ? "auto" : "none";
  }
}

function showTooltip(hit: PlotHit | null): void {
  if (!hit) {
    tooltip.hidden = true;
    return;
  }
  const {cell, agencyName, tierLabel, tierColor, screenX, screenY} = hit;
  const sharePct = cell.total ? Math.round((cell.open / cell.total) * 100) : 0;
  const ageStr =
    cell.medianOpenAgeDays !== null ? ` · median open ${cell.medianOpenAgeDays.toFixed(0)}d` : "";
  tooltip.innerHTML = `
    <div style="display:flex;align-items:center;gap:6px">
      <span class="swatch" style="--c:${tierColor};width:10px;height:10px"></span>
      <strong>${formatTitle(cell.borough)} · ${agencyName} (${cell.agency})</strong>
    </div>
    <div style="margin-top:3px;color:#e5e2dc" class="num">
      ${cell.open} open of ${cell.total.toLocaleString()} (${sharePct}%)${ageStr}
    </div>
    <div style="margin-top:2px;font-size:12px;color:#ffe08a">${tierLabel} · Click lot to trace rows</div>
  `;
  tooltip.hidden = false;
  const x = Math.min(window.innerWidth - 295, screenX + 14);
  const y = Math.max(12, screenY - 18);
  tooltip.style.transform = `translate3d(${x}px, ${y}px, 0)`;
}

function openDrawerForIds(title: string, badgeLabel: string, ids: string[]): void {
  drawerTitle.textContent = title;
  drawerBadge.textContent = badgeLabel;
  if (loadedRequestsById.size > 0 && ids.length > 0) {
    const rowsHtml = ids
      .slice(0, 60)
      .map(id => {
        const r = loadedRequestsById.get(id);
        if (!r) return "";
        return `<tr>
          <td>${r.id}</td>
          <td>${r.created}</td>
          <td>${r.problem}</td>
          <td>${r.borough}</td>
          <td>${r.agency}</td>
          <td>${r.status}</td>
          <td><span class="badge open">no closed date</span></td>
        </tr>`;
      })
      .join("");
    if (rowsHtml) drawerRows.innerHTML = rowsHtml;
  } else if (ids.length === 0) {
    drawerRows.innerHTML = `<tr><td colspan="7" style="color:var(--ink-2);padding:14px">0 open requests in this lot — every complaint here has a recorded Closed Date.</td></tr>`;
  }
  drawer.hidden = false;
}

function handleSelectPlot(cell: Cell): void {
  const agencyName = AGENCY_NAMES[cell.agency] ?? cell.agency;
  openDrawerForIds(
    `${formatTitle(cell.borough)} · ${agencyName} (${cell.agency})`,
    `${cell.open} open of ${cell.total.toLocaleString()}`,
    cell.openIds,
  );
}

const scene = new GouacheIslandsScene(canvas, {
  onTagsUpdate: syncTags,
  onHoverPlot: showTooltip,
  onSelectPlot: handleSelectPlot,
});

scene.setSummary(summary);

// Build Borough Switcher chips inside the top-left title sheet so user can test QUEENS or any borough!
if (boroughBar) {
  for (const b of summary.boroughs) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.dataset.boro = b.name;
    const col = BOROUGH_COLORS[b.name] ?? "#d9623b";
    chip.setAttribute("aria-pressed", String(b.name === scene.getActiveBoroughName()));
    chip.innerHTML = `<span class="swatch" style="--c:${col};width:9px;height:9px"></span>${formatTitle(b.name)}`;
    chip.addEventListener("click", () => {
      clearDomTags();
      scene.setBorough(b.name);
      boroughBar
        .querySelectorAll("button")
        .forEach(el => el.setAttribute("aria-pressed", String(el === chip)));
    });
    boroughBar.appendChild(chip);
  }
}

document.querySelectorAll<HTMLButtonElement>("[data-size-mode]").forEach(btn => {
  btn.addEventListener("click", () => {
    const mode = btn.dataset.sizeMode as SizeMode;
    btn.parentElement
      ?.querySelectorAll("button")
      .forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
    scene.applySizeMode(mode, true);
  });
});

document.getElementById("btn-fit-all")?.addEventListener("click", () => {
  scene.fitAll(true);
});

document.getElementById("btn-zoom-in")?.addEventListener("click", () => scene.zoomBy(1.35));
document.getElementById("btn-zoom-out")?.addEventListener("click", () => scene.zoomBy(1 / 1.35));
document.getElementById("btn-pause")?.addEventListener("click", e => {
  const btn = e.currentTarget as HTMLButtonElement;
  const next = !scene.isPaused();
  scene.setPaused(next);
  btn.setAttribute("aria-pressed", String(next));
  btn.textContent = next ? "▶" : "⏸";
});

document.querySelectorAll<HTMLElement>("[data-open-lookfirst]").forEach(btn => {
  btn.addEventListener("click", () => {
    if (summary.lookFirst) {
      scene.focusAgencyLot(summary.lookFirst.agency, true);
      openDrawerForIds(
        `Parks (${summary.lookFirst.agency}) · Citywide Open Backlog Proof`,
        `${summary.lookFirst.requestIds.length} open requests`,
        summary.lookFirst.requestIds,
      );
    }
  });
});

document.getElementById("close-drawer")?.addEventListener("click", () => {
  drawer.hidden = true;
});

document.querySelectorAll<HTMLElement>("[data-open-side]").forEach(btn => {
  btn.addEventListener("click", () => {
    sideSheet.hidden = false;
  });
});

document.querySelector("[data-close-side]")?.addEventListener("click", () => {
  sideSheet.hidden = true;
});

document.getElementById("copy-demo")?.addEventListener("click", () => {
  const text = document.getElementById("handoff-preview")?.textContent ?? "";
  navigator.clipboard?.writeText(text).catch(() => {});
  toast.hidden = false;
  setTimeout(() => {
    toast.hidden = true;
  }, 2200);
});
