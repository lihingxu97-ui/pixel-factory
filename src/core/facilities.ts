import {
  FACILITIES,
  getZoneSlotLimit,
  type FacilityId,
  type FacilityZone,
} from "../data/facilities";
import { recomputePowerSnapshot } from "./power";
import type { FacilitiesState, FacilitySlot, GameState } from "./types";

/**
 * 根据主建筑等级初始化工坊设施双分区空白槽位数组
 */
export function createInitialFacilities(mainBuildingLevel: number): FacilitiesState {
  const storageLimit = getZoneSlotLimit(mainBuildingLevel, "storage");
  const energyLimit = getZoneSlotLimit(mainBuildingLevel, "energy");
  return {
    storage: Array<FacilitySlot | null>(storageLimit).fill(null),
    energy: Array<FacilitySlot | null>(energyLimit).fill(null),
  };
}

/**
 * 查询当前主建筑等级下指定分区的槽位上限
 */
export function getFacilitySlotLimit(state: GameState, zone: FacilityZone): number {
  return getZoneSlotLimit(state.mainBuildingLevel, zone);
}

/**
 * 统计仓储区已建造的基础仓库数量
 */
export function getStorageFacilityCount(state: GameState): number {
  return state.facilities.storage.filter((slot) => slot !== null).length;
}

/**
 * 统计能源区已建造的设施数量
 */
export function getEnergyFacilityCount(state: GameState): number {
  return state.facilities.energy.filter((slot) => slot !== null).length;
}

/**
 * 汇总仓储区所有槽位提供的全局仓库容量加成
 */
export function getStorageFacilityCapBonus(state: GameState): number {
  let bonus = 0;
  for (const slot of state.facilities.storage) {
    if (!slot) continue;
    bonus += FACILITIES[slot.facilityId].warehouseCapBonus ?? 0;
  }
  return bonus;
}

export type BuildFacilityResult =
  | { readonly ok: true; readonly facilityId: FacilityId }
  | {
      readonly ok: false;
      readonly reason: "invalid_zone" | "invalid_slot" | "slot_occupied" | "insufficient_gold";
      readonly requiredGold?: number;
    };

/**
 * 在指定分区的空槽位建造工坊设施，并同步更新统计与电力快照
 */
export function buildFacility(
  state: GameState,
  zone: FacilityZone,
  slotIndex: number,
  facilityId: FacilityId,
): BuildFacilityResult {
  const def = FACILITIES[facilityId];
  if (!def || def.zone !== zone) {
    return { ok: false, reason: "invalid_zone" };
  }

  const limit = getFacilitySlotLimit(state, zone);
  const slots = state.facilities[zone];
  if (slotIndex < 0 || slotIndex >= limit || slotIndex >= slots.length) {
    return { ok: false, reason: "invalid_slot" };
  }
  if (slots[slotIndex] !== null) {
    return { ok: false, reason: "slot_occupied" };
  }
  if (state.gold < def.cost) {
    return { ok: false, reason: "insufficient_gold", requiredGold: def.cost };
  }

  state.gold -= def.cost;
  slots[slotIndex] = {
    facilityId,
    fuelTimerMs: 0,
    isFueled: false,
    outOfFuel: false,
  };

  if (facilityId === "basic_warehouse") {
    state.stats.builtWh = true;
  }

  recomputePowerSnapshot(state);
  return { ok: true, facilityId };
}

/**
 * 拆除指定槽位上的工坊设施，100% 返还造价并同步刷新电力/电池容量
 */
export function removeFacility(
  state: GameState,
  zone: FacilityZone,
  slotIndex: number,
): { readonly removed: boolean; readonly refund: number } {
  const slots = state.facilities[zone];
  if (slotIndex < 0 || slotIndex >= slots.length) {
    return { removed: false, refund: 0 };
  }
  const slot = slots[slotIndex];
  if (!slot) {
    return { removed: false, refund: 0 };
  }

  const refund = FACILITIES[slot.facilityId]?.cost ?? 0;
  slots[slotIndex] = null;
  state.gold += refund;
  recomputePowerSnapshot(state);
  return { removed: true, refund };
}
