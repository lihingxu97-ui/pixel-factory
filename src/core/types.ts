import type { BuildingId } from "../data/buildings";
import type { DirectionIndex } from "../data/config";
import type { FacilityId } from "../data/facilities";
import type { ItemId, RawItemId } from "../data/items";
import type { ContractId, PlotId } from "../data/market";
import type { TechId } from "../data/techs";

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
 * 十字交叉带单通道传输状态
 */
export interface CrossLaneState {
  item: ItemId | null;
  dir: Direction | null;
  timer: number;
}

/**
 * 十字交叉带双通道独立状态（水平与垂直互不干扰）
 */
export interface CrossConveyorChannels {
  /** 水平通道（方向 1: 右 或 3: 左） */
  horizontal: CrossLaneState;
  /** 垂直通道（方向 0: 上 或 2: 下） */
  vertical: CrossLaneState;
}

/**
 * 手动土炉运行状态
 */
export type ManualFurnaceStatus = "idle" | "smelting" | "done";

/**
 * 手动土炉单格实例状态
 */
export interface ManualFurnaceState {
  status: ManualFurnaceStatus;
  timer: number;
  /** 本轮完成后是否已发出通知，避免重复提示 */
  notifiedDone: boolean;
}

/**
 * 原料进口投放模式：无限投放或定量投放
 */
export type RawFeedMode = "infinite" | "limited";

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
  /** 原料进口绑定的原料类型（未绑定为 null） */
  boundItem?: RawItemId | null;
  /** 原料进口是否因未绑定或库存为 0 暂停输出 */
  shortage?: boolean;
  /** 原料进口投放模式（无限 / 定量） */
  feedMode?: RawFeedMode;
  /** 定量模式剩余可投放数量 */
  feedRemaining?: number;
  /** 定量模式设定的目标总数 */
  feedTarget?: number;
  /** 十字交叉带双通道独立传输状态 */
  cross?: CrossConveyorChannels;
  /** 手动土炉状态 */
  furnace?: ManualFurnaceState;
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
 * 工坊设施单槽位运行态
 */
export interface FacilitySlot {
  readonly facilityId: FacilityId;
  /** 燃料消耗计时器（ms，火力发电机专用） */
  fuelTimerMs: number;
  /** 当前燃料是否正在燃烧供能 */
  isFueled: boolean;
  /** 是否因全局仓库缺煤而停机 */
  outOfFuel: boolean;
}

/**
 * 工坊设施双分区槽位状态
 */
export interface FacilitiesState {
  storage: (FacilitySlot | null)[];
  energy: (FacilitySlot | null)[];
}

/**
 * 全局电力系统运行时统计与储能状态
 */
export interface PowerState {
  /** 当前发电机实时总发电功率（kW，不含蓄电池放电） */
  genKw: number;
  /** 当前全厂电动建筑总耗电需求（kW） */
  demandKw: number;
  /** 当前实际有效供电功率（含蓄电池放电补偿，kW） */
  supplyKw: number;
  /** 蓄电池当前充/放电速率（kW，正数为充电，负数为放电） */
  batteryNetKw: number;
  /** 当前蓄电池剩余电量（kW·s） */
  batteryStoredKws: number;
  /** 当前全厂蓄电池总容量上限（kW·s） */
  batteryCapKws: number;
  /** 全局供电效率 [0, 1]，电动机器按此比例缩放加工速度 */
  efficiency: number;
  /** 是否处于欠电告警状态（实际供电 < 总需求） */
  isLowPower: boolean;
}

/**
 * 当前正在研发中的单线科技任务状态
 */
export interface ActiveResearchState {
  readonly techId: TechId;
  elapsedMs: number;
  readonly durationMs: number;
}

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
  /** 本月是否已完成过日常闲聊（每月限 1 次，跨月自动刷新） */
  chattedThisMonth: boolean;
}

/**
 * 核心游戏纯数据状态树
 */
export interface GameState {
  gold: number;
  year: number;
  month: number;
  monthProg: number;
  /** 主建筑等级（预留字段，用于后续扩展工坊设施槽位上限） */
  mainBuildingLevel: number;
  warehouse: Record<ItemId, number>;
  facilities: FacilitiesState;
  power: PowerState;
  techs: Partial<Record<TechId, boolean>>;
  activeResearch: ActiveResearchState | null;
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
 * 六大导航页面标识
 */
export type TabId = "production" | "facilities" | "market" | "contracts" | "research" | "social";

/**
 * 支持的游戏倍速
 */
export type SpeedMultiplier = 1 | 2;
