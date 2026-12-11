import type { GameState } from "../core/types";
import { ITEMS } from "../data/items";
import { CONTRACTS, PLOTS, type ContractId, type PlotId } from "../data/market";
import { getEl } from "./dom";

/**
 * 渲染月度大宗长期订单与矿场地产买断卡片
 */
export function renderContracts(state: GameState): void {
  getEl("orders-grid").innerHTML = CONTRACTS.map((c) => {
    const st = state.contracts[c.id] || { active: false, done: 0 };
    return `
      <div class="card ${st.active ? "card-active" : ""}">
        <div>
          <div style="font-weight:800;">${ITEMS[c.item].icon} ${c.name}</div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">
            每月交付：<b>${c.qty} × ${ITEMS[c.item].name}</b>（共 ${c.months} 月）<br/>
            报酬：<b style="color:var(--amber-light)">${c.pay}G/月</b> + 完工奖 <b style="color:var(--amber-light)">${c.bonus}G</b>
          </div>
        </div>
        ${
          st.active
            ? `<button data-contract-id="${c.id}" data-contract-active="false" class="btn btn-sm btn-rose">履约中 (${st.done}/${c.months}) · 终止</button>`
            : `<button data-contract-id="${c.id}" data-contract-active="true" class="btn btn-sm btn-amber">签署订单</button>`
        }
      </div>
    `;
  }).join("");

  getEl("plots-grid").innerHTML = PLOTS.map((p) => {
    const owned = !!state.plots[p.id];
    return `
      <div class="card ${owned ? "card-owned" : ""}">
        <div>
          <div style="display:flex;justify-content:space-between;font-weight:800;">
            <span>${p.icon} ${p.name}</span>
            <span class="mono" style="color:${owned ? "var(--teal-light)" : "var(--amber-light)"}">${owned ? "已买断" : `${p.cost}G`}</span>
          </div>
          <p style="font-size:12px;color:var(--text-muted);margin-top:6px;">${p.desc}</p>
        </div>
        <button data-plot-id="${p.id}" ${owned || state.gold < p.cost ? "disabled" : ""} class="btn ${owned ? "" : "btn-amber"}">
          ${owned ? "永久运营中" : "一次性买断"}
        </button>
      </div>
    `;
  }).join("");
}

/**
 * 绑定大宗订单签/退与地产买断交互事件
 */
export function bindContractsEvents(handlers: {
  onToggleContract: (id: ContractId, active: boolean) => void;
  onBuyPlot: (id: PlotId) => void;
}): void {
  getEl("orders-grid").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-contract-id]");
    if (!btn) return;
    const id = btn.dataset.contractId as ContractId | undefined;
    const active = btn.dataset.contractActive === "true";
    if (id) handlers.onToggleContract(id, active);
  });

  getEl("plots-grid").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-plot-id]");
    if (!btn || btn.disabled) return;
    const id = btn.dataset.plotId as PlotId | undefined;
    if (id) handlers.onBuyPlot(id);
  });
}
