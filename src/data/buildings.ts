import type { ItemId } from "./items";

/**
 * 建筑四大目录分类
 */
export type BuildingCategory = "io" | "belt" | "prod" | "func";

/**
 * v0.3 全建筑唯一标识
 */
export type BuildingId =
  | "iron_input"
  | "copper_input"
  | "output"
  | "conveyor"
  | "splitter"
  | "electric_smelter"
  | "assembler"
  | "precision_workshop"
  | "warehouse";

/**
 * 画布操作工具标识（建筑或拆除工具）
 */
export type ToolId = BuildingId | "demolish";

/**
 * 建筑静态配置定义
 */
export interface BuildingDef {
  readonly id: BuildingId;
  readonly cat: BuildingCategory;
  readonly name: string;
  readonly size: string;
  readonly baseW: number;
  readonly baseH: number;
  readonly cost: number;
  readonly icon: string;
  readonly desc: string;
  /** 矿石入口自动产出的物品类型 */
  readonly spawnItem?: ItemId;
  /** 矿石入口自动产出的间隔毫秒数 */
  readonly spawnIntervalMs?: number;
  /** 生产建筑每种输入物料的缓存上限 */
  readonly bufferLimit?: number;
  /** 中转仓库提供的全局库容加成 */
  readonly warehouseCapBonus?: number;
}

/**
 * 建筑分类标签配置
 */
export const BUILDING_CATEGORIES: readonly {
  readonly id: BuildingCategory;
  readonly label: string;
}[] = [
  { id: "io", label: "进出口" },
  { id: "belt", label: "传送带" },
  { id: "prod", label: "生产建筑" },
  { id: "func", label: "功能建筑" },
];

/**
 * 建筑静态参数总表
 */
export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  // 【进出口】
  iron_input: {
    id: "iron_input",
    cat: "io",
    name: "铁矿入口",
    size: "1×1",
    baseW: 1,
    baseH: 1,
    cost: 20,
    icon: "📥",
    desc: "每 2.4秒 向出口方向吐出 1 个铁矿",
    spawnItem: "iron_ore",
    spawnIntervalMs: 2400,
  },
  copper_input: {
    id: "copper_input",
    cat: "io",
    name: "铜矿入口",
    size: "1×1",
    baseW: 1,
    baseH: 1,
    cost: 30,
    icon: "🟧",
    desc: "每 2.4秒 向出口方向吐出 1 个铜矿",
    spawnItem: "copper_ore",
    spawnIntervalMs: 2400,
  },
  output: {
    id: "output",
    cat: "io",
    name: "成品出口",
    size: "1×1",
    baseW: 1,
    baseH: 1,
    cost: 20,
    icon: "📤",
    desc: "接收货物入库；仓库满时亮红灯拒收并堵塞产线",
  },
  // 【传送带】
  conveyor: {
    id: "conveyor",
    cat: "belt",
    name: "简易传送带",
    size: "1×1",
    baseW: 1,
    baseH: 1,
    cost: 5,
    icon: "➡️",
    desc: "每 1.6秒 推进 1 格（支持左键拖拽连续铺设）",
  },
  splitter: {
    id: "splitter",
    cat: "belt",
    name: "分流器",
    size: "1×1",
    baseW: 1,
    baseH: 1,
    cost: 25,
    icon: "🔀",
    desc: "1进多出，轮流向非后方的可用邻格输出",
  },
  // 【生产建筑】
  electric_smelter: {
    id: "electric_smelter",
    cat: "prod",
    name: "电动熔炼炉",
    size: "2×1",
    baseW: 2,
    baseH: 1,
    cost: 60,
    icon: "🔥",
    desc: "尾进头出，2.4秒/件（铁矿→铁锭，铜矿→铜锭）",
    bufferLimit: 4,
  },
  assembler: {
    id: "assembler",
    cat: "prod",
    name: "零件组装机",
    size: "2×1",
    baseW: 2,
    baseH: 1,
    cost: 100,
    icon: "🔧",
    desc: "尾进头出，3.6秒/件（铁锭→齿轮，铜锭→铜线）",
    bufferLimit: 4,
  },
  precision_workshop: {
    id: "precision_workshop",
    cat: "prod",
    name: "精密工坊",
    size: "2×2",
    baseW: 2,
    baseH: 2,
    cost: 220,
    icon: "🕰️",
    desc: "双口进料（1齿轮+1铜线），4.8秒/件，单口输出精密机械",
    bufferLimit: 4,
  },
  // 【功能建筑】
  warehouse: {
    id: "warehouse",
    cat: "func",
    name: "中转仓库",
    size: "2×1",
    baseW: 2,
    baseH: 1,
    cost: 80,
    icon: "📦",
    desc: "无进出口，每建造 1 座全局库存上限 +50（拆除同步 -50）",
    warehouseCapBonus: 50,
  },
};

/**
 * 按目录定义顺序排列的建筑列表
 */
export const BUILDING_LIST: readonly BuildingDef[] = Object.values(BUILDINGS);
