import { isMarketRawBuyUnlocked } from "../core/research";
import type { GameState } from "../core/types";
import { getItemPrice, getWarehouseCap, getWarehouseUsed } from "../core/warehouse";
import { ITEM_LIST, ITEMS, type ItemId, type RawItemId } from "../data/items";
import { MARKET_RAW_BUY, type MarketRawBuyDef } from "../data/market";
import { TECHS } from "../data/techs";
import { getEl } from "./dom";

interface BuyCardRefs {
  readonly entry: MarketRawBuyDef;
  readonly card: HTMLDivElement;
  readonly stockEl: HTMLElement;
  readonly lockEl: HTMLDivElement;
  readonly actionsEl: HTMLDivElement;
  readonly btn1: HTMLButtonElement;
  readonly btn5: HTMLButtonElement;
  readonly btnMax: HTMLButtonElement;
}

interface MarketRowRefs {
  readonly id: ItemId;
  readonly qtyEl: HTMLTableCellElement;
  readonly priceEl: HTMLTableCellElement;
  readonly btn1: HTMLButtonElement;
  readonly btn10: HTMLButtonElement;
  readonly btnAll: HTMLButtonElement;
}

let cachedBuyList: HTMLElement | null = null;
let cachedBuyCards: BuyCardRefs[] = [];
let cachedTbody: HTMLElement | null = null;
let cachedRows: MarketRowRefs[] = [];

function ensureBuyCardsMounted(container: HTMLElement): BuyCardRefs[] {
  if (cachedBuyList === container && container.childElementCount === MARKET_RAW_BUY.length) {
    return cachedBuyCards;
  }

  container.innerHTML = "";
  cachedBuyList = container;
  cachedBuyCards = MARKET_RAW_BUY.map((entry) => {
    const item = ITEMS[entry.itemId];
    const card = document.createElement("div");
    card.className = "card";

    const top = document.createElement("div");
    const header = document.createElement("div");
    header.style.display = "flex";
    header.style.justifyContent = "space-between";
    header.style.alignItems = "center";
    header.style.fontWeight = "800";

    const nameSpan = document.createElement("span");
    nameSpan.textContent = `${item.icon} ${item.name}`;

    const priceSpan = document.createElement("span");
    priceSpan.className = "mono";
    priceSpan.style.color = "var(--amber-light)";
    priceSpan.textContent = `${entry.buyPrice}G / 个`;
    header.append(nameSpan, priceSpan);

    const sub = document.createElement("div");
    sub.style.fontSize = "11px";
    sub.style.color = "var(--text-muted)";
    sub.style.marginTop = "4px";

    const stockEl = document.createElement("b");
    stockEl.className = "mono";
    stockEl.style.color = "var(--text)";
    stockEl.textContent = "0";
    sub.append("当前仓库库存：", stockEl);

    const lockEl = document.createElement("div");
    lockEl.style.fontSize = "11px";
    lockEl.style.color = "#fda4af";
    lockEl.style.marginTop = "6px";
    if (entry.requiredTech) {
      lockEl.textContent = `🔒 需在【研究所】研发【${TECHS[entry.requiredTech].name}】后开放购买`;
    }

    top.append(header, sub, lockEl);

    const actionsEl = document.createElement("div");
    actionsEl.style.display = "flex";
    actionsEl.style.gap = "5px";
    actionsEl.style.flexWrap = "wrap";

    const btn1 = document.createElement("button");
    btn1.dataset.buyRaw = entry.itemId;
    btn1.dataset.buyQty = "1";
    btn1.className = "btn btn-sm btn-teal";
    btn1.textContent = "买 1";

    const btn5 = document.createElement("button");
    btn5.dataset.buyRaw = entry.itemId;
    btn5.dataset.buyQty = "5";
    btn5.className = "btn btn-sm btn-teal";
    btn5.textContent = "买 5";

    const btnMax = document.createElement("button");
    btnMax.dataset.buyRaw = entry.itemId;
    btnMax.dataset.buyQty = "1";
    btnMax.className = "btn btn-sm";
    btnMax.textContent = "买满(0)";

    actionsEl.append(btn1, btn5, btnMax);
    card.append(top, actionsEl);
    container.appendChild(card);

    return { entry, card, stockEl, lockEl, actionsEl, btn1, btn5, btnMax };
  });

  return cachedBuyCards;
}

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
 * 渲染统一【交易区】：上方基础原料采购 + 下方现货出售表格（均使用就地节点更新）
 */
export function renderMarket(state: GameState): void {
  const space = Math.max(0, getWarehouseCap(state) - getWarehouseUsed(state));
  const metaEl = getEl("market-buy-meta");
  metaEl.textContent = `资金 ${Math.floor(state.gold)}G · 可用库容 ${space} 格`;
  metaEl.style.color = space <= 0 ? "var(--rose)" : "var(--teal-light)";

  const buyCards = ensureBuyCardsMounted(getEl("market-buy-list"));
  for (const card of buyCards) {
    const unlocked = isMarketRawBuyUnlocked(state, card.entry.itemId);
    const stock = state.warehouse[card.entry.itemId] || 0;
    const maxAfford = Math.floor(state.gold / card.entry.buyPrice);
    const maxBuy = Math.min(space, maxAfford);

    card.stockEl.textContent = String(stock);
    card.card.classList.toggle("tool-card-locked", !unlocked);
    card.lockEl.classList.toggle("hidden", unlocked);
    card.actionsEl.classList.toggle("hidden", !unlocked);

    card.btn1.disabled = !unlocked || maxBuy < 1;
    card.btn5.disabled = !unlocked || maxBuy < 1;
    card.btnMax.disabled = !unlocked || maxBuy < 1;
    card.btnMax.dataset.buyQty = String(Math.max(1, maxBuy));
    card.btnMax.textContent = `买满(${maxBuy})`;
  }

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
 * 绑定统一交易区原料采购、单品出售与一键清仓事件
 */
export function bindMarketEvents(handlers: {
  onBuyRaw: (itemId: RawItemId, count: number) => void;
  onSellItem: (itemId: ItemId, count: number) => void;
  onSellAll: () => void;
}): void {
  getEl("btn-sell-all").addEventListener("click", handlers.onSellAll);

  getEl("market-buy-list").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-buy-raw]");
    if (!btn || btn.disabled) return;
    const itemId = btn.dataset.buyRaw as RawItemId | undefined;
    const qty = Number(btn.dataset.buyQty ?? "0");
    if (itemId && qty > 0) {
      handlers.onBuyRaw(itemId, qty);
    }
  });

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
