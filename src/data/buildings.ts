import type { TechId } from "./techs";

/**
 * 生产网格建筑分类（仓储与能源已移入独立【工坊设施】面板）
 */
export type BuildingCategory = "io" | "belt" | "prod";

/**
 * 底部建造托盘 4 大分类标签（含工坊功能建筑快捷入口）
 */
export type BuildTrayCategory = BuildingCategory | "func";

/**
 * v0.5 生产网格建筑唯一标识
 */
export type BuildingId =
  | "raw_input"
  | "output"
  | "conveyor"
  | "fast_conveyor"
  | "cross_conveyor"
  | "splitter"
  | "manual_furnace"
  | "electric_smelter"
  | "assembler"
  | "precision_workshop";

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
  /** 建筑额定耗电功率（kW，0 表示不耗电，不受欠电惩罚） */
  readonly powerKw: number;
  readonly icon: string;
  readonly desc: string;
  /** 解锁所需科技（缺省表示开局默认解锁） */
  readonly requiredTech?: TechId;
  /** 传送带类建筑每格推进耗时（ms） */
  readonly beltMs?: number;
  /** 原料进口从仓库拉取并吐出的间隔毫秒数 */
  readonly spawnIntervalMs?: number;
  /** 生产建筑每种输入物料的缓存上限 */
  readonly bufferLimit?: number;
}

/**
 * 建筑分类标签配置（4 大分类）
 */
export const BUILDING_CATEGORIES: readonly {
  readonly id: BuildTrayCategory;
  readonly label: string;
}[] = [
  { id: "io", label: "进出口" },
  { id: "belt", label: "传送带" },
  { id: "prod", label: "生产建筑" },
  { id: "func", label: "功能建筑" },
];

/**
 * 生产网格建筑静态参数总表
 */
export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  // 【进出口】
  raw_input: {
    id: "raw_input",
    cat: "io",
    name: "原料进口",
    size: "1×1",
    baseW: 1,
    baseH: 1,
    cost: 20,
    powerKw: 0,
    icon: "📥",
    desc: "绑定原料后从仓库扣库存并每 2.4秒 吐出 1 个；支持无限或定量投放",
    requiredTech: "simple_logistics",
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
    powerKw: 0,
    icon: "📤",
    desc: "接收货物入库；仓库满时亮红灯拒收并堵塞产线",
    requiredTech: "simple_logistics",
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
    powerKw: 0,
    beltMs: 1600,
    icon: "➡️",
    desc: "每 1.6秒 推进 1 格（支持左键拖拽连续铺设）",
    requiredTech: "simple_logistics",
  },
  fast_conveyor: {
    id: "fast_conveyor",
    cat: "belt",
    name: "高速传送带",
    size: "1×1",
    baseW: 1,
    baseH: 1,
    cost: 15,
    powerKw: 0,
    beltMs: 800,
    icon: "⏩",
    desc: "每 0.8秒 推进 1 格（2倍速，支持左键拖拽连续铺设）",
    requiredTech: "precision_manufacturing",
  },
  cross_conveyor: {
    id: "cross_conveyor",
    cat: "belt",
    name: "十字交叉带",
    size: "1×1",
    baseW: 1,
    baseH: 1,
    cost: 25,
    powerKw: 0,
    beltMs: 1600,
    icon: "➕",
    desc: "水平/垂直双通道独立通行，物品按进入方向直线穿过不串道",
    requiredTech: "simple_logistics",
  },
  splitter: {
    id: "splitter",
    cat: "belt",
    name: "分流器",
    size: "1×1",
    baseW: 1,
    baseH: 1,
    cost: 25,
    powerKw: 0,
    beltMs: 1600,
    icon: "🔀",
    desc: "1进多出，轮流向非后方的可用邻格输出",
    requiredTech: "mechanical_assembly",
  },
  // 【生产建筑】
  manual_furnace: {
    id: "manual_furnace",
    cat: "prod",
    name: "手动土炉",
    size: "1×1",
    baseW: 1,
    baseH: 1,
    cost: 50,
    powerKw: 0,
    icon: "🧱",
    desc: "0kW 起步建筑：点击投入 1铁矿+1煤炭，3秒 冶炼出 1铁锭",
  },
  electric_smelter: {
    id: "electric_smelter",
    cat: "prod",
    name: "电动熔炼炉",
    size: "2×1",
    baseW: 2,
    baseH: 1,
    cost: 60,
    powerKw: 10,
    icon: "🔥",
    desc: "耗电 10kW；尾进头出，2.4秒/件（铁矿→铁锭，铜矿→铜锭）",
    requiredTech: "electric_smelting",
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
    powerKw: 15,
    icon: "🔧",
    desc: "耗电 15kW；尾进头出，3.6秒/件（铁锭→铁齿轮，铜锭→铜线）",
    requiredTech: "mechanical_assembly",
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
    powerKw: 30,
    icon: "🕰️",
    desc: "耗电 30kW；双口进料（1铁齿轮+1铜线），4.8秒/件，产出精密机械",
    requiredTech: "precision_manufacturing",
    bufferLimit: 4,
  },
};

/**
 * 按目录定义顺序排列的建筑列表
 */
export const BUILDING_LIST: readonly BuildingDef[] = Object.values(BUILDINGS);
