import { BUILDINGS, type BuildingId } from "../data/buildings";
import { DIRS, GRID_H, GRID_W } from "../data/config";
import type { RawItemId } from "../data/items";
import type { TechId } from "../data/techs";
import { recomputePowerSnapshot } from "./power";
import { isBuildingUnlocked } from "./research";
import type {
  BuildingPorts,
  Direction,
  Footprint,
  GameState,
  GridCell,
  InputPort,
  MasterCell,
  OutputPort,
} from "./types";

/**
 * 创建空白的 16×10 二维网格矩阵
 */
export function createEmptyGrid(): GridCell[][] {
  return Array.from({ length: GRID_H }, () => Array<GridCell>(GRID_W).fill(null));
}

/**
 * 计算建筑在指定朝向下的实际占地宽高（2×1 随方向旋转，2×2 保持不变）
 */
export function getFootprint(type: BuildingId, dir: Direction): Footprint {
  const b = BUILDINGS[type];
  if (!b) return { w: 1, h: 1 };
  if (b.baseW === 2 && b.baseH === 1) {
    return dir === 1 || dir === 3 ? { w: 2, h: 1 } : { w: 1, h: 2 };
  }
  return { w: b.baseW, h: b.baseH };
}

/**
 * 返回建筑在指定原点和朝向下的入口格与出口格坐标及端口方位
 */
export function getPorts(type: BuildingId, dir: Direction, mx: number, my: number): BuildingPorts {
  const inputs: InputPort[] = [];
  const outputs: OutputPort[] = [];
  const d = DIRS[dir];

  if (type === "raw_input") {
    outputs.push({ x: mx, y: my, dir, tx: mx + d.dx, ty: my + d.dy });
  } else if (type === "output") {
    inputs.push({ x: mx, y: my, dir: -1 }); // 四面可进
  } else if (type === "conveyor" || type === "fast_conveyor" || type === "splitter") {
    inputs.push({ x: mx, y: my, dir: -1 });
    outputs.push({ x: mx, y: my, dir, tx: mx + d.dx, ty: my + d.dy });
  } else if (type === "cross_conveyor") {
    // 十字交叉带四面直进直出，不绘制单一朝向箭头
    inputs.push({ x: mx, y: my, dir: -1 });
  } else if (type === "manual_furnace") {
    // 手动土炉通过点击交互投入原料与取出铁锭，无自动物流端口
  } else if (type === "electric_smelter" || type === "assembler") {
    // 2×1 尾进头出
    if (dir === 1) {
      // 向右: (mx,my)尾进, (mx+1,my)头出
      inputs.push({ x: mx, y: my, side: 3 });
      outputs.push({ x: mx + 1, y: my, dir: 1, tx: mx + 2, ty: my });
    } else if (dir === 3) {
      // 向左: (mx+1,my)尾进, (mx,my)头出
      inputs.push({ x: mx + 1, y: my, side: 1 });
      outputs.push({ x: mx, y: my, dir: 3, tx: mx - 1, ty: my });
    } else if (dir === 2) {
      // 向下: (mx,my)尾进, (mx,my+1)头出
      inputs.push({ x: mx, y: my, side: 0 });
      outputs.push({ x: mx, y: my + 1, dir: 2, tx: mx, ty: my + 2 });
    } else if (dir === 0) {
      // 向上: (mx,my+1)尾进, (mx,my)头出
      inputs.push({ x: mx, y: my + 1, side: 2 });
      outputs.push({ x: mx, y: my, dir: 0, tx: mx, ty: my - 1 });
    }
  } else if (type === "precision_workshop") {
    // 2×2 双入口 + 单出口，随 dir 顺时针旋转
    if (dir === 1) {
      // 朝右: 左侧两格进, 右上格向右出
      inputs.push({ x: mx, y: my, side: 3 }, { x: mx, y: my + 1, side: 3 });
      outputs.push({ x: mx + 1, y: my, dir: 1, tx: mx + 2, ty: my });
    } else if (dir === 2) {
      // 朝下: 上侧两格进, 右下格向下出
      inputs.push({ x: mx, y: my, side: 0 }, { x: mx + 1, y: my, side: 0 });
      outputs.push({ x: mx + 1, y: my + 1, dir: 2, tx: mx + 1, ty: my + 2 });
    } else if (dir === 3) {
      // 朝左: 右侧两格进, 左下格向左出
      inputs.push({ x: mx + 1, y: my, side: 1 }, { x: mx + 1, y: my + 1, side: 1 });
      outputs.push({ x: mx, y: my + 1, dir: 3, tx: mx - 1, ty: my + 1 });
    } else if (dir === 0) {
      // 朝上: 下侧两格进, 左上格向上出
      inputs.push({ x: mx, y: my + 1, side: 2 }, { x: mx + 1, y: my + 1, side: 2 });
      outputs.push({ x: mx, y: my, dir: 0, tx: mx, ty: my - 1 });
    }
  }

  return { inputs, outputs };
}

