/**
 * 物品分类：原料或成品
 */
export type ItemType = "raw" | "product";

/**
 * v0.3 全物品唯一标识
 */
export type ItemId =
  | "iron_ore"
  | "copper_ore"
  | "iron_ingot"
  | "copper_ingot"
  | "gear"
  | "copper_wire"
  | "precision_mech";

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
  readonly icon: string;
}

/**
 * 物品配置表（数值与视觉参数与 v0.3 保持一致）
 */
export const ITEMS: Record<ItemId, ItemDef> = {
  iron_ore: {
    id: "iron_ore",
    name: "铁矿",
    short: "铁",
    type: "raw",
    price: 2,
    color: "#94a3b8",
    icon: "🪨",
  },
  copper_ore: {
    id: "copper_ore",
    name: "铜矿",
    short: "铜",
    type: "raw",
    price: 3,
    color: "#fb923c",
    icon: "🟠",
  },
  iron_ingot: {
    id: "iron_ingot",
    name: "铁锭",
    short: "锭",
    type: "product",
    price: 8,
    color: "#e2e8f0",
    icon: "🔩",
  },
  copper_ingot: {
    id: "copper_ingot",
    name: "铜锭",
    short: "铜锭",
    type: "product",
    price: 10,
    color: "#f97316",
    icon: "🧱",
  },
  gear: {
    id: "gear",
    name: "齿轮",
    short: "齿",
    type: "product",
    price: 22,
    color: "#38bdf8",
    icon: "⚙️",
  },
  copper_wire: {
    id: "copper_wire",
    name: "铜线",
    short: "线",
    type: "product",
    price: 26,
    color: "#facc15",
    icon: "➰",
  },
  precision_mech: {
    id: "precision_mech",
    name: "精密机械",
    short: "精",
    type: "product",
    price: 85,
    color: "#c084fc",
    icon: "🕰️",
  },
};

/**
 * 按展示顺序排列的物品列表
 */
export const ITEM_LIST: readonly ItemDef[] = Object.values(ITEMS);
