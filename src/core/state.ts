import { INITIAL_GOLD, STARTER_LINE } from "../data/config";
import { createEmptyGrid, placeBuildingRaw } from "./grid";
import type { GameState } from "./types";

/**
 * 构建 v0.3 初始空白游戏状态树
 */
export function createInitialState(): GameState {
  return {
    gold: INITIAL_GOLD,
    year: 1,
    month: 1,
    monthProg: 0,
    warehouse: {
      iron_ore: 0,
      copper_ore: 0,
      iron_ingot: 0,
      copper_ingot: 0,
      gear: 0,
      copper_wire: 0,
      precision_mech: 0,
    },
    techs: {},
    plots: {},
    contracts: {},
    npc: { affection: 0, chatIdx: 0 },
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
 * 根据配置放置开局预设示范产线
 */
export function setupStarterLine(state: GameState): void {
  for (const entry of STARTER_LINE) {
    placeBuildingRaw(state.grid, entry.type, entry.mx, entry.my, entry.dir);
  }
}

/**
 * 创建并挂载好开局示范产线的完整游戏状态
 */
export function createStarterGameState(): GameState {
  const state = createInitialState();
  setupStarterLine(state);
  return state;
}
