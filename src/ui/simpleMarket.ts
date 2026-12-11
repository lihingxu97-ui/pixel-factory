import type { GameState } from "../core/types";
import { getSimpleMarketSellPrice, getWarehouseCap, getWarehouseUsed } from "../core/warehouse";
import { ITEMS, type ItemId, type RawItemId } from "../data/items";
import { SIMPLE_MARKET_BUY, SIMPLE_MARKET_SELL } from "../data/market";
import { getEl } from "./dom";

export type SimpleMarketSellItemId = Extract<ItemId, "iron_ingot" | "gear">;

/**
 * 【简易集市】弹窗控制器
 */
export interface SimpleMarketController {
  open(state: GameState): void;
  close(): void;
  isOpen(): boolean;
  render(state: GameState): void;
  bindEvents(handlers: {
    onBuy: (itemId: RawItemId, qty: number) => void;
    onSell: (itemId: SimpleMarketSellItemId, qty: number) => void;
  }): void;
}

/**
 * 创建【简易集市】弹窗控制器：支持买入原料（受库容限制）与卖出成品
 */
export function createSimpleMarketController(): SimpleMarketController {
  const mask = getEl<HTMLDivElement>("simple-market-mask");
  const buyBody = getEl<HTMLDivElement>("simple-market-buy-list");
  const sellBody = getEl<HTMLDivElement>("simple-market-sell-list");
  const closeBtn = getEl<HTMLButtonElement>("simple-market-close");
  const goldEl = getEl<HTMLElement>("sm-gold");
  const whEl = getEl<HTMLElement>("sm-wh");

  let openFlag = false;

  const close = (): void => {
    openFlag = false;
    mask.classList.add("hidden");
  };

  const render = (state: GameState): void => {
    const used = getWarehouseUsed(state);
    const cap = getWarehouseCap(state);
    const space = Math.max(0, cap - used);

    goldEl.textContent = `${Math.floor(state.gold)}G`;
    whEl.textContent = `${used} / ${cap}（剩余 ${space}）`;
    whEl.style.color = space <= 0 ? "var(--rose)" : "var(--teal-light)";

    buyBody.innerHTML = SIMPLE_MARKET_BUY.map((entry) => {
      const item = ITEMS[entry.itemId];
      const stock = state.warehouse[entry.itemId] || 0;
      const maxAfford = Math.floor(state.gold / entry.buyPrice);
      const maxBuy = Math.min(space, maxAfford);
      return `
        <div class="sm-row">
          <div>
            <div style="font-weight:800;">${item.icon} ${item.name}</div>
            <div class="sm-sub">
              单价 <b class="mono" style="color:var(--amber-light)">${entry.buyPrice}G</b> · 当前库存 <b class="mono">${stock}</b>
            </div>
          </div>
          <div class="sm-actions">
            <button data-sm-buy="${entry.itemId}" data-sm-qty="1" ${maxBuy < 1 ? "disabled" : ""} class="btn btn-sm btn-teal">买1</button>
            <button data-sm-buy="${entry.itemId}" data-sm-qty="5" ${maxBuy < 1 ? "disabled" : ""} class="btn btn-sm btn-teal">买5</button>
            <button data-sm-buy="${entry.itemId}" data-sm-qty="${Math.max(1, maxBuy)}" ${maxBuy < 1 ? "disabled" : ""} class="btn btn-sm">买满(${maxBuy})</button>
          </div>
        </div>
      `;
    }).join("");

    sellBody.innerHTML = SIMPLE_MARKET_SELL.map((entry) => {
      const item = ITEMS[entry.itemId];
      const stock = state.warehouse[entry.itemId] || 0;
      const price = getSimpleMarketSellPrice(state, entry.itemId);
      return `
        <div class="sm-row">
          <div>
            <div style="font-weight:800;">${item.icon} ${item.name}</div>
            <div class="sm-sub">
              售价 <b class="mono" style="color:var(--amber-light)">${price}G</b> · 当前库存 <b class="mono">${stock}</b>
            </div>
          </div>
          <div class="sm-actions">
            <button data-sm-sell="${entry.itemId}" data-sm-qty="1" ${stock < 1 ? "disabled" : ""} class="btn btn-sm">卖1</button>
            <button data-sm-sell="${entry.itemId}" data-sm-qty="5" ${stock < 5 ? "disabled" : ""} class="btn btn-sm">卖5</button>
            <button data-sm-sell="${entry.itemId}" data-sm-qty="${stock}" ${stock <= 0 ? "disabled" : ""} class="btn btn-sm btn-amber">全卖</button>
          </div>
        </div>
      `;
    }).join("");
  };

  closeBtn.addEventListener("click", close);
  mask.addEventListener("click", (e) => {
    if (e.target === mask) close();
  });

  return {
    open(state: GameState): void {
      openFlag = true;
      render(state);
      mask.classList.remove("hidden");
    },
    close,
    isOpen(): boolean {
      return openFlag;
    },
    render,
    bindEvents(handlers): void {
      buyBody.addEventListener("click", (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-sm-buy]");
        if (!btn || btn.disabled) return;
        const itemId = btn.dataset.smBuy as RawItemId | undefined;
        const qty = Number(btn.dataset.smQty ?? "0");
        if (itemId && qty > 0) {
          handlers.onBuy(itemId, qty);
        }
      });

      sellBody.addEventListener("click", (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-sm-sell]");
        if (!btn || btn.disabled) return;
        const itemId = btn.dataset.smSell as SimpleMarketSellItemId | undefined;
        const qty = Number(btn.dataset.smQty ?? "0");
        if (itemId && qty > 0) {
          handlers.onSell(itemId, qty);
        }
      });
    },
  };
}
