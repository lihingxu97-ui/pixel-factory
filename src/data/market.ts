import type { ItemId, RawItemId } from "./items";

/**
 * 月度大宗订单 ID
 */
export type ContractId = "c_iron" | "c_gear" | "c_mech";

/**
 * 矿场地产 ID
 */
export type PlotId = "iron_mine" | "copper_mine";

/**
 * 研究所科技 ID
 */
export type TechId = "fast_belt" | "price_up" | "base_cap";

/**
 * 简易集市买入条目配置
 */
export interface SimpleMarketBuyDef {
  readonly itemId: RawItemId;
  readonly buyPrice: number;
}

/**
 * 简易集市卖出条目配置
 */
export interface SimpleMarketSellDef {
  readonly itemId: Extract<ItemId, "iron_ingot" | "gear">;
  readonly sellPrice: number;
}

/**
 * 简易集市可买入原料表
 */
export const SIMPLE_MARKET_BUY: readonly SimpleMarketBuyDef[] = [
  { itemId: "iron_ore", buyPrice: 10 },
  { itemId: "coal", buyPrice: 15 },
];

/**
 * 简易集市可卖出成品表
 */
export const SIMPLE_MARKET_SELL: readonly SimpleMarketSellDef[] = [
  { itemId: "iron_ingot", sellPrice: 40 },
  { itemId: "gear", sellPrice: 90 },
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
 * 研究所科技配置
 */
export interface TechDef {
  readonly id: TechId;
  readonly name: string;
  readonly cost: number;
  readonly icon: string;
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

/**
 * 工业技术研究所升级项
 */
export const TECHS: readonly TechDef[] = [
  {
    id: "fast_belt",
    name: "传送带润滑",
    cost: 140,
    icon: "⚡",
    desc: "简易传送带速度提升 30%（1.6s → 1.12s/格）。",
  },
  {
    id: "price_up",
    name: "品牌溢价",
    cost: 220,
    icon: "💎",
    desc: "所有物品市场售价永久 +20%。",
  },
  {
    id: "base_cap",
    name: "立体货架",
    cost: 160,
    icon: "📦",
    desc: "基础全局仓库容量上限永久 +30。",
  },
];
