import type { GameState } from "../core/types";
import { TECHS, type TechId } from "../data/market";
import { getEl } from "./dom";

/**
 * 渲染研究所科技卡片网格
 */
export function renderResearch(state: GameState): void {
  getEl("tech-grid").innerHTML = TECHS.map((t) => {
    const done = !!state.techs[t.id];
    return `
      <div class="card ${done ? "card-owned" : ""}">
        <div>
          <div style="display:flex;justify-content:space-between;font-weight:800;">
            <span>${t.icon} ${t.name}</span>
            <span class="mono" style="color:${done ? "var(--teal-light)" : "var(--amber-light)"}">${done ? "✅ 已研发" : `${t.cost}G`}</span>
          </div>
          <p style="font-size:12px;color:var(--text-muted);margin-top:6px;">${t.desc}</p>
        </div>
        <button data-tech-id="${t.id}" ${done || state.gold < t.cost ? "disabled" : ""} class="btn ${done ? "" : "btn-teal"}">
          ${done ? "已生效" : "立即研发"}
        </button>
      </div>
    `;
  }).join("");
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
