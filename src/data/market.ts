import type { ItemId, RawItemId } from "./items";
import type { TechId } from "./techs";

/**
 * 月度大宗订单 ID
 */
export type ContractId = "c_iron" | "c_gear" | "c_mech";

/**
 * 矿场地产 ID
 */
export type PlotId = "iron_mine" | "copper_mine";

/**
 * 交易区原料买入条目配置
 */
export interface MarketRawBuyDef {
  readonly itemId: RawItemId;
  readonly buyPrice: number;
  /** 解锁购买所需前置科技（缺省表示开局可直接购买） */
  readonly requiredTech?: TechId;
}

/**
 * 主交易区可购买原料列表
 */
export const MARKET_RAW_BUY: readonly MarketRawBuyDef[] = [
  { itemId: "iron_ore", buyPrice: 10 },
  { itemId: "coal", buyPrice: 15 },
  { itemId: "copper_ore", buyPrice: 12, requiredTech: "mechanical_assembly" },
];

/**
 * 月度大宗长期订单配置
 */
export interface ContractDef {
  readonly id: ContractId;
  readonly name: string;
  readonly item: ItemId;
  readonly qty: number;
  readonly months: number;
  readonly pay: number;
  readonly bonus: number;
}

/**
 * 区域矿场地产配置
 */
export interface PlotDef {
  readonly id: PlotId;
  readonly name: string;
  readonly cost: number;
  readonly icon: string;
  readonly item: ItemId;
  readonly qty: number;
  readonly desc: string;
}

/**
 * 月度大宗订单列表
 */
export const CONTRACTS: readonly ContractDef[] = [
  {
    id: "c_iron",
    name: "铁锭基础供货",
    item: "iron_ingot",
    qty: 6,
    months: 3,
    pay: 280,
    bonus: 350,
  },
  { id: "c_gear", name: "时钟塔齿轮单", item: "gear", qty: 4, months: 3, pay: 420, bonus: 520 },
  {
    id: "c_mech",
    name: "商会精密定制",
    item: "precision_mech",
    qty: 2,
    months: 3,
    pay: 620,
    bonus: 850,
  },
];

/**
 * 周边矿场地产列表
 */
export const PLOTS: readonly PlotDef[] = [
  {
    id: "iron_mine",
    name: "废旧铁矿场",
    cost: 260,
    icon: "⛰️",
    item: "iron_ore",
    qty: 12,
    desc: "一次性买断：每月末免费向仓库输送 12 个铁矿（爆仓时截断）。",
  },
  {
    id: "copper_mine",
    name: "赤铜山谷",
    cost: 340,
    icon: "🌋",
    item: "copper_ore",
    qty: 12,
    desc: "一次性买断：每月末免费向仓库输送 12 个铜矿（爆仓时截断）。",
  },
];
