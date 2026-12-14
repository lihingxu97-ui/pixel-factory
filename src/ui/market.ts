import { isMarketRawBuyUnlocked } from "../core/research";
import type { GameState } from "../core/types";
import { getItemPrice, getWarehouseCap, getWarehouseUsed } from "../core/warehouse";
import { ITEM_LIST, ITEMS, type ItemId, type RawItemId } from "../data/items";
import { MARKET_RAW_BUY, type MarketRawBuyDef } from "../data/market";
import { NPC_PROFILES, type NpcExpression } from "../data/npc";
import { TECHS } from "../data/techs";
import { getEl, playPortraitFade } from "./dom";

const LU_PROFILE = NPC_PROFILES.lu;

type MarketLedgerTab = "all" | "buy" | "sell";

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

let marketNpcInitialized = false;
let marketPreloaded = false;
let marketNpcExpr: NpcExpression = "normal";
let activeLedgerTab: MarketLedgerTab = "all";
let happyIdx = 0;
let thinkingIdx = 0;
const preloadedMarketAssets: HTMLImageElement[] = [];

function preloadMarketAssetsOnce(): void {
  if (marketPreloaded) return;
  marketPreloaded = true;
  for (const url of [LU_PROFILE.background, ...Object.values(LU_PROFILE.portraits)]) {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    preloadedMarketAssets.push(img);
  }
}

function applyLedgerTab(tab: MarketLedgerTab): void {
  activeLedgerTab = tab;
  const tabIds: readonly { readonly id: string; readonly key: MarketLedgerTab }[] = [
    { id: "market-tab-all", key: "all" },
    { id: "market-tab-buy", key: "buy" },
    { id: "market-tab-sell", key: "sell" },
  ];
  for (const item of tabIds) {
    const btn = getEl(item.id);
    const active = item.key === tab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  }
  getEl("market-section-buy").classList.toggle("hidden", tab === "sell");
  getEl("market-section-sell").classList.toggle("hidden", tab === "buy");
}

function setMarketNpcState(
  expr: NpcExpression,
  moodLabel: string,
  line: string,
  forceFade: boolean = false,
): void {
  const img = getEl<HTMLImageElement>("market-npc-portrait");
  const nextSrc = LU_PROFILE.portraits[expr];
  const changed = marketNpcExpr !== expr || !img.getAttribute("src");
  if (changed) {
    marketNpcExpr = expr;
    img.src = nextSrc;
  }
  if (changed || forceFade) {
    playPortraitFade(img);
  }

  const moodEl = getEl("market-npc-mood");
  moodEl.className = `slot-badge mono npc-mood-${expr}`;
  moodEl.textContent = moodLabel;

  getEl("market-npc-line").textContent = line;
}

/**
 * 初始化【交易区】背景图与掌柜陆怀安档案，严禁在 HTML 硬编码路径
 */
export function initMarketScene(): void {
  if (marketNpcInitialized) return;
  marketNpcInitialized = true;
  getEl("view-market").style.setProperty("--scene-bg", `url("${LU_PROFILE.background}")`);
  getEl("market-npc-title").textContent = LU_PROFILE.title;
  getEl("market-npc-name").textContent = LU_PROFILE.name;
  getEl("market-npc-en").textContent = LU_PROFILE.englishName;
  applyLedgerTab(activeLedgerTab);
  setMarketNpcState("normal", "营业中", LU_PROFILE.defaultLine);
}

/**
 * 切入【交易区】时触发资源预加载、0.2s 淡入并恢复常规迎客表情
 */
export function onEnterMarket(): void {
  initMarketScene();
  preloadMarketAssetsOnce();
  setMarketNpcState("normal", "营业中", LU_PROFILE.defaultLine, true);
}

/**
 * 交易成功回调：切换陆怀安为开心表情并刷新一句成交台词
 */
