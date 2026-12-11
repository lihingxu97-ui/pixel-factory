import type { GameState } from "../core/types";
import { TECHS, type TechDef, type TechId } from "../data/market";
import { getEl } from "./dom";

interface TechCardRefs {
  readonly def: TechDef;
  readonly card: HTMLDivElement;
  readonly statusEl: HTMLSpanElement;
  readonly btn: HTMLButtonElement;
}

let cachedTechGrid: HTMLElement | null = null;
let cachedTechCards: TechCardRefs[] = [];

function ensureTechCardsMounted(grid: HTMLElement): TechCardRefs[] {
  if (cachedTechGrid === grid && grid.childElementCount === TECHS.length) {
    return cachedTechCards;
  }

  grid.innerHTML = "";
  cachedTechGrid = grid;
  cachedTechCards = TECHS.map((t) => {
    const card = document.createElement("div");
    card.className = "card";

    const info = document.createElement("div");
    const header = document.createElement("div");
    header.style.display = "flex";
    header.style.justifyContent = "space-between";
    header.style.fontWeight = "800";

    const nameSpan = document.createElement("span");
    nameSpan.textContent = `${t.icon} ${t.name}`;
    const statusEl = document.createElement("span");
    statusEl.className = "mono";
    header.append(nameSpan, statusEl);

    const desc = document.createElement("p");
    desc.style.fontSize = "12px";
    desc.style.color = "var(--text-muted)";
    desc.style.marginTop = "6px";
    desc.textContent = t.desc;

    info.append(header, desc);

    const btn = document.createElement("button");
    btn.dataset.techId = t.id;
    card.append(info, btn);
    grid.appendChild(card);

    return { def: t, card, statusEl, btn };
  });

  return cachedTechCards;
}

/**
 * 渲染研究所科技卡片网格（一次性挂载节点并就地更新状态）
 */
export function renderResearch(state: GameState): void {
  const cards = ensureTechCardsMounted(getEl("tech-grid"));
  for (const { def, card, statusEl, btn } of cards) {
    const done = !!state.techs[def.id];
    card.className = `card ${done ? "card-owned" : ""}`;
    statusEl.style.color = done ? "var(--teal-light)" : "var(--amber-light)";
    statusEl.textContent = done ? "✅ 已研发" : `${def.cost}G`;
    btn.disabled = done || state.gold < def.cost;
    btn.className = `btn ${done ? "" : "btn-teal"}`;
    btn.textContent = done ? "已生效" : "立即研发";
  }
}

/**
 * 绑定研究所研发按钮事件
 */
export function bindResearchEvents(handlers: { onBuyTech: (id: TechId) => void }): void {
  getEl("tech-grid").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-tech-id]");
    if (!btn || btn.disabled) return;
    const id = btn.dataset.techId as TechId | undefined;
    if (id) handlers.onBuyTech(id);
  });
}
