import type { GameState } from "../core/types";
import { getSimpleMarketSellPrice, getWarehouseCap, getWarehouseUsed } from "../core/warehouse";
import { ITEMS, type ItemId, type RawItemId } from "../data/items";
import {
  SIMPLE_MARKET_BUY,
  SIMPLE_MARKET_SELL,
  type SimpleMarketBuyDef,
  type SimpleMarketSellDef,
} from "../data/market";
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

interface BuyRowRefs {
  readonly entry: SimpleMarketBuyDef;
  readonly stockEl: HTMLElement;
  readonly btn1: HTMLButtonElement;
  readonly btn5: HTMLButtonElement;
  readonly btnMax: HTMLButtonElement;
}

interface SellRowRefs {
  readonly entry: SimpleMarketSellDef;
  readonly priceEl: HTMLElement;
  readonly stockEl: HTMLElement;
  readonly btn1: HTMLButtonElement;
  readonly btn5: HTMLButtonElement;
  readonly btnAll: HTMLButtonElement;
}

/**
 * 创建【简易集市】弹窗控制器：一次性挂载行节点并就地更新数值与按钮状态，避免高频刷新丢点击
 */
export function createSimpleMarketController(): SimpleMarketController {
  const mask = getEl<HTMLDivElement>("simple-market-mask");
  const buyBody = getEl<HTMLDivElement>("simple-market-buy-list");
  const sellBody = getEl<HTMLDivElement>("simple-market-sell-list");
  const closeBtn = getEl<HTMLButtonElement>("simple-market-close");
  const goldEl = getEl<HTMLElement>("sm-gold");
  const whEl = getEl<HTMLElement>("sm-wh");

  let openFlag = false;
  let buyRows: BuyRowRefs[] | null = null;
  let sellRows: SellRowRefs[] | null = null;

  const ensureRowsMounted = (): void => {
    if (!buyRows) {
      buyBody.innerHTML = "";
      buyRows = SIMPLE_MARKET_BUY.map((entry) => {
        const item = ITEMS[entry.itemId];
        const row = document.createElement("div");
        row.className = "sm-row";

        const left = document.createElement("div");
        const title = document.createElement("div");
        title.style.fontWeight = "800";
        title.textContent = `${item.icon} ${item.name}`;

        const sub = document.createElement("div");
        sub.className = "sm-sub";
        const priceEl = document.createElement("b");
        priceEl.className = "mono";
        priceEl.style.color = "var(--amber-light)";
        priceEl.textContent = `${entry.buyPrice}G`;
        const stockEl = document.createElement("b");
        stockEl.className = "mono";
        stockEl.textContent = "0";
        sub.append("单价 ", priceEl, " · 当前库存 ", stockEl);
        left.append(title, sub);

        const actions = document.createElement("div");
        actions.className = "sm-actions";

        const btn1 = document.createElement("button");
        btn1.dataset.smBuy = entry.itemId;
        btn1.dataset.smQty = "1";
        btn1.className = "btn btn-sm btn-teal";
        btn1.textContent = "买1";

        const btn5 = document.createElement("button");
        btn5.dataset.smBuy = entry.itemId;
        btn5.dataset.smQty = "5";
        btn5.className = "btn btn-sm btn-teal";
        btn5.textContent = "买5";

        const btnMax = document.createElement("button");
        btnMax.dataset.smBuy = entry.itemId;
        btnMax.dataset.smQty = "1";
        btnMax.className = "btn btn-sm";
        btnMax.textContent = "买满(0)";

        actions.append(btn1, btn5, btnMax);
        row.append(left, actions);
        buyBody.appendChild(row);
        return { entry, stockEl, btn1, btn5, btnMax };
      });
    }

    if (!sellRows) {
      sellBody.innerHTML = "";
      sellRows = SIMPLE_MARKET_SELL.map((entry) => {
        const item = ITEMS[entry.itemId];
        const row = document.createElement("div");
        row.className = "sm-row";

        const left = document.createElement("div");
        const title = document.createElement("div");
        title.style.fontWeight = "800";
        title.textContent = `${item.icon} ${item.name}`;

        const sub = document.createElement("div");
        sub.className = "sm-sub";
        const priceEl = document.createElement("b");
        priceEl.className = "mono";
        priceEl.style.color = "var(--amber-light)";
        priceEl.textContent = `${entry.sellPrice}G`;
        const stockEl = document.createElement("b");
        stockEl.className = "mono";
        stockEl.textContent = "0";
        sub.append("售价 ", priceEl, " · 当前库存 ", stockEl);
        left.append(title, sub);

        const actions = document.createElement("div");
        actions.className = "sm-actions";

        const btn1 = document.createElement("button");
        btn1.dataset.smSell = entry.itemId;
        btn1.dataset.smQty = "1";
        btn1.className = "btn btn-sm";
        btn1.textContent = "卖1";

        const btn5 = document.createElement("button");
        btn5.dataset.smSell = entry.itemId;
        btn5.dataset.smQty = "5";
        btn5.className = "btn btn-sm";
        btn5.textContent = "卖5";

        const btnAll = document.createElement("button");
        btnAll.dataset.smSell = entry.itemId;
        btnAll.dataset.smQty = "0";
        btnAll.className = "btn btn-sm btn-amber";
        btnAll.textContent = "全卖";

        actions.append(btn1, btn5, btnAll);
        row.append(left, actions);
        sellBody.appendChild(row);
        return { entry, priceEl, stockEl, btn1, btn5, btnAll };
      });
    }
  };

  const close = (): void => {
    openFlag = false;
    mask.classList.add("hidden");
  };

  const render = (state: GameState): void => {
    ensureRowsMounted();
    const used = getWarehouseUsed(state);
    const cap = getWarehouseCap(state);
    const space = Math.max(0, cap - used);

    goldEl.textContent = `${Math.floor(state.gold)}G`;
    whEl.textContent = `${used} / ${cap}（剩余 ${space}）`;
    whEl.style.color = space <= 0 ? "var(--rose)" : "var(--teal-light)";

    for (const row of buyRows!) {
      const stock = state.warehouse[row.entry.itemId] || 0;
      const maxAfford = Math.floor(state.gold / row.entry.buyPrice);
      const maxBuy = Math.min(space, maxAfford);
      row.stockEl.textContent = String(stock);
      row.btn1.disabled = maxBuy < 1;
      row.btn5.disabled = maxBuy < 1;
      row.btnMax.disabled = maxBuy < 1;
      row.btnMax.dataset.smQty = String(Math.max(1, maxBuy));
      row.btnMax.textContent = `买满(${maxBuy})`;
    }

    for (const row of sellRows!) {
      const stock = state.warehouse[row.entry.itemId] || 0;
      const price = getSimpleMarketSellPrice(state, row.entry.itemId);
      row.priceEl.textContent = `${price}G`;
      row.stockEl.textContent = String(stock);
      row.btn1.disabled = stock < 1;
      row.btn5.disabled = stock < 5;
      row.btnAll.disabled = stock <= 0;
      row.btnAll.dataset.smQty = String(stock);
    }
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
