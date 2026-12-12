import type { TechId } from "./techs";

/**
 * 物品分类：原料或成品
 */
export type ItemType = "raw" | "product";

/**
 * v0.5 全物品唯一标识
 */
export type ItemId =
  | "iron_ore"
  | "copper_ore"
  | "coal"
  | "iron_ingot"
  | "copper_ingot"
  | "gear"
  | "copper_wire"
  | "precision_mech";

/**
 * 可绑定至【原料进口】的原料类型
 */
export type RawItemId = "iron_ore" | "copper_ore" | "coal";

/**
 * 物品静态配置定义
 */
export interface ItemDef {
  readonly id: ItemId;
  readonly name: string;
  readonly short: string;
  readonly type: ItemType;
  readonly price: number;
  readonly color: string;
  /** 图标文字前景色（深色物品可指定浅色文字以保证对比度） */
  readonly textColor?: string;
  readonly icon: string;
}

/**
 * 物品配置表（外置参数）
 */
export const ITEMS: Record<ItemId, ItemDef> = {
  iron_ore: {
    id: "iron_ore",
    name: "铁矿",
    short: "铁",
    type: "raw",
    price: 5,
    color: "#94a3b8",
    icon: "🪨",
  },
  copper_ore: {
    id: "copper_ore",
    name: "铜矿",
    short: "铜",
    type: "raw",
    price: 6,
    color: "#fb923c",
    icon: "🟠",
  },
  coal: {
    id: "coal",
    name: "煤炭",
    short: "煤",
    type: "raw",
    price: 7,
    color: "#334155",
    textColor: "#f8fafc",
    icon: "⚫",
  },
  iron_ingot: {
    id: "iron_ingot",
    name: "铁锭",
    short: "锭",
    type: "product",
    price: 40,
    color: "#e2e8f0",
    icon: "🔩",
  },
  copper_ingot: {
    id: "copper_ingot",
    name: "铜锭",
    short: "铜锭",
    type: "product",
    price: 45,
    color: "#f97316",
    icon: "🧱",
  },
  gear: {
    id: "gear",
    name: "铁齿轮",
    short: "齿",
    type: "product",
    price: 90,
    color: "#38bdf8",
    icon: "⚙️",
  },
  copper_wire: {
    id: "copper_wire",
    name: "铜线",
    short: "线",
    type: "product",
    price: 95,
    color: "#facc15",
    icon: "➰",
  },
  precision_mech: {
    id: "precision_mech",
    name: "精密机械",
    short: "精",
    type: "product",
    price: 260,
    color: "#c084fc",
    icon: "🕰️",
  },
};

/**
 * 按展示顺序排列的物品列表
 */
export const ITEM_LIST: readonly ItemDef[] = Object.values(ITEMS);

/**
 * 【原料进口】支持绑定的原料顺序列表
 */
export const RAW_INPUT_ITEMS: readonly RawItemId[] = ["iron_ore", "copper_ore", "coal"];

/**
 * 【原料进口】绑定各原料所需前置科技
 */
export const RAW_INPUT_REQUIRED_TECH: Record<RawItemId, TechId> = {
  iron_ore: "simple_logistics",
  coal: "simple_logistics",
  copper_ore: "mechanical_assembly",
};
