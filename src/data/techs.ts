import type { ItemId } from "./items";

/**
 * 科技树三大分支标识
 */
export type TechBranch = "automation" | "energy" | "business";

/**
 * v0.5 全科技树 12 个节点唯一标识
 */
export type TechId =
  | "simple_logistics"
  | "electric_smelting"
  | "mechanical_assembly"
  | "precision_manufacturing"
  | "wind_power"
  | "thermal_power"
  | "thermal_optimization"
  | "grid_storage"
  | "storage_expansion"
  | "bulk_contracts"
  | "real_estate"
  | "lean_management";

/**
 * 科技节点静态配置定义
 */
export interface TechDef {
  readonly id: TechId;
  readonly branch: TechBranch;
  /** 同分支内横向列索引（0 ~ 3） */
  readonly tier: 0 | 1 | 2 | 3;
  readonly name: string;
  readonly icon: string;
  readonly desc: string;
  readonly unlockSummary: string;
  readonly prereqs: readonly TechId[];
  readonly costGold: number;
  readonly costItems: Partial<Record<ItemId, number>>;
  readonly durationSec: number;
}

/**
 * 科技效果外置数值常量
 */
export const STORAGE_EXPANSION_CAP_BONUS = 20;
export const COAL_GEN_OPT_POWER_KW = 65;
export const COAL_GEN_OPT_FUEL_INTERVAL_MS = 10000;
export const LEAN_SPEED_MULT = 1.2;
export const LEAN_PRICE_MULT = 1.15;

/**
 * 三大分支定义表（按可视化科技树从上到下排列）
 */
export const TECH_BRANCHES: readonly {
  readonly id: TechBranch;
  readonly label: string;
  readonly color: string;
}[] = [
  { id: "automation", label: "⚙️ 自动化分支", color: "#38bdf8" },
  { id: "energy", label: "⚡ 能源分支", color: "#fbbf24" },
  { id: "business", label: "📦 经营与仓储分支", color: "#2dd4bf" },
];

/**
 * v0.5 3 分支 × 4 节点科技树静态配置表
 */
