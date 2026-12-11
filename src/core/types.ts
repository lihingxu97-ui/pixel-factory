import type { BuildingId } from "../data/buildings";
import type { DirectionIndex } from "../data/config";
import type { ItemId } from "../data/items";
import type { ContractId, PlotId, TechId } from "../data/market";

/**
 * 网格方向索引（0: 上, 1: 右, 2: 下, 3: 左）
 */
export type Direction = DirectionIndex;

/**
 * 网格二维坐标
 */
export interface GridPos {
  readonly x: number;
  readonly y: number;
}

/**
 * 建筑占地尺寸（单位：格）
 */
export interface Footprint {
  readonly w: number;
  readonly h: number;
}

/**
 * 建筑入口端口描述（side 存在时表示固定侧边方向，dir = -1 表示四面可入）
 */
export interface InputPort {
  readonly x: number;
  readonly y: number;
  readonly dir?: -1;
  readonly side?: Direction;
}

/**
 * 建筑出口端口描述（tx/ty 为下游目标格坐标）
 */
export interface OutputPort {
  readonly x: number;
  readonly y: number;
  readonly dir: Direction;
  readonly tx: number;
  readonly ty: number;
}

/**
 * 建筑进出口列表
 */
export interface BuildingPorts {
  readonly inputs: InputPort[];
  readonly outputs: OutputPort[];
}

/**
 * 多格建筑主格数据实体
 */
export interface MasterCell {
  readonly isMaster: true;
  type: BuildingId;
  dir: Direction;
  mx: number;
  my: number;
  w: number;
  h: number;
  item: ItemId | null;
  timer: number;
  outputItem: ItemId | null;
  buf: Partial<Record<ItemId, number>>;
  splitIdx: number;
  blocked: boolean;
}

/**
 * 多格建筑从格引用（指向主格原点）
 */
export interface SlaveCell {
  readonly isMaster: false;
  masterX: number;
  masterY: number;
}

/**
 * 网格单格数据类型
 */
export type GridCell = MasterCell | SlaveCell | null;

/**
 * 月度大宗订单运行时状态
 */
export interface ContractState {
  active: boolean;
  done: number;
}

/**
 * 引导里程碑统计标记
 */
export interface GameStats {
  soldIngot: boolean;
  builtWh: boolean;
  builtAsm: boolean;
  builtMech: boolean;
}

/**
 * 商会代表 NPC 状态
 */
export interface NpcState {
  affection: number;
  chatIdx: number;
}

/**
 * 核心游戏纯数据状态树
 */
export interface GameState {
  gold: number;
  year: number;
  month: number;
  monthProg: number;
  warehouse: Record<ItemId, number>;
  techs: Partial<Record<TechId, boolean>>;
  plots: Partial<Record<PlotId, boolean>>;
  contracts: Partial<Record<ContractId, ContractState>>;
  npc: NpcState;
  grid: GridCell[][];
  stats: GameStats;
  /** 最近一分钟内入库的成品时间戳列表，用于统计产能（件/分） */
  prodTimes: number[];
}

/**
 * 逻辑层向 UI 层输出的提示级别
 */
export type ToastLevel = "teal" | "amber" | "rose";

/**
 * 逻辑层产生的纯数据通知事件
 */
export interface GameNotification {
  readonly message: string;
  readonly level: ToastLevel;
}

/**
 * 五大导航页面标识
 */
export type TabId = "production" | "market" | "contracts" | "research" | "social";

/**
 * 支持的游戏倍速
 */
export type SpeedMultiplier = 1 | 2;
