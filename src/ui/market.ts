import type { GameState } from "../core/types";
import { getItemPrice } from "../core/warehouse";
import { ITEM_LIST, type ItemId } from "../data/items";
import { getEl } from "./dom";

/**
 * 渲染交易区物品库存与现货售价表格
 */
export function renderMarket(state: GameState): void {
  getEl("market-tbody").innerHTML = ITEM_LIST.map((it) => {
    const qty = state.warehouse[it.id] || 0;
    const price = getItemPrice(state, it.id);
    return `
      <tr>
        <td style="font-weight:700;">${it.icon} ${it.name}</td>
        <td style="color:var(--text-muted);">${it.type === "raw" ? "原料" : "成品"}</td>
        <td class="mono" style="font-weight:800;">${qty}</td>
        <td class="mono" style="color:var(--amber-light);">${price}G</td>
        <td style="text-align:right;display:flex;justify-content:flex-end;gap:5px;">
          <button data-sell-item="${it.id}" data-sell-qty="1" ${qty < 1 ? "disabled" : ""} class="btn btn-sm">卖1个</button>
          <button data-sell-item="${it.id}" data-sell-qty="10" ${qty < 10 ? "disabled" : ""} class="btn btn-sm">卖10个</button>
          <button data-sell-item="${it.id}" data-sell-qty="${qty}" ${qty <= 0 ? "disabled" : ""} class="btn btn-sm btn-amber">全卖</button>
        </td>
      </tr>
    `;
  }).join("");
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
