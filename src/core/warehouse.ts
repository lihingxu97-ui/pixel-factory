import {
  BASE_BELT_MS,
  BASE_CAP_TECH_BONUS,
  BASE_WAREHOUSE_CAP,
  FAST_BELT_MS,
  PRICE_UP_MULT,
} from "../data/config";
import { ITEM_LIST, ITEMS, type ItemId, type RawItemId } from "../data/items";
import {
  CONTRACTS,
  PLOTS,
  SIMPLE_MARKET_BUY,
  SIMPLE_MARKET_SELL,
  TECHS,
  type ContractId,
  type PlotId,
  type TechId,
} from "../data/market";
import {
  NPC_CHAT_AFFECTION,
  NPC_GIFTS,
  NPC_LEVEL_THRESHOLDS,
  NPC_LINES,
  type NpcGiftConfig,
  type NpcLine,
} from "../data/npc";
import { getStorageFacilityCapBonus, getStorageFacilityCount } from "./facilities";
import type { GameNotification, GameState } from "./types";

/**
 * 统计当前仓库已占用的总物品件数（所有原料与成品共用容量）
 */
export function getWarehouseUsed(state: GameState): number {
  return Object.values(state.warehouse).reduce((sum, qty) => sum + qty, 0);
}

/**
 * 统计工坊设施仓储区已建造的基础仓库数量
 */
export function getWarehouseCount(state: GameState): number {
  return getStorageFacilityCount(state);
}

/**
 * 计算当前全局仓库上限（基础容量 + 科技加成 + 工坊设施基础仓库加成）
 */
export function getWarehouseCap(state: GameState): number {
  const techBonus = state.techs.base_cap ? BASE_CAP_TECH_BONUS : 0;
  return BASE_WAREHOUSE_CAP + techBonus + getStorageFacilityCapBonus(state);
}

/**
 * 判断仓库是否已达到或超过容量上限
 */
export function isWarehouseFull(state: GameState): boolean {
  return getWarehouseUsed(state) >= getWarehouseCap(state);
}

/**
 * 计算指定物品的当前市场售出单价（含品牌溢价科技）
 */
export function getItemPrice(state: GameState, id: ItemId): number {
  const mult = state.techs.price_up ? PRICE_UP_MULT : 1;
  return Math.round(ITEMS[id].price * mult);
}

/**
 * 计算简易集市成品卖出单价（含品牌溢价科技）
 */
export function getSimpleMarketSellPrice(
  state: GameState,
  id: Extract<ItemId, "iron_ingot" | "gear">,
): number {
  const entry = SIMPLE_MARKET_SELL.find((item) => item.itemId === id);
  if (!entry) return getItemPrice(state, id);
  const mult = state.techs.price_up ? PRICE_UP_MULT : 1;
  return Math.round(entry.sellPrice * mult);
}

export type BuySimpleMarketResult =
  | { readonly ok: true; readonly qty: number; readonly cost: number }
  | {
      readonly ok: false;
      readonly reason: "invalid_item" | "warehouse_full" | "insufficient_gold";
    };

/**
 * 在【简易集市】买入原料（受全局仓库容量上限与资金限制）
 */
export function buySimpleMarketItem(
  state: GameState,
  itemId: RawItemId,
  requestedQty: number,
): BuySimpleMarketResult {
  const entry = SIMPLE_MARKET_BUY.find((item) => item.itemId === itemId);
  if (!entry || requestedQty <= 0) {
    return { ok: false, reason: "invalid_item" };
  }

  const space = Math.max(0, getWarehouseCap(state) - getWarehouseUsed(state));
  if (space <= 0) {
    return { ok: false, reason: "warehouse_full" };
  }

  const maxAffordable = Math.floor(state.gold / entry.buyPrice);
  if (maxAffordable <= 0) {
    return { ok: false, reason: "insufficient_gold" };
  }

  const qty = Math.min(requestedQty, space, maxAffordable);
  const cost = qty * entry.buyPrice;
  state.gold -= cost;
  state.warehouse[itemId] = (state.warehouse[itemId] || 0) + qty;
  return { ok: true, qty, cost };
}

/**
 * 在【简易集市】卖出成品，返回实际卖出件数与金币收入
 */
export function sellSimpleMarketItem(
  state: GameState,
  itemId: Extract<ItemId, "iron_ingot" | "gear">,
  requestedQty: number,
): { readonly qty: number; readonly earn: number } {
  const available = state.warehouse[itemId] || 0;
  const qty = Math.min(available, Math.max(0, requestedQty));
  if (qty <= 0) return { qty: 0, earn: 0 };

  const earn = qty * getSimpleMarketSellPrice(state, itemId);
  state.warehouse[itemId] = available - qty;
  state.gold += earn;
  if (itemId === "iron_ingot") {
    state.stats.soldIngot = true;
  }
  return { qty, earn };
}

