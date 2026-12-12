import type { BuildingId } from "../data/buildings";
import { BASE_BELT_MS, BASE_WAREHOUSE_CAP, FAST_CONVEYOR_MS } from "../data/config";
import { ITEM_LIST, ITEMS, type ItemId, type RawItemId } from "../data/items";
import { CONTRACTS, MARKET_RAW_BUY, PLOTS, type ContractId, type PlotId } from "../data/market";
import {
  NPC_CHAT_AFFECTION,
  NPC_GIFTS,
  NPC_LEVEL_THRESHOLDS,
  NPC_LINES,
  type NpcGiftConfig,
  type NpcLine,
} from "../data/npc";
import type { TechId } from "../data/techs";
import { getStorageFacilityCapBonus, getStorageFacilityCount } from "./facilities";
import {
  getProductPriceMult,
  getStorageTechCapBonus,
  isContractsUnlocked,
  isMarketRawBuyUnlocked,
  isRealEstateUnlocked,
} from "./research";
import type { GameNotification, GameState } from "./types";

/**
 * 统计当前仓库已占用的总物品件数（所有原料与成品共用容量）
 */
export function getWarehouseUsed(state: GameState): number {
  return Object.values(state.warehouse).reduce((sum, qty) => sum + qty, 0);
}

/**
 * 统计工坊设施仓储区已建造的仓库数量
 */
export function getWarehouseCount(state: GameState): number {
  return getStorageFacilityCount(state);
}

/**
 * 计算当前全局仓库上限（基础容量 + 仓储扩容科技 + 工坊设施仓库加成）
 */
export function getWarehouseCap(state: GameState): number {
  return BASE_WAREHOUSE_CAP + getStorageTechCapBonus(state) + getStorageFacilityCapBonus(state);
}

/**
 * 判断仓库是否已达到或超过容量上限
 */
export function isWarehouseFull(state: GameState): boolean {
  return getWarehouseUsed(state) >= getWarehouseCap(state);
}

/**
 * 计算指定物品的当前市场售出单价（精益管理仅对成品提供 +15% 售价加成）
 */
export function getItemPrice(state: GameState, id: ItemId): number {
  const def = ITEMS[id];
  const mult = def.type === "product" ? getProductPriceMult(state) : 1;
  return Math.round(def.price * mult);
}

export type BuyRawMaterialResult =
  | { readonly ok: true; readonly qty: number; readonly cost: number }
  | {
      readonly ok: false;
      readonly reason: "invalid_item" | "locked" | "warehouse_full" | "insufficient_gold";
      readonly requiredTech?: TechId;
    };

/**
 * 在主【交易区】采购基础原料（校验科技解锁、仓库剩余容量与资金）
 */
export function buyRawMaterial(
  state: GameState,
  itemId: RawItemId,
  requestedQty: number,
): BuyRawMaterialResult {
  const entry = MARKET_RAW_BUY.find((item) => item.itemId === itemId);
  if (!entry || requestedQty <= 0) {
    return { ok: false, reason: "invalid_item" };
  }
  if (!isMarketRawBuyUnlocked(state, itemId)) {
    return { ok: false, reason: "locked", requiredTech: entry.requiredTech };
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
 * 计算指定类型传送带的每格推进耗时（毫秒）
 */
export function getBeltMs(type?: BuildingId): number {
  return type === "fast_conveyor" ? FAST_CONVEYOR_MS : BASE_BELT_MS;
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
 * 签署或终止月度大宗订单（受【大宗合约】科技解锁限制）
 */
export function toggleContract(
  state: GameState,
  id: ContractId,
  active: boolean,
): GameNotification | null {
  if (!isContractsUnlocked(state)) {
    return { message: "🔒 请先在【研究所】研发【大宗合约】解锁订单交易区", level: "rose" };
  }
  const exists = CONTRACTS.some((contract) => contract.id === id);
  if (!exists) return null;

  state.contracts[id] = { active, done: 0 };
  return active
    ? { message: "📜 大宗订单已签署！", level: "amber" }
    : { message: "已终止订单", level: "rose" };
}

/**
 * 一次性买断区域矿场地产（受【地产收购】科技解锁限制）
 */
export function buyPlot(state: GameState, id: PlotId): GameNotification | null {
  if (!isRealEstateUnlocked(state)) {
    return { message: "🔒 请先在【研究所】研发【地产收购】解锁地产交易区", level: "rose" };
  }
  const plot = PLOTS.find((entry) => entry.id === id);
  if (!plot || state.plots[id] || state.gold < plot.cost) return null;

  state.gold -= plot.cost;
  state.plots[id] = true;
  return { message: `🗺️ 已买断【${plot.name}】！`, level: "amber" };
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

export type NpcChatResult =
  | { readonly ok: true; readonly line: NpcLine }
  | { readonly ok: false; readonly reason: "monthly_cooldown" };

/**
 * 执行一次 NPC 日常闲聊（每月限 1 次，跨月刷新），返回本次台词并增加好感度
 */
export function npcChatAction(state: GameState): NpcChatResult {
  if (state.npc.chattedThisMonth) {
    return { ok: false, reason: "monthly_cooldown" };
  }
  const line = NPC_LINES[state.npc.chatIdx % NPC_LINES.length];
  state.npc.chatIdx += 1;
  state.npc.affection += NPC_CHAT_AFFECTION;
  state.npc.chattedThisMonth = true;
  return { ok: true, line };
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
