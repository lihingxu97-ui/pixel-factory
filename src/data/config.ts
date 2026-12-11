import type { BuildingId } from "./buildings";
import type { ItemId, RawItemId } from "./items";

/**
 * 网格基础尺寸与像素比例（16×10 网格，每格 44px）
 */
export const GRID_W = 16;
export const GRID_H = 10;
export const TILE_SIZE = 44;

/**
 * 模拟与经济周期常量
 */
export const MONTH_SEC = 40;
export const TICK_INTERVAL_MS = 100;
export const BASE_BELT_MS = 1600;
export const FAST_BELT_MS = 1120;
export const PRODUCTION_WINDOW_MS = 60000;

/**
 * 初始数值、初始库存、全局仓库与科技加成参数
 */
export const INITIAL_GOLD = 500;
export const INITIAL_WAREHOUSE_STOCK: Readonly<Partial<Record<ItemId, number>>> = {
  iron_ore: 15,
  coal: 10,
};
export const BASE_WAREHOUSE_CAP = 30;
export const BASE_CAP_TECH_BONUS = 30;
export const PRICE_UP_MULT = 1.2;
export const MACHINE_BUFFER_LIMIT = 4;

/**
 * 手动土炉参数配置（外置数值）
 */
export const MANUAL_FURNACE_CONFIG = {
  durationMs: 3000,
  inputs: {
    iron_ore: 1,
    coal: 1,
  },
  output: "iron_ingot" as ItemId,
  outputQty: 1,
} as const;

/**
 * UI 刷新节流与计时常量
 */
export const HUD_TICK_MODULO = 2;
export const TAB_TICK_MODULO = 5;
export const TOAST_DURATION_MS = 3000;
export const NPC_TYPEWRITER_MS = 18;

/**
 * 四方向枚举索引（0: 上, 1: 右, 2: 下, 3: 左）
 */
export type DirectionIndex = 0 | 1 | 2 | 3;

/**
 * 方向矢量与显示符号
 */
export interface DirMeta {
  readonly dx: number;
  readonly dy: number;
  readonly arrow: string;
}

/**
 * 顺时针四方向定义表
 */
export const DIRS: readonly [DirMeta, DirMeta, DirMeta, DirMeta] = [
  { dx: 0, dy: -1, arrow: "↑" }, // 0: 上
  { dx: 1, dy: 0, arrow: "→" }, // 1: 右
  { dx: 0, dy: 1, arrow: "↓" }, // 2: 下
  { dx: -1, dy: 0, arrow: "←" }, // 3: 左
];

/**
 * 分流器输出方向轮询偏移（前、左、右，不回流后方）
 */
export const SPLITTER_DIR_OFFSETS = [0, 3, 1] as const;

/**
 * 开局预设建筑配置
 */
export interface StarterBuildingEntry {
  readonly type: BuildingId;
  readonly mx: number;
  readonly my: number;
  readonly dir: DirectionIndex;
  readonly boundItem?: RawItemId;
}

/**
 * v0.4 开局起步配置：放置 1 座 1×1 手动土炉，配合初始 500G、15 铁矿、10 煤炭立即开局
 */
export const STARTER_LINE: readonly StarterBuildingEntry[] = [
  { type: "manual_furnace", mx: 3, my: 4, dir: 1 },
];
