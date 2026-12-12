import type { ItemId } from "./items";
import type { TechId } from "./techs";

/**
 * 工坊设施功能分区（仓储区 / 能源区）
 */
export type FacilityZone = "storage" | "energy";

/**
 * 仓储区设施 ID
 */
export type StorageFacilityId = "basic_warehouse" | "transit_warehouse";

/**
 * 能源区设施 ID
 */
export type EnergyFacilityId = "wind_turbine" | "coal_generator" | "grid_battery";

/**
 * 工坊设施联合唯一标识
 */
export type FacilityId = StorageFacilityId | EnergyFacilityId;

/**
 * 工坊设施静态配置定义
 */
export interface FacilityDef {
  readonly id: FacilityId;
  readonly zone: FacilityZone;
  readonly name: string;
  readonly cost: number;
  readonly icon: string;
  readonly desc: string;
  /** 解锁所需科技（缺省表示开局默认解锁） */
  readonly requiredTech?: TechId;
  /** 可升级为的目标设施 ID */
  readonly upgradeTo?: FacilityId;
  /** 升级所需的差价金币 */
  readonly upgradeCost?: number;
  /** 全局仓库容量加成 */
  readonly warehouseCapBonus?: number;
  /** 额定发电功率（kW） */
  readonly powerGenKw?: number;
  /** 发电机消耗的燃料物品（缺料时停机） */
  readonly fuelItem?: ItemId;
  /** 消耗 1 份燃料对应的持续发电时间（ms） */
  readonly fuelIntervalMs?: number;
  /** 蓄电池储能容量（kW·s） */
  readonly batteryCapKws?: number;
}

/**
 * 主建筑初始等级与各分区基础槽位上限
 */
export const INITIAL_MAIN_BUILDING_LEVEL = 1;
export const BASE_STORAGE_SLOTS = 4;
export const BASE_ENERGY_SLOTS = 4;

/**
 * 根据主建筑等级计算指定分区的槽位上限（1 级固定 4 槽，预留后续等级扩展）
 */
export function getZoneSlotLimit(mainBuildingLevel: number, zone: FacilityZone): number {
  const extra = Math.max(0, mainBuildingLevel - 1) * 2;
  return (zone === "storage" ? BASE_STORAGE_SLOTS : BASE_ENERGY_SLOTS) + extra;
}

/**
 * 工坊设施静态参数总表
 */
export const FACILITIES: Record<FacilityId, FacilityDef> = {
  basic_warehouse: {
    id: "basic_warehouse",
    zone: "storage",
    name: "基础仓库",
    cost: 100,
    icon: "📦",
    desc: "全局仓库容量上限 +30",
    upgradeTo: "transit_warehouse",
    upgradeCost: 80,
    warehouseCapBonus: 30,
  },
  transit_warehouse: {
    id: "transit_warehouse",
    zone: "storage",
    name: "中转仓库",
    cost: 180,
    icon: "🏢",
    desc: "全局仓库容量上限 +50（可新建或由基础仓库付费 80G 升级）",
    requiredTech: "storage_expansion",
    warehouseCapBonus: 50,
  },
  wind_turbine: {
    id: "wind_turbine",
    zone: "energy",
    name: "风力发电机",
    cost: 120,
    icon: "🌬️",
    desc: "清洁能源，零耗材稳定发电 +15kW",
    requiredTech: "wind_power",
    powerGenKw: 15,
  },
  coal_generator: {
    id: "coal_generator",
    zone: "energy",
    name: "火力发电机",
    cost: 250,
    icon: "🔥",
    desc: "高功率发电 +50kW；每 5 秒自动消耗 1 煤炭，缺煤停机",
    requiredTech: "thermal_power",
    powerGenKw: 50,
    fuelItem: "coal",
    fuelIntervalMs: 5000,
  },
  grid_battery: {
    id: "grid_battery",
    zone: "energy",
    name: "电网蓄电池",
    cost: 150,
    icon: "🔋",
    desc: "储能容量 +200kW·s，余电自动充电、缺电自动放电",
    requiredTech: "grid_storage",
    batteryCapKws: 200,
  },
};

/**
 * 仓储区可建造设施列表
 */
export const STORAGE_FACILITIES: readonly FacilityDef[] = [
  FACILITIES.basic_warehouse,
  FACILITIES.transit_warehouse,
];

/**
 * 能源区可建造设施列表
 */
export const ENERGY_FACILITIES: readonly FacilityDef[] = [
  FACILITIES.wind_turbine,
  FACILITIES.coal_generator,
  FACILITIES.grid_battery,
];