/**
 * 查询任意网格坐标所属的主格建筑实体（若点击从格则自动回溯到主格）
 */
export function getMasterAt(grid: readonly GridCell[][], x: number, y: number): MasterCell | null {
  if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return null;
  const cell = grid[y]?.[x];
  if (!cell) return null;
  if (cell.isMaster) return cell;
  const master = grid[cell.masterY]?.[cell.masterX];
  return master && master.isMaster ? master : null;
}

/**
 * 校验指定坐标与方向是否满足边界且全占地无遮挡
 */
export function canPlace(
  grid: readonly GridCell[][],
  type: BuildingId,
  mx: number,
  my: number,
  dir: Direction,
): boolean {
  const { w, h } = getFootprint(type, dir);
  if (mx < 0 || my < 0 || mx + w > GRID_W || my + h > GRID_H) return false;
  for (let dy = 0; dy < h; dy += 1) {
    for (let dx = 0; dx < w; dx += 1) {
      if (grid[my + dy][mx + dx] !== null) return false;
    }
  }
  return true;
}

/**
 * 无条件将建筑主从格写入网格（用于初始化开局产线或已校验扣款后的放置）
 */
export function placeBuildingRaw(
  grid: GridCell[][],
  type: BuildingId,
  mx: number,
  my: number,
  dir: Direction,
  boundItem?: RawItemId | null,
): MasterCell {
  const { w, h } = getFootprint(type, dir);
  const master: MasterCell = {
    isMaster: true,
    type,
    dir,
    mx,
    my,
    w,
    h,
    item: null,
    timer: 0,
    outputItem: null,
    buf: {},
    splitIdx: 0,
    blocked: false,
  };

  if (type === "raw_input") {
    master.boundItem = boundItem ?? null;
    master.shortage = master.boundItem === null;
    master.feedMode = "infinite";
    master.feedRemaining = 0;
    master.feedTarget = 10;
  } else if (type === "cross_conveyor") {
    master.cross = {
      horizontal: { item: null, dir: null, timer: 0 },
      vertical: { item: null, dir: null, timer: 0 },
    };
  } else if (type === "manual_furnace") {
    master.furnace = {
      status: "idle",
      timer: 0,
      notifiedDone: false,
    };
  }

  for (let dy = 0; dy < h; dy += 1) {
    for (let dx = 0; dx < w; dx += 1) {
      grid[my + dy][mx + dx] =
        dx === 0 && dy === 0 ? master : { isMaster: false, masterX: mx, masterY: my };
    }
  }

  return master;
}

export type PlaceBuildingResult =
  | { readonly placed: true; readonly master: MasterCell }
  | { readonly placed: false; readonly reason: "locked"; readonly requiredTech?: TechId }
  | { readonly placed: false; readonly reason: "occupied_or_out_of_bounds" }
  | { readonly placed: false; readonly reason: "insufficient_gold"; readonly requiredGold: number };

/**
 * 执行玩家建造：校验科技解锁、空位与资金，写入主从格并更新统计与电力快照
 */
export function placeBuilding(
  state: GameState,
  type: BuildingId,
  mx: number,
  my: number,
  dir: Direction,
): PlaceBuildingResult {
  const building = BUILDINGS[type];
  if (!isBuildingUnlocked(state, type)) {
    return { placed: false, reason: "locked", requiredTech: building.requiredTech };
  }
  if (!canPlace(state.grid, type, mx, my, dir)) {
    return { placed: false, reason: "occupied_or_out_of_bounds" };
  }
  if (state.gold < building.cost) {
    return { placed: false, reason: "insufficient_gold", requiredGold: building.cost };
  }

  state.gold -= building.cost;
  const master = placeBuildingRaw(state.grid, type, mx, my, dir);
  if (type === "assembler") state.stats.builtAsm = true;
  recomputePowerSnapshot(state);

  return { placed: true, master };
}

/**
 * 拆除任意坐标所属的整座建筑，100% 返还造价并同步刷新电力快照
 */
export function removeBuildingAt(state: GameState, x: number, y: number): boolean {
  const m = getMasterAt(state.grid, x, y);
  if (!m) return false;
  const refund = BUILDINGS[m.type]?.cost ?? 0;
  for (let dy = 0; dy < m.h; dy += 1) {
    for (let dx = 0; dx < m.w; dx += 1) {
      state.grid[m.my + dy][m.mx + dx] = null;
    }
  }
  state.gold += refund;
  recomputePowerSnapshot(state);
  return true;
}

/**
 * 清空整个网格上的所有建筑并全额返还造价
 */
export function clearAllBuildings(state: GameState): void {
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      removeBuildingAt(state, x, y);
    }
  }
  recomputePowerSnapshot(state);
}

/**
 * 按行优先收集网格内所有主格建筑实例
 */
export function collectMasters(grid: readonly GridCell[][]): MasterCell[] {
  const masters: MasterCell[] = [];
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const cell = grid[y][x];
      if (cell && cell.isMaster) {
        masters.push(cell);
      }
    }
  }
  return masters;
}