/**
 * 计算当前简易传送带的每格推进耗时（毫秒）
 */
export function getBeltMs(state: GameState): number {
  return state.techs.fast_belt ? FAST_BELT_MS : BASE_BELT_MS;
}

/**
 * 出售指定数量的单种库存物品，返回实际赚取金币数
 */
export function sellItem(state: GameState, id: ItemId, count: number): number {
  const available = state.warehouse[id] || 0;
  const qty = Math.min(available, Math.max(0, count));
  if (qty <= 0) return 0;

  state.warehouse[id] = available - qty;
  const earned = qty * getItemPrice(state, id);
  state.gold += earned;
  if (id === "iron_ingot") {
    state.stats.soldIngot = true;
  }
  return earned;
}

/**
 * 一键清仓出售所有库存物品，返回总收入与是否非空
 */
export function sellAllItems(state: GameState): { readonly earn: number } {
  let earn = 0;
  for (const item of ITEM_LIST) {
    const qty = state.warehouse[item.id] || 0;
    if (qty > 0) {
      earn += qty * getItemPrice(state, item.id);
      if (item.id === "iron_ingot") {
        state.stats.soldIngot = true;
      }
      state.warehouse[item.id] = 0;
    }
  }
  if (earn > 0) {
    state.gold += earn;
  }
  return { earn };
}

/**
 * 签署或终止月度大宗订单
 */
export function toggleContract(
  state: GameState,
  id: ContractId,
  active: boolean,
): GameNotification | null {
  const exists = CONTRACTS.some((contract) => contract.id === id);
  if (!exists) return null;

  state.contracts[id] = { active, done: 0 };
  return active
    ? { message: "📜 大宗订单已签署！", level: "amber" }
    : { message: "已终止订单", level: "rose" };
}

/**
 * 一次性买断区域矿场地产
 */
export function buyPlot(state: GameState, id: PlotId): GameNotification | null {
  const plot = PLOTS.find((entry) => entry.id === id);
  if (!plot || state.plots[id] || state.gold < plot.cost) return null;

  state.gold -= plot.cost;
  state.plots[id] = true;
  return { message: `🗺️ 已买断【${plot.name}】！`, level: "amber" };
}

/**
 * 研发研究所技术项
 */
export function buyTech(state: GameState, id: TechId): GameNotification | null {
  const tech = TECHS.find((entry) => entry.id === id);
  if (!tech || state.techs[id] || state.gold < tech.cost) return null;

  state.gold -= tech.cost;
  state.techs[id] = true;
  return { message: `🔬 研发成功：【${tech.name}】`, level: "teal" };
}

/**
 * 计算 NPC 好感度等级、目标上限与进度百分比
 */
export function getNpcLevelInfo(affection: number): {
  readonly lv: number;
  readonly goal: number;
  readonly pct: number;
} {
  const lv =
    affection >= NPC_LEVEL_THRESHOLDS.lv3 ? 3 : affection >= NPC_LEVEL_THRESHOLDS.lv2 ? 2 : 1;
  const goal = lv === 1 ? NPC_LEVEL_THRESHOLDS.lv2 : NPC_LEVEL_THRESHOLDS.lv3;
  const pct = Math.min(100, (affection / goal) * 100);
  return { lv, goal, pct };
}

/**
 * 执行一次 NPC 日常闲聊，返回本次台词并增加好感度
 */
export function npcChatAction(state: GameState): NpcLine {
  const line = NPC_LINES[state.npc.chatIdx % NPC_LINES.length];
  state.npc.chatIdx += 1;
  state.npc.affection += NPC_CHAT_AFFECTION;
  return line;
}

/**
 * 向 NPC 赠送指定成品礼物，扣除库存并增加对应好感度
 */
export function npcGiftAction(
  state: GameState,
  itemId: NpcGiftConfig["itemId"],
): { readonly gifted: true; readonly replyText: string } | { readonly gifted: false } {
  const gift = NPC_GIFTS[itemId];
  if (!gift) return { gifted: false };

  const current = state.warehouse[itemId] || 0;
  if (current < gift.need) return { gifted: false };

  state.warehouse[itemId] = current - gift.need;
  state.npc.affection += gift.points;
  return {
    gifted: true,
    replyText: `太精致了！收到你的【${ITEMS[itemId].name}】，工坊的供应链效率真是越来越强了！`,
  };
}