export const TECHS: Record<TechId, TechDef> = {
  // ==================== 1. 自动化分支 ====================
  simple_logistics: {
    id: "simple_logistics",
    branch: "automation",
    tier: 0,
    name: "简易物流",
    icon: "➡️",
    desc: "打通自动化产线基石：传送带、十字交叉带与原料/成品进出口。",
    unlockSummary: "解锁：简易传送带、十字交叉带、铁矿/煤矿入口、成品出口",
    prereqs: [],
    costGold: 30,
    costItems: { iron_ingot: 5 },
    durationSec: 10,
  },
  electric_smelting: {
    id: "electric_smelting",
    branch: "automation",
    tier: 1,
    name: "电气熔炼",
    icon: "🔥",
    desc: "结合自动化物流与风力供电，实现 2×1 全自动连续冶炼。",
    unlockSummary: "解锁：电动熔炼炉 (10kW)",
    prereqs: ["simple_logistics", "wind_power"],
    costGold: 80,
    costItems: { iron_ingot: 15 },
    durationSec: 20,
  },
  mechanical_assembly: {
    id: "mechanical_assembly",
    branch: "automation",
    tier: 2,
    name: "机械组装",
    icon: "🔧",
    desc: "拓展精密零件加工、分流物流与铜矿供应链。",
    unlockSummary: "解锁：零件组装机、分流器、铜矿入口及交易区购铜矿",
    prereqs: ["electric_smelting"],
    costGold: 200,
    costItems: { iron_ingot: 30 },
    durationSec: 35,
  },
  precision_manufacturing: {
    id: "precision_manufacturing",
    branch: "automation",
    tier: 3,
    name: "精密制造",
    icon: "🕰️",
    desc: "迈向高阶工业制造：双口精密工坊与 2 倍速高速传送带。",
    unlockSummary: "解锁：精密工坊 (30kW)、高速传送带 (0.8s/格)",
    prereqs: ["mechanical_assembly"],
    costGold: 500,
    costItems: { gear: 25 },
    durationSec: 50,
  },

  // ==================== 2. 能源分支 ====================
  wind_power: {
    id: "wind_power",
    branch: "energy",
    tier: 0,
    name: "风力发电",
    icon: "🌬️",
    desc: "利用自然风力稳定输出清洁电能，开启电气时代。",
    unlockSummary: "解锁：风力发电机 (+15kW)",
    prereqs: [],
    costGold: 50,
    costItems: { iron_ingot: 8 },
    durationSec: 15,
  },
  thermal_power: {
    id: "thermal_power",
    branch: "energy",
    tier: 1,
    name: "火力发电",
    icon: "🏭",
    desc: "以煤炭驱动高功率蒸汽轮机，支撑大型工厂群用电需求。",
    unlockSummary: "解锁：火力发电机 (+50kW，5秒/煤)",
    prereqs: ["wind_power"],
    costGold: 150,
    costItems: { iron_ingot: 20 },
    durationSec: 30,
  },
  thermal_optimization: {
    id: "thermal_optimization",
    branch: "energy",
    tier: 2,
    name: "热能优化",
    icon: "♨️",
    desc: "改进锅炉热循环系统，对已有与新建火电机组同步生效。",
    unlockSummary: "火电耗煤减半 (10秒/煤)，单座发电升至 +65kW",
    prereqs: ["thermal_power"],
    costGold: 300,
    costItems: { gear: 20 },
    durationSec: 40,
  },
  grid_storage: {
    id: "grid_storage",
    branch: "energy",
    tier: 3,
    name: "电网储能",
    icon: "🔋",
    desc: "建设大型电化学储能单元，余电自动蓄能、缺电自动放电。",
    unlockSummary: "解锁：电网蓄电池 (200kW·s)",
    prereqs: ["thermal_power"],
    costGold: 400,
    costItems: { copper_wire: 20 },
    durationSec: 45,
  },

  // ==================== 3. 经营与仓储分支 ====================
  storage_expansion: {
    id: "storage_expansion",
    branch: "business",
    tier: 0,
    name: "仓储扩容",
    icon: "📦",
    desc: "优化货架结构并引入大型中转仓储体系。",
    unlockSummary: "基础库容 +20；工坊仓储区解锁【中转仓库】(+50库容)",
    prereqs: [],
    costGold: 60,
    costItems: { iron_ingot: 10 },
    durationSec: 15,
  },
  bulk_contracts: {
    id: "bulk_contracts",
    branch: "business",
    tier: 1,
    name: "大宗合约",
    icon: "📜",
    desc: "取得商会长期供货资质，按月自动结算大宗成品订单。",
    unlockSummary: "解锁：【大宗订单交易区】入口",
    prereqs: ["storage_expansion"],
    costGold: 180,
    costItems: { iron_ingot: 25 },
    durationSec: 25,
  },
  real_estate: {
    id: "real_estate",
    branch: "business",
    tier: 2,
    name: "地产收购",
    icon: "🗺️",
    desc: "获准买断周边矿山土地产权，每月末免费获取稳定矿石补给。",
    unlockSummary: "解锁：【地产交易区】入口",
    prereqs: ["bulk_contracts"],
    costGold: 450,
    costItems: { gear: 30 },
    durationSec: 40,
  },
  lean_management: {
    id: "lean_management",
    branch: "business",
    tier: 3,
    name: "精益管理",
    icon: "💎",
    desc: "推行全厂标准化作业与品牌溢价策略，综合提升产能与利润。",
    unlockSummary: "全厂加工速度 +20%，成品售价 +15%",
    prereqs: ["real_estate"],
    costGold: 800,
    costItems: { precision_mech: 15 },
    durationSec: 60,
  },
};

/**
 * 按声明顺序排列的 12 个科技节点列表
 */
export const TECH_LIST: readonly TechDef[] = Object.values(TECHS);
