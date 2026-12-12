import { BUILDINGS, type BuildingId } from "../data/buildings";
import { FACILITIES, type FacilityId } from "../data/facilities";
import { RAW_INPUT_REQUIRED_TECH, type ItemId, type RawItemId } from "../data/items";
import { MARKET_RAW_BUY } from "../data/market";
import {
  LEAN_PRICE_MULT,
  LEAN_SPEED_MULT,
  STORAGE_EXPANSION_CAP_BONUS,
  TECH_LIST,
  TECHS,
  type TechDef,
  type TechId,
} from "../data/techs";
import { recomputePowerSnapshot } from "./power";
import type { GameNotification, GameState } from "./types";

/**
 * 科技树节点当前视觉状态
 */
export type TechNodeStatus = "completed" | "researching" | "available" | "locked";

/**
 * 判断指定科技是否已完成研发
 */
export function isTechCompleted(state: GameState, techId: TechId): boolean {
  return !!state.techs[techId];
}

/**
 * 判断指定科技的所有前置科技是否均已研发完成
 */
export function areTechPrereqsMet(state: GameState, techId: TechId): boolean {
  const def = TECHS[techId];
  if (!def) return false;
  return def.prereqs.every((pre) => !!state.techs[pre]);
}

/**
 * 判断当前资金与仓库物资是否足够启动指定科技的研发
 */
export function canAffordTech(state: GameState, techId: TechId): boolean {
  const def = TECHS[techId];
  if (!def || state.gold < def.costGold) return false;
  for (const [itemId, qty] of Object.entries(def.costItems) as [ItemId, number][]) {
    if ((state.warehouse[itemId] || 0) < qty) {
      return false;
    }
  }
  return true;
}

/**
 * 查询科技节点的当前状态（已完成 / 研发中 / 可研发 / 未解锁）
 */
export function getTechStatus(state: GameState, techId: TechId): TechNodeStatus {
  if (isTechCompleted(state, techId)) return "completed";
  if (state.activeResearch?.techId === techId) return "researching";
  if (areTechPrereqsMet(state, techId)) return "available";
  return "locked";
}

/**
 * 统计已完成研发的科技总数量
 */
export function getCompletedTechCount(state: GameState): number {
  let count = 0;
  for (const tech of TECH_LIST) {
    if (state.techs[tech.id]) count += 1;
  }
  return count;
}

/**
 * 判断生产网格建筑是否已通过对应科技解锁
 */
export function isBuildingUnlocked(state: GameState, buildingId: BuildingId): boolean {
  const req = BUILDINGS[buildingId]?.requiredTech;
  return !req || !!state.techs[req];
}

/**
 * 判断工坊设施是否已通过对应科技解锁
 */
export function isFacilityUnlocked(state: GameState, facilityId: FacilityId): boolean {
  const req = FACILITIES[facilityId]?.requiredTech;
  return !req || !!state.techs[req];
}

/**
 * 判断原料进口是否允许绑定指定原料
 */
export function isRawInputItemUnlocked(state: GameState, itemId: RawItemId): boolean {
  const req = RAW_INPUT_REQUIRED_TECH[itemId];
  return !req || !!state.techs[req];
}

/**
 * 判断交易区是否已开放采购指定原料
 */
export function isMarketRawBuyUnlocked(state: GameState, itemId: RawItemId): boolean {
  const entry = MARKET_RAW_BUY.find((item) => item.itemId === itemId);
  if (!entry) return false;
  return !entry.requiredTech || !!state.techs[entry.requiredTech];
}

/**
 * 判断【大宗订单交易区】是否已解锁
 */
export function isContractsUnlocked(state: GameState): boolean {
  return !!state.techs.bulk_contracts;
}

/**
 * 判断【地产交易区】是否已解锁
 */
export function isRealEstateUnlocked(state: GameState): boolean {
  return !!state.techs.real_estate;
}

/**
 * 获取精益管理提供的全厂加工速度倍率
 */
export function getProcessingSpeedMult(state: GameState): number {
  return state.techs.lean_management ? LEAN_SPEED_MULT : 1;
}

/**
 * 获取精益管理提供的成品市场售价倍率
 */
export function getProductPriceMult(state: GameState): number {
  return state.techs.lean_management ? LEAN_PRICE_MULT : 1;
}

/**
 * 获取仓储扩容科技提供的全局基础库容加成
 */
export function getStorageTechCapBonus(state: GameState): number {
  return state.techs.storage_expansion ? STORAGE_EXPANSION_CAP_BONUS : 0;
}

export type StartResearchResult =
  | { readonly ok: true; readonly tech: TechDef }
  | {
      readonly ok: false;
      readonly reason:
        | "invalid_tech"
        | "already_completed"
        | "already_researching"
        | "missing_prereq"
        | "insufficient_gold"
        | "insufficient_items";
      readonly requiredGold?: number;
      readonly missingItemId?: ItemId;
    };

/**
 * 启动单线科技研发：校验前置与资源后立即扣除金币与仓库物资，开启真实倒计时
 */
export function startResearch(state: GameState, techId: TechId): StartResearchResult {
  const def = TECHS[techId];
  if (!def) {
    return { ok: false, reason: "invalid_tech" };
  }
  if (isTechCompleted(state, techId)) {
    return { ok: false, reason: "already_completed" };
  }
  if (state.activeResearch !== null) {
    return { ok: false, reason: "already_researching" };
  }
  if (!areTechPrereqsMet(state, techId)) {
    return { ok: false, reason: "missing_prereq" };
  }
  if (state.gold < def.costGold) {
    return { ok: false, reason: "insufficient_gold", requiredGold: def.costGold };
  }

  const entries = Object.entries(def.costItems) as [ItemId, number][];
  for (const [itemId, qty] of entries) {
    if ((state.warehouse[itemId] || 0) < qty) {
      return { ok: false, reason: "insufficient_items", missingItemId: itemId };
    }
  }

  // 立即扣除金币与仓库物资
  state.gold -= def.costGold;
  for (const [itemId, qty] of entries) {
    state.warehouse[itemId] = Math.max(0, (state.warehouse[itemId] || 0) - qty);
  }

  state.activeResearch = {
    techId,
    elapsedMs: 0,
    durationMs: def.durationSec * 1000,
  };

  return { ok: true, tech: def };
}

/**
 * 推进单线研发倒计时（全局暂停时不调用，保证暂停时同步暂停）
 */
export function stepResearch(state: GameState, dtMs: number): GameNotification[] {
  const active = state.activeResearch;
  if (!active || dtMs <= 0) return [];

  active.elapsedMs += dtMs;
  if (active.elapsedMs < active.durationMs) {
    return [];
  }

  const completedId = active.techId;
  state.techs[completedId] = true;
  state.activeResearch = null;
  recomputePowerSnapshot(state);

  const def = TECHS[completedId];
  return [
    {
      message: `🔬 研发完成：【${def.name}】—— ${def.unlockSummary}`,
      level: "teal",
    },
  ];
}