export function onMarketTradeSuccess(kind: "buy" | "sell" | "sell_all", summary: string): void {
  initMarketScene();
  const line = LU_PROFILE.happyLines[happyIdx % LU_PROFILE.happyLines.length];
  happyIdx += 1;
  const mood = kind === "buy" ? "采购成交" : "售出成交";
  setMarketNpcState("happy", mood, `【${summary}】${line}`);
}

/**
 * 金币或库存不足无法交易回调：切换陆怀安为思考表情并提示原因
 */
export function onMarketTradeBlocked(
  reason:
    "insufficient_gold" | "warehouse_full" | "insufficient_stock" | "empty_warehouse" | "locked",
  detail?: string,
): void {
  initMarketScene();
  const tip = LU_PROFILE.thinkingLines[thinkingIdx % LU_PROFILE.thinkingLines.length];
  thinkingIdx += 1;

  let prefix = "";
  if (reason === "insufficient_gold") {
    prefix = detail ? `采购【${detail}】失败：资金不足。` : "资金不足。";
  } else if (reason === "warehouse_full") {
    prefix = detail ? `采购【${detail}】失败：全局仓库已满。` : "全局仓库已满。";
  } else if (reason === "insufficient_stock") {
    prefix = detail ? `【${detail}】库存不足，无法出售。` : "库存不足，无法出售。";
  } else if (reason === "empty_warehouse") {
    prefix = "仓库当前空空如也，暂无货物可清仓。";
  } else {
    prefix = detail ? `【${detail}】尚未解锁。` : "该物资尚未解锁。";
  }

  setMarketNpcState("thinking", "无法成交", `${prefix}${tip}`);
}

/**
 * 重置游戏时恢复陆怀安初始状态与账本默认标签
 */
export function resetMarketNpc(): void {
  happyIdx = 0;
  thinkingIdx = 0;
  applyLedgerTab("all");
  initMarketScene();
  setMarketNpcState("normal", "营业中", LU_PROFILE.defaultLine);
}

