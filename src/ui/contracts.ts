import { isContractsUnlocked, isRealEstateUnlocked } from "../core/research";
import type { GameState } from "../core/types";
import { ITEMS } from "../data/items";
import {
  CONTRACTS,
  PLOTS,
  type ContractDef,
  type ContractId,
  type PlotDef,
  type PlotId,
} from "../data/market";
import { getEl } from "./dom";

interface OrderCardRefs {
  readonly def: ContractDef;
  readonly card: HTMLDivElement;
  readonly btn: HTMLButtonElement;
}

interface PlotCardRefs {
  readonly def: PlotDef;
  readonly card: HTMLDivElement;
  readonly statusEl: HTMLSpanElement;
  readonly btn: HTMLButtonElement;
}

let cachedOrdersGrid: HTMLElement | null = null;
let cachedOrderCards: OrderCardRefs[] = [];
let cachedPlotsGrid: HTMLElement | null = null;
let cachedPlotCards: PlotCardRefs[] = [];

function ensureOrdersMounted(grid: HTMLElement): OrderCardRefs[] {
  if (cachedOrdersGrid === grid && grid.childElementCount === CONTRACTS.length) {
    return cachedOrderCards;
  }

  grid.innerHTML = "";
  cachedOrdersGrid = grid;
  cachedOrderCards = CONTRACTS.map((c) => {
    const card = document.createElement("div");
    card.className = "card";

    const info = document.createElement("div");
    const title = document.createElement("div");
    title.style.fontWeight = "800";
    title.textContent = `${ITEMS[c.item].icon} ${c.name}`;

    const detail = document.createElement("div");
    detail.style.fontSize = "12px";
    detail.style.color = "var(--text-muted)";
    detail.style.marginTop = "6px";
    detail.innerHTML = `
      每月交付：<b>${c.qty} × ${ITEMS[c.item].name}</b>（共 ${c.months} 月）<br/>
      报酬：<b style="color:var(--amber-light)">${c.pay}G/月</b> + 完工奖 <b style="color:var(--amber-light)">${c.bonus}G</b>
    `;
    info.append(title, detail);

    const btn = document.createElement("button");
    btn.dataset.contractId = c.id;
    card.append(info, btn);
    grid.appendChild(card);

    return { def: c, card, btn };
  });

  return cachedOrderCards;
}

function ensurePlotsMounted(grid: HTMLElement): PlotCardRefs[] {
  if (cachedPlotsGrid === grid && grid.childElementCount === PLOTS.length) {
    return cachedPlotCards;
  }

  grid.innerHTML = "";
  cachedPlotsGrid = grid;
  cachedPlotCards = PLOTS.map((p) => {
    const card = document.createElement("div");
    card.className = "card";

    const info = document.createElement("div");
    const header = document.createElement("div");
    header.style.display = "flex";
    header.style.justifyContent = "space-between";
    header.style.fontWeight = "800";

    const nameSpan = document.createElement("span");
    nameSpan.textContent = `${p.icon} ${p.name}`;
    const statusEl = document.createElement("span");
    statusEl.className = "mono";
    header.append(nameSpan, statusEl);

    const desc = document.createElement("p");
    desc.style.fontSize = "12px";
    desc.style.color = "var(--text-muted)";
    desc.style.marginTop = "6px";
    desc.textContent = p.desc;

    info.append(header, desc);

    const btn = document.createElement("button");
    btn.dataset.plotId = p.id;
    card.append(info, btn);
    grid.appendChild(card);

    return { def: p, card, statusEl, btn };
  });

  return cachedPlotCards;
}

/**
 * 渲染月度大宗长期订单与矿场地产买断卡片（含科技解锁门控与就地节点更新）
 */
export function renderContracts(state: GameState): void {
  const contractsUnlocked = isContractsUnlocked(state);
  const plotsUnlocked = isRealEstateUnlocked(state);

  const ordersGrid = getEl("orders-grid");
  getEl("orders-lock").classList.toggle("hidden", contractsUnlocked);
  ordersGrid.classList.toggle("hidden", !contractsUnlocked);

  if (contractsUnlocked) {
    const orderCards = ensureOrdersMounted(ordersGrid);
    for (const { def, card, btn } of orderCards) {
      const st = state.contracts[def.id] || { active: false, done: 0 };
      card.className = `card ${st.active ? "card-active" : ""}`;
      if (st.active) {
        btn.dataset.contractActive = "false";
        btn.className = "btn btn-sm btn-rose";
        btn.textContent = `履约中 (${st.done}/${def.months}) · 终止`;
      } else {
        btn.dataset.contractActive = "true";
        btn.className = "btn btn-sm btn-amber";
        btn.textContent = "签署订单";
      }
    }
  }

  const plotsGrid = getEl("plots-grid");
  getEl("plots-lock").classList.toggle("hidden", plotsUnlocked);
  plotsGrid.classList.toggle("hidden", !plotsUnlocked);

  if (plotsUnlocked) {
    const plotCards = ensurePlotsMounted(plotsGrid);
    for (const { def, card, statusEl, btn } of plotCards) {
      const owned = !!state.plots[def.id];
      card.className = `card ${owned ? "card-owned" : ""}`;
      statusEl.style.color = owned ? "var(--teal-light)" : "var(--amber-light)";
      statusEl.textContent = owned ? "已买断" : `${def.cost}G`;
      btn.disabled = owned || state.gold < def.cost;
      btn.className = `btn ${owned ? "" : "btn-amber"}`;
      btn.textContent = owned ? "永久运营中" : "一次性买断";
    }
  }
}

/**
 * 绑定大宗订单签/退、地产买断与跳转研究所事件
 */
export function bindContractsEvents(handlers: {
  onToggleContract: (id: ContractId, active: boolean) => void;
  onBuyPlot: (id: PlotId) => void;
  onGotoResearch: () => void;
}): void {
  getEl("view-contracts").addEventListener("click", (e) => {
    const gotoBtn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-goto-research]");
    if (gotoBtn) {
      handlers.onGotoResearch();
    }
  });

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
