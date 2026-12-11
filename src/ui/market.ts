import type { GameState } from "../core/types";
import { getItemPrice } from "../core/warehouse";
import { ITEM_LIST, type ItemId } from "../data/items";
import { getEl } from "./dom";

interface MarketRowRefs {
  readonly id: ItemId;
  readonly qtyEl: HTMLTableCellElement;
  readonly priceEl: HTMLTableCellElement;
  readonly btn1: HTMLButtonElement;
  readonly btn10: HTMLButtonElement;
  readonly btnAll: HTMLButtonElement;
}

let cachedTbody: HTMLElement | null = null;
let cachedRows: MarketRowRefs[] = [];

function ensureMarketRowsMounted(tbody: HTMLElement): MarketRowRefs[] {
  if (cachedTbody === tbody && tbody.childElementCount === ITEM_LIST.length) {
    return cachedRows;
  }

  tbody.innerHTML = "";
  cachedTbody = tbody;
  cachedRows = ITEM_LIST.map((it) => {
    const tr = document.createElement("tr");

    const nameTd = document.createElement("td");
    nameTd.style.fontWeight = "700";
    nameTd.textContent = `${it.icon} ${it.name}`;

    const typeTd = document.createElement("td");
    typeTd.style.color = "var(--text-muted)";
    typeTd.textContent = it.type === "raw" ? "原料" : "成品";

    const qtyEl = document.createElement("td");
    qtyEl.className = "mono";
    qtyEl.style.fontWeight = "800";

    const priceEl = document.createElement("td");
    priceEl.className = "mono";
    priceEl.style.color = "var(--amber-light)";

    const actionTd = document.createElement("td");
    actionTd.style.textAlign = "right";
    actionTd.style.display = "flex";
    actionTd.style.justifyContent = "flex-end";
    actionTd.style.gap = "5px";

    const btn1 = document.createElement("button");
    btn1.dataset.sellItem = it.id;
    btn1.dataset.sellQty = "1";
    btn1.className = "btn btn-sm";
    btn1.textContent = "卖1个";

    const btn10 = document.createElement("button");
    btn10.dataset.sellItem = it.id;
    btn10.dataset.sellQty = "10";
    btn10.className = "btn btn-sm";
    btn10.textContent = "卖10个";

    const btnAll = document.createElement("button");
    btnAll.dataset.sellItem = it.id;
    btnAll.dataset.sellQty = "0";
    btnAll.className = "btn btn-sm btn-amber";
    btnAll.textContent = "全卖";

    actionTd.append(btn1, btn10, btnAll);
    tr.append(nameTd, typeTd, qtyEl, priceEl, actionTd);
    tbody.appendChild(tr);

    return { id: it.id, qtyEl, priceEl, btn1, btn10, btnAll };
  });

  return cachedRows;
}

/**
 * 渲染交易区物品库存与现货售价表格（一次性挂载行节点，就地刷新避免丢点击）
 */
export function renderMarket(state: GameState): void {
  const rows = ensureMarketRowsMounted(getEl("market-tbody"));
  for (const row of rows) {
    const qty = state.warehouse[row.id] || 0;
    const price = getItemPrice(state, row.id);
    row.qtyEl.textContent = String(qty);
    row.priceEl.textContent = `${price}G`;
    row.btn1.disabled = qty < 1;
    row.btn10.disabled = qty < 10;
    row.btnAll.disabled = qty <= 0;
    row.btnAll.dataset.sellQty = String(qty);
  }
}

/**
 * 绑定交易区单品出售与一键清仓事件
 */
export function bindMarketEvents(handlers: {
  onSellItem: (itemId: ItemId, count: number) => void;
  onSellAll: () => void;
}): void {
  getEl("btn-sell-all").addEventListener("click", handlers.onSellAll);

  getEl("market-tbody").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-sell-item]");
    if (!btn || btn.disabled) return;
    const itemId = btn.dataset.sellItem as ItemId | undefined;
    const qty = Number(btn.dataset.sellQty ?? "0");
    if (itemId && qty > 0) {
      handlers.onSellItem(itemId, qty);
    }
  });
}