function ensureBuyCardsMounted(container: HTMLElement): BuyCardRefs[] {
  if (cachedBuyList === container && container.childElementCount === MARKET_RAW_BUY.length) {
    return cachedBuyCards;
  }

  container.innerHTML = "";
  cachedBuyList = container;
  cachedBuyCards = MARKET_RAW_BUY.map((entry) => {
    const item = ITEMS[entry.itemId];
    const card = document.createElement("div");
    card.className = "card ledger-buy-card";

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
    lockEl.style.color = "var(--accent-red)";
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
    btn1.type = "button";
    btn1.textContent = "买 1";

    const btn5 = document.createElement("button");
    btn5.dataset.buyRaw = entry.itemId;
    btn5.dataset.buyQty = "5";
    btn5.className = "btn btn-sm btn-teal";
    btn5.type = "button";
    btn5.textContent = "买 5";

    const btnMax = document.createElement("button");
    btnMax.dataset.buyRaw = entry.itemId;
    btnMax.dataset.buyQty = "1";
    btnMax.className = "btn btn-sm";
    btnMax.type = "button";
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

  // 成品优先排列，便于掌柜快速核对高价值交割清单；原料紧随其后用于应急清仓
  const sortedItems = [...ITEM_LIST].sort((a, b) => {
    if (a.type === b.type) return 0;
    return a.type === "product" ? -1 : 1;
  });

  cachedRows = sortedItems.map((it) => {
    const tr = document.createElement("tr");

    const nameTd = document.createElement("td");
    nameTd.style.fontWeight = "700";
    nameTd.textContent = `${it.icon} ${it.name}`;

    const typeTd = document.createElement("td");
    const typeTag = document.createElement("span");
    typeTag.className = it.type === "product" ? "slot-badge slot-badge-amber" : "slot-badge";
    typeTag.textContent = it.type === "raw" ? "原料" : "成品";
    typeTd.appendChild(typeTag);

    const qtyEl = document.createElement("td");
    qtyEl.className = "mono";
    qtyEl.style.fontWeight = "800";

    const priceEl = document.createElement("td");
    priceEl.className = "mono";
    priceEl.style.color = "var(--amber-light)";
    priceEl.style.fontWeight = "700";

    const actionTd = document.createElement("td");
    const actionWrap = document.createElement("div");
    actionWrap.className = "ledger-actions-cell";

    const btn1 = document.createElement("button");
    btn1.dataset.sellItem = it.id;
    btn1.dataset.sellQty = "1";
    btn1.className = "btn btn-sm";
    btn1.type = "button";
    btn1.textContent = "卖1个";

    const btn10 = document.createElement("button");
    btn10.dataset.sellItem = it.id;
    btn10.dataset.sellQty = "10";
    btn10.className = "btn btn-sm";
    btn10.type = "button";
    btn10.textContent = "卖10个";

    const btnAll = document.createElement("button");
    btnAll.dataset.sellItem = it.id;
    btnAll.dataset.sellQty = "1";
    btnAll.className = "btn btn-sm btn-amber";
    btnAll.type = "button";
    btnAll.textContent = "全卖";

    actionWrap.append(btn1, btn10, btnAll);
    actionTd.appendChild(actionWrap);
    tr.append(nameTd, typeTd, qtyEl, priceEl, actionTd);
    tbody.appendChild(tr);

    return { id: it.id, qtyEl, priceEl, btn1, btn10, btnAll };
  });

  return cachedRows;
}

/**
 * 渲染统一【交易区】：羊皮纸账本原料采购 + 现货出售表格（均使用就地节点更新；不足时置淡但保留点击以触发掌柜提示）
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
    const cantBuyOne = unlocked && maxBuy < 1;

    card.stockEl.textContent = String(stock);
    card.card.classList.toggle("tool-card-locked", !unlocked);
    card.lockEl.classList.toggle("hidden", unlocked);
    card.actionsEl.classList.toggle("hidden", !unlocked);

    card.btn1.disabled = !unlocked;
    card.btn5.disabled = !unlocked;
    card.btnMax.disabled = !unlocked;
    card.btn1.classList.toggle("btn-unaffordable", cantBuyOne);
    card.btn5.classList.toggle("btn-unaffordable", cantBuyOne);
    card.btnMax.classList.toggle("btn-unaffordable", cantBuyOne);
    card.btnMax.dataset.buyQty = String(Math.max(1, maxBuy));
    card.btnMax.textContent = `买满(${maxBuy})`;
  }

  const rows = ensureMarketRowsMounted(getEl("market-tbody"));
  for (const row of rows) {
    const qty = state.warehouse[row.id] || 0;
    const price = getItemPrice(state, row.id);
    row.qtyEl.textContent = String(qty);
    row.priceEl.textContent = `${price}G`;
    row.btn1.disabled = false;
    row.btn10.disabled = false;
    row.btnAll.disabled = false;
    row.btn1.classList.toggle("btn-unaffordable", qty < 1);
    row.btn10.classList.toggle("btn-unaffordable", qty < 10);
    row.btnAll.classList.toggle("btn-unaffordable", qty <= 0);
    row.btnAll.dataset.sellQty = String(Math.max(1, qty));
  }
}

/**
 * 绑定统一交易区账本分页切换、原料采购、单品出售与一键清仓事件
 */
export function bindMarketEvents(handlers: {
  onBuyRaw: (itemId: RawItemId, count: number) => void;
  onSellItem: (itemId: ItemId, count: number) => void;
  onSellAll: () => void;
}): void {
  getEl("market-ledger-tabs").addEventListener("click", (e) => {
    const tabBtn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-market-tab]");
    if (!tabBtn) return;
    const tab = tabBtn.dataset.marketTab as MarketLedgerTab | undefined;
    if (tab === "all" || tab === "buy" || tab === "sell") {
      applyLedgerTab(tab);
    }
  });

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
