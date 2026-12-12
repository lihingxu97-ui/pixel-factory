import { INITIAL_GOLD, INITIAL_WAREHOUSE_STOCK, STARTER_LINE } from "../data/config";
import { INITIAL_MAIN_BUILDING_LEVEL } from "../data/facilities";
import { createInitialFacilities } from "./facilities";
import { createEmptyGrid, placeBuildingRaw } from "./grid";
import { createInitialPowerState, recomputePowerSnapshot } from "./power";
import type { GameState } from "./types";

/**
 * 构建 v0.5 初始游戏状态树（默认仅解锁手动土炉与基础仓库，其余由科技树逐步解锁）
 */
export function createInitialState(): GameState {
  const mainBuildingLevel = INITIAL_MAIN_BUILDING_LEVEL;
  return {
    gold: INITIAL_GOLD,
    year: 1,
    month: 1,
    monthProg: 0,
    mainBuildingLevel,
    warehouse: {
      iron_ore: INITIAL_WAREHOUSE_STOCK.iron_ore ?? 0,
      copper_ore: INITIAL_WAREHOUSE_STOCK.copper_ore ?? 0,
      coal: INITIAL_WAREHOUSE_STOCK.coal ?? 0,
      iron_ingot: INITIAL_WAREHOUSE_STOCK.iron_ingot ?? 0,
      copper_ingot: INITIAL_WAREHOUSE_STOCK.copper_ingot ?? 0,
      gear: INITIAL_WAREHOUSE_STOCK.gear ?? 0,
      copper_wire: INITIAL_WAREHOUSE_STOCK.copper_wire ?? 0,
      precision_mech: INITIAL_WAREHOUSE_STOCK.precision_mech ?? 0,
    },
    facilities: createInitialFacilities(mainBuildingLevel),
    power: createInitialPowerState(),
    techs: {},
    activeResearch: null,
    plots: {},
    contracts: {},
    npc: { affection: 0, chatIdx: 0, chattedThisMonth: false },
    grid: createEmptyGrid(),
    stats: {
      soldIngot: false,
      builtWh: false,
      builtAsm: false,
      builtMech: false,
    },
    prodTimes: [],
  };
}

/**
 * 根据配置放置开局预设起步建筑
 */
export function setupStarterLine(state: GameState): void {
  for (const entry of STARTER_LINE) {
    placeBuildingRaw(state.grid, entry.type, entry.mx, entry.my, entry.dir, entry.boundItem);
  }
  recomputePowerSnapshot(state);
}

/**
 * 创建并挂载好开局起步建筑的完整游戏状态
 */
export function createStarterGameState(): GameState {
  const state = createInitialState();
  setupStarterLine(state);
  return state;
}
